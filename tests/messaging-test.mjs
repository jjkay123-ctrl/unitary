// Verifies two-way direct messaging and live delivery between the dedicated test accounts.
import { chromium } from 'playwright';

const BASE_URL = 'https://unitary.runs-at.dev/';
const A = { email: process.env.UNITARY_AUTOTEST_A_EMAIL, password: process.env.UNITARY_AUTOTEST_A_PASSWORD };
const B = { email: process.env.UNITARY_AUTOTEST_B_EMAIL, password: process.env.UNITARY_AUTOTEST_B_PASSWORD };
const USER_A = '@unitary_7351a1d5';
const USER_B = '@unitary_e487c6e0';
for (const [name, account] of [['A', A], ['B', B]]) {
  if (!account.email || !account.password) throw new Error(`Missing automated test credentials for account ${name}`);
}
const browser = await chromium.launch({ headless: true });
const contextA = await browser.newContext();
const contextB = await browser.newContext();
const pageA = await contextA.newPage();
const pageB = await contextB.newPage();
const errors = [];
for (const page of [pageA, pageB]) {
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
}
async function signIn(page, account) {
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Email address').fill(account.email);
  await page.getByLabel('Password').fill(account.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Welcome to Unitary' }).waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: 'Messages' }).click();
}
async function clearCallOverlays(page) {
  // Call state is polled by the app. A stale ringing row can therefore reopen
  // the full-screen dialog shortly after it is dismissed. Keep clearing until
  // the UI has remained free of call dialogs across several polling intervals.
  const dialogs = [
    { name: 'Calling', button: 'Cancel call' },
    { name: 'Incoming call', button: 'Decline call' },
    { name: 'Voice call', button: 'End call' },
    { name: 'Video call', button: 'End call' },
    // An old accepted call can finish and open the feedback dialog while the
    // messaging test is starting. Skip feedback in the test only; keep the
    // product's call-rating feature unchanged.
    { name: 'Rate your call', button: 'Skip' },
  ];
  let clearSince = 0;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    let found = false;
    for (const item of dialogs) {
      const dialog = page.getByRole('dialog', { name: item.name });
      if (await dialog.isVisible().catch(() => false)) {
        found = true;
        clearSince = 0;
        const button = dialog.getByRole('button', { name: item.button });
        if (await button.isVisible().catch(() => false)) {
          await button.click({ timeout: 5000 }).catch(() => {});
        }
        await dialog.waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
      }
    }
    const anyCallDialog = page.getByRole('dialog', { name: /^(Calling|Incoming call|Voice call|Video call|Rate your call)$/ });
    if (!found && !(await anyCallDialog.isVisible().catch(() => false))) {
      if (!clearSince) clearSince = Date.now();
      if (Date.now() - clearSince >= 6000) return;
    } else {
      clearSince = 0;
    }
    await page.waitForTimeout(1000);
  }
  const remaining = await page.getByRole('dialog', { name: /^(Calling|Incoming call|Voice call|Video call|Rate your call)$/ }).count();
  if (remaining) throw new Error('A stale call overlay remained open and blocked the messaging test.');
}

try {
  await Promise.all([signIn(pageA, A), signIn(pageB, B)]);
  await Promise.all([clearCallOverlays(pageA), clearCallOverlays(pageB)]);
  await pageA.getByRole('button', { name: new RegExp(USER_B.replace('@','\\@')) }).click();
  await pageB.getByRole('button', { name: new RegExp(USER_A.replace('@','\\@')) }).click();
  await pageA.getByPlaceholder('Write a message…').waitFor({ state: 'visible' });
  await pageB.getByPlaceholder('Write a message…').waitFor({ state: 'visible' });

  const first = 'UNITARY DM A TO B ' + new Date().toISOString();
  await pageA.getByPlaceholder('Write a message…').fill(first);
  await pageA.getByRole('button', { name: 'Send message' }).click();
  await pageA.locator('p.whitespace-pre-wrap').filter({ hasText: first }).first().waitFor({ timeout: 15000 });
  await pageB.locator('p.whitespace-pre-wrap').filter({ hasText: first }).first().waitFor({ timeout: 20000 });
  console.log('PASS: Account A sends a message and Account B receives it live.');

  const reply = 'UNITARY DM B TO A ' + new Date().toISOString();
  await pageB.getByPlaceholder('Write a message…').fill(reply);
  await pageB.getByRole('button', { name: 'Send message' }).click();
  await pageB.locator('p.whitespace-pre-wrap').filter({ hasText: reply }).first().waitFor({ timeout: 15000 });
  await pageA.locator('p.whitespace-pre-wrap').filter({ hasText: reply }).first().waitFor({ timeout: 20000 });
  console.log('PASS: Account B replies and Account A receives it live.');

  const sentState = await pageA.locator('p.whitespace-pre-wrap').filter({ hasText: first }).first().count();
  const receivedState = await pageB.locator('p.whitespace-pre-wrap').filter({ hasText: reply }).first().count();
  if (!sentState || !receivedState) throw new Error('Messages were not retained in both conversation views.');
  if (errors.length) throw new Error('Browser errors: ' + errors.slice(0, 8).join(' | '));
  console.log('PASS: Both accounts retain the conversation and no browser errors were recorded.');
} finally {
  await contextA.close();
  await contextB.close();
  await browser.close();
}
