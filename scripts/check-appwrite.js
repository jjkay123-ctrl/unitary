const fs = require("node:fs");
const files = ["index.html", "app.js", "appwrite-config.js"];
for (const file of files) {
  if (!fs.existsSync(file)) throw new Error(`Missing required file: ${file}`);
}
const html = fs.readFileSync("index.html", "utf8");
if (!html.includes("appwrite-config.js") || !html.includes("app.js")) {
  throw new Error("Appwrite client scripts are not both loaded.");
}
const config = fs.readFileSync("appwrite-config.js", "utf8");
for (const token of ["6b15246600225c07055d", "unitary_main", "unitary_media"]) {
  if (!config.includes(token)) throw new Error(`Missing Appwrite setting: ${token}`);
}
console.log("Static Appwrite configuration checks passed.");
