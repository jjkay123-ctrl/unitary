const fs = require("node:fs");
const files = ["index.html", "app.js", "appwrite-config.js"];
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
if (!html.includes("appwrite-config.js?v=20261206-appwrite-hardening-3")) {
  throw new Error("Appwrite config cache version is stale.");
}
for (const token of ["hashRowId", "data.isPrivate!==true", "createEmailVerification"]) {
  if (!config.includes(token)) throw new Error(`Missing Appwrite safety/auth fix: ${token}`);
}
if (!app.includes("updateEmailVerification") || !app.includes("updateRecovery")) {
  throw new Error("Email verification or recovery callback handling is missing.");
}
console.log("Static Appwrite configuration checks passed.");
