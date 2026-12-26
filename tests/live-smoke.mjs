import { chromium } from 'playwright';

const baseUrl = process.env.UNITARY_BASE_URL || 'https://unitary.runs-at.dev/';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const pageErrors = [];
const consoleErrors = [];

page.on('pageerror', error => pageErrors.push(error.message));
page.on('console', message => {
  if (message.type() === 'error') consoleErrors.push(message.text());
});

try {
  const response = await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
  if (!response || !response.ok()) {
    throw new Error(`Live site returned HTTP ${response?.status() ?? 'no response'}`);
  }

  await page.getByRole('heading', { name: /welcome back/i }).waitFor({ state: 'visible', timeout: 30000 });
  await page.locator('input[type="email"]').waitFor({ state: 'visible' });
  await page.locator('input[type="password"]').waitFor({ state: 'visible' });
  await page.getByRole('button', { name: /sign in/i }).waitFor({ state: 'visible' });

  const backgroundResponse = await page.request.get('https://raw.githubusercontent.com/jjkay123-ctrl/unitary/main/unitary-cosmic-background.png');
  if (!backgroundResponse.ok()) {
    throw new Error(`Cosmic background asset returned HTTP ${backgroundResponse.status()}`);
  }

  if (pageErrors.length) throw new Error(`Browser page errors: ${pageErrors.join(' | ')}`);
  if (consoleErrors.length) throw new Error(`Browser console errors: ${consoleErrors.join(' | ')}`);

  console.log('PASS: live Unitary site responds successfully');
  console.log('PASS: sign-in screen and email/password controls render');
  console.log('PASS: cosmic background asset is available');
  console.log('PASS: no uncaught browser or console errors');
  console.log('NOTE: authenticated social features are not tested by this public smoke test.');
} finally {
  await browser.close();
}
