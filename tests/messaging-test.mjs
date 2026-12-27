// Verifies two-way direct messaging, live delivery, and persistence after a reload.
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
async function openConversationAfterReload(page, contact, expectedMessages) {
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Welcome to Unitary' }).waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: 'Messages' }).click();
  await page.getByRole('button', { name: `Message ${contact}`, exact: true }).click();
  await page.getByPlaceholder('Write a message…').waitFor({ state: 'visible', timeout: 15000 });
  for (const message of expectedMessages) {
    await page.locator('p.whitespace-pre-wrap').filter({ hasText: message }).first().waitFor({ timeout: 20000 });
  }
}
async function clearCallOverlays(page) {
  const dialogs = [
    { name: 'Calling', button: 'Cancel call' },
    { name: 'Incoming call', button: 'Decline call' },
    { name: 'Voice call', button: 'End call' },
    { name: 'Video call', button: 'End call' },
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
        if (await button.isVisible().catch(() => false)) await button.click({ timeout: 5000 }).catch(() => {});
        await dialog.waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
      }
    }
    const anyDialog = page.getByRole('dialog', { name: /^(Calling|Incoming call|Voice call|Video call|Rate your call)$/ });
    if (!found && !(await anyDialog.isVisible().catch(() => false))) {
      if (!clearSince) clearSince = Date.now();
      if (Date.now() - clearSince >= 6000) return;
    } else clearSince = 0;
    await page.waitForTimeout(1000);
  }
  if (await page.getByRole('dialog', { name: /^(Calling|Incoming call|Voice call|Video call|Rate your call)$/ }).count()) {
    throw new Error('A stale call overlay remained open and blocked the messaging test.');
  }
}

try {
  await Promise.all([signIn(pageA, A), signIn(pageB, B)]);
  await Promise.all([clearCallOverlays(pageA), clearCallOverlays(pageB)]);
  await pageA.getByRole('button', { name: `Message ${USER_B}`, exact: true }).click();
  await pageB.getByRole('button', { name: `Message ${USER_A}`, exact: true }).click();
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

  // Verify durable persistence from a fresh page load on both accounts rather
  // than doing an immediate count against a possibly refreshing React tree.
  await Promise.all([
    openConversationAfterReload(pageA, USER_B, [first, reply]),
    openConversationAfterReload(pageB, USER_A, [first, reply]),
  ]);
  console.log('PASS: Both accounts reload the conversation and retain both messages.');

  if (errors.length) throw new Error('Browser errors: ' + errors.slice(0, 8).join(' | '));
  console.log('PASS: Direct messaging persistence verified with no browser errors.');
} finally {
  await contextA.close();
  await contextB.close();
  await browser.close();
}
