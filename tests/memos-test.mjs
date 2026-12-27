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

try {
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('button', { name: 'Memos' }).waitFor({ state: 'visible', timeout: 30000 });
  await page.getByRole('button', { name: 'Memos' }).click();
  await page.getByRole('heading', { name: 'Memos' }).waitFor({ timeout: 15000 });

  await page.getByRole('button', { name: 'Add a Memo' }).click();
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await page.getByTestId('memo-text-editor').fill(memoText);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Publish Memo' }).click();

  await page.getByText('Your Memo has been posted.', { exact: true }).waitFor({ timeout: 30000 });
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
