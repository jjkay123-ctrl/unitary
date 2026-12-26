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
  // A previous interrupted test can leave a ringing/active call in the shared test accounts.
  // End or decline it before opening the DM contact list.
  const outgoing = page.getByRole('dialog', { name: 'Calling' });
  if (await outgoing.isVisible().catch(() => false)) {
    await outgoing.getByRole('button', { name: 'Cancel call' }).click();
    await outgoing.waitFor({ state: 'detached', timeout: 15000 });
  }
  const incoming = page.getByRole('dialog', { name: 'Incoming call' });
  if (await incoming.isVisible().catch(() => false)) {
    await incoming.getByRole('button', { name: 'Decline call' }).click();
    await incoming.waitFor({ state: 'detached', timeout: 15000 });
  }
  for (const label of ['Voice call', 'Video call']) {
    const active = page.getByRole('dialog', { name: label });
    if (await active.isVisible().catch(() => false)) {
      await active.getByRole('button', { name: 'End call' }).click();
      await active.waitFor({ state: 'detached', timeout: 15000 });
    }
  }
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
