const { chromium } = require("playwright");

const BASE_URL = process.env.UNITARY_BASE_URL || "https://unitary.runs-at.dev/";
const A = {
  email: process.env.TEST_ACCOUNT_A_EMAIL,
  password: process.env.TEST_ACCOUNT_A_PASSWORD,
  username: process.env.TEST_ACCOUNT_A_USERNAME,
};
const B = {
  email: process.env.TEST_ACCOUNT_B_EMAIL,
  password: process.env.TEST_ACCOUNT_B_PASSWORD,
  username: process.env.TEST_ACCOUNT_B_USERNAME,
};

for (const [label, account] of [["A", A], ["B", B]]) {
  for (const field of ["email", "password", "username"]) {
    if (!account[field]) throw new Error(`Missing TEST_ACCOUNT_${label}_${field.toUpperCase()} GitHub secret.`);
  }
}

const unique = `Unitary two-account check ${new Date().toISOString()} `;
const messageAtoB = unique + "A-to-B";
const messageBtoA = unique + "B-to-A";

async function signIn(page, account) {
  await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
  await page.locator("#termsConsent").check({ force: true }).catch(() => {});
  await page.locator("#openLogin").click().catch(() => {});
  await page.locator("#authSection").waitFor({ state: "visible", timeout: 20000 });
  await page.locator("#loginTab").click().catch(() => {});
  await page.locator("#email").fill(account.email);
  await page.locator("#password").fill(account.password);
  await page.locator("#submitBtn").click();
  await page.locator("#appSection").waitFor({ state: "visible", timeout: 30000 });
  await page.locator('[data-section="messages"]').click();
  await page.locator("#messageInboxPanel").waitFor({ state: "visible", timeout: 15000 });
}

async function openChat(page, username) {
  await page.locator("#newMessageBtn").click();
  await page.locator("#recipientUsername").fill("@" + username.replace(/^@/, ""));
  await page.locator("#loadMessagesBtn").click();
  await page.locator("#messageConversationPanel").waitFor({ state: "visible", timeout: 10000 });
  await page.locator("#chatHeaderHandle").filter({ hasText: username.replace(/^@/, "") }).waitFor({ state: "visible", timeout: 15000 });
}

async function sendMessage(page, text) {
  await page.locator("#messageInput").fill(text);
  await page.locator("#messageForm button[type='submit'], #messageForm button.dm-send-button").click();
  await page.locator("#messagesContainer").getByText(text, { exact: true }).waitFor({ state: "visible", timeout: 20000 });
}

async function logout(page) {
  await page.locator("#logoutBtn").click();
  await page.locator("#publicHome").waitFor({ state: "visible", timeout: 15000 });
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", () => {}); // Do not print page data or credentials to CI logs.

  try {
    await signIn(page, A);
    await openChat(page, B.username);
    await sendMessage(page, messageAtoB);
    await logout(page);

    await signIn(page, B);
    await openChat(page, A.username);
    await page.locator("#messagesContainer").getByText(messageAtoB, { exact: true }).waitFor({ state: "visible", timeout: 20000 });
    await sendMessage(page, messageBtoA);
    await logout(page);

    await signIn(page, A);
    await openChat(page, B.username);
    await page.locator("#messagesContainer").getByText(messageBtoA, { exact: true }).waitFor({ state: "visible", timeout: 20000 });

    console.log("PASS: Account A sent a message received by B; Account B replied and A received the reply.");
  } catch (error) {
    console.error("FAIL: Two-account messaging test did not complete. Check account secrets, usernames, and the application status. No credentials were printed.");
    process.exitCode = 1;
  } finally {
    await context.close();
    await browser.close();
  }
})();
