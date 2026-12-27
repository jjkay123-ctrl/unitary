import { chromium } from 'playwright';

const BASE_URL = 'https://unitary.runs-at.dev/';
const REEL_ID = process.env.UNITARY_REEL_ID || '9e98f218-f931-4804-a53d-07506fc43dce';
const account = {
  email: process.env.UNITARY_AUTOTEST_A_EMAIL,
  password: process.env.UNITARY_AUTOTEST_A_PASSWORD,
};
if (!account.email || !account.password) {
  throw new Error('Dedicated automated test account A credentials are missing.');
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
const consoleErrors = [];
const pageErrors = [];
const mediaResponses = [];
const mediaFailures = [];
page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
page.on('pageerror', error => pageErrors.push(error.message));
page.on('response', response => {
  if (response.url().includes('/storage/v1/object/sign/post-media/')) {
    mediaResponses.push({ status: response.status(), url: response.url().split('?')[0], contentType: response.headers()['content-type'] || '' });
  }
});
page.on('requestfailed', request => {
  if (request.url().includes(`/reels/${REEL_ID}.mp4`) && request.failure()?.errorText !== 'net::ERR_ABORTED') {
    mediaFailures.push({ url: request.url().split('?')[0], error: request.failure()?.errorText || 'unknown' });
  }
});

try {
  const landing = await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  if (!landing?.ok()) throw new Error('Live site did not return a successful response.');
  await page.getByLabel('Email address').fill(account.email);
  await page.getByLabel('Password').fill(account.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Welcome to Unitary' }).waitFor({ timeout: 30000 });
  console.log('PASS: dedicated test account signed in.');

  await page.getByRole('button', { name: 'Clips', exact: true }).click();
  const video = page.locator(`video[data-reel-id="${REEL_ID}"]`);
  await video.waitFor({ state: 'attached', timeout: 30000 });
  await video.scrollIntoViewIfNeeded();
  await page.waitForFunction(id => {
    const element = document.querySelector(`video[data-reel-id="${id}"]`);
    return !!element && element.readyState >= 1 && !!element.currentSrc;
  }, REEL_ID, { timeout: 30000 });

  const source = await video.evaluate(element => element.currentSrc);
  if (!source) throw new Error('The Reel did not receive a playable media URL.');
  const rangeResponse = await page.request.get(source, {
    headers: { Range: 'bytes=0-1023', 'Accept-Encoding': 'identity' },
    timeout: 30000,
  });
  const rangeHeaders = rangeResponse.headers();
  const rangeBody = await rangeResponse.body();
  const rangeDetails = {
    status: rangeResponse.status(),
    contentRange: rangeHeaders['content-range'] || '',
    contentType: rangeHeaders['content-type'] || '',
    bytesReceived: rangeBody.length,
  };
  console.log('MEDIA_RANGE_DIAGNOSTIC=' + JSON.stringify(rangeDetails));
  if (rangeResponse.status() !== 206 || !rangeDetails.contentRange.startsWith('bytes 0-1023/')) {
    throw new Error('The Reel storage URL did not return the requested byte range correctly.');
  }

  const metadata = await video.evaluate(element => ({
    duration: element.duration,
    readyState: element.readyState,
    networkState: element.networkState,
    error: element.error ? { code: element.error.code, message: element.error.message } : null,
    canPlayH264: element.canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"'),
  }));
  console.log('VIDEO_METADATA=' + JSON.stringify(metadata));
  if (metadata.error) throw new Error('The browser reported a media decode or network error: ' + JSON.stringify(metadata.error));

  await video.evaluate(element => {
    element.muted = true;
    element.playsInline = true;
    return element.play();
  });
  const samples = [];
  for (let index = 0; index < 7; index += 1) {
    await page.waitForTimeout(2000);
    samples.push(await video.evaluate(element => ({
      time: element.currentTime,
      paused: element.paused,
      readyState: element.readyState,
      networkState: element.networkState,
      error: element.error?.code || null,
      bufferedEnd: element.buffered.length ? element.buffered.end(element.buffered.length - 1) : 0,
    })));
  }
  let advancedSeconds = 0;
  for (let index = 1; index < samples.length; index += 1) {
    let delta = samples[index].time - samples[index - 1].time;
    if (delta < -1 && Number.isFinite(metadata.duration)) delta += metadata.duration;
    if (delta > 0) advancedSeconds += delta;
  }
  console.log('PLAYBACK_SAMPLES=' + JSON.stringify(samples));
  console.log('PLAYBACK_ADVANCED_SECONDS=' + advancedSeconds.toFixed(2));
  if (samples.some(sample => sample.error)) throw new Error('The browser reported a media playback error during the test.');
  if (advancedSeconds < 8) throw new Error('The Reel did not keep advancing during the 12-second playback test.');

  if (mediaFailures.length) throw new Error('Reel media requests failed: ' + JSON.stringify(mediaFailures));
  if (consoleErrors.length || pageErrors.length) {
    throw new Error('Browser errors: ' + [...consoleErrors, ...pageErrors].slice(0, 8).join(' | '));
  }
  console.log('PASS: existing Reel returned HTTP 206 byte ranges.');
  console.log('PASS: existing Reel playback advanced continuously during the automated test.');
  console.log('PASS: no browser console or uncaught page errors.');
} finally {
  await context.close();
  await browser.close();
}
