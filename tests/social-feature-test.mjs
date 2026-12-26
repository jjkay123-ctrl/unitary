import { chromium } from 'playwright';

const BASE_URL = 'https://unitary.runs-at.dev/';
const A = { email: process.env.UNITARY_AUTOTEST_A_EMAIL, password: process.env.UNITARY_AUTOTEST_A_PASSWORD };
const B = { email: process.env.UNITARY_AUTOTEST_B_EMAIL, password: process.env.UNITARY_AUTOTEST_B_PASSWORD };
for (const [name, account] of [['A', A], ['B', B]]) {
  if (!account.email || !account.password) throw new Error(`Missing automated test credentials for account ${name}`);
}

const browser = await chromium.launch({ headless: true });
const contextA = await browser.newContext();
const contextB = await browser.newContext();
const pageA = await contextA.newPage();
const pageB = await contextB.newPage();
const errors = [];
const failedResponses = [];
for (const page of [pageA, pageB]) {
  page.on('response', async response => { if (response.status() >= 400) failedResponses.push({status:response.status(),url:response.url(),body:(await response.text().catch(()=>'' )).slice(0,500)}); });
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
}
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ test: name, status: ok ? 'PASS' : 'FAIL', detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) console.log('DIAGNOSTIC: ' + name + (detail ? ': ' + detail : ''));
};
async function signIn(page, account) {
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Email address').fill(account.email);
  await page.getByLabel('Password').fill(account.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Welcome to Unitary' }).waitFor({ timeout: 30000 });
}
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3ioAAAAASUVORK5CYII=', 'base64');
function makeWav(){
  const sampleRate=8000,duration=0.3,samples=Math.floor(sampleRate*duration),data=Buffer.alloc(samples*2);
  const header=Buffer.alloc(44);header.write('RIFF',0);header.writeUInt32LE(36+data.length,4);header.write('WAVE',8);header.write('fmt ',12);header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(1,22);header.writeUInt32LE(sampleRate,24);header.writeUInt32LE(sampleRate*2,28);header.writeUInt16LE(2,32);header.writeUInt16LE(16,34);header.write('data',36);header.writeUInt32LE(data.length,40);return Buffer.concat([header,data]);
}
const audio=makeWav();
try {
  await Promise.all([signIn(pageA, A), signIn(pageB, B)]);
  check('Both dedicated test accounts sign in', true);

  const caption = 'UNITARY AUTOMATED TEST ' + new Date().toISOString();
  await pageA.getByRole('button', { name: 'Create', exact: true }).click();
  await pageA.getByPlaceholder('What would you like to share?').fill(caption);
  await pageA.locator('input[type="file"]').nth(1).setInputFiles([
    { name: 'unitary-test-image-one.png', mimeType: 'image/png', buffer: png },
    { name: 'unitary-test-audio.wav', mimeType: 'audio/wav', buffer: audio }
  ]);
  await pageA.getByRole('button', { name: 'Share post' }).click();
  await pageA.getByText('Your post has been published.').waitFor({ timeout: 30000 });
  const cardA = pageA.locator('article').filter({ hasText: caption }).first();
  try { await cardA.waitFor({ timeout: 12000 }); }
  catch (firstError) {
    await pageA.reload({ waitUntil: 'domcontentloaded' });
    await pageA.getByRole('heading', { name: 'Welcome to Unitary' }).waitFor({ timeout: 30000 });
    try { await cardA.waitFor({ timeout: 18000 }); }
    catch (secondError) {
      const visibleText = (await pageA.locator('body').innerText()).slice(-5000);
      const alerts = await pageA.locator('[role="alert"]').allTextContents();
      throw new Error('Published post not visible after refresh. Feed alerts: ' + alerts.join(' | ') + '. Recent page text: ' + visibleText + '. ' + secondError.message);
    }
  }
  await cardA.scrollIntoViewIfNeeded();
  const firstImage = cardA.locator('img[alt="Post media"]');
  await firstImage.waitFor({state:'visible'});
  await pageA.waitForFunction(() => {
    const img = document.querySelector('article img[alt="Post media"]');
    return !!img && img.complete && img.naturalWidth > 0;
  }, { timeout: 20000 });
  const firstImageDetails = await firstImage.evaluate(n => ({complete:n.complete,width:n.naturalWidth,srcAttribute:n.getAttribute('src')}));
  const carouselCount = await cardA.getByText('1/2', {exact:true}).count();
  await cardA.getByRole('button', {name:'Next media'}).click();
  const audioPlayer=cardA.locator('audio');
  await audioPlayer.waitFor({state:'visible',timeout:15000});
  const audioSource=await audioPlayer.getAttribute('src');
  check('Account A publishes a mixed image-and-audio carousel', carouselCount === 1 && firstImageDetails.width > 0 && !!audioSource, JSON.stringify({carouselCount,firstImageDetails,audioSourcePresent:!!audioSource}));

  // Account B opened the feed before Account A published. Refresh once to verify
  // the persisted public post is visible to another signed-in account.
  await pageB.reload({ waitUntil: 'domcontentloaded' });
  await pageB.getByRole('heading', { name: 'Welcome to Unitary' }).waitFor({ timeout: 30000 });
  const cardB = pageB.locator('article').filter({ hasText: caption }).first();
  await cardB.waitFor({ timeout: 30000 });
  check('Account B sees the published post after refreshing the feed', true);
  await cardB.getByRole('button', { name: 'Like post', exact: true }).click();
  await cardB.getByRole('button', { name: 'Unlike post', exact: true }).waitFor({ timeout: 15000 });
  await cardB.getByRole('button', { name: 'Dislike post', exact: true }).click();
  await cardB.getByRole('button', { name: 'Remove dislike', exact: true }).waitFor({ timeout: 15000 });
  await cardB.scrollIntoViewIfNeeded();
  await cardB.getByRole('button', { name: 'Comments', exact: true }).click();
  await cardB.getByPlaceholder('Write a comment…').fill('Automated test comment — ' + new Date().toISOString());
  await cardB.locator('form').getByRole('button', { name: 'Send comment' }).click();
  try { await cardB.getByText(/Automated test comment/).waitFor({ timeout: 15000 }); }
  catch (e) { const alert = await pageB.locator('[role="alert"]').allTextContents(); throw new Error('Comment did not appear. App errors: ' + alert.join(' | ') + '. ' + e.message); }
  await cardB.getByRole('button', { name: 'Reply', exact: true }).first().click();
  await cardB.getByPlaceholder('Write a reply…').fill('Automated test reply — ' + new Date().toISOString());
  await cardB.getByRole('button', { name: 'Send', exact: true }).click();
  await cardB.getByText(/Automated test reply/).waitFor({ timeout: 15000 });
  check('Comment replies publish and appear beneath their parent', true);

  await pageA.getByRole('button', { name: 'Messages', exact: true }).click();
  await pageA.getByRole('button', { name: 'Your note +', exact: true }).click();
  await pageA.getByPlaceholder('Share a quick thought…').fill('UNITARY AUTOMATED NOTE ' + new Date().toISOString());
  const noteDialog=pageA.locator('div.fixed.inset-0').last();
  await noteDialog.locator('input[type="file"]').setInputFiles({name:'unitary-test-note.wav',mimeType:'audio/wav',buffer:audio});
  await noteDialog.getByRole('button', { name: 'Publish note' }).click();
  await pageA.getByText(/UNITARY AUTOMATED NOTE/).first().waitFor({ timeout: 20000 });
  await pageB.reload({waitUntil:'domcontentloaded'});
  await pageB.getByRole('heading', { name: 'Welcome to Unitary' }).waitFor({ timeout: 30000 });
  await pageB.getByRole('button', { name: 'Messages', exact: true }).click();
  await pageB.getByText(/UNITARY AUTOMATED NOTE/).first().waitFor({ timeout: 20000 });
  check('Audio note publishes and is visible to the second account', true);

  await pageA.locator('input[type="file"]').first().setInputFiles({name:'unitary-test-story.wav',mimeType:'audio/wav',buffer:audio});
  await pageA.getByText('Your story is live for 24 hours.').waitFor({ timeout: 20000 });
  check('Audio story publishes successfully', true);

  await cardB.getByRole('button', { name: 'Save post', exact: true }).click();
  await cardB.getByRole('button', { name: 'Unsave post', exact: true }).waitFor({ timeout: 15000 });
  check('Account B likes, dislikes, comments and saves', true);

  await pageA.waitForTimeout(2500);
  const dislikeCount = cardA.locator('button[aria-label="Dislike post"] span');
  check('Realtime dislike count appears in Account A feed', (await dislikeCount.textContent())?.trim() === '1', await dislikeCount.textContent());
  check('Realtime comment appears in Account A feed', await cardA.getByText(/Automated test comment/).count() >= 1);
  check('No uncaught browser or console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
  if (failedResponses.length) console.log('FAILED_HTTP_RESPONSES=' + JSON.stringify(failedResponses.slice(0,10)));
  console.log('TEST_RESULTS=' + JSON.stringify(results));
  if (results.some(item => item.status === 'FAIL')) throw new Error('One or more social feature checks failed.');
} finally {
  await contextA.close();
  await contextB.close();
  await browser.close();
}
