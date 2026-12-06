const fs = require("node:fs");
const files = ["index.html", "app.js", "appwrite-config.js", "group-calls.js"];
for (const file of files) {
  if (!fs.existsSync(file)) throw new Error(`Missing required file: ${file}`);
}
const html = fs.readFileSync("index.html", "utf8");
const app = fs.readFileSync("app.js", "utf8");
const config = fs.readFileSync("appwrite-config.js", "utf8");
if (!html.includes("appwrite-config.js") || !html.includes("app.js")) {
  throw new Error("Appwrite client scripts are not both loaded.");
}
for (const token of ["6b15246600225c07055d", "unitary_main", "unitary_media"]) {
  if (!config.includes(token)) throw new Error(`Missing Appwrite setting: ${token}`);
}
const browserCode = app + "\n" + config + "\n" + html;
const forbidden = [/firebase\.(auth|firestore)/i, /firebase-functions/i, /firebaseapp\.com/i, /supabase\.co/i, /service_role/i];
for (const pattern of forbidden) {
  if (pattern.test(browserCode)) throw new Error(`Legacy or privileged backend reference found: ${pattern}`);
}
if (!html.includes("appwrite-config.js?v=20261206-google-unique-names-password-5")) {
  throw new Error("Appwrite config cache version is stale.");
}
for (const token of ["hashRowId", "data.isPrivate!==true", "createEmailVerification", "emailVerified:!!u.emailVerification", "createOAuth2Session"]) {
  if (!config.includes(token)) throw new Error(`Missing Appwrite safety/auth fix: ${token}`);
}
if (!app.includes("updateEmailVerification") || !app.includes("updateRecovery") || !app.includes("Please verify your email")) {
  throw new Error("Email verification or recovery callback handling is missing.");
}
if (!app.includes("await auth().signOut();")) throw new Error("New accounts must sign out until email verification is completed.");
if (!app.includes("claimDisplayName") || !app.includes("at least 12 characters") || !app.includes("Continue with Google")) throw new Error("Unique display name, strong password, or Google sign-in UI missing.");\nconsole.log("Static Appwrite auth and security checks passed.");
