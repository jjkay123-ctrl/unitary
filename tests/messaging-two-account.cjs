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
let phase = "starting browser";

async function signIn(page, account, label) {
  phase = `Account ${label}: open site and accept terms`;
  await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
  await page.locator("#openLogin").waitFor({ state: "visible" });
  // Wait until app.js has attached the consent/login handlers before interacting.
  await page.waitForFunction(() => typeof document.querySelector("#openLogin")?.onclick === "function");
  await page.locator("#termsConsent").check();
  await page.waitForFunction(() => document.querySelector("#openLogin")?.disabled === false);
  await page.locator("#openLogin").click();
  phase = `Account ${label}: wait for login form`;
  await page.locator("#authSection").waitFor({ state: "visible", timeout: 20000 });
  await page.locator("#loginTab").click();
  await page.locator("#email").fill(account.email);
  await page.locator("#password").fill(account.password);
  phase = `Account ${label}: submit login and wait for app`;
  await page.locator("#submitBtn").click();
  try {
    await page.locator("#appSection").waitFor({ state: "visible", timeout: 30000 });
  } catch (error) {
    const diagnostics = await page.evaluate(() => ({
      url: location.origin + location.pathname,
      authStatus: document.querySelector("#authStatus")?.textContent?.trim() || "",
      dashboardStatus: document.querySelector("#dashboardStatus")?.textContent?.trim() || "",
      authSectionClass: document.querySelector("#authSection")?.className || "",
      appSectionClass: document.querySelector("#appSection")?.className || "",
      submitButtonText: document.querySelector("#submitBtn")?.textContent?.trim() || ""
    }));
    console.error("Safe login diagnostics:", JSON.stringify(diagnostics));
    throw new Error("Login did not reach the app screen. Visible status: " +
      (diagnostics.authStatus || diagnostics.dashboardStatus || "none") +
      ". Original error: " + error.message);
  }
  phase = `Account ${label}: open messages`;
  await page.locator('.sidebar .nav-item[data-section="messages"]').click();
  await page.locator("#messageInboxPanel").waitFor({ state: "visible", timeout: 15000 });
}

async function openChat(page, username) {
  phase = `Open chat with @${username}`;
  await page.locator("#newMessageBtn").click();
  await page.locator("#messageConversationPanel").waitFor({ state: "visible", timeout: 10000 });
  await page.locator("#recipientUsername").fill("@" + username.replace(/^@/, ""));
  await page.locator("#loadMessagesBtn").click();
  await page.waitForFunction((expected) => {
    const handle = document.querySelector("#chatHeaderHandle");
    const messages = document.querySelector("#messagesContainer");
    return handle?.textContent?.trim().toLowerCase() === "@" + expected.toLowerCase()
      && messages?.textContent?.trim() !== "Choose a conversation to view messages.";
  }, username.replace(/^@/, ""), { timeout: 20000 });
}

async function sendMessage(page, text) {
  phase = "Send message";
  const composer = page.locator("#messageForm");
  await composer.waitFor({ state: "attached" });
  await page.waitForFunction(() => {
    const input = document.querySelector("#messageInput");
    const panel = document.querySelector("#messageConversationPanel");
    return !!input && !!panel && !panel.classList.contains("hidden")
      && getComputedStyle(input).display !== "none"
      && getComputedStyle(input).visibility !== "hidden"
      && input.getClientRects().length > 0;
  }, { timeout: 10000 }).catch(async () => {
    const state = await page.locator("#messageInput").evaluate((input) => {
      const describe = (el) => {
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return {
          tag: el.tagName, id: el.id, className: typeof el.className === "string" ? el.className : "",
          display: style.display, visibility: style.visibility, opacity: style.opacity,
          position: style.position, width: style.width, height: style.height,
          offsetWidth: el.offsetWidth, offsetHeight: el.offsetHeight,
          rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
          rectCount: el.getClientRects().length, hidden: el.hidden,
          ariaHidden: el.getAttribute("aria-hidden")
        };
      };
      const ancestors = [];
      for (let el = input; el; el = el.parentElement) ancestors.push(describe(el));
      return {
        panelClass: document.querySelector("#messageConversationPanel")?.className,
        inputOuterHTML: input.outerHTML,
        inputConnected: input.isConnected,
        ancestors
      };
    });
    console.error("Composer visibility diagnostic:", JSON.stringify(state));
    throw new Error("Message composer did not become visible.");
  });
  await page.locator("#messageInput").fill(text);
  await page.locator("#messageForm button[type='submit']").click();
  await page.locator("#messagesContainer").getByText(text, { exact: true }).waitFor({ state: "visible", timeout: 20000 });
}

async function logout(page) {
  phase = "Log out";
  await page.locator("#logoutBtn").click();
  await page.locator("#publicHome").waitFor({ state: "visible", timeout: 15000 });
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const browserErrors = [];
  const redact = value => String(value || "")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}/gi, "[email]")
    .replace(/https?:\\/\\/[^\\s"'<>]+/g, url => url.split("?")[0]);
  page.on("pageerror", error => {
    browserErrors.push(redact(error?.message || error));
  });
  page.on("console", message => {
    if (message.type() === "error") browserErrors.push(redact(message.text()));
  });

  try {
    await signIn(page, A, "A");
    await openChat(page, B.username);
    await sendMessage(page, messageAtoB);
    await logout(page);

    await signIn(page, B, "B");
    await openChat(page, A.username);
    phase = "Verify Account B received Account A's message";
    await page.locator("#messagesContainer").getByText(messageAtoB, { exact: true }).waitFor({ state: "visible", timeout: 20000 });
    await sendMessage(page, messageBtoA);
    await logout(page);

    await signIn(page, A, "A");
    await openChat(page, B.username);
    phase = "Verify Account A received Account B's reply";
    await page.locator("#messagesContainer").getByText(messageBtoA, { exact: true }).waitFor({ state: "visible", timeout: 20000 });

    console.log("PASS: Account A sent a message received by B; Account B replied and A received the reply.");
  } catch (error) {
    console.error(`FAIL during "${phase}": ${error?.name || "Error"}: ${error?.message || "Unknown error"}`);
    console.error("Browser errors (redacted):", JSON.stringify(browserErrors.slice(-12)));
    console.error("Credentials were not printed. Check the named step and the corresponding app status.");
    process.exitCode = 1;
  } finally {
    await context.close();
    await browser.close();
  }
})();
