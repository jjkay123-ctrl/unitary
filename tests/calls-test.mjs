// End-to-end 1:1 voice and video call test using the two dedicated Unitary test accounts.
import { chromium } from 'playwright';

const BASE_URL = 'https://unitary.runs-at.dev/';
const A = { email: process.env.UNITARY_AUTOTEST_A_EMAIL, password: process.env.UNITARY_AUTOTEST_A_PASSWORD };
const B = { email: process.env.UNITARY_AUTOTEST_B_EMAIL, password: process.env.UNITARY_AUTOTEST_B_PASSWORD };
const USER_A = '@unitary_7351a1d5';
const USER_B = '@unitary_e487c6e0';
for (const [name, account] of [['A', A], ['B', B]]) {
  if (!account.email || !account.password) throw new Error(`Missing automated test credentials for account ${name}`);
}
const browser = await chromium.launch({
  headless: true,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
});
const contextA = await browser.newContext({ permissions: ['microphone', 'camera'] });
const contextB = await browser.newContext({ permissions: ['microphone', 'camera', 'notifications'] });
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
async function openChat(page, username) {
  await page.getByRole('button', { name: new RegExp(username.replace('@', '\\@')) }).click();
  await page.getByPlaceholder('Write a message…').waitFor({ state: 'visible' });
}
async function verifyCall(type, label) {
  await pageA.getByRole('button', { name: type === 'voice' ? 'Start voice call' : 'Start video call' }).click();
  await pageB.getByRole('dialog', { name: 'Incoming call' }).waitFor({ timeout: 20000 });
  await pageB.getByRole('button', { name: 'Accept call' }).click();
  await pageA.getByText('Connected', { exact: true }).waitFor({ timeout: 30000 });
  await pageB.getByText('Connected', { exact: true }).waitFor({ timeout: 30000 });
  console.log(`PASS: ${label} call connected on both accounts.`);
  await pageB.getByRole('button', { name: 'End call' }).click();
  // The caller's outgoing full-screen overlay is labelled "Calling", not "Voice call" / "Video call".
  // Wait for the real overlay to disappear before attempting to interact with the chat again.
  await pageA.getByRole('dialog', { name: 'Calling' }).waitFor({ state: 'detached', timeout: 20000 });
  await pageB.getByRole('dialog', { name: label + ' call' }).waitFor({ state: 'detached', timeout: 20000 });
  console.log(`PASS: ${label} call ended for both accounts.`);
  for (const page of [pageA, pageB]) {
    const feedback = page.getByRole('dialog', { name: 'Rate your call' });
    if (await feedback.isVisible().catch(() => false)) {
      await feedback.getByRole('button', { name: '5 stars' }).click();
      await feedback.getByRole('button', { name: 'Send rating' }).click();
      await feedback.waitFor({ state: 'detached', timeout: 15000 });
      console.log('PASS: Call rating and feedback submission completed.');
    }
  }
}
try {
  await Promise.all([signIn(pageA, A), signIn(pageB, B)]);
  await Promise.all([openChat(pageA, USER_B), openChat(pageB, USER_A)]);
  // Enable push on the callee device and verify the browser subscription is saved.
  await pageB.context().grantPermissions(['microphone', 'camera', 'notifications'], { origin: BASE_URL });
  await pageB.getByRole('button', { name: 'Enable call notifications' }).click();
  try {
    await pageB.getByRole('status').filter({ hasText: 'Call notifications enabled on this device.' }).waitFor({ timeout: 30000 });
  } catch {
    const alerts = await pageB.getByRole('alert').allTextContents().catch(() => []);
    const diagnostics = await pageB.evaluate(async () => {
      let worker = 'unavailable';
      let subscribed = false;
      try {
        const registration = await navigator.serviceWorker.ready;
        worker = registration.active?.state || 'no-active-worker';
        subscribed = Boolean(await registration.pushManager.getSubscription());
      } catch (error) { worker = error?.message || String(error); }
      return { secureContext: isSecureContext, notificationPermission: Notification.permission, serviceWorkerController: Boolean(navigator.serviceWorker?.controller), worker, pushManager: 'PushManager' in window, subscribed };
    }).catch(error => ({ diagnosticsError: error?.message || String(error) }));
    throw new Error('Call notification setup failed. App error: ' + (alerts.join(' | ') || 'No visible app error') + '. Browser diagnostics: ' + JSON.stringify(diagnostics));
  }
  const pushSubscription = await pageB.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    return Boolean(await registration.pushManager.getSubscription());
  });
  if (!pushSubscription) throw new Error('Push notification subscription was not created on the callee device.');
  console.log('PASS: VAPID public key accepted and callee push subscription saved.');
  await verifyCall('voice', 'Voice');
  await verifyCall('video', 'Video');
  if (errors.length) throw new Error('Browser errors: ' + errors.slice(0, 10).join(' | '));
  console.log('PASS: Voice and video calling completed with no browser errors.');
} finally {
  await contextA.close();
  await contextB.close();
  await browser.close();
}
