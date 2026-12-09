const fs = require("node:fs");
const files = ["index.html", "app.js", "appwrite-config.js", "group-calls.js"];
for (const file of files) {
  if (!fs.existsSync(file)) throw new Error(`Missing required file: ${file}`);
}
const html = fs.readFileSync("index.html", "utf8");
const app = fs.readFileSync("app.js", "utf8");
const config = fs.readFileSync("appwrite-config.js", "utf8");
const calls = fs.readFileSync("group-calls.js", "utf8");
if (!html.includes("appwrite-config.js") || !html.includes("app.js")) {
  throw new Error("Appwrite client scripts are not both loaded.");
}
for (const token of ["6b15246600225c07055d", "unitary_main", "unitary_media"]) {
  if (!config.includes(token)) throw new Error(`Missing Appwrite setting: ${token}`);
}
const browserCode = app + "\n" + config + "\n" + html + "\n" + calls;
const forbidden = [/firebase\\.(auth|firestore)/i, /firebase-functions/i, /firebaseapp\\.com/i, /service_role/i, /sb_secret_/i];
for (const pattern of forbidden) {
  if (pattern.test(browserCode)) throw new Error(`Legacy or privileged backend reference found: ${pattern}`);
}
if (!/app\.js\?v=2026120[789]-[A-Za-z0-9-]+/.test(html)) throw new Error("App JavaScript cache version is stale.");
if (!app.includes("setupAutomaticUpdates") || !app.includes("registration.waiting") || !app.includes("controllerchange") || !app.includes('"./sw.js"')) throw new Error("Automatic app update detection is missing.");
if (!app.includes("privateChatUnsub") || !app.includes("paintPrivateMessages") || !app.includes("onSnapshot(snapshot=>")) throw new Error("Private messaging live updates or subscription lifecycle cleanup is missing.");
if (!app.includes("resolveMessageRecipient") || !app.includes('collection("usernames").doc(username)') || !app.includes('val("recipientUsername")') || !html.includes('id="recipientUsername"') || !html.includes("Recipient's unique username")) throw new Error("Private messaging must resolve recipients by unique username.");
if (!/appwrite-config\.js\?v=20261209-[A-Za-z0-9-]+/.test(html)) {
  throw new Error("Appwrite config cache version is stale.");
}
if (!html.includes('id="postMedia"') || !html.includes('id="statusMedia"') || !html.includes('accept="image/*,video/*,audio/*"') || !app.includes("audio/") || !app.includes("post-audio") || !app.includes("status-audio") || !app.includes("detectMediaType") || !app.includes("Choose an image, video or audio file.") || !html.includes('id="postMedia" type="file" accept="image/*,video/*,audio/*" multiple') || !html.includes('id="statusMedia" type="file" accept="image/*,video/*,audio/*" multiple')) throw new Error("Audio and multi-media posts and stories are not fully wired.");
for (const token of ["hashRowId", "profile?.isPrivate===true", "createEmailVerification", "emailVerified:!!u.emailVerification", "createOAuth2Session"]) {
  if (!config.includes(token)) throw new Error(`Missing Appwrite safety/auth fix: ${token}`);
}
if (!html.includes('id="communitySearchInput"') || !html.includes('id="communityNotifications"') || !app.includes("notifyCommunityMembers") || !app.includes("await refreshFn()") || !app.includes("scrollIntoView({behavior:\"smooth\",block:\"nearest\"})")) throw new Error("Community search, notifications, page-local reactions, or instant comments are missing.");
if (!app.includes("updateEmailVerification") || !app.includes("updateRecovery") || !app.includes('$("recoveryForm").onsubmit=submitRecovery') || !html.includes('id="recoveryForm"') || !app.includes("Please verify your email")) {
  throw new Error("Email verification or recovery callback handling is missing.");
}
if (!app.includes("await auth().signOut();")) throw new Error("New accounts must sign out until email verification is completed.");
if (!app.includes('$("googleAuthBtn").disabled=true') || !app.includes('Google sign-in coming soon')) throw new Error("Google sign-in must remain disabled until its provider is configured.");
if (!app.includes("claimDisplayName") || !app.includes("await claimDisplayName(r.user.uid,n)") || !app.includes("strongPassword(password)") || !app.includes("password!==confirm") || !app.includes("Continue with Google")) throw new Error("Unique display name, strong password, or Google sign-in UI missing.");
if (!app.includes("p.length>=8") || app.includes("p.length>=12") || !app.includes("at least 8 characters") || !html.includes('minlength="8"')) throw new Error("Password minimum must remain 8 characters for signup and recovery.");
if ((html.match(/data-toggle-password=/g)||[]).length !== 4 || !app.includes('button.setAttribute("aria-label",show?"Hide password":"Show password")') || !app.includes('button.title=show?"Hide password":"Show password"')) throw new Error("Show/hide controls must exist for login, signup and password recovery, with accessible labels.");
if (!config.includes('"display_names"') || !config.includes('"group_members"') || !config.includes('"follows"') || !config.includes('"community_members"') || !config.includes('if(["comments","replies"].includes(name))publicRow=visibility==="public"')) throw new Error("Public registry, social interaction, or membership reads are not configured.");
if (!app.includes('if(!parent.exists)throw Error("This item is no longer available.")') || app.includes('parent.exists?String(parent.data().visibility||"public"):"public"')) throw new Error("Comment creation must fail closed when its parent item is missing.");
if (!config.includes("await Promise.all(writes)")) throw new Error("Compatibility transaction writes must be awaited.");
if (calls.includes("supabase.co")) throw new Error("Legacy Supabase calling endpoint remains in the rebuild.");
if (!calls.includes("secure Appwrite calling service")) throw new Error("Calling placeholder must explain that calls are disabled until secured.");
if (!config.includes("UNITARY_STORAGE_PROVIDER") || !config.includes("/functions/v1/unitary-storage") || !config.includes("unitary_media/")) throw new Error("Supabase must be used for new media storage while legacy Appwrite media remains readable.");
console.log("Static Appwrite auth, Supabase storage-only and security checks passed.");
