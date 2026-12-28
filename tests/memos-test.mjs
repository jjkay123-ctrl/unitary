import { chromium } from 'playwright';

const BASE_URL = 'https://unitary.runs-at.dev/';
const email = process.env.UNITARY_AUTOTEST_A_EMAIL;
const password = process.env.UNITARY_AUTOTEST_A_PASSWORD;
if (!email || !password) throw new Error('Missing UNITARY_AUTOTEST_A_EMAIL or UNITARY_AUTOTEST_A_PASSWORD GitHub Actions secrets.');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const memoText = 'UNITARY MEMOS QA ' + new Date().toISOString();

async function expectPublished(label) {
  const notice = page.getByText('Your Memo has been posted.', { exact: true });
  try {
    await notice.waitFor({ state: 'visible', timeout: 30000 });
  } catch {
    const visibleText = await page.locator('body').innerText().catch(() => 'Unable to read page text.');
    throw new Error(label + ' did not publish. Current page message: ' + visibleText.slice(-2200));
  }
}

try {
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('button', { name: 'Memos' }).waitFor({ state: 'visible', timeout: 30000 });
  await page.getByRole('button', { name: 'Memos' }).click();
  await page.getByRole('heading', { name: 'Memos' }).waitFor({ timeout: 15000 });

  // Exercise the photo crop editor using a valid generated PNG fixture.
  await page.getByRole('button', { name: 'Add a Memo' }).click();
  const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAY0lEQVR4nO3PQQ3AIADAQEAXwpCIrIngcVnSU9DOs+/4s6UDXjWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgfeDVAfybqfv2AAAAAElFTkSuQmCC', 'base64');
  await page.locator('#memo-gallery').setInputFiles({ name: 'memos-crop-test.png', mimeType: 'image/png', buffer: tinyPng });
  await page.getByRole('button', { name: 'Crop and position' }).click();
  await page.getByTestId('memo-crop-editor').waitFor({ state: 'visible', timeout: 10000 });
  await page.getByLabel('Crop zoom').waitFor({ state: 'visible' });
  console.log('PASS: photo crop editor and adjustment controls open.');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Publish Memo' }).click();
  await expectPublished('Cropped photo Memo');
  await page.getByRole('button').filter({ hasText: 'My status' }).first().click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('heading', { name: 'Memos' }).waitFor({ timeout: 15000 });
  console.log('PASS: cropped photo Memo publishes and can be deleted.');

  await page.getByRole('button', { name: 'Add a Memo' }).click();
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await page.getByTestId('memo-text-editor').fill(memoText);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Publish Memo' }).click();
  await expectPublished('Text Memo');
  console.log('PASS: text Memo is published.');

  const myStatus = page.getByRole('button').filter({ hasText: 'My status' }).first();
  await myStatus.click();
  await page.getByText(memoText, { exact: true }).waitFor({ timeout: 15000 });
  console.log('PASS: newly published Memo is visible in the full-screen viewer.');

  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('heading', { name: 'Memos' }).waitFor({ timeout: 15000 });
  console.log('PASS: test Memo can be deleted.');

  if (errors.length) throw new Error('Browser runtime errors: ' + errors.slice(0, 8).join(' | '));
  console.log('PASS: Memos browser test completed without uncaught page errors.');
} catch (error) {
  await page.screenshot({ path: 'memos-test-failure.png', fullPage: true }).catch(() => {});
  throw error;
} finally {
  await browser.close();
}
