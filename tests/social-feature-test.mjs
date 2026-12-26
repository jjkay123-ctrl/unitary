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
for (const page of [pageA, pageB]) {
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
const svg = (label, color) => `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600" viewBox="0 0 900 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${color}"/><stop offset="1" stop-color="#090511"/></linearGradient></defs><rect width="900" height="600" fill="url(#g)"/><circle cx="700" cy="170" r="110" fill="#fff" opacity=".12"/><path d="M0 480 Q220 300 430 470 T900 410 V600 H0Z" fill="#fff" opacity=".10"/><text x="55" y="510" fill="white" font-size="48" font-family="Arial" font-weight="bold">${label}</text><text x="58" y="550" fill="white" opacity=".8" font-size="20" font-family="Arial">UNITARY AUTOMATED TEST</text></svg>`;
try {
  await Promise.all([signIn(pageA, A), signIn(pageB, B)]);
  check('Both dedicated test accounts sign in', true);

  const caption = 'UNITARY AUTOMATED TEST ' + new Date().toISOString();
  await pageA.getByRole('button', { name: 'Create', exact: true }).click();
  await pageA.getByPlaceholder('What would you like to share?').fill(caption);
  await pageA.locator('input[type="file"]').nth(1).setInputFiles([
    { name: 'unitary-test-image-one.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg('CONNECT', '#6d28d9')) },
    { name: 'unitary-test-image-two.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg('SHARE', '#db2777')) }
  ]);
  await pageA.getByRole('button', { name: 'Share post' }).click();
  await pageA.getByText('Your post has been published.').waitFor({ timeout: 30000 });
  const cardA = pageA.locator('article').filter({ hasText: caption }).first();
  await cardA.waitFor({ timeout: 30000 });
  const imageDetails = await cardA.locator('img[alt="Post media"]').evaluateAll(nodes => nodes.map(n => ({complete:n.complete,width:n.naturalWidth,srcAttribute:n.getAttribute('src'),currentSrc:n.currentSrc.slice(0,120)})));
  check('Account A publishes a two-image post', imageDetails.length === 2 && imageDetails.every(x => !!x.srcAttribute && x.width > 0), JSON.stringify(imageDetails));

  const cardB = pageB.locator('article').filter({ hasText: caption }).first();
  await cardB.waitFor({ timeout: 30000 });
  check('Account B sees the published post', true);
  await cardB.getByRole('button', { name: 'Like post', exact: true }).click();
  await cardB.getByRole('button', { name: 'Unlike post', exact: true }).waitFor({ timeout: 15000 });
  await cardB.getByRole('button', { name: 'Dislike post', exact: true }).click();
  await cardB.getByRole('button', { name: 'Remove dislike', exact: true }).waitFor({ timeout: 15000 });
  await cardB.getByRole('button', { name: 'Comments', exact: true }).click();
  await cardB.getByPlaceholder('Write a comment…').fill('Automated test comment — ' + new Date().toISOString());
  await cardB.getByRole('button', { name: 'Send comment' }).click();
  await cardB.getByText(/Automated test comment/).waitFor({ timeout: 15000 });
  await cardB.getByRole('button', { name: 'Save post', exact: true }).click();
  await cardB.getByRole('button', { name: 'Unsave post', exact: true }).waitFor({ timeout: 15000 });
  check('Account B likes, dislikes, comments and saves', true);

  await pageA.waitForTimeout(2500);
  const dislikeCount = cardA.locator('button[aria-label="Dislike post"] span');
  check('Realtime dislike count appears in Account A feed', (await dislikeCount.textContent())?.trim() === '1', await dislikeCount.textContent());
  check('Realtime comment appears in Account A feed', await cardA.getByText(/Automated test comment/).count() >= 1);
  check('No uncaught browser or console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
  console.log('TEST_RESULTS=' + JSON.stringify(results));
  if (results.some(item => item.status === 'FAIL')) throw new Error('One or more social feature checks failed.');
} finally {
  await contextA.close();
  await contextB.close();
  await browser.close();
}
