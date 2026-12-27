import { chromium } from 'playwright';

const BASE_URL = 'https://unitary.runs-at.dev/';
const REEL_ID = process.env.UNITARY_REEL_ID || '9e98f218-f931-4804-a53d-07506fc43dce';
const account = { email: process.env.UNITARY_AUTOTEST_B_EMAIL, password: process.env.UNITARY_AUTOTEST_B_PASSWORD };
if (!account.email || !account.password) throw new Error('Dedicated automated test account B credentials are missing.');

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await context.newPage();
await page.addInitScript(() => { try { Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }); } catch {} });
const consoleErrors = [];
const pageErrors = [];
page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
page.on('pageerror', error => pageErrors.push(error.message));

async function signIn() {
  const response = await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  if (!response?.ok()) throw new Error('Live Unitary site did not load successfully.');
  await page.getByLabel('Email address').fill(account.email);
  await page.getByLabel('Password').fill(account.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Welcome to Unitary' }).waitFor({ timeout: 30000 });
}
async function openReel() {
  await page.getByRole('button', { name: 'Clips', exact: true }).click();
  const reel = page.locator(`article[data-reel-id="${REEL_ID}"]`);
  await reel.waitFor({ state: 'visible', timeout: 30000 });
  await reel.scrollIntoViewIfNeeded();
  return reel;
}
try {
  await signIn();
  console.log('PASS: dedicated test account B signed in.');
  let reel = await openReel();

  const likeButton = reel.getByRole('button', { name: 'Like Reel' });
  const beforeLike = Number((await likeButton.locator('span').textContent()).trim());
  await likeButton.click();
  await page.waitForFunction(({ id, expected }) => {
    const button = document.querySelector(`article[data-reel-id="${id}"] button[aria-label="Like Reel"]`);
    return Number(button?.querySelector('span')?.textContent) === expected;
  }, { id: REEL_ID, expected: beforeLike + 1 }, { timeout: 15000 });
  await page.waitForFunction(id => {
    const button = document.querySelector(`article[data-reel-id="${id}"] button[aria-label="Like Reel"]`);
    return button && !button.disabled;
  }, REEL_ID, { timeout: 15000 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Welcome to Unitary' }).waitFor({ timeout: 30000 });
  reel = await openReel();
  const likedCount = Number((await reel.getByRole('button', { name: 'Like Reel' }).locator('span').textContent()).trim());
  if (likedCount !== beforeLike + 1) throw new Error('Like did not persist after reloading the feed.');
  await reel.getByRole('button', { name: 'Like Reel' }).click();
  await page.waitForFunction(({ id, expected }) => {
    const button = document.querySelector(`article[data-reel-id="${id}"] button[aria-label="Like Reel"]`);
    return Number(button?.querySelector('span')?.textContent) === expected;
  }, { id: REEL_ID, expected: beforeLike }, { timeout: 15000 });
  await page.waitForFunction(id => {
    const button = document.querySelector(`article[data-reel-id="${id}"] button[aria-label="Like Reel"]`);
    return button && !button.disabled;
  }, REEL_ID, { timeout: 15000 });
  console.log('PASS: like persists after reload and can be removed.');

  const commentText = 'Unitary Reel test comment ' + new Date().toISOString();
  await reel.getByRole('button', { name: 'Comments' }).click();
  await page.getByPlaceholder('Add a comment…').fill(commentText);
  await page.getByRole('button', { name: 'Send comment' }).click();
  await page.getByText(commentText, { exact: true }).waitFor({ timeout: 20000 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Welcome to Unitary' }).waitFor({ timeout: 30000 });
  reel = await openReel();
  await reel.getByRole('button', { name: 'Comments' }).click();
  await page.getByText(commentText, { exact: true }).waitFor({ timeout: 15000 });
  console.log('PASS: comment publishes and remains visible after reload.');
  await page.getByRole('button', { name: 'Close comments' }).click();

  await reel.getByRole('button', { name: 'Save Reel' }).click();
  await page.getByRole('button', { name: 'For you', exact: true }).click();
  await page.getByRole('button', { name: 'Saved', exact: true }).click();
  await page.locator(`article[data-reel-id="${REEL_ID}"]`).waitFor({ state: 'visible', timeout: 15000 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Welcome to Unitary' }).waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: 'Clips', exact: true }).click();
  await page.getByRole('button', { name: 'For you', exact: true }).click();
  await page.getByRole('button', { name: 'Saved', exact: true }).click();
  reel = page.locator(`article[data-reel-id="${REEL_ID}"]`);
  await reel.waitFor({ state: 'visible', timeout: 15000 });
  console.log('PASS: saved Reel remains in Saved after reload.');

  await page.getByRole('button', { name: 'For you', exact: true }).click();
  reel = page.locator(`article[data-reel-id="${REEL_ID}"]`);
  await reel.getByRole('button', { name: 'Share Reel' }).click();
  const expectedShareUrl = 'https://unitary.runs-at.dev/?reel=' + encodeURIComponent(REEL_ID);
  await page.waitForFunction(() => document.body.innerText.includes('Reel link copied.'), null, { timeout: 10000 });
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  if (copied !== expectedShareUrl) throw new Error('Share copied an unexpected link: ' + copied);
  console.log('PASS: sharing copies the direct link to the selected Reel.');

  await page.getByRole('button', { name: 'Saved', exact: true }).click();
  reel = page.locator(`article[data-reel-id="${REEL_ID}"]`);
  await reel.getByRole('button', { name: 'Save Reel' }).click();
  console.log('PASS: test account saved-state cleanup completed.');

  if (consoleErrors.length || pageErrors.length) throw new Error('Browser errors: ' + [...consoleErrors, ...pageErrors].slice(0, 8).join(' | '));
  console.log('PASS: no uncaught browser or console errors.');
} finally {
  await context.close();
  await browser.close();
}
