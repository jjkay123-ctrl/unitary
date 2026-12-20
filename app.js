/* Unitary Appwrite web client */
(()=>{"use strict";const $=id=>document.getElementById(id),S={user:null,mode:"login",theme:"light"},db=()=>window.db,auth=()=>window.auth,storage=()=>window.storage;let reelObserver=null,recoveryData=null,activeCommunityId=null,activeMemberProfileUid=null;
const msg=(t,err=false)=>{const el=$("appSection")&&!$("appSection").classList.contains("hidden")?$("dashboardStatus"):$("authStatus");if(el){el.textContent=t;el.classList.toggle("error",err)}},val=id=>($(id)?.value||"").trim(),txt=(tag,t)=>{const e=document.createElement(tag);e.textContent=t||"";return e},stamp=()=>UNITARY_COMPAT.FieldValue.serverTimestamp(),chat=(a,b)=>[a,b].sort().join("_");
function page(id){["publicHome","authSection","appSection"].forEach(x=>$(x).classList.toggle("hidden",x!==id))}
function mode(m){S.mode=m;let up=m==="signup";$("password").minLength=up?8:1;$("confirmPassword").minLength=8;$("authHeading").textContent=up?"Create your account":"Welcome back";$("nameLabel").classList.toggle("hidden",!up);$("signupUsernameLabel").classList.toggle("hidden",!up);$("confirmLabel").classList.toggle("hidden",!up);$("authDisplayName").required=up;$("signupUsername").required=up;$("confirmPassword").required=up;$("submitBtn").textContent=up?"Create account":"Log in";$("googleAuthBtn").textContent="Continue with Google";$("loginTab").classList.toggle("active",!up);$("signupTab").classList.toggle("active",up);$("resetPasswordBtn").classList.toggle("hidden",up);$("authStatus").textContent=""}
function nav(s){document.body.classList.toggle("reels-mode",s==="reels");document.querySelectorAll("[data-section-panel]").forEach(e=>e.classList.toggle("hidden",e.dataset.sectionPanel!==s));document.querySelectorAll("[data-section]").forEach(e=>e.classList.toggle("active",e.dataset.section===s));if(s!=="reels"&&reelObserver){reelObserver.disconnect();reelObserver=null}if(s!=="messages"&&privateChatUnsub){privateChatUnsub();privateChatUnsub=null;privateChatId=null;privateChatRenderToken++}if(s==="messages"){showMessageInbox();loadConversationInbox();loadMessageNotifications();if(val("recipientUsername")&&!$("messageConversationPanel")?.classList.contains("hidden"))loadMessages();}if(s==="home")posts();if(s==="channels")loadChannels();if(s==="profile"){profile();loadFeatureSettings();loadMyArchive("posts")}if(s==="status")loadStatuses();if(s==="communities")communities();if(s==="saved")saved();if(s==="groups")loadGroups();if(s==="reels")loadReels();if(s==="calls")loadCallHistory()}
function error(e){console.error(e);msg(e?.message||"Something went wrong.",true)}
async function claimUsername(uid,username,oldUsername=""){const next=username.toLowerCase(),old=(oldUsername||"").toLowerCase();if(!/^[a-z0-9_]{3,24}$/.test(next))throw Error("Username must be 3–24 letters, numbers or underscores.");const ref=db().collection("usernames").doc(next),oldRef=old&&old!==next?db().collection("usernames").doc(old):null;await db().runTransaction(async tx=>{const snap=await tx.get(ref);if(snap.exists&&snap.data().uid!==uid)throw Error("That username is already taken. Please choose another.");const existingUsers=await tx.get(db().collection("users").where("username","==",next));if(existingUsers.docs.some(doc=>doc.id!==uid))throw Error("That username is already in use by an existing account. Please choose another.");if(!snap.exists)tx.set(ref,{uid,username:next,createdAt:stamp()});if(oldRef){const prior=await tx.get(oldRef);if(prior.exists&&prior.data().uid===uid)tx.delete(oldRef)}});return next}
function usernameIdeas(){const base=(val("authDisplayName")||"member").toLowerCase().replace(/[^a-z0-9]/g,"").slice(0,12)||"member";const ideas=[base+"_24",base+"_official",base+"_2026","the_"+base].map(x=>x.slice(0,24));const label=(val("authDisplayName")||"Member").trim();const nameIdeas=[label,label+" Official",label+" Kenya","The "+label];const nameBox=$("displayNameSuggestions");if(nameBox){nameBox.replaceChildren();nameIdeas.forEach(name=>{const b=safeButton(name,()=>{$("authDisplayName").value=name;nameBox.querySelectorAll("button").forEach(x=>x.classList.remove("selected"));b.classList.add("selected")},"text-btn small");nameBox.append(b)})}const box=$("usernameSuggestions");if(!box)return;box.replaceChildren();ideas.forEach(name=>{const b=safeButton("@"+name,()=>{$("signupUsername").value=name;box.querySelectorAll("button").forEach(x=>x.classList.remove("selected"));b.classList.add("selected")},"text-btn small");box.append(b)})}
function displayNameKey(name){return String(name||"").trim().replace(/\s+/g," ").toLowerCase().replace(/[^a-z0-9_-]/g,"_").slice(0,60)}
async function claimDisplayName(uid,name){const clean=name.trim().replace(/\\s+/g," ");const key=displayNameKey(clean);if(clean.length<2||clean.length>50)throw Error("Display name must be 2–50 characters.");const ref=db().collection("display_names").doc(key),snap=await ref.get();if(snap.exists&&snap.data().uid!==uid)throw Error("That display name is already in use. Please choose another suggestion.");await ref.set({uid,displayName:clean,createdAt:stamp()},{merge:true});return clean}
async function releaseDisplayName(uid,name){if(!name)return;const ref=db().collection("display_names").doc(displayNameKey(name)),snap=await ref.get();if(snap.exists&&snap.data().uid===uid)await ref.delete()}
async function ensureGoogleProfile(user){const ref=db().collection("users").doc(user.uid),snap=await ref.get();if(snap.exists)return;let displayName=(user.displayName||user.email?.split("@")[0]||"Unitary member").trim().slice(0,50);try{await claimDisplayName(user.uid,displayName)}catch(e){if(!/already in use/i.test(e.message||""))throw e;displayName=(displayName.slice(0,40)+" "+user.uid.slice(0,6)).slice(0,50);await claimDisplayName(user.uid,displayName)}const base=(user.email?.split("@")[0]||displayName).toLowerCase().replace(/[^a-z0-9]/g,"").slice(0,12)||"member";let username="";for(let i=0;i<8;i++){const suffix=(i===0?"_"+user.uid.slice(0,6):"_"+user.uid.slice(0,4)+(i+1));const candidate=(base.slice(0,24-suffix.length)+suffix).slice(0,24);try{username=await claimUsername(user.uid,candidate);break}catch(e){if(!/taken|already in use/i.test(e.message||""))throw e}}if(!username)throw Error("Your Google account was verified, but we could not create an available Unitary username. Please contact support.");await ref.set({uid:user.uid,displayName,username,bio:"",photoURL:user.photoURL||"",createdAt:stamp(),authProvider:"google"},{merge:true});}
async function googleAuth(){try{const success=location.origin+location.pathname,failure=location.origin+location.pathname+"?oauth_error=1";await auth().signInWithRedirect("google",success,failure)}catch(e){error(e)}}
function strongPassword(p){return typeof p==="string"&&p.length>=8&&/[A-Z]/.test(p)&&/[a-z]/.test(p)&&/[0-9]/.test(p)&&/[!@#$%^&*]/.test(p)}
async function signup(){
 let n=val("authDisplayName"),u=val("signupUsername").toLowerCase(),p=$("password").value;
 if(n.length<2||!strongPassword(p)||p!==$("confirmPassword").value){msg("Use at least 8 characters with uppercase, lowercase, a number and a symbol. Make both passwords match.",true);return}
 if(!/^[a-z0-9_]{3,24}$/.test(u)){msg("Choose a username with 3–24 letters, numbers or underscores.",true);return}
 let r=null;
 try{
  const reserved=await db().collection("usernames").doc(u).get();
  const existing=await db().collection("users").where("username","==",u).get();
  if(reserved.exists||existing.docs.length)throw Error("That username is already taken. Please choose another.");
  r=await auth().createUserWithEmailAndPassword(val("email"),p);
  await claimUsername(r.user.uid,u);
  await claimDisplayName(r.user.uid,n);
  await r.user.updateProfile({displayName:n});
  await db().collection("users").doc(r.user.uid).set({uid:r.user.uid,displayName:n,username:u,bio:"",photoURL:"",createdAt:stamp()});
  let verificationSent=false;
  try{await r.user.sendEmailVerification();verificationSent=true}catch(e){console.warn("Verification email could not be sent.",e)}
  await auth().signOut();
  page("authSection");mode("login");
  msg(verificationSent?"Account created as @"+u+". Verify your email using the link we sent, then log in.":"Account created as @"+u+", but the verification email could not be sent. Please contact support before trying to log in.",!verificationSent)
 }catch(e){error(e)}
}
async function login(){try{const result=await auth().signInWithEmailAndPassword(val("email"),$("password").value);if(!result.user.emailVerified){await auth().signOut();throw Error("Please verify your email using the link we sent before logging in.")}}catch(e){error(e)}}
async function reset(){if(!val("email"))return msg("Enter your email first.",true);try{await auth().sendPasswordResetEmail(val("email"));msg("Password reset email requested.")}catch(e){error(e)}}
function detectMediaType(file){
 if(!file)return "";
 const reported=String(file.type||"").toLowerCase().split(";")[0].trim();
 const fileName=String(file.name||"").toLowerCase();
 const ext=fileName.includes(".")?fileName.slice(fileName.lastIndexOf(".")+1):"";
 const byExtension={
  jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",gif:"image/gif",
  mp4:"video/mp4",webm:"video/webm",mov:"video/quicktime",
  mp3:"audio/mpeg",m4a:"audio/mp4",mp4a:"audio/mp4",aac:"audio/aac",ogg:"audio/ogg",oga:"audio/ogg",opus:"audio/ogg",wav:"audio/wav",weba:"audio/webm"
 };
 const mimeAliases={
  "audio/x-m4a":"audio/mp4",
  "audio/m4a":"audio/mp4",
  "audio/mp4a-latm":"audio/mp4",
  "audio/x-aac":"audio/aac",
  "audio/x-wav":"audio/wav",
  "audio/wave":"audio/wav",
  "audio/x-pn-wav":"audio/wav",
  "audio/x-ogg":"audio/ogg",
  "application/ogg":"audio/ogg",
  "video/x-m4v":"video/mp4"
 };
 const normalized=mimeAliases[reported]||reported;
 const supported=["image/jpeg","image/png","image/webp","image/gif","video/mp4","video/webm","video/quicktime","audio/mpeg","audio/mp4","audio/aac","audio/ogg","audio/wav","audio/webm"];
 if(supported.includes(normalized))return normalized;
 const extensionType=byExtension[ext]||"";
 if(supported.includes(extensionType))return extensionType;
 return "";
}
async function upload(file,folder,limit=50,recipientId=null,mediaType=""){
 if(!S.user)throw Error("Sign in before uploading.");
 if(file.size>Math.min(50000000,limit*1000000))throw Error("File exceeds the "+limit+" MB upload limit.");
 if(!window.UNITARY_UPLOAD)throw Error("Unitary media storage is not ready.");
 return window.UNITARY_UPLOAD(file,folder,recipientId,mediaType);
}
async function mediaUrl(reference){
 if(!reference)return "";
 if(!window.UNITARY_MEDIA_URL)throw Error("Unitary media storage is not ready.");
 return window.UNITARY_MEDIA_URL(reference);
}
async function profile(){if(!S.user)return;try{let snap=await db().collection("users").doc(S.user.uid).get(),d=snap.exists?snap.data():{};$("displayName").value=d.displayName||S.user.displayName||"";$("username").value=d.username||"";$("bio").value=d.bio||"";$("profileEmail").textContent=S.user.email||"";$("userIdLabel").textContent="User ID: "+S.user.uid;$("miniName").textContent=d.displayName||S.user.displayName||"Member";$("miniEmail").textContent=S.user.email||"";$("miniAvatar").textContent=(d.displayName||"U").charAt(0).toUpperCase();if(d.photoURL){const photo=await mediaUrl(d.photoURL);$("profileAvatar").src=photo;$("miniAvatar").style.backgroundImage="url("+JSON.stringify(photo)+")";$("miniAvatar").textContent=""}else{$("profileAvatar").removeAttribute("src");$("miniAvatar").style.backgroundImage="";$("miniAvatar").textContent=(d.displayName||"U").charAt(0).toUpperCase()}}catch(e){error(e)}await loadProfileStats()}
async function loadFeatureSettings(){if(!S.user)return;try{const snap=await db().collection("users").doc(S.user.uid).get();$("privateAccountToggle").checked=!!(snap.exists&&snap.data().isPrivate===true);await loadFollowRequests()}catch(e){error(e)}}
async function savePrivacySetting(){const toggle=$("privateAccountToggle");if(!toggle||!S.user)return;toggle.disabled=true;try{const result=await window.UNITARY_SOCIAL_ACTION("set-privacy",{isPrivate:toggle.checked});msg(toggle.checked?"Private account enabled. Only approved followers can see your posts and Reels.":"Your account is public again.");if($("privacySettingHint"))$("privacySettingHint").textContent=toggle.checked?"Only approved followers can view your posts and Reels.":"Anyone can view your public posts and Reels.";return result}catch(e){toggle.checked=!toggle.checked;error(e)}finally{toggle.disabled=false}}
async function loadFollowRequests(){const box=$("followRequestsList");if(!box||!S.user)return;box.replaceChildren(txt("p","Loading follow requests…"));try{const snap=await db().collection("follow_requests").where("targetUid","==",S.user.uid).get();box.replaceChildren();if(snap.empty){box.append(txt("p","No pending follow requests."));return}for(const doc of snap.docs){const d=doc.data()||{},row=document.createElement("article");row.className="profile-relationship-row";const label=txt("span","@"+String(d.requesterUid||"member")+" wants to follow you");const actions=document.createElement("div");const approve=safeButton("Approve",async()=>{approve.disabled=true;try{await window.UNITARY_SOCIAL_ACTION("approve-follow",{requesterUid:d.requesterUid});msg("Follow request approved.");await loadFollowRequests();await loadProfileStats()}catch(e){error(e);approve.disabled=false}},"btn small");const decline=safeButton("Decline",async()=>{decline.disabled=true;try{await window.UNITARY_SOCIAL_ACTION("decline-follow",{requesterUid:d.requesterUid});msg("Follow request declined.");await loadFollowRequests()}catch(e){error(e);decline.disabled=false}},"btn outline small");actions.append(approve,decline);row.append(label,actions);box.append(row)}}catch(e){box.replaceChildren(txt("p","Could not load follow requests."));error(e)}}
async function toggleMemberFollow(uid,username){if(!S.user)return;try{const me=await db().collection("users").doc(S.user.uid).get(),following=me.exists&&Array.isArray(me.data().following)?me.data().following.map(String):[];if(following.includes(String(uid))){await window.UNITARY_SOCIAL_ACTION("unfollow",{targetUid:String(uid)});msg("You unfollowed @"+(username||"this account")+".")}else{const result=await window.UNITARY_SOCIAL_ACTION("request-follow",{targetUid:String(uid)});msg(result.status==="requested"?"Follow request sent.":"You are now following @"+(username||"this account")+".")}await loadMemberProfile(uid,"posts");await loadProfileStats()}catch(e){error(e)}}
async function addFollowerByUsername(){if(!S.user)return msg("Please sign in first.",true);const raw=window.prompt("Enter the username of the person you want to follow:");if(raw===null)return;const username=raw.trim().replace(/^@/,"").toLowerCase();if(!/^[a-z0-9_]{3,24}$/.test(username))return msg("Enter a valid username.",true);try{const found=await db().collection("users").where("username","==",username).limit(2).get();if(found.empty)return msg("No user found with that username.",true);const target=found.docs.find(doc=>doc.id!==S.user.uid);if(!target)return msg("You cannot follow your own account.");const ref=db().collection("users").doc(S.user.uid),snap=await ref.get(),following=snap.exists&&Array.isArray(snap.data().following)?snap.data().following:[];if(following.includes(target.id))return msg("You are already following @"+username+".");const result=await window.UNITARY_SOCIAL_ACTION("request-follow",{targetUid:target.id});msg(result.status==="requested"?"Follow request sent to @"+username+".":"You are now following @"+username+".");await loadProfileStats()}catch(e){error(e)}}
async function loadProfileStats(){
 const box=$("profileStats");if(!box||!S.user)return;
 const followersEl=$("profileFollowersCount"),followingEl=$("profileFollowingCount"),likesEl=$("profileLikesCount");
 [followersEl,followingEl,likesEl].forEach(el=>{if(el)el.textContent="…"});
 try{
  const uid=S.user.uid;
  const [me,followers,postsSnap,reelsSnap,statusesSnap]=await Promise.all([
   db().collection("users").doc(uid).get(),
   db().collection("users").where("following","array-contains",uid).get(),
   db().collection("posts").where("uid","==",uid).get(),
   db().collection("reels").where("uid","==",uid).get(),
   db().collection("statuses").where("uid","==",uid).get()
  ]);
  const following=me.exists&&Array.isArray(me.data().following)?me.data().following.length:0;
  let likes=0;
  postsSnap.forEach(doc=>{const arr=doc.data().likes;if(Array.isArray(arr))likes+=arr.length});
  reelsSnap.forEach(doc=>{const arr=doc.data().likes;if(Array.isArray(arr))likes+=arr.length});
  statusesSnap.forEach(doc=>{const arr=doc.data().likes;if(Array.isArray(arr))likes+=arr.length});
  if(followersEl)followersEl.textContent=followers.size.toLocaleString();
  if(followingEl)followingEl.textContent=following.toLocaleString();
  if(likesEl)likesEl.textContent=likes.toLocaleString();
 }catch(e){
  console.warn("Could not load profile statistics",e);
  [followersEl,followingEl,likesEl].forEach(el=>{if(el)el.textContent="—"});
  const note=$("profileStatsNote");if(note)note.textContent="Statistics could not be loaded. Please refresh and try again.";
 }
}
async function loadMemberProfile(uid,kind="posts"){
 const panel=$("memberProfilePanel"),box=$("memberProfileContent");if(!panel||!box||!S.user)return;
 if(!uid||uid===S.user.uid){msg("That is your own account. Open your profile to manage it.");return}
 activeMemberProfileUid=uid;panel.classList.remove("hidden");box.replaceChildren(txt("p","Loading profile…"));
 try{
  const userSnap=await db().collection("users").doc(uid).get();
  if(!userSnap.exists)throw Error("This account could not be found.");
  const user=userSnap.data()||{};
  const meSnap=await db().collection("users").doc(S.user.uid).get(),myFollowing=meSnap.exists&&Array.isArray(meSnap.data().following)?meSnap.data().following.map(String):[],isFollowing=myFollowing.includes(String(uid));
  const requestSnap=await db().collection("follow_requests").doc(S.user.uid+"_"+uid).get(),isRequested=requestSnap.exists;
  const followBtn=$("memberProfileFollowBtn");if(followBtn){followBtn.classList.remove("hidden");followBtn.textContent=isFollowing?"Following · Unfollow":isRequested?"Requested":"Follow";followBtn.disabled=isRequested;followBtn.onclick=()=>toggleMemberFollow(uid,user.username||"member")}
  const heading=$("memberProfileName"),handle=$("memberProfileHandle"),bio=$("memberProfileBio"),avatar=$("memberProfileAvatar");
  if(heading)heading.textContent=user.displayName||user.name||"Unitary member";
  if(handle)handle.textContent=user.username?"@"+user.username:"Unitary member";
  if(bio)bio.textContent=user.bio||"";
  if(avatar){avatar.replaceChildren();if(user.photoURL){const img=document.createElement("img");img.alt="Profile photo";img.className="member-profile-photo";img.src=await mediaUrl(user.photoURL);avatar.append(img)}else avatar.textContent=(user.displayName||"U").charAt(0).toUpperCase()}
  document.querySelectorAll("[data-member-profile-tab]").forEach(b=>b.classList.toggle("active",b.dataset.memberProfileTab===kind));
  if(user.isPrivate===true&&!isFollowing){box.replaceChildren(txt("p",isRequested?"Follow request sent. This account's posts and Reels will appear here if your request is approved.":"This account is private. Follow and wait for approval to see its posts and Reels."));return}
  box.replaceChildren(txt("p","Loading "+(kind==="reels"?"Reels":"posts")+"…"));
  const collection=kind==="reels"?"reels":"posts";
  const snap=await db().collection(collection).where("uid","==",uid).orderBy("createdAt","desc").limit(50).get();
  box.replaceChildren();
  if(snap.empty){box.append(txt("p",kind==="reels"?"No Reels shared yet.":"No posts shared yet."));return}
  snap.forEach(doc=>{
   const d=doc.data()||{};
   if(kind==="posts"){render(doc.id,d,box,()=>loadMemberProfile(uid,"posts"));return}
   const card=document.createElement("article");card.className="post profile-archive-reel";
   card.append(txt("strong",user.displayName||user.name||"Unitary member"));
   if(d.caption)card.append(txt("p",d.caption));
   if(d.url){const video=document.createElement("video");video.className="profile-archive-video";video.controls=true;video.playsInline=true;video.preload="metadata";card.append(video);mediaUrl(d.url).then(url=>video.src=url).catch(error)}
   box.append(card);
  });
 }catch(e){box.replaceChildren(txt("p",e?.message||"This profile could not be loaded."));error(e)}
}
async function loadRelationshipList(kind="followers"){
 const box=$("profileRelationshipList");if(!box||!S.user)return;
 const title=kind==="following"?"Accounts you follow":"Accounts following you";
 const heading=$("profileRelationshipTitle");if(heading)heading.textContent=title;
 box.replaceChildren(txt("p","Loading accounts…"));
 try{
  let docs=[];
  if(kind==="followers"){
   const snap=await db().collection("users").where("following","array-contains",S.user.uid).limit(100).get();
   docs=snap.docs;
  }else{
   const me=await db().collection("users").doc(S.user.uid).get();
   const ids=me.exists&&Array.isArray(me.data().following)?me.data().following:[];
   docs=(await Promise.all(ids.slice(0,100).map(async uid=>{try{const d=await db().collection("users").doc(String(uid)).get();return d.exists?{id:String(uid),data:()=>d.data()}:null}catch(_){return null}}))).filter(Boolean);
  }
  box.replaceChildren();
  if(!docs.length){box.append(txt("p",kind==="following"?"You are not following any accounts yet.":"You do not have any followers yet."));return}
  docs.forEach(doc=>{
   const data=doc.data()||{},row=document.createElement("article");row.className="profile-relationship-row";
   const identity=document.createElement("div");identity.className="profile-relationship-identity";
   const name=txt("strong",data.displayName||data.name||"Unitary member");
   const handle=txt("small",data.username?"@"+data.username:"Member");
   identity.append(name,handle);const open=safeButton("View profile",()=>loadMemberProfile(doc.id),"text-btn small");row.append(identity,open);
   box.append(row);
  });
 }catch(e){box.replaceChildren(txt("p","Could not load this list. Please refresh and try again."));error(e)}
}
async function loadMyArchive(kind="posts"){
 const box=$("myProfileArchive");if(!box||!S.user)return;
 document.querySelectorAll("[data-profile-archive]").forEach(b=>b.classList.toggle("active",b.dataset.profileArchive===kind));
 box.replaceChildren(txt("p","Loading your "+(kind==="reels"?"Reels":"posts")+"…"));
 try{
  const collection=kind==="reels"?"reels":"posts";
  const snap=await db().collection(collection).where("uid","==",S.user.uid).orderBy("createdAt","desc").get();
  box.replaceChildren();
  if(snap.empty){box.append(txt("p",kind==="reels"?"You have not shared any Reels yet.":"You have not shared any posts yet."));return}
  snap.forEach(doc=>{
   const d=doc.data();
   if(kind==="posts"){render(doc.id,d,box,()=>loadMyArchive("posts"));return}
   const card=document.createElement("article");card.className="post profile-archive-reel";
   card.append(txt("strong",d.author||"Your Reel"));
   if(d.caption)card.append(txt("p",d.caption));
   if(d.url){const video=document.createElement("video");video.className="profile-archive-video";video.controls=true;video.playsInline=true;video.preload="metadata";card.append(video);mediaUrl(d.url).then(url=>video.src=url).catch(error)}
   if(d.uid===S.user.uid)ownerContentControls("reels",doc.id,d.uid,card,()=>loadMyArchive("reels"));
   box.append(card);
  });
 }catch(e){box.replaceChildren(txt("p","Your profile archive could not be loaded. Please refresh and try again."));error(e)}
}
async function saveProfile(e){e.preventDefault();try{let n=val("displayName"),u=val("username").toLowerCase(),b=val("bio");if(!/^[a-z0-9_]{3,24}$/.test(u))throw Error("Username must be 3–24 letters, numbers or underscores.");let userRef=db().collection("users").doc(S.user.uid),current=await userRef.get(),old=current.exists?current.data().username||"":"",oldName=current.exists?current.data().displayName||"":"";await claimUsername(S.user.uid,u,old);await claimDisplayName(S.user.uid,n);let d={displayName:n,username:u,bio:b},f=$("profilePicture").files[0];if(f){if(!f.type.startsWith("image/"))throw Error("Choose an image.");d.photoURL=await upload(f,"profiles",5);const photo=await mediaUrl(d.photoURL);$("profileAvatar").src=photo;$("miniAvatar").style.backgroundImage="url("+JSON.stringify(photo)+")";$("miniAvatar").textContent=""}await userRef.set(d,{merge:true});if(oldName&&displayNameKey(oldName)!==displayNameKey(n))await releaseDisplayName(S.user.uid,oldName);await S.user.updateProfile({displayName:n});$("miniName").textContent=n;msg("Profile saved. Your unique username is @"+u+".")}catch(e){error(e)}}
function openStoryComposer(){const modal=$("storyComposer");if(!modal)return;modal.classList.remove("hidden");modal.setAttribute("aria-hidden","false");document.body.classList.add("story-composer-open");renderStoryPreview()}
function closeStoryComposer(){const modal=$("storyComposer");if(!modal)return;modal.classList.add("hidden");modal.setAttribute("aria-hidden","true");document.body.classList.remove("story-composer-open")}
function renderStoryPreview(){const preview=$("storyPreview"),input=$("statusMedia"),files=Array.from(input?.files||[]),list=$("storySelectedFiles");if(!preview)return;preview.replaceChildren();if(!files.length){const empty=document.createElement("div");empty.className="story-preview-empty";empty.append(txt("span","＋"),txt("b","Your story preview"),txt("small","Choose a photo, video or song to get started."));preview.append(empty)}else{for(const file of files){const type=detectMediaType(file),url=URL.createObjectURL(file);let el;if(type.startsWith("image/")){el=document.createElement("img");el.alt="Story preview";el.src=url}else if(type.startsWith("video/")){el=document.createElement("video");el.src=url;el.controls=true;el.playsInline=true}else{el=document.createElement("div");el.className="story-audio-preview";el.append(txt("span","♪"),txt("b",file.name),txt("small","Audio attached to this story"))}el.classList.add("story-preview-item");preview.append(el)}}if(list){list.replaceChildren();files.forEach(file=>list.append(txt("span",(file.type.startsWith("audio/")?"♪ ":file.type.startsWith("video/")?"▶ ":"▧ ")+file.name)))}const step=$("storyComposer")?.querySelector(".story-step-indicator");if(step)step.textContent=files.length?"2 / 2":"1 / 2"}
async function publishStatus(e){e.preventDefault();const text=val("statusText"),files=Array.from($("statusMedia").files||[]);if(!text&&!files.length)return msg("Add a photo, video, song or a little text first.",true);try{if(files.length>4)throw Error("Choose up to 4 media files in one story.");let media=[];for(const file of files){const mediaType=detectMediaType(file);if(!mediaType)throw Error("Unsupported file: "+file.name+". Choose an image, video or audio file.");if(file.size>50*1024*1024)throw Error(file.name+" is larger than 50 MB.");media.push({storagePath:await upload(file,"posts",50,null,mediaType),type:mediaType,name:file.name})}const userSnap=await db().collection("users").doc(S.user.uid).get(),username=userSnap.exists?userSnap.data().username||"":"";await db().collection("statuses").add({uid:S.user.uid,author:S.user.displayName||"Unitary member",username,text,media,createdAt:stamp(),expiresAt:UNITARY_COMPAT.Timestamp.fromDate(new Date(Date.now()+24*60*60*1000)),likes:[]});$("statusForm").reset();renderStoryPreview();closeStoryComposer();msg("Your story has been shared. It expires after 24 hours.");await loadStatuses();await loadHomeStories()}catch(e){error(e)}}
async function ownerContentControls(collection,id,ownerUid,container,refresh){if(!S.user||ownerUid!==S.user.uid)return;const actions=document.createElement("div");actions.className="owner-content-actions";let visibility="public";try{const current=await db().collection(collection).doc(id).get();if(!current.exists||current.data().uid!==S.user.uid)return;visibility=String(current.data().visibility||"public").toLowerCase()}catch(e){console.warn("Could not verify content ownership",e);return}const publishButton=safeButton(visibility==="unpublished"?"Republish":"Unpublish",async()=>{publishButton.disabled=true;try{const ref=db().collection(collection).doc(id),snap=await ref.get();if(!snap.exists||snap.data().uid!==S.user.uid)throw Error("Only the original poster can change this item.");await ref.update({visibility:visibility==="unpublished"?"public":"unpublished"});msg(visibility==="unpublished"?"Your content is published again.":"Your content is now hidden from other viewers.");if(refresh)await refresh()}catch(e){error(e);publishButton.disabled=false}},"text-btn small owner-unpublish");const deleteButton=safeButton("Delete",async()=>{if(!window.confirm("Permanently delete this item from Unitary? This cannot be undone."))return;deleteButton.disabled=true;try{const ref=db().collection(collection).doc(id),snap=await ref.get();if(!snap.exists||snap.data().uid!==S.user.uid)throw Error("Only the original poster can delete this item.");await ref.delete();msg("Your content was deleted.");if(refresh)await refresh();else container.remove()}catch(e){error(e);deleteButton.disabled=false}},"text-btn small owner-delete");actions.append(publishButton,deleteButton);container.append(actions)}
function statusMediaList(data){if(Array.isArray(data.media))return data.media.filter(x=>x&&x.storagePath);return data.media?.storagePath?[data.media]:[]}function appendStatusMedia(card,data){for(const item of statusMediaList(data)){const tag=item.type?.startsWith("audio/")?"audio":item.type?.startsWith("video/")?"video":"img";const el=document.createElement(tag);el.className=tag==="audio"?"status-audio":"status-media";if(tag!=="img"){el.controls=true;el.preload="metadata";el.playsInline=true}else{el.alt="Story photo";el.loading="lazy"}card.append(el);mediaUrl(item.storagePath).then(url=>el.src=url).catch(()=>{})}}
async function loadStatuses(){const box=$("statusesContainer");if(!box||!S.user)return;box.replaceChildren(txt("p","Loading status updates…"));try{const cutoffMs=Date.now()-24*60*60*1000;const snap=await db().collection("statuses").orderBy("createdAt","desc").limit(100).get();box.replaceChildren();let count=0;for(const doc of snap.docs){const d=doc.data();const createdAtMs=new Date(d.createdAt?.toDate?d.createdAt.toDate():d.createdAt).getTime();const expiresAtMs=d.expiresAt?.toMillis?d.expiresAt.toMillis():new Date(d.expiresAt).getTime();if(!Number.isFinite(createdAtMs)||createdAtMs<cutoffMs||Number.isFinite(expiresAtMs)&&expiresAtMs<=Date.now())continue;if(d.visibility==="unpublished"&&d.uid!==S.user.uid)continue;count++;const card=document.createElement("article");card.className="post status-card";const head=document.createElement("div");head.className="status-author";head.append(txt("b",(d.author||"Unitary member")+(d.username?" · @"+d.username:"")));const time=d.createdAt?.toDate?d.createdAt.toDate():null;if(time)head.append(txt("small",time.toLocaleString()));card.append(head);if(d.text)card.append(txt("p",d.text));const storyLikes=Array.isArray(d.likes)?d.likes:[];const storyLikeButton=safeButton(storyLikes.includes(S.user.uid)?"♥ Liked":"♡ Like story",()=>likeStatus(doc.id,storyLikes),"text-btn small");storyLikeButton.disabled=storyLikes.includes(S.user.uid);card.append(storyLikeButton,txt("small",storyLikes.length+" likes"));appendStatusMedia(card,d);if(d.uid===S.user.uid)await ownerContentControls("statuses",doc.id,d.uid,card,loadStatuses);box.append(card)}if(!count)box.append(txt("p","No active statuses yet. Share the first update."))}catch(e){box.replaceChildren(txt("p","Statuses could not be loaded."));error(e)}}
async function publish(e){e.preventDefault();const t=val("postText"),files=Array.from($("postMedia").files||[]);if(!t&&!files.length)return msg("Write a post or select media.",true);try{if(files.length>4)throw Error("Choose up to 4 media items in one post.");const media=[];for(const f of files){const mediaType=detectMediaType(f);if(!mediaType)throw Error("Unsupported file: "+f.name+". Choose an image, video or audio file.");media.push({storagePath:await upload(f,"posts",50,null,mediaType),type:mediaType,name:f.name})}const collaborators=val("postCollaborators").split(",").map(x=>x.trim()).filter(Boolean).filter(x=>x!==S.user.uid).slice(0,10);await db().collection("posts").add({uid:S.user.uid,author:S.user.displayName||"Unitary member",text:t,media,likes:[],coAuthorUIDs:collaborators,createdAt:stamp()});$("createPostForm").reset();msg("Post published with "+media.length+" media item(s).");await posts()}catch(e){error(e)}}
function commentsSection(parentCollection,parentId,lazy=false){
 const wrap=document.createElement("section");wrap.className="comments-section";
 const heading=txt("h4","Comments");const list=document.createElement("div");list.className="comments-list";
 const form=document.createElement("form");form.className="comment-compose";
 const input=document.createElement("input");input.maxLength=1000;input.placeholder="Write a comment…";input.required=true;
 const sendBtn=txt("button","Comment");sendBtn.type="submit";sendBtn.className="btn small";form.append(input,sendBtn);
 let commentCount=0;
 const updateCount=()=>{heading.textContent="Comments ("+commentCount+")";if(typeof wrap.onCountChange==="function")wrap.onCountChange(commentCount)};
 function addReplyLine(container,data){const p=document.createElement("p");p.className="comment-reply";p.append(txt("b",data.author||"Member"),document.createTextNode(" "+(data.text||"")));container.append(p)}
 async function appendCommentRow(commentId,data){
  const item=document.createElement("article");item.className="comment-item";
  const line=document.createElement("p");line.append(txt("b",data.author||"Member"),document.createTextNode(" "+(data.text||"")));item.append(line);
  const replyBtn=safeButton("Reply",()=>replyForm.classList.toggle("hidden"),"text-btn small");
  const replyForm=document.createElement("form");replyForm.className="comment-compose hidden";
  const replyInput=document.createElement("input");replyInput.maxLength=1000;replyInput.placeholder="Write a reply…";replyInput.required=true;
  const replySend=txt("button","Reply");replySend.type="submit";replySend.className="btn small";replyForm.append(replyInput,replySend);
  const replies=document.createElement("div");replies.className="comment-replies";
  replyForm.onsubmit=async ev=>{ev.preventDefault();const value=replyInput.value.trim();if(!value)return;replySend.disabled=true;try{const reply={uid:S.user.uid,author:S.user.displayName||"Unitary member",text:value,visibility:data.visibility||"public",createdAt:stamp()};await db().collection(parentCollection).doc(parentId).collection("comments").doc(commentId).collection("replies").add(reply);replyInput.value="";addReplyLine(replies,reply)}catch(err){error(err)}finally{replySend.disabled=false}};
  item.append(replyBtn,replyForm,replies);list.append(item);
  db().collection(parentCollection).doc(parentId).collection("comments").doc(commentId).collection("replies").orderBy("createdAt","asc").limit(50).get().then(rs=>{rs.forEach(r=>addReplyLine(replies,r.data()))}).catch(error);
 }
 async function refreshComments(scrollToLatest=false){
  list.replaceChildren(txt("p","Loading comments…"));
  try{
   const snap=await db().collection(parentCollection).doc(parentId).collection("comments").orderBy("createdAt","asc").limit(100).get();
   list.replaceChildren();commentCount=snap.size;updateCount();
   if(snap.empty)list.append(txt("p","No comments yet."));
   for(const doc of snap.docs)await appendCommentRow(doc.id,doc.data());
   if(scrollToLatest&&list.lastElementChild)list.lastElementChild.scrollIntoView({behavior:"smooth",block:"nearest"});
  }catch(err){list.replaceChildren(txt("p","Comments could not be loaded."));error(err)}
 }
 form.onsubmit=async e=>{
  e.preventDefault();const text=input.value.trim();if(!text)return;sendBtn.disabled=true;
  try{
   const parent=await db().collection(parentCollection).doc(parentId).get();if(!parent.exists)throw Error("This item is no longer available.");
   const parentData=parent.data(),visibility=String(parentData.visibility||"public").toLowerCase();
   const data={uid:S.user.uid,author:S.user.displayName||"Unitary member",text,visibility,parentCollection,parentId,createdAt:stamp()};
   const created=await db().collection(parentCollection).doc(parentId).collection("comments").add(data);
   input.value="";
   if(commentCount===0)list.replaceChildren();
   await appendCommentRow(created.id,data);commentCount++;updateCount();
   if(list.lastElementChild)list.lastElementChild.scrollIntoView({behavior:"smooth",block:"nearest"});
   if(parentCollection==="posts"&&parentData.communityId)notifyCommunityMembers(parentData.communityId,parentData.communityName||"Community","comment_"+created.id,"comment",S.user.uid,S.user.displayName||"A member",text);
  }catch(err){error(err)}finally{sendBtn.disabled=false}
 };
 wrap.append(heading,list,form);wrap.loadComments=refreshComments;if(!lazy)refreshComments();return wrap
}
async function reactionState(collection,targetId,legacyLikes=[],legacyDislikes=[]){
 const users=new Map();
 (Array.isArray(legacyLikes)?legacyLikes:[]).forEach(uid=>users.set(String(uid),"like"));
 (Array.isArray(legacyDislikes)?legacyDislikes:[]).forEach(uid=>{if(!users.has(String(uid)))users.set(String(uid),"dislike")});
 const snap=await db().collection(collection).where("targetId","==",String(targetId)).limit(100).get();
 snap.forEach(doc=>{const reaction=doc.data();if(reaction.uid)users.set(String(reaction.uid),reaction.type||"none")});
 const likes=[],dislikes=[];
 users.forEach((type,uid)=>{if(type==="like")likes.push(uid);else if(type==="dislike")dislikes.push(uid)});
 return {likes,dislikes};
}
async function saveUserReaction(collection,targetId,type){
 if(!S.user)throw Error("Please sign in to react.");
 const id=String(targetId)+"_"+S.user.uid;
 await db().collection(collection).doc(id).set({uid:S.user.uid,targetId:String(targetId),type,createdAt:stamp()},{merge:true});
}
function render(id,d,box,refreshFn=posts){if(d.visibility==="unpublished"&&d.uid!==S.user.uid)return;let c=document.createElement("article");c.className="post";c.append(txt("h3",d.author||"Unitary member"));if(d.visibility==="unpublished"&&d.uid===S.user.uid)c.append(txt("small","Unpublished — only you can see this"));if(d.coAuthorUIDs?.length)c.append(txt("small","Created with collaborators: "+d.coAuthorUIDs.join(", ")));if(d.text)c.append(txt("p",d.text));(d.media||[]).forEach(m=>{let reference=m.storagePath||m.url;if(!reference)return;let mediaTag=m.type?.startsWith("audio/")?"audio":m.type?.startsWith("video/")?"video":"img";let el=document.createElement(mediaTag);el.className=mediaTag==="audio"?"post-audio":"post-media";el.controls=mediaTag!=="img";el.preload="metadata";el.alt="Shared media";el.loading="lazy";c.append(el);mediaUrl(reference).then(url=>{el.src=url}).catch(error)});let a=document.createElement("div");a.className="post-actions";const likes=Array.isArray(d.likes)?d.likes:[],dislikes=Array.isArray(d.dislikes)?d.dislikes:[];let like=txt("button","👍 ("+likes.length+")");like.type="button";like.setAttribute("aria-label","Thumbs up");like.setAttribute("aria-pressed",String(likes.includes(S.user.uid)));like.onclick=()=>togglePostReaction(id,"like",likes,dislikes,refreshFn);let dislike=txt("button","👎 ("+dislikes.length+")");dislike.type="button";dislike.setAttribute("aria-label","Thumbs down");dislike.setAttribute("aria-pressed",String(dislikes.includes(S.user.uid)));dislike.onclick=()=>togglePostReaction(id,"dislike",likes,dislikes,refreshFn);let save=txt("button","Save");save.type="button";save.onclick=()=>bookmark(id);const share=safeButton("Share privately",()=>sharePostPrivately(id,d),"text-btn small");a.append(like,dislike,save,share);c.append(a,commentsSection("posts",id));if(d.uid===S.user.uid)ownerContentControls("posts",id,d.uid,c,refreshFn);box.append(c);reactionState("post_reactions",id,likes,dislikes).then(state=>{like.textContent="👍 ("+state.likes.length+")";dislike.textContent="👎 ("+state.dislikes.length+")";like.setAttribute("aria-pressed",String(state.likes.includes(S.user.uid)));dislike.setAttribute("aria-pressed",String(state.dislikes.includes(S.user.uid)))}).catch(e=>console.warn("Could not load post reactions",e))}
async function likeStatus(statusId,likes=[]){
 if(!S.user)return msg("Please sign in to like a story.",true);
 if(likes.includes(S.user.uid))return msg("You have already liked this story.");
 try{
  await db().collection("statuses").doc(statusId).update({likes:UNITARY_COMPAT.FieldValue.arrayUnion(S.user.uid)});
  msg("Story liked.");
  await loadProfileStats();
  await loadHomeStories();
  await loadStatuses();
 }catch(e){error(e)}
}
async function loadHomeStories(){const box=$("homeStories");if(!box||!S.user)return;box.replaceChildren(txt("p","Loading stories…"));try{const cutoff=UNITARY_COMPAT.Timestamp.fromDate(new Date(Date.now()-24*60*60*1000));const snap=await db().collection("statuses").where("createdAt",">=",cutoff).orderBy("createdAt","desc").limit(100).get();box.replaceChildren();let active=0;const viewer=$("homeStoryViewer");if(viewer)viewer.replaceChildren();for(const doc of snap.docs){const d=doc.data();if(d.expiresAt?.toMillis&&d.expiresAt.toMillis()<=Date.now())continue;if(d.visibility==="unpublished"&&d.uid!==S.user.uid)continue;active++;const item=document.createElement("button");item.type="button";item.className="home-story";const ring=document.createElement("span");ring.className="home-story-ring";const storyMedia=statusMediaList(d);if(storyMedia.length){const firstPhoto=storyMedia.find(x=>x.type?.startsWith("image/"));const thumb=document.createElement("span");thumb.className="home-story-thumb";thumb.textContent=firstPhoto?"▧":storyMedia.some(x=>x.type?.startsWith("audio/"))?"♫":"▶";if(firstPhoto)mediaUrl(firstPhoto.storagePath).then(url=>{thumb.style.backgroundImage="url("+JSON.stringify(url)+")";thumb.textContent=""}).catch(()=>{});ring.append(thumb);if(storyMedia.some(x=>x.type?.startsWith("audio/")))ring.append(txt("small","♫"))}else ring.append(txt("span","✦"));item.append(ring,txt("span",d.username?"@"+d.username:(d.author||"Member")));item.addEventListener("click",async()=>{if(!viewer)return;viewer.replaceChildren();const card=document.createElement("article");card.className="post home-story-detail";card.append(txt("strong",(d.author||"Unitary member")+(d.username?" · @"+d.username:"")));if(d.text)card.append(txt("p",d.text));const storyLikes=Array.isArray(d.likes)?d.likes:[];const storyLikeButton=safeButton(storyLikes.includes(S.user.uid)?"♥ Liked":"♡ Like story",()=>likeStatus(doc.id,storyLikes),"text-btn small");storyLikeButton.disabled=storyLikes.includes(S.user.uid);card.append(storyLikeButton,txt("small",storyLikes.length+" likes"));appendStatusMedia(card,d);if(d.uid===S.user.uid)await ownerContentControls("statuses",doc.id,d.uid,card,async()=>{viewer.replaceChildren();await loadHomeStories();await loadStatuses()});const close=safeButton("Close story",()=>viewer.replaceChildren(),"text-btn small");card.append(close);viewer.append(card);viewer.scrollIntoView({behavior:"smooth",block:"nearest"})});box.append(item)}if(!active)box.append(txt("p","No active stories yet."))}catch(e){box.replaceChildren(txt("p","Stories could not be loaded."));error(e)}}
async function appendHomeStatusCards(box,run){try{const cutoff=UNITARY_COMPAT.Timestamp.fromDate(new Date(Date.now()-24*60*60*1000));const snap=await db().collection("statuses").where("createdAt",">=",cutoff).orderBy("createdAt","desc").limit(100).get();if(run!==feedRun)return;let added=0;for(const doc of snap.docs){const d=doc.data(),created=d.createdAt?.toDate?d.createdAt.toDate():new Date(d.createdAt),expires=d.expiresAt?.toMillis?d.expiresAt.toMillis():new Date(d.expiresAt||0).getTime();if(!Number.isFinite(created.getTime())||created.getTime()<Date.now()-24*60*60*1000||Number.isFinite(expires)&&expires>0&&expires<=Date.now())continue;if(d.visibility==="unpublished"&&d.uid!==S.user.uid)continue;if(run!==feedRun)return;if(!added){box.append(txt("h3","Recent stories"));added++}const card=document.createElement("article");card.className="post status-card home-status-feed-card";const head=document.createElement("div");head.className="status-author";head.append(txt("b",(d.author||"Unitary member")+(d.username?" · @"+d.username:"")));head.append(txt("small",created.toLocaleString()));card.append(head);if(d.text)card.append(txt("p",d.text));const likes=Array.isArray(d.likes)?d.likes:[];const likeButton=safeButton(likes.includes(S.user.uid)?"♥ Liked":"♡ Like story",()=>likeStatus(doc.id,likes),"text-btn small");likeButton.disabled=likes.includes(S.user.uid);card.append(likeButton,txt("small",likes.length+" likes"));appendStatusMedia(card,d);if(d.uid===S.user.uid)await ownerContentControls("statuses",doc.id,d.uid,card,posts);box.append(card)}}catch(e){console.warn("Home feed stories could not be loaded",e)}}
let feedRun=0;async function posts(){if(!S.user)return;loadHomeStories();const run=++feedRun;const box=$("feedContainer");if(!box)return;box.replaceChildren(txt("p","Loading posts and stories…"));let timer;try{const request=db().collection("posts").orderBy("createdAt","desc").limit(40).get();const snap=await Promise.race([request,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error("Loading posts timed out. Please tap Refresh.")),12000)})]);if(run!==feedRun)return;box.replaceChildren();if(snap.empty)box.append(txt("p","No posts yet. Stories may still appear below."));snap.forEach(d=>{const data=d.data();if(data.visibility!=="unpublished"||data.uid===S.user.uid)render(d.id,data,box)});await appendHomeStatusCards(box,run)}catch(e){if(run===feedRun){box.replaceChildren(txt("p",e?.message||"Unable to load posts. Please try Refresh."));error(e)}}finally{clearTimeout(timer)}}
async function togglePostReaction(id,type,likes=[],dislikes=[],refreshFn=posts){if(!S.user)return msg("Please sign in to react.",true);try{const state=await reactionState("post_reactions",id,likes,dislikes),wasActive=(type==="like"?state.likes:state.dislikes).includes(S.user.uid),nextType=wasActive?"none":type;await saveUserReaction("post_reactions",id,nextType);await refreshFn()}catch(e){error(e)}}
const savedKey=()=>"unitary_saved_"+S.user.uid;
const savedReelsKey=()=>"unitary_saved_reels_"+S.user.uid;
function bookmark(id){try{let a=JSON.parse(localStorage.getItem(savedKey())||"[]");if(!a.includes(id))a.push(id);localStorage.setItem(savedKey(),JSON.stringify(a));msg("Post saved on this device.")}catch(e){error(e)}}
function toggleReelSave(id,button){try{let a=JSON.parse(localStorage.getItem(savedReelsKey())||"[]"),saving=!a.includes(id);a=saving?[...a,id]:a.filter(x=>x!==id);localStorage.setItem(savedReelsKey(),JSON.stringify(a));if(button){button.classList.toggle("is-bookmark",saving);button.setAttribute("aria-pressed",String(saving))}msg(saving?"Reel saved on this device.":"Reel removed from saved items.")}catch(e){error(e)}}
async function saved(){let box=$("savedContainer");box.replaceChildren();try{let postsSaved=JSON.parse(localStorage.getItem(savedKey())||"[]"),reelsSaved=JSON.parse(localStorage.getItem(savedReelsKey())||"[]");if(!postsSaved.length&&!reelsSaved.length){box.append(txt("p","No saved posts or Reels yet."));return}for(let id of postsSaved){try{let d=await db().collection("posts").doc(id).get();if(d.exists)render(d.id,d.data(),box)}catch(e){console.warn("Could not load saved post",id,e)}}for(let id of reelsSaved){try{let d=await db().collection("reels").doc(id).get();if(!d.exists)continue;let data=d.data(),card=document.createElement("article");card.className="post saved-reel-item";card.append(txt("h3","Saved Reel · "+(data.author||"Unitary member")));if(data.caption)card.append(txt("p",data.caption));let video=document.createElement("video");video.className="saved-reel-preview";video.controls=true;video.playsInline=true;video.preload="metadata";video.muted=true;card.append(video);mediaUrl(data.url).then(url=>video.src=url).catch(error);card.append(safeButton("Remove from saved",()=>{toggleReelSave(id,null);card.remove();if(!box.children.length)box.append(txt("p","No saved posts or Reels yet."))},"text-btn small"));box.append(card)}catch(e){console.warn("Could not load saved Reel",id,e)}}}catch(e){error(e)}}
async function search(){let q=val("searchInput").toLowerCase(),box=$("searchResults");box.replaceChildren();if(!q)return box.append(txt("p","Enter a search term."));try{let s=await db().collection("posts").orderBy("createdAt","desc").limit(80).get(),n=0;s.forEach(d=>{let x=d.data();if((x.visibility!=="unpublished"||x.uid===S.user.uid)&&((x.text||"").toLowerCase().includes(q)||(x.author||"").toLowerCase().includes(q))){render(d.id,x,box);n++}});if(!n)box.append(txt("p","No matches in the latest posts."))}catch(e){error(e)}}
let activeChannelId=null;
let channelLiveKitRoom=null;
let channelLiveKitRole=null;
let channelCameraFacingMode="user";
async function getChannelLiveToken(channelId,role){
 const jwt=(await window.UNITARY_APPWRITE.account.createJWT()).jwt;
 const response=await fetch("https://xyjpstrnyeiqhbajkxbs.supabase.co/functions/v1/unitary-livekit",{
  method:"POST",
  headers:{Authorization:"Bearer "+jwt,apikey:"sb_publishable_ivrgL8JNJQSWOGZCnihbMw_qbcf2bKD","Content-Type":"application/json"},
  body:JSON.stringify({channelId:String(channelId),role})
 });
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||"The live stream service could not create an access token.");
 return data;
}
function appendChannelLiveChat(author,message,at){
 const box=$("channelLiveChatMessages");if(!box)return;
 const item=document.createElement("article");item.className="channel-live-chat-message";
 const heading=txt("b",author||"Channel member");
 const time=txt("small",new Date(at||Date.now()).toLocaleTimeString());
 const body=txt("p",message);
 item.append(heading,time,body);box.append(item);
 while(box.children.length>80)box.firstElementChild.remove();
 box.scrollTop=box.scrollHeight;
}
function clearChannelLiveStage(){
 const remote=$("channelRemoteMedia");if(remote)remote.replaceChildren();
 const switchButton=$("channelCameraSwitchBtn");if(switchButton)switchButton.classList.add("hidden");
 channelCameraFacingMode="user";
 const local=$("channelLocalVideo");if(local){local.srcObject=null;local.removeAttribute("src");}
 const chat=$("channelLiveChatMessages");if(chat)chat.replaceChildren();
 $("channelLiveStage")?.classList.add("hidden");
}
async function switchChannelCamera(){
 if(channelLiveKitRole!=="publisher"||!channelLiveKitRoom)return msg("Camera switching is available to the broadcaster only.",true);
 const button=$("channelCameraSwitchBtn");if(button)button.disabled=true;
 try{
  const room=channelLiveKitRoom;
  const publication=[...room.localParticipant.videoTrackPublications.values()].find(item=>item.track);
  if(!publication?.track)throw new Error("The broadcast camera is not ready yet.");
  const track=publication.track;
  const settings=track.mediaStreamTrack?.getSettings?.()||{};
  const current=settings.facingMode||channelCameraFacingMode;
  const next=current==="environment"?"user":"environment";
  const devices=(await navigator.mediaDevices.enumerateDevices()).filter(device=>device.kind==="videoinput");
  if(devices.length<2)throw new Error("Chrome is exposing only one camera to this page.");
  const wanted=next==="user"?/front|user|facetime|self/i:/back|rear|environment|world/i;
  const opposite=next==="user"?/back|rear|environment|world/i:/front|user|facetime|self/i;
  let target=devices.find(device=>device.deviceId!==settings.deviceId&&wanted.test(device.label));
  if(!target)target=devices.find(device=>device.deviceId!==settings.deviceId&&opposite.test(device.label));
  if(!target)target=devices.find(device=>device.deviceId!==settings.deviceId);
  if(!target)throw new Error("No alternate camera is available.");
  if(typeof room.switchActiveDevice==="function"){
   await room.switchActiveDevice("videoinput",target.deviceId,true);
  }else{
   await track.restartTrack({deviceId:{exact:target.deviceId}});
  }
  const updated=[...room.localParticipant.videoTrackPublications.values()].find(item=>item.track);
  const after=updated?.track?.mediaStreamTrack?.getSettings?.()||{};
  if(after.deviceId&&settings.deviceId&&after.deviceId===settings.deviceId)throw new Error("The browser kept the same camera.");
  channelCameraFacingMode=next;
  if(button)button.textContent=next==="environment"?"Switch to front camera":"Switch to rear camera";
  msg(next==="environment"?"Switched to the rear camera.":"Switched to the front camera.");
 }catch(err){
  msg(err?.message==="Chrome is exposing only one camera to this page."?err.message:"Camera switch failed. Check that Chrome has camera permission and that your phone exposes both cameras.",true);
  console.warn("Unitary camera switch failed:",err);
 }finally{if(button)button.disabled=false}
}
async function connectChannelLive(role){
 if(!activeChannelId)throw new Error("Open a channel first.");
 if(channelLiveKitRoom)throw new Error("A live stream is already open on this device.");
 const data=await getChannelLiveToken(activeChannelId,role);
 const {Room,RoomEvent}=await getLiveKit();
 const room=new Room({adaptiveStream:true,dynacast:true});
 room.on(RoomEvent.TrackSubscribed,(track)=>{
  const element=track.attach();
  element.autoplay=true;element.playsInline=true;
  if(track.kind==="video")element.className="channel-live-remote-video";
  else element.className="channel-live-remote-audio";
  $("channelRemoteMedia")?.append(element);
 });
 room.on(RoomEvent.TrackUnsubscribed,track=>track.detach().forEach(element=>element.remove()));
 room.on(RoomEvent.DataReceived,(payload,participant)=>{
  if(participant?.identity===S.user.uid)return;
  try{
   const packet=JSON.parse(new TextDecoder().decode(payload));
   if(typeof packet.text==="string"&&packet.text.trim())appendChannelLiveChat(packet.author||"Channel member",packet.text,packet.at);
  }catch(_){}
 });
 room.on(RoomEvent.Disconnected,()=>{
  if(channelLiveKitRoom===room){
   const wasPublisher=channelLiveKitRole==="publisher";
   channelLiveKitRoom=null;channelLiveKitRole=null;clearChannelLiveStage();
   if(wasPublisher&&activeChannelId){db().collection("channels").doc(activeChannelId).update({isLive:false,liveUpdatedAt:stamp()}).catch(console.warn);}
  }
 });
 try{
  await room.connect(data.serverUrl,data.token);
  if(role==="publisher"){
   await room.localParticipant.setMicrophoneEnabled(true);
   await room.localParticipant.setCameraEnabled(true);
   const publication=[...room.localParticipant.videoTrackPublications.values()].find(item=>item.track);
   if(publication?.track){
    publication.track.attach($("channelLocalVideo"));
    const facing=publication.track.mediaStreamTrack?.getSettings?.().facingMode;
    channelCameraFacingMode=facing==="environment"?"environment":"user";
   }
   const switchButton=$("channelCameraSwitchBtn");if(switchButton){switchButton.classList.remove("hidden");switchButton.textContent=channelCameraFacingMode==="environment"?"Switch to front camera":"Switch to rear camera";}
  }
  channelLiveKitRoom=room;channelLiveKitRole=role;
  $("channelLiveStage").classList.remove("hidden");
  $("channelLocalVideo").classList.toggle("hidden",role!=="publisher");
  $("channelCameraSwitchBtn")?.classList.toggle("hidden",role!=="publisher");
  $("channelRemoteMedia").classList.toggle("hidden",role==="publisher");
  $("channelLiveStatus").textContent=role==="publisher"?"You are live. Subscribers can now watch and chat.":"You are watching this channel live.";
  $("channelLiveChatMessages").replaceChildren();
  appendChannelLiveChat("Unitary","Live chat is open. Messages here are not saved.",Date.now());
  return room;
 }catch(error){
  await room.disconnect().catch(()=>{});
  throw error;
 }
}
async function startChannelBroadcast(){
 const ref=db().collection("channels").doc(activeChannelId),snap=await ref.get();
 if(!snap.exists||snap.data().uid!==S.user.uid)throw new Error("Only the channel owner can start a broadcast.");
 if(snap.data().isLive)throw new Error("This channel is already marked live. End the existing broadcast first.");
 await connectChannelLive("publisher");
 try{
  await ref.update({isLive:true,liveUpdatedAt:stamp()});
  msg("Your live broadcast has started.");
  await openChannel(activeChannelId);await loadChannels();
 }catch(error){
  const room=channelLiveKitRoom;channelLiveKitRoom=null;channelLiveKitRole=null;
  if(room)await room.disconnect().catch(()=>{});
  clearChannelLiveStage();throw error;
 }
}
async function joinChannelBroadcast(){
 if(!activeChannelId)return;
 await connectChannelLive("viewer");
}
async function endChannelBroadcast(){
 const id=activeChannelId;if(!id)return;
 const ref=db().collection("channels").doc(id),snap=await ref.get();
 if(!snap.exists||snap.data().uid!==S.user.uid)throw new Error("Only the channel owner can end this broadcast.");
 await ref.update({isLive:false,liveUpdatedAt:stamp()});
 const room=channelLiveKitRoom;channelLiveKitRoom=null;channelLiveKitRole=null;
 if(room)await room.disconnect().catch(()=>{});
 clearChannelLiveStage();msg("Your live broadcast has ended.");
 await openChannel(id);await loadChannels();
}
async function leaveChannelBroadcast(){
 if(channelLiveKitRole==="publisher")return endChannelBroadcast();
 const room=channelLiveKitRoom;channelLiveKitRoom=null;channelLiveKitRole=null;
 if(room)await room.disconnect().catch(()=>{});
 clearChannelLiveStage();msg("You left the live stream.");
}
async function sendChannelLiveChat(event){
 event.preventDefault();const input=$("channelLiveChatInput"),message=(input?.value||"").trim();
 if(!message)return;
 if(!channelLiveKitRoom)return msg("Join the live stream before chatting.",true);
 try{
  const packet={text:message.slice(0,500),author:S.user.displayName||"Unitary member",at:Date.now()};
  await channelLiveKitRoom.localParticipant.publishData(new TextEncoder().encode(JSON.stringify(packet)),{reliable:true});
  appendChannelLiveChat(packet.author,packet.text,packet.at);input.value="";
 }catch(err){error(err)}
}

async function createChannel(e){
 e.preventDefault();const name=val("channelName").trim(),category=val("channelCategory"),description=val("channelDescription").trim();if(!name)return;
 try{
  const slug=name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,55);
  const created=await db().collection("channels").add({uid:S.user.uid,owner:S.user.uid,name,slug,category,description,isLive:false,subscriberCount:0,createdAt:stamp()});
  $("channelCreateForm").reset();msg("Your channel has been created.");await loadChannels();await openChannel(created.id);
 }catch(err){error(err)}
}
async function loadChannels(){
 const box=$("channelsContainer");if(!box||!S.user)return;box.replaceChildren(txt("p","Loading channels…"));
 try{
  const [channels,subs]=await Promise.all([db().collection("channels").orderBy("createdAt","desc").limit(100).get(),db().collection("channel_subscriptions").where("uid","==",S.user.uid).limit(200).get()]);
  const following=new Set(subs.docs.map(x=>String(x.data().channelId)));
  box.replaceChildren();if(channels.empty)box.append(txt("p","No channels yet. Create the first one."));
  channels.forEach(doc=>{const d=doc.data(),card=document.createElement("article");card.className="post channel-card";const heading=txt("h3",d.name||"Untitled channel");card.append(heading,txt("small",(d.category||"Channel")+(d.isLive?" · 🔴 LIVE":"")),txt("p",d.description||""));const actions=document.createElement("div");actions.className="channel-actions";actions.append(safeButton("View channel",()=>openChannel(doc.id),"btn small"));if(d.uid!==S.user.uid)actions.append(safeButton(following.has(doc.id)?"Following":"Subscribe",()=>toggleChannelSubscription(doc.id,following.has(doc.id)),"btn outline small"));card.append(actions);box.append(card)});
 }catch(e){box.replaceChildren(txt("p","Channels could not be loaded."));error(e)}
}
async function toggleChannelSubscription(channelId,isFollowing){
 try{const id=String(channelId)+"_"+S.user.uid,ref=db().collection("channel_subscriptions").doc(id);if(isFollowing)await ref.delete();else await ref.set({channelId:String(channelId),uid:S.user.uid,createdAt:stamp()},{merge:true});msg(isFollowing?"You unsubscribed from this channel.":"You subscribed to this channel.");await loadChannels();if(activeChannelId===String(channelId))await openChannel(channelId)}catch(e){error(e)}
}
async function openChannel(id){
 activeChannelId=String(id);try{
  const ref=db().collection("channels").doc(activeChannelId),snap=await ref.get();if(!snap.exists)throw Error("Channel not found.");const d=snap.data(),owner=d.uid===S.user.uid;
  $("channelDirectory").classList.add("hidden");$("channelDetail").classList.remove("hidden");
  const head=$("channelHeader");head.replaceChildren(txt("h2",d.name||"Channel"),txt("p",(d.category||"Channel")+(d.isLive?" · 🔴 LIVE NOW":"")),txt("p",d.description||""),txt("small","Loading subscribers…"));
  const subs=await db().collection("channel_subscriptions").where("channelId","==",activeChannelId).limit(500).get();
  head.lastChild.textContent=subs.size+" subscribers";const ownSub=subs.docs.some(x=>x.data().uid===S.user.uid);
  if(!owner)head.append(safeButton(ownSub?"Unsubscribe":"Subscribe",()=>toggleChannelSubscription(activeChannelId,ownSub),"btn"));
  $("channelOwnerTools").classList.toggle("hidden",!owner);
  $("channelLiveToggle").textContent=d.isLive?"End live stream":"Start live stream";
  $("channelJoinLive").classList.toggle("hidden",owner||!ownSub||!d.isLive);
  $("channelJoinLive").onclick=()=>joinChannelBroadcast().catch(error);
  $("channelLiveStage").classList.toggle("hidden",!channelLiveKitRoom);
  const box=$("channelPosts");box.replaceChildren(txt("p","Loading channel updates…"));
  const posts=await db().collection("channel_posts").where("channelId","==",activeChannelId).orderBy("createdAt","desc").limit(100).get();box.replaceChildren();if(posts.empty)box.append(txt("p","No updates yet."));
  posts.forEach(p=>{const x=p.data(),card=document.createElement("article");card.className="post channel-post";if(x.text)card.append(txt("p",x.text));if(x.mediaType?.startsWith("video/")){const v=document.createElement("video");v.controls=true;v.playsInline=true;v.preload="metadata";mediaUrl(x.media).then(url=>v.src=url).catch(error);card.append(v)}else if(x.mediaType?.startsWith("audio/")){const a=document.createElement("audio");a.controls=true;mediaUrl(x.media).then(url=>a.src=url).catch(error);card.append(a)}else if(x.mediaType?.startsWith("image/")){const img=document.createElement("img");img.alt="Channel update";mediaUrl(x.media).then(url=>img.src=url).catch(error);card.append(img)}card.append(txt("small",new Date(x.createdAt?.toDate?x.createdAt.toDate():x.createdAt).toLocaleString()));box.append(card)});
 }catch(e){error(e)}
}
async function publishChannelPost(e){
 e.preventDefault();if(!activeChannelId)return;const textValue=val("channelPostText"),file=$("channelPostMedia").files?.[0];if(!textValue&&!file)return msg("Write an update or choose media.",true);
 const btn=$("channelPostForm").querySelector('button[type="submit"]');btn.disabled=true;
 try{const ch=await db().collection("channels").doc(activeChannelId).get();if(!ch.exists||ch.data().uid!==S.user.uid)throw Error("Only the channel owner can publish here.");let media="",mediaType="";if(file){mediaType=detectMediaType(file);if(!mediaType)throw Error("Choose a supported photo, video or audio file.");media=await upload(file,"posts",50,null,mediaType)}
 await db().collection("channel_posts").add({channelId:activeChannelId,uid:S.user.uid,author:S.user.displayName||"Channel owner",text:textValue,media,mediaType,createdAt:stamp()});$("channelPostForm").reset();msg("Channel update published.");await openChannel(activeChannelId)
 }catch(e){error(e)}finally{btn.disabled=false}
}
async function toggleChannelLive(){
 if(!activeChannelId)return;
 try{
  const snap=await db().collection("channels").doc(activeChannelId).get();
  if(!snap.exists||snap.data().uid!==S.user.uid)throw Error("Only the channel owner can control this broadcast.");
  if(channelLiveKitRole==="publisher"||snap.data().isLive)await endChannelBroadcast();
  else await startChannelBroadcast();
 }catch(e){error(e)}
}
async function makeCommunity(e){
 e.preventDefault();const name=val("communityName");if(!name)return;
 try{
  const created=await db().collection("communities").add({name,owner:S.user.uid,createdAt:stamp()});
  await db().collection("community_members").doc(String(created.id)+"_"+S.user.uid).set({communityId:String(created.id),userId:S.user.uid,uid:S.user.uid,role:"owner",joinedAt:stamp()},{merge:true});
  $("communityForm").reset();msg("Community created.");await communities();await openCommunity(created.id);
 }catch(err){error(err);await communities()}
}
async function communities(){
 activeCommunityId=null;$("communityDetail")?.classList.add("hidden");$("communityListView")?.classList.remove("hidden");
 const box=$("communitiesContainer");if(!box)return;box.replaceChildren(txt("p","Loading communities…"));loadCommunityNotifications();
 try{
  const snap=await db().collection("communities").orderBy("createdAt","desc").limit(100).get(),docs=snap.docs;
  const searchInput=$("communitySearchInput");
  const paint=()=>{
   const q=(searchInput?.value||"").trim().toLowerCase();
   const matches=docs.filter(doc=>{const d=doc.data();return !q||(String(d.name||"").toLowerCase().includes(q)||String(d.description||"").toLowerCase().includes(q))});
   box.replaceChildren();
   if(!matches.length){box.append(txt("p",q?"No communities match your search.":"No communities yet. Create the first one."));return}
   matches.forEach(doc=>{
    const data=doc.data(),card=document.createElement("article");card.className="post community-card";
    card.append(txt("h3",data.name||"Community"));
    if(data.description)card.append(txt("p",data.description));
    card.append(safeButton("Open community",()=>openCommunity(doc.id),"btn small"));
    box.append(card);
   });
  };
  const searchButton=$("communitySearchBtn");
  if(searchInput){
   searchInput.oninput=paint;
   searchInput.onkeydown=event=>{if(event.key==="Enter"){event.preventDefault();paint();}};
  }
  if(searchButton)searchButton.onclick=paint;
  paint();
 }catch(err){box.replaceChildren(txt("p","Communities could not be loaded."));error(err)}
}
async function notifyCommunityMembers(communityId,communityName,eventId,kind,actorUid,actorName,excerpt=""){
 try{
  const members=await db().collection("community_members").where("communityId","==",String(communityId)).limit(100).get();
  const recipients=new Set(members.docs.map(doc=>String(doc.data().userId||doc.data().uid||"")).filter(uid=>uid&&uid!==actorUid));
  await Promise.all([...recipients].map(uid=>db().collection("notifications").doc("community_"+String(eventId)+"_"+uid).set({
   uid,type:"community_"+kind,title:kind==="post"?"New community post":"New community comment",
   message:actorName+" "+(kind==="post"?"published in ":"commented in ")+communityName,
   excerpt:String(excerpt||"").slice(0,180),communityId:String(communityId),communityName:String(communityName||"Community"),
   actorUid:String(actorUid),actorName:String(actorName||"A member"),read:false,createdAt:stamp()
  },{merge:true})));
 }catch(err){console.warn("Community notification delivery was unavailable.",err)}
}
async function loadMessageNotifications(){
 const box=$("messageNotifications");if(!box||!S.user)return;
 box.replaceChildren(txt("p","Loading message alerts…"));
 try{
  const snap=await db().collection("notifications").where("uid","==",S.user.uid).orderBy("createdAt","desc").limit(40).get();
  const items=snap.docs.filter(doc=>doc.data().type==="private_message");
  box.replaceChildren();
  const unread=items.filter(doc=>!doc.data().read).length;
  const badge=$("messageNotificationCount");
  if(badge){badge.textContent=unread?String(unread):"";badge.classList.toggle("hidden",!unread);badge.setAttribute("aria-label",unread+" unread message alerts");}
  if(!items.length){box.append(txt("p","No new message alerts yet."));return}
  items.forEach(doc=>{
   const d=doc.data();
   const button=safeButton((d.read?"":"● ")+(d.title||"New message")+" — "+(d.message||"You received a message")+(d.excerpt?" · "+d.excerpt:""),async()=>{
    button.disabled=true;
    try{
     if(!d.read)await db().collection("notifications").doc(doc.id).update({read:true});
     const userSnap=await db().collection("users").doc(String(d.senderId||"")).get();
     const username=userSnap.exists?String(userSnap.data().username||""):"";
     if(!username)throw Error("The sender's username could not be found.");
     nav("messages");await openInboxConversation(username);await loadMessageNotifications();
    }catch(err){error(err);button.disabled=false}
   },"community-notification"+(d.read?"":" unread"));
   box.append(button);
  });
 }catch(err){box.replaceChildren(txt("p","Message alerts could not be loaded."));console.warn("Could not load message notifications",err)}
}
async function loadCommunityNotifications(){
 const box=$("communityNotifications");if(!box||!S.user)return;
 box.replaceChildren(txt("p","Loading community activity…"));
 try{
  const snap=await db().collection("notifications").where("uid","==",S.user.uid).orderBy("createdAt","desc").limit(30).get();
  box.replaceChildren();
  const items=snap.docs.filter(doc=>String(doc.data().type||"").startsWith("community_"));
  if(!items.length){box.append(txt("p","No community activity yet."));return}
  items.forEach(doc=>{
   const data=doc.data(),button=safeButton((data.read?"":"● ")+(data.title||"Community activity")+" — "+(data.message||data.communityName||"Open community"),async()=>{
    button.disabled=true;
    try{if(!data.read)await db().collection("notifications").doc(doc.id).update({read:true});await openCommunity(data.communityId)}
    catch(err){error(err);button.disabled=false}
   },"community-notification"+(data.read?"":" unread"));
   if(data.excerpt)button.title=data.excerpt;
   box.append(button);
  });
 }catch(err){box.replaceChildren(txt("p","Community activity could not be loaded."));console.warn("Could not load community notifications",err)}
}
async function openCommunity(id){
 const panel=$("communityDetail");if(!panel||!S.user)return;
 try{
  activeCommunityId=String(id);const snap=await db().collection("communities").doc(activeCommunityId).get();
  if(!snap.exists)throw Error("This community could not be found.");
  const community=snap.data(),owner=community.owner===S.user.uid;
  $("communityDetailTitle").textContent=community.name||"Community";
  $("communityDetailDescription").textContent=community.description||"A place to share ideas and connect.";
  $("communityListView").classList.add("hidden");panel.classList.remove("hidden");
  const memberRef=db().collection("community_members").doc(activeCommunityId+"_"+S.user.uid);
  let membership=await memberRef.get(),isMember=membership.exists;
  if(owner&&!isMember){await memberRef.set({communityId:activeCommunityId,userId:S.user.uid,uid:S.user.uid,role:"owner",joinedAt:stamp()},{merge:true});isMember=true}
  const memberSnap=await db().collection("community_members").where("communityId","==",activeCommunityId).limit(100).get();
  $("communityMemberCount").textContent=memberSnap.size+" member"+(memberSnap.size===1?"":"s");
  const action=$("communityMembershipBtn");action.textContent=owner?"Community owner":isMember?"Leave community":"Join community";action.disabled=owner;
  $("communityPostForm").classList.toggle("hidden",!isMember);
  $("communityJoinHint").textContent=isMember?"Members can publish posts and join discussions.":"Join this community to publish posts and join discussions.";
  const postBox=$("communityPosts");postBox.replaceChildren(txt("p","Loading community posts…"));
  const postsSnap=await db().collection("posts").where("communityId","==",activeCommunityId).orderBy("createdAt","desc").limit(50).get();
  postBox.replaceChildren();
  if(postsSnap.empty)postBox.append(txt("p","No posts in this community yet. Be the first to share."));
  postsSnap.forEach(post=>render(post.id,post.data(),postBox,()=>openCommunity(activeCommunityId)));
  action.onclick=async()=>{
   action.disabled=true;
   try{
    if(isMember){await memberRef.delete();msg("You left the community.")}
    else{await memberRef.set({communityId:activeCommunityId,userId:S.user.uid,uid:S.user.uid,role:"member",joinedAt:stamp()},{merge:true});msg("You joined the community.")}
    await openCommunity(activeCommunityId);
   }catch(err){error(err);action.disabled=false}
  };
 }catch(err){error(err);panel.classList.add("hidden");$("communityListView").classList.remove("hidden")}
}
async function publishCommunityPost(e){
 e.preventDefault();const text=val("communityPostText"),file=$("communityPostMedia")?.files?.[0];if((!text&&!file)||!activeCommunityId)return msg("Write something or choose a photo/video.",true);
 const submit=$("communityPostForm").querySelector('button[type="submit"]');if(submit)submit.disabled=true;
 try{
  const membership=await db().collection("community_members").doc(activeCommunityId+"_"+S.user.uid).get();
  if(!membership.exists)throw Error("Join this community before publishing.");
  const community=await db().collection("communities").doc(activeCommunityId).get();
  if(!community.exists)throw Error("This community no longer exists.");
  const media=[];
  if(file){
   if(!/^(image|video)\//.test(file.type))throw Error("Choose a photo or video file.");
   if(file.size>50*1024*1024)throw Error("Community photos and videos must be 50 MB or smaller.");
   media.push({storagePath:await upload(file,"posts",50),type:file.type,name:file.name});
  }
  const communityName=community.data().name||"Community";
  const created=await db().collection("posts").add({uid:S.user.uid,author:S.user.displayName||"Unitary member",text,media,likes:[],dislikes:[],communityId:activeCommunityId,communityName,createdAt:stamp()});
  notifyCommunityMembers(activeCommunityId,communityName,"post_"+created.id,"post",S.user.uid,S.user.displayName||"A member",text);
  $("communityPostForm").reset();msg("Your community post was published.");await openCommunity(activeCommunityId);
 }catch(err){error(err)}finally{if(submit)submit.disabled=false}
}
function messageTime(value){
 const date=value?.toDate?value.toDate():value instanceof Date?value:new Date(value||0);
 return Number.isNaN(date.getTime())?0:date.getTime();
}
function messagePreview(data){
 if(data.text)return String(data.text).trim().slice(0,90);
 if(data.gift?.id)return (data.gift.emoji||"🎁")+" "+(data.gift.label||"Gift");
 if(data.attachment?.type==="image/gif")return "GIF";
 if(data.attachment)return "Attachment";
 return "Message";
}
function showMessageInbox(){
 const inbox=$("messageInboxPanel"),conversation=$("messageConversationPanel");
 if(inbox)inbox.classList.remove("hidden");
 if(conversation)conversation.classList.add("hidden");
}
function showMessageComposer(){
 const inbox=$("messageInboxPanel"),conversation=$("messageConversationPanel");
 if(inbox)inbox.classList.add("hidden");
 if(conversation)conversation.classList.remove("hidden");
 $("recipientUsername")?.focus();
}
async function openInboxConversation(username){
 if(!username)return;
 $("recipientUsername").value="@"+username;
 showMessageComposer();
 await loadMessages();
}

function filterConversationInbox(){const query=val("conversationSearch").toLowerCase();document.querySelectorAll("#conversationInbox .dm-inbox-row").forEach(row=>{row.hidden=!row.textContent.toLowerCase().includes(query)});}
async function loadConversationInbox(){
 const box=$("conversationInbox");if(!box||!S.user)return;
 box.replaceChildren(txt("p","Loading conversations…"));
 try{
  const chats=await db().collection("chats").where("participants","array-contains",S.user.uid).limit(100).get();
  const ordered=chats.docs.map(doc=>({id:doc.id,data:doc.data()})).filter(item=>Array.isArray(item.data.participants)&&item.data.participants.length===2).sort((a,b)=>messageTime(b.data.lastMessageAt)-messageTime(a.data.lastMessageAt));
  if(!ordered.length){box.replaceChildren(txt("p","No conversations yet. Start a new message to connect with someone."));return}
  const unreadBySender=new Map();
  try{
   const alerts=await db().collection("notifications").where("uid","==",S.user.uid).limit(100).get();
   alerts.docs.forEach(doc=>{const d=doc.data();if(d.type==="private_message"&&!d.read&&d.senderId)unreadBySender.set(String(d.senderId),(unreadBySender.get(String(d.senderId))||0)+1)});
  }catch(e){console.warn("Unread conversation counts could not be loaded.",e)}
  const profiles=await Promise.all(ordered.map(async item=>{
   const other=String(item.data.participants.find(uid=>String(uid)!==String(S.user.uid))||"");
   try{const snap=await db().collection("users").doc(other).get();return {item,other,profile:snap.exists?snap.data():{}}}
   catch(e){return {item,other,profile:{}}}
  }));
  box.replaceChildren();
  profiles.forEach(({item,other,profile})=>{
   const username=String(profile.username||"");
   const name=String(profile.displayName||profile.name||"Unitary member");
   const unread=unreadBySender.get(other)||0;
   const row=safeButton("",()=>{if(username)openInboxConversation(username);else msg("This member's username is unavailable. Refresh their profile and try again.",true)},"dm-inbox-row"+(unread?" unread":""));
   const avatar=document.createElement("span");avatar.className="dm-inbox-avatar";
   if(profile.photoURL){mediaUrl(profile.photoURL).then(url=>{avatar.style.backgroundImage="url("+JSON.stringify(url)+")";avatar.textContent=""}).catch(()=>{avatar.textContent=name.charAt(0).toUpperCase()})}
   else avatar.textContent=name.charAt(0).toUpperCase();
   const details=document.createElement("span");details.className="dm-inbox-details";
   const top=document.createElement("span");top.className="dm-inbox-top";
   const title=document.createElement("strong");title.textContent=name+(username?"  @"+username:"");
   const time=messageTime(item.data.lastMessageAt),when=document.createElement("small");when.textContent=time?new Date(time).toLocaleDateString([], {month:"short",day:"numeric"}):"";
   top.append(title,when);
   const bottom=document.createElement("span");bottom.className="dm-inbox-bottom";
   const preview=document.createElement("span");preview.textContent=(item.data.lastSenderId===S.user.uid?"You: ":"")+(item.data.lastMessage||"Message");
   bottom.append(preview);
   if(unread){const badge=document.createElement("span");badge.className="dm-unread-dot";badge.textContent=unread>9?"9+":String(unread);bottom.append(badge)}
   details.append(top,bottom);row.append(avatar,details);box.append(row);
  });
 }catch(e){box.replaceChildren(txt("p","Your conversations could not be loaded. Refresh and try again."));console.warn("Could not load DM inbox",e)}
}
async function paintPrivateMessages(snapshot,chatId){
 const box=$("messagesContainer");if(!box)return;
 const token=++privateChatRenderToken;box.replaceChildren();
 if(snapshot.empty)box.append(txt("p","No messages yet."));
 for(const d of snapshot.docs){
  if(token!==privateChatRenderToken||privateChatId!==chatId)return;
  const x=d.data(),p=txt("p",x.text||"");
  p.className="message-bubble"+(x.from===S.user.uid?" mine":"");
  const sentAt=messageTime(x.createdAt);if(sentAt){const time=txt("small",new Date(sentAt).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}));time.className="dm-message-time";p.append(time)}
  box.append(p);
  if(x.sharedPost?.postId){
   const shared=document.createElement("article");shared.className="shared-post-message";
   shared.append(txt("strong",x.sharedPost.author||"Shared post"));
   if(x.sharedPost.text)shared.append(txt("p",x.sharedPost.text));
   const firstMedia=Array.isArray(x.sharedPost.media)?x.sharedPost.media.find(item=>item.storagePath&&item.type?.startsWith("image/")):null;
   if(firstMedia){const preview=document.createElement("img");preview.alt="Shared post preview";preview.loading="lazy";mediaUrl(firstMedia.storagePath).then(url=>preview.src=url).catch(()=>{});shared.append(preview)}
   shared.append(safeButton("View shared post",()=>viewSharedPost(x.sharedPost.postId,box),"btn outline small"));
   box.append(shared);
  }
  if(x.gift?.id){
   const gift=document.createElement("article");gift.className="chat-gift-card";
   gift.append(txt("span",x.gift.emoji||"🎁"),txt("strong",x.gift.label||"A gift"));
   gift.append(txt("small",x.from===S.user.uid?"You sent a gift":"Sent you a gift"));
   box.append(gift);
  }
  if(x.attachment?.path||x.attachment?.externalUrl){
   const url=x.attachment.externalUrl||await mediaUrl(x.attachment.path);
   if(token!==privateChatRenderToken||privateChatId!==chatId)return;
   if(x.attachment.type==="image/gif"){
    const gif=document.createElement("img");gif.src=url;gif.alt=x.attachment.name||"GIF message";gif.loading="lazy";gif.className="chat-gif";box.append(gif);
   }
   const link=txt("a",x.attachment.name||"Open attachment");link.href=url;link.target="_blank";link.rel="noopener noreferrer";link.className="text-btn";box.append(link);
  }
 }
 if(token===privateChatRenderToken&&privateChatId===chatId)box.scrollTop=box.scrollHeight;
}
async function resolveMessageRecipient(raw){
 const username=String(raw||"").trim().replace(/^@/,"").toLowerCase();
 if(!/^[a-z0-9_]{3,24}$/.test(username))throw Error("Enter a valid username (3–24 letters, numbers or underscores).");
 let uid="";
 const indexed=await db().collection("usernames").doc(username).get();
 if(indexed.exists)uid=String(indexed.data()?.uid||"");
 if(!uid){
  const matches=await db().collection("users").where("username","==",username).limit(2).get();
  if(matches.docs.length>1)throw Error("This username is duplicated. Please contact Unitary support.");
  if(matches.docs.length===1)uid=matches.docs[0].id;
 }
 if(!uid)throw Error("No Unitary account was found with the username @"+username+".");
 if(uid===S.user.uid)throw Error("You cannot message your own account.");
 const profile=await db().collection("users").doc(uid).get();
 if(!profile.exists||String(profile.data()?.username||"").toLowerCase()!==username)throw Error("That username could not be verified. Ask the person to check their current username.");
 return {uid,username};
}
async function loadMessages(){
 const raw=val("recipientUsername");
 if(!raw)return msg("Enter the recipient's unique username.",true);
 try{
  const recipient=await resolveMessageRecipient(raw),to=recipient.uid;
  const profileSnap=await db().collection("users").doc(to).get(),profile=profileSnap.exists?profileSnap.data():{};
  const title=String(profile.displayName||profile.name||"Unitary member"),handle="@"+recipient.username;
  if($("chatHeaderName"))$("chatHeaderName").textContent=title;
  if($("chatHeaderHandle"))$("chatHeaderHandle").textContent=handle;
  if($("chatHeaderAvatar")){const avatar=$("chatHeaderAvatar");avatar.textContent=title.charAt(0).toUpperCase();avatar.style.backgroundImage="";if(profile.photoURL){mediaUrl(profile.photoURL).then(url=>{avatar.style.backgroundImage="url("+JSON.stringify(url)+")";avatar.textContent=""}).catch(()=>{})}}
  const chatId=chat(S.user.uid,to),ref=db().collection("chats").doc(chatId).collection("messages").orderBy("createdAt").limit(100);
  $("recipientUsername").value="@"+recipient.username;
  if(privateChatId===chatId&&privateChatUnsub){
   try{await paintPrivateMessages(await ref.get(),chatId)}catch(e){error(e)}
   return;
  }
  if(privateChatUnsub){privateChatUnsub();privateChatUnsub=null}
  privateChatId=chatId;privateChatRenderToken++;
  const box=$("messagesContainer");if(box)box.replaceChildren(txt("p","Loading conversation with @"+recipient.username+"…"));
  try{
   privateChatUnsub=ref.onSnapshot(snapshot=>{paintPrivateMessages(snapshot,chatId).catch(error)},error);
  }catch(e){error(e)}
 }catch(e){error(e)}
}
async function send(e){
 e.preventDefault();const raw=val("recipientUsername"),t=val("messageInput"),file=$("messageAttachment")?.files[0],selectedGif=window.UNITARY_SELECTED_GIF;
 if(!raw||(!t&&!file&&!selectedGif))return msg("Enter a username and a message or attachment.",true);
 try{
  let recipient;
  try{recipient=await resolveMessageRecipient(raw);}
  catch(e){throw new Error("Could not verify the recipient username: "+(e?.message||"Appwrite lookup failed."));}
  const to=recipient.uid;
  let attachment=null;
  if(selectedGif)attachment={externalUrl:selectedGif.url,name:selectedGif.name||"GIF from GIPHY",type:"image/gif"};
  else if(file){
   if(file.type==="image/gif"&&file.size>10*1024*1024)throw Error("GIF files must be 10 MB or smaller.");
   let path;
   try{path=await upload(file,"chat",25,to);}
   catch(e){throw new Error("Chat attachment upload failed: "+(e?.message||"Storage request failed."));}
   attachment={path,name:file.name,type:file.type};
  }
  await db().collection("chats").doc(chat(S.user.uid,to)).collection("messages").add({from:S.user.uid,to,text:t,attachment,fromName:S.user.displayName||S.user.name||"Unitary member",createdAt:stamp()});
  $("recipientUsername").value="@"+recipient.username;
  $("messageInput").value="";if($("messageAttachment"))$("messageAttachment").value="";window.UNITARY_SELECTED_GIF=null;await loadMessages();await loadConversationInbox();
 }catch(e){error(e)}
}
function filterVirtualGifts(){
 const query=val("giftSearch").trim().toLowerCase();
 const buttons=[...document.querySelectorAll("#giftPicker [data-gift]")];
 let visible=0;
 buttons.forEach(button=>{
  const match=button.textContent.toLowerCase().includes(query)||button.dataset.gift.toLowerCase().includes(query);
  button.hidden=!match;
  if(match)visible++;
 });
 const empty=$("giftSearchEmpty");
 if(empty){empty.classList.toggle("hidden",visible>0);empty.textContent=query?"No gifts match that search. Try another word.":"No gifts are available right now."}
}
async function sendVirtualGift(giftId){
 const gifts={
  flower:{id:"flower",emoji:"🌸",label:"A flower"},
  celebration:{id:"celebration",emoji:"🎉",label:"Celebration"},
  heart:{id:"heart",emoji:"💖",label:"A heart"},
  teddy:{id:"teddy",emoji:"🧸",label:"A teddy bear"},
  star:{id:"star",emoji:"⭐",label:"A star"},
  balloon:{id:"balloon",emoji:"🎈",label:"A balloon"}
 };
 const gift=gifts[giftId],raw=val("recipientUsername");
 if(!gift)return msg("Choose a valid gift.",true);
 if(!raw)return msg("Open a conversation before sending a gift.",true);
 try{
  const recipient=await resolveMessageRecipient(raw);
  await db().collection("chats").doc(chat(S.user.uid,recipient.uid)).collection("messages").add({
   from:S.user.uid,to:recipient.uid,text:"",gift,fromName:S.user.displayName||S.user.name||"Unitary member",createdAt:stamp()
  });
  $("giftPicker")?.classList.add("hidden");
  await loadMessages();await loadConversationInbox();
  msg("Gift sent to @"+recipient.username+".");
 }catch(e){error(e)}
}
async function sharePostPrivately(postId,postData){
 const raw=window.prompt("Enter the recipient's Unitary username (without or with @):");
 if(raw===null)return;
 try{
  const recipient=await resolveMessageRecipient(raw);
  const post=await db().collection("posts").doc(String(postId)).get();
  if(!post.exists)throw Error("This post is no longer available.");
  await db().collection("chats").doc(chat(S.user.uid,recipient.uid)).collection("messages").add({
   from:S.user.uid,to:recipient.uid,text:"",fromName:S.user.displayName||S.user.name||"Unitary member",
   sharedPost:{postId:String(postId)},createdAt:stamp()
  });
  msg("Post shared privately with @"+recipient.username+".");
  await loadConversationInbox();
 }catch(e){error(e)}
}
async function viewSharedPost(postId,container){
 try{
  const snap=await db().collection("posts").doc(String(postId)).get();
  if(!snap.exists)throw Error("The original post is no longer available.");
  render(snap.id,snap.data(),container,()=>loadMessages());
  container.scrollTop=container.scrollHeight;
 }catch(e){error(e)}
}
async function loadGiphy(mode="trending"){const box=$("giphyResults"),query=val("giphySearch").trim();if(mode==="search"&&!query){msg("Enter a GIF search first.",true);return}box.replaceChildren(txt("p","Loading GIFs…"));try{if(typeof window.UNITARY_GIPHY_REQUEST!=="function")throw Error("GIF service is not ready. Refresh Unitary and try again.");const result=await window.UNITARY_GIPHY_REQUEST({action:mode==="search"?"search":"trending",query});if(!result.ok)throw Error(result.error||"GIPHY could not load GIFs. Please try again.");const gifs=(result.data||[]).map(g=>({...g,images:{fixed_width:{url:g.fixedWidth},downsized:{url:g.downsized},original:{url:g.original}}}));box.replaceChildren();if(!gifs.length){box.append(txt("p","No GIFs found. Try another search."));return}gifs.forEach(gif=>{const image=document.createElement("img");image.src=gif.images?.fixed_width?.url||gif.images?.downsized?.url||gif.images?.original?.url;image.alt=gif.title||"GIF";image.loading="lazy";image.className="giphy-result";image.title="Select this GIF";image.onclick=()=>selectGiphyGif(gif);box.append(image)})}catch(e){box.replaceChildren(txt("p",e.message||"GIF search failed."));console.error(e)}}
async function selectGiphyGif(gif){try{let url=gif.images?.fixed_width?.url||gif.images?.downsized?.url||gif.images?.original?.url;if(!url)throw Error("This GIF is unavailable. Choose another.");window.UNITARY_SELECTED_GIF={url,name:(gif.title||"GIF from GIPHY").slice(0,100)};$("messageAttachment").value="";$("giphyPicker").classList.add("hidden");msg("GIF selected. Press Send to share it in your conversation.");$("messageInput").focus()}catch(e){error(e)}}

let privateChatUnsub=null,privateChatId=null,privateChatRenderToken=0;
let currentGroup=null,groupUnsub=null,callPC=null,callStream=null,callDocId=null,callRole=null,callUnsub=null,candidateUnsub=null,incomingUnsub=null,pendingIce=[];
let feedbackCallId=null,feedbackOtherUid=null,feedbackCallType="voice",feedbackRating=0,feedbackPromptForCallId=null;
let incomingRingtoneContext=null,incomingRingtoneTimer=null,incomingRingtoneEnabled=false,incomingRingingIds=new Set();
function stopIncomingRingtone(){
 if(incomingRingtoneTimer){clearInterval(incomingRingtoneTimer);incomingRingtoneTimer=null}
 if(incomingRingtoneContext){incomingRingtoneContext.close().catch(()=>{});incomingRingtoneContext=null}
}
function ringTonePulse(){
 const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
 if(!incomingRingtoneContext||incomingRingtoneContext.state==="closed")incomingRingtoneContext=new C();
 const ctx=incomingRingtoneContext;if(ctx.state==="suspended")ctx.resume().catch(()=>{});
 const now=ctx.currentTime;
 [0,0.34,0.68].forEach(offset=>{
  const osc=ctx.createOscillator(),gain=ctx.createGain();
  osc.type="sine";osc.frequency.setValueAtTime(880,now+offset);
  gain.gain.setValueAtTime(0.0001,now+offset);
  gain.gain.linearRampToValueAtTime(0.12,now+offset+0.025);
  gain.gain.setValueAtTime(0.12,now+offset+0.19);
  gain.gain.exponentialRampToValueAtTime(0.0001,now+offset+0.24);
  osc.connect(gain);gain.connect(ctx.destination);osc.start(now+offset);osc.stop(now+offset+0.25);
 });
}
function startIncomingRingtone(){
 if(!incomingRingtoneEnabled||incomingRingtoneTimer)return;
 try{ringTonePulse();incomingRingtoneTimer=setInterval(ringTonePulse,1900)}catch(e){console.warn("Ringtone unavailable:",e)}
}
function setIncomingRinging(ids){
 incomingRingingIds=new Set(ids);
 if(incomingRingingIds.size)startIncomingRingtone();else stopIncomingRingtone();
}
async function enableIncomingRingtone(){
 incomingRingtoneEnabled=true;
 try{
  const C=window.AudioContext||window.webkitAudioContext;
  if(!C)throw Error("This browser does not support ringtone audio.");
  if(!incomingRingtoneContext||incomingRingtoneContext.state==="closed")incomingRingtoneContext=new C();
  await incomingRingtoneContext.resume();ringTonePulse();
  $("enableCallRingtoneBtn").textContent="Call ringtone enabled";
  $("enableCallRingtoneBtn").disabled=true;
  if(incomingRingingIds.size)startIncomingRingtone();
 }catch(e){incomingRingtoneEnabled=false;msg("Could not enable ringtone audio in this browser. Check sound settings.",true)}
}

function safeButton(label,fn,cls="btn outline small"){let b=txt("button",label);b.type="button";b.className=cls;b.onclick=fn;return b}
async function createGroup(e){
 e.preventDefault();let name=val("groupName");if(!name)return;
 try{
  const created=await db().collection("groups").add({name,owner:S.user.uid,members:[S.user.uid],createdAt:stamp()});
  await db().collection("group_members").add({groupId:created.id,userId:S.user.uid,role:"owner",joinedAt:stamp()});
  $("groupForm").reset();msg("Group created.");await loadGroups();
 }catch(e){error(e)}
}
async function loadGroups(){
 let box=$("groupsContainer");if(!box)return;box.replaceChildren(txt("p","Loading groups…"));
 try{
  const [groupsSnap,membersSnap]=await Promise.all([
   db().collection("groups").orderBy("createdAt","desc").limit(60).get(),
   db().collection("group_members").limit(100).get()
  ]);
  const memberships=membersSnap.docs.map(d=>d.data());
  box.replaceChildren();
  if(groupsSnap.empty)box.append(txt("p","No groups yet. Create one to get started."));
  groupsSnap.forEach(doc=>{
   const d=doc.data(),groupMembers=memberships.filter(m=>m.groupId===doc.id);
   const card=document.createElement("article");card.className="post";
   card.append(txt("h3",d.name||"Group"),txt("p",groupMembers.length+" members"));
   const joined=groupMembers.some(m=>m.userId===S.user.uid);
   card.append(safeButton(joined?"Open group":"Join group",async()=>{
    try{
     if(!joined)await db().collection("group_members").add({groupId:doc.id,userId:S.user.uid,role:"member",joinedAt:stamp()});
     await openGroup(doc.id,d.name);
    }catch(e){error(e)}
   }));
   box.append(card);
  });
 }catch(e){error(e)}
}
async function openGroup(id,name){currentGroup=id;$("groupChatTitle").textContent=name||"Group chat";$("groupChatPanel").classList.remove("hidden");let box=$("groupMessages");box.replaceChildren(txt("p","Loading messages…"));if(groupUnsub)groupUnsub();groupUnsub=db().collection("groups").doc(id).collection("messages").orderBy("createdAt","asc").limit(100).onSnapshot(snap=>{box.replaceChildren();if(snap.empty)box.append(txt("p","No messages yet."));snap.forEach(d=>{let x=d.data(),p=txt("p",(x.from===S.user.uid?"You: ":((x.author||"Member")+": "))+(x.text||""));p.className="message-bubble"+(x.from===S.user.uid?" mine":"");box.append(p)});box.scrollTop=box.scrollHeight},error)}
async function sendGroupMessage(e){e.preventDefault();let t=val("groupMessageInput");if(!currentGroup||!t)return;try{await db().collection("groups").doc(currentGroup).collection("messages").add({from:S.user.uid,author:S.user.displayName||"Member",text:t,createdAt:stamp()});$("groupMessageInput").value=""}catch(e){error(e)}}
async function publishReel(e){e.preventDefault();const form=$("reelForm"),button=form.querySelector("button[type=submit],button:not([type])");if(button)button.disabled=true;try{const file=$("reelFile").files[0],caption=val("reelCaption");if(!file||!file.type.startsWith("video/"))throw Error("Choose a video file.");if(file.size>50*1024*1024)throw Error("Video must be 50 MB or smaller.");msg("Checking video details…");const objectUrl=URL.createObjectURL(file);let duration;try{duration=await new Promise((resolve,reject)=>{const v=document.createElement("video");v.preload="metadata";const timeout=setTimeout(()=>reject(Error("This phone could not read the video details. Try a different MP4 video.")),15000);v.onloadedmetadata=()=>{clearTimeout(timeout);resolve(v.duration)};v.onerror=()=>{clearTimeout(timeout);reject(Error("Could not read this video. Try a different MP4 video."))};v.src=objectUrl;v.load()})}finally{URL.revokeObjectURL(objectUrl)}if(!Number.isFinite(duration)||duration>90)throw Error("Reels must be 90 seconds or shorter.");msg("Uploading Reel video…");const url=await upload(file,"reels",50);msg("Saving your Reel…");await db().collection("reels").add({uid:S.user.uid,author:S.user.displayName||"Unitary member",caption,url,duration,createdAt:stamp(),likes:[]});form.reset();msg("Reel published successfully.");await loadReels()}catch(e){error(e)}finally{if(button)button.disabled=false}}
async function toggleReelLike(id,initialLikes,button){
 if(!S.user||!button||button.disabled)return;
 let current={likes:Array.isArray(initialLikes)?initialLikes:[],dislikes:[]};
 try{current=await reactionState("reel_reactions",id,initialLikes,[])}catch(e){error(e);return}
 const wasLiked=current.likes.includes(S.user.uid),nextType=wasLiked?"none":"like";
 const paint=state=>{const liked=state.likes.includes(S.user.uid);button.classList.toggle("is-heart",liked);button.setAttribute("aria-pressed",String(liked));button.setAttribute("aria-label",liked?"Unlike Reel":"Like Reel");button.title=liked?"Unlike Reel":"Like Reel";button.dataset.likes=JSON.stringify(state.likes);const path=button.querySelector("svg path");if(path)path.setAttribute("fill",liked?"currentColor":"none");const count=button.querySelector(".reel-action-count");if(count)count.textContent=String(state.likes.length)};
 button.disabled=true;paint({likes:wasLiked?current.likes.filter(uid=>uid!==S.user.uid):[...current.likes,S.user.uid]});
 try{await saveUserReaction("reel_reactions",id,nextType);paint(await reactionState("reel_reactions",id,initialLikes,[]))}
 catch(e){paint(current);error(e)}finally{button.disabled=false}
}
async function downloadRawReel(videoUrl,button){
 try{
  if(!videoUrl)throw Error("This Reel has no downloadable video address. Refresh Reels and try again.");
  if(button){button.disabled=true;button.textContent="Preparing download…"}
  msg("Preparing your original video…");
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),90000);
  let response;
  try{response=await fetch(videoUrl,{signal:controller.signal,cache:"no-store"})}
  finally{clearTimeout(timer)}
  if(!response.ok)throw Error("Could not retrieve this Reel (HTTP "+response.status+"). Check your connection and try again.");
  const blob=await response.blob();
  if(!blob.size)throw Error("The original video file is empty.");
  const type=blob.type||response.headers.get("content-type")||"video/mp4";
  const ext=type.includes("webm")?"webm":type.includes("quicktime")?"mov":type.includes("mp4")?"mp4":"mp4";
  const url=URL.createObjectURL(new Blob([blob],{type}));
  const link=document.createElement("a");link.href=url;link.download="unitary-reel-original-"+Date.now()+"."+ext;link.style.display="none";
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),120000);
  msg("Original Reel downloaded without adding a watermark. Check your Downloads folder.");
 }catch(e){
  if(e.name==="AbortError")error(Error("The video download timed out. Check your connection and try again."));
  else error(e);
 }finally{if(button){button.disabled=false;button.textContent="Download original"}}
}
async function toggleReelFollow(uid,button){
 if(!uid||uid===S.user.uid)return;
 if(button)button.disabled=true;
 try{
  const ref=db().collection("users").doc(S.user.uid),snap=await ref.get(),data=snap.exists?snap.data():{},following=Array.isArray(data.following)?data.following:[],isFollowing=following.includes(uid);
  await ref.set({following:isFollowing?UNITARY_COMPAT.FieldValue.arrayRemove(uid):UNITARY_COMPAT.FieldValue.arrayUnion(uid)},{merge:true});
  const nowFollowing=!isFollowing;
  document.querySelectorAll(".reel-follow-button[data-creator-uid],.reel-follow-plus[data-creator-uid]").forEach(b=>{if(b.dataset.creatorUid===uid){const isPlus=b.classList.contains("reel-follow-plus");b.textContent=isPlus?(nowFollowing?"✓":"+"):(nowFollowing?"Following":"Follow");b.classList.toggle("is-following",nowFollowing);b.setAttribute("aria-pressed",String(nowFollowing));b.setAttribute("aria-label",nowFollowing?"Unfollow "+(b.dataset.creatorName||"creator"):"Follow "+(b.dataset.creatorName||"creator"));b.title=nowFollowing?"Following — tap to unfollow":"Follow creator"}});
  document.querySelectorAll(".reel-avatar-button[data-creator-uid]").forEach(b=>{if(b.dataset.creatorUid===uid){b.dataset.following=nowFollowing?"true":"";b.setAttribute("aria-label",(nowFollowing?"Following ":"Follow ")+b.dataset.creatorName);b.title=nowFollowing?"Following":"Follow creator";const badge=b.querySelector(".reel-follow-badge");if(badge)badge.remove()}});
  msg(nowFollowing?"You are now following this creator.":"You unfollowed this creator.");
 }catch(e){error(e)}finally{if(button)button.disabled=false}
}
async function shareReel(id){
 const url=location.origin+location.pathname+"#reel-"+encodeURIComponent(id);
 try{
  if(navigator.share){await navigator.share({title:"Watch this Reel on Unitary",text:"Check out this Reel on Unitary",url});return}
  if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(url);msg("Reel link copied. You can share it anywhere.");return}
  window.prompt("Copy this Reel link:",url);
 }catch(e){if(e&&e.name!=="AbortError")error(e)}
}
function reelSvg(name,filled=false){const paths={heart:"M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8z",comment:"M21 11.5a8.4 8.4 0 0 1-9 8.4 8.3 8.3 0 0 1-4-.9L3 20l1.1-4.4A8.3 8.3 0 1 1 21 11.5z",bookmark:"M6 3.5h12v17l-6-3.8-6 3.8z",share:"M14 3h7v7 M21 3 10 14 M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"};const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg"),path=document.createElementNS(ns,"path");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");svg.setAttribute("focusable","false");path.setAttribute("d",paths[name]||"");path.setAttribute("stroke","currentColor");path.setAttribute("stroke-width","2");path.setAttribute("stroke-linecap","round");path.setAttribute("stroke-linejoin","round");path.setAttribute("fill",name==="heart"&&filled?"currentColor":"none");svg.append(path);return svg}
function reelAction(label,name,count,fn,active=false){const button=safeButton("",fn,"reel-action"+(active?" is-"+name:""));button.setAttribute("aria-label",label);button.title=label;button.append(reelSvg(name,active));if(count!==null){const small=txt("small",String(count));small.className="reel-action-count";button.append(small)}return button}
async function loadReels(){
 const box=$("reelsContainer");if(!box)return;
 if(reelObserver){reelObserver.disconnect();reelObserver=null}
 box.querySelectorAll("video").forEach(v=>{try{v.pause()}catch(e){}});
 box.replaceChildren(txt("p","Loading Reels…"));
 try{
  const [snap,ownSnap]=await Promise.all([db().collection("reels").orderBy("createdAt","desc").limit(40).get(),db().collection("users").doc(S.user.uid).get()]);
  const own=ownSnap.exists?ownSnap.data():{},following=Array.isArray(own.following)?own.following:[];
  box.replaceChildren();
  if(snap.empty){box.append(txt("p","No Reels yet. Share the first short video."));return}
  const reelDocs=snap.docs.filter(doc=>doc.data().visibility!=="unpublished"||doc.data().uid===S.user.uid).slice(0,8),profiles=new Map([[S.user.uid,own]]);
  const otherUids=[...new Set(reelDocs.map(doc=>doc.data().uid).filter(uid=>uid&&uid!==S.user.uid))];
  await Promise.all(otherUids.map(async uid=>{try{const userSnap=await db().collection("users").doc(uid).get();profiles.set(uid,userSnap.exists?userSnap.data():{})}catch(e){console.warn("Could not load Reel creator profile",uid,e);profiles.set(uid,{})}}));
  const reelResults=await Promise.all(reelDocs.map(async doc=>{try{return {doc,url:await mediaUrl(doc.data().url)}}catch(err){console.warn("Skipping Reel with unavailable media",doc.id,err);return null}}));
  const reelUrls=reelResults.filter(Boolean);
  if(!reelUrls.length){box.append(txt("p","Reels could not be loaded. Check your connection and try Refresh."));return}
  for(const entry of reelUrls){
   const d=entry.doc,x=d.data(),profileData=profiles.get(x.uid)||{},card=document.createElement("article");if(x.visibility==="unpublished"&&x.uid===S.user.uid)card.append(txt("small","Unpublished — only you can see this"));
   card.className="reel-card";card.id="reel-"+d.id;
   const stage=document.createElement("div");stage.className="reel-stage";
   const v=document.createElement("video");v.src=entry.url;v.controls=false;v.playsInline=true;v.muted=false;v.autoplay=true;v.preload="metadata";v.loop=true;v.setAttribute("playsinline","");v.setAttribute("aria-label","Reel by "+(x.author||"Unitary member"));v.addEventListener("play",()=>{box.querySelectorAll("video").forEach(other=>{if(other!==v&&!other.paused)other.pause()})});v.addEventListener("click",()=>{if(v.paused)v.play().catch(()=>{});else v.pause()});
   const overlay=document.createElement("div");overlay.className="reel-overlay";
   const info=document.createElement("div");info.className="reel-info";
   const poster=document.createElement("div");poster.className="reel-poster";
   const authorName=x.author||profileData.displayName||"Unitary member";
   poster.append(txt("b",authorName+(profileData.username?" · @"+profileData.username:"")));
   info.append(poster);if(x.caption)info.append(txt("p",x.caption));
   const rail=document.createElement("div");rail.className="reel-rail";
   const canFollow=!!(x.uid&&x.uid!==S.user.uid);
   const alreadyFollowing=canFollow&&following.includes(x.uid);
   const followButton=canFollow?safeButton(alreadyFollowing?"Following":"Follow",()=>toggleReelFollow(x.uid,followButton),"reel-follow-button"+(alreadyFollowing?" is-following":"")):null;
   if(followButton){followButton.dataset.creatorUid=x.uid;followButton.setAttribute("aria-pressed",String(alreadyFollowing));poster.append(followButton)}
    const avatar=safeButton("",()=>{if(canFollow&&!avatar.dataset.following)toggleReelFollow(x.uid);else nav("profile")},"reel-avatar-button");
    avatar.dataset.creatorUid=x.uid||"";avatar.dataset.creatorName=authorName;avatar.dataset.following=alreadyFollowing?"true":"";
    avatar.setAttribute("aria-label",canFollow?(alreadyFollowing?"Following "+authorName:"Follow "+authorName):"Open your profile");
    avatar.title=canFollow?(alreadyFollowing?"Following":"Follow creator"):"Your profile";
    const fallback=txt("span",(authorName.trim().charAt(0)||"U").toUpperCase());fallback.className="reel-avatar-initial";avatar.append(fallback);
   if(profileData.photoURL){try{const photoUrl=await mediaUrl(profileData.photoURL),img=document.createElement("img");img.src=photoUrl;img.alt="";img.loading="lazy";avatar.replaceChildren(img)}catch(e){console.warn("Could not load Reel creator photo",e)}}
   const followPlus=canFollow?safeButton(alreadyFollowing?"✓":"+ ",()=>toggleReelFollow(x.uid,followPlus),"reel-follow-plus"+(alreadyFollowing?" is-following":"")):null;if(followPlus){followPlus.dataset.creatorUid=x.uid;followPlus.setAttribute("aria-label",alreadyFollowing?"Unfollow "+authorName:"Follow "+authorName);followPlus.title=alreadyFollowing?"Following — tap to unfollow":"Follow creator";}
   const reelReactionState=await reactionState("reel_reactions",d.id,x.likes||[],[]),reelLikes=reelReactionState.likes,liked=reelLikes.includes(S.user.uid),savedIds=JSON.parse(localStorage.getItem(savedReelsKey())||"[]"),isSaved=savedIds.includes(d.id);
   const like=reelAction(liked?"Unlike Reel":"Like Reel","heart",reelLikes.length,()=>toggleReelLike(d.id,x.likes||[],like),liked);like.dataset.likes=JSON.stringify(reelLikes);like.setAttribute("aria-pressed",String(liked));
   const commentPanel=commentsSection("reels",d.id,true);commentPanel.classList.add("reel-comments-panel","hidden");
   const commentToggle=reelAction("Open comments","comment",0,()=>{const opening=commentPanel.classList.contains("hidden");commentPanel.classList.toggle("hidden");commentToggle.setAttribute("aria-expanded",String(opening));if(opening&&!commentPanel.dataset.loaded){commentPanel.dataset.loaded="1";commentPanel.loadComments()}});commentPanel.onCountChange=count=>{const countEl=commentToggle.querySelector(".reel-action-count");if(countEl)countEl.textContent=String(count);commentToggle.setAttribute("aria-label","Open comments ("+count+")");commentToggle.title=count+" comments"};commentPanel.loadComments();
   const save=reelAction(isSaved?"Remove saved Reel":"Save Reel","bookmark",null,()=>toggleReelSave(d.id,save),isSaved);save.setAttribute("aria-pressed",String(isSaved));
   const share=reelAction("Share Reel","share",null,()=>shareReel(d.id));
   const more=document.createElement("details");more.className="reel-more";
   const summary=txt("summary","⋯");summary.setAttribute("aria-label","More Reel options");
   const download=safeButton("Download original",()=>{mediaUrl(x.url).then(url=>downloadRawReel(url,download)).catch(error);more.open=false},"reel-download-option");
   more.append(summary,download);if(x.uid===S.user.uid){const deleteReel=safeButton("Delete Reel",async()=>{if(!window.confirm("Permanently delete this Reel from Unitary? This cannot be undone."))return;deleteReel.disabled=true;try{const ref=db().collection("reels").doc(d.id),check=await ref.get();if(!check.exists||check.data().uid!==S.user.uid)throw Error("Only the original poster can delete this Reel.");await ref.delete();msg("Your Reel was deleted.");if(v)try{v.pause()}catch(e){}card.remove()}catch(e){error(e);deleteReel.disabled=false}},"reel-download-option owner-delete");const unpublishReel=safeButton(x.visibility==="unpublished"?"Republish Reel":"Unpublish Reel",async()=>{unpublishReel.disabled=true;try{const ref=db().collection("reels").doc(d.id),check=await ref.get();if(!check.exists||check.data().uid!==S.user.uid)throw Error("Only the original poster can change this Reel.");await ref.update({visibility:x.visibility==="unpublished"?"public":"unpublished"});msg(x.visibility==="unpublished"?"Your Reel is published again.":"Your Reel is now hidden from viewers.");await loadReels()}catch(e){error(e);unpublishReel.disabled=false}},"reel-download-option owner-unpublish");more.append(unpublishReel,deleteReel)}rail.append(avatar);if(followPlus)rail.append(followPlus);rail.append(like,commentToggle,save,share,more);const closeComments=safeButton("×",()=>{commentPanel.classList.add("hidden");commentToggle.setAttribute("aria-expanded","false")},"reel-comments-close");closeComments.setAttribute("aria-label","Close comments");commentPanel.prepend(closeComments);commentToggle.setAttribute("aria-expanded","false");commentToggle.addEventListener("click",()=>{const open=!commentPanel.classList.contains("hidden");commentToggle.setAttribute("aria-expanded",String(open));if(open&&!commentPanel.dataset.loaded){commentPanel.dataset.loaded="1";commentPanel.loadComments()}});overlay.append(info,rail);stage.append(v,overlay,commentPanel);
   card.append(stage);box.append(card);
  }
  if("IntersectionObserver" in window){reelObserver=new IntersectionObserver(entries=>{entries.forEach(entry=>{const video=entry.target;if(entry.isIntersecting&&entry.intersectionRatio>=0.6){box.querySelectorAll("video").forEach(other=>{if(other!==video&&!other.paused)other.pause()});video.play().catch(()=>{video.muted=true;video.play().catch(()=>{})})}else if(!video.paused){video.pause()}})},{threshold:[0.15,0.6]});box.querySelectorAll("video").forEach(video=>reelObserver.observe(video))}else{const first=box.querySelector("video");if(first)first.play().catch(()=>{first.muted=true;first.play().catch(()=>{})})}
  if(location.hash.startsWith("#reel-")){const target=document.getElementById(decodeURIComponent(location.hash.slice(1)));if(target)target.scrollIntoView({behavior:"smooth",block:"start"})}
 }catch(e){error(e)}
}
async function startGroupCall(type){if(!currentGroup)return msg("Open a group before starting a call.",true);if(!window.UnitaryGroupCalls)return msg("Group calling module is still loading. Refresh and try again.",true);try{await window.UnitaryGroupCalls.join(currentGroup,type,S.user);$("groupCallStage").classList.remove("hidden");$("groupCallStatus").textContent=type==="video"?"Joining group video call…":"Joining group voice call…";$("startGroupVoiceBtn").disabled=true;$("startGroupVideoBtn").disabled=true}catch(e){error(e)}}
async function endGroupCall(){try{if(window.UnitaryGroupCalls)await window.UnitaryGroupCalls.leave()}catch(e){console.warn(e)}$("groupCallStage").classList.add("hidden");$("groupCallStatus").textContent="You left the group call.";$("groupCallMedia").replaceChildren();$("startGroupVoiceBtn").disabled=false;$("startGroupVideoBtn").disabled=false}
function callRef(id){return db().collection("calls").doc(id)}
function setCallStatus(t){if($("callStatus"))$("callStatus").textContent=t}
let liveKitRoom=null;
let liveKitModulePromise=null;
function getLiveKit(){if(!liveKitModulePromise)liveKitModulePromise=import("https://esm.sh/livekit-client@2.9.6");return liveKitModulePromise}
async function getLiveKitToken(id,type="voice"){
 if(!window.UNITARY_CALL_TOKEN)throw new Error("Secure calling service is still loading. Refresh and try again.");
 return window.UNITARY_CALL_TOKEN({callId:id,type});
}
function attachLiveKitTrack(track,publication,participant){
 const element=track.attach();
 if(track.kind==="video"){
  element.autoplay=true;element.playsInline=true;element.className="livekit-remote-video";
  const remote=$("remoteVideo");if(remote){remote.replaceWith(element);element.id="remoteVideo";}
 }else{
  element.autoplay=true;element.className="livekit-remote-audio";
  const remote=$("remoteAudio");if(remote){remote.replaceWith(element);element.id="remoteAudio";}
 }
}
async function joinLiveKitRoom(id,type){
 const {Room,RoomEvent}=await getLiveKit();
 const data=await getLiveKitToken(id,type);
 const room=new Room({adaptiveStream:true,dynacast:true});
 liveKitRoom=room;
 room.on(RoomEvent.TrackSubscribed,(track,publication,participant)=>attachLiveKitTrack(track,publication,participant));
 room.on(RoomEvent.TrackUnsubscribed,track=>{track.detach().forEach(el=>el.remove())});
 room.on(RoomEvent.ParticipantConnected,()=>setCallStatus("Connected with the other participant."));
 room.on(RoomEvent.ParticipantDisconnected,()=>setCallStatus("The other participant disconnected."));
 room.on(RoomEvent.Disconnected,()=>{if(liveKitRoom===room)setCallStatus("Call disconnected.")});
 await room.connect(data.serverUrl,data.token);
 await room.localParticipant.setMicrophoneEnabled(true);
 if(type==="video"){
  await room.localParticipant.setCameraEnabled(true);
  const pub=[...room.localParticipant.videoTrackPublications.values()].find(p=>p.track);
  if(pub?.track){const el=pub.track.attach($("localVideo"));el.muted=true;el.autoplay=true;el.playsInline=true;}
 }
 $("activeCall").classList.remove("hidden");
 $("localVideo").classList.toggle("hidden",type!=="video");
 $("remoteVideo").classList.toggle("hidden",type!=="video");
 setCallStatus(room.remoteParticipants?.size?"Connected with the other participant.":callRole==="caller"?"Ringing — waiting for the other person to join.":"Connected to the call — waiting for the other participant.");
 return room;
}
async function startPersonalCall(type){
 const username=val("callRecipientUsername").trim().replace(/^@/,"").toLowerCase();
 if(!/^[a-z0-9_]{3,24}$/.test(username))return msg("Enter a valid Unitary username, such as @unitarymember.",true);
 if(!navigator.mediaDevices?.getUserMedia)return msg("This browser does not support microphone or camera calls.",true);
 try{
  const matches=await db().collection("users").where("username","==",username).limit(2).get();
  if(matches.empty)throw Error("No Unitary account was found with the username @"+username+". Check the spelling and try again.");
  if(matches.docs.length!==1)throw Error("This username is not unique in the account records. Please contact Unitary support.");
  const recipient=matches.docs[0],to=String(recipient.data()?.uid||recipient.id);
  if(!to||to===S.user.uid)return msg("You cannot call your own account.",true);
  if(String(recipient.id)!==to)throw Error("The username record could not be securely matched to its account. Please contact support.");
  const ref=db().collection("calls").doc();callDocId=ref.id;callRole="caller";
  await ref.set({caller:S.user.uid,callee:to,calleeUsername:username,type,status:"ringing",createdAt:stamp()});
  $("callTitle").textContent=type==="video"?"Personal video call":"Personal voice call";
  $("activeCall").classList.remove("hidden");setCallStatus("Calling… Waiting for the other person.");
  await joinLiveKitRoom(ref.id,type);
  callUnsub=ref.onSnapshot(snap=>{if(!snap.exists)return;const call=snap.data(),status=call.status;if(["declined","ended"].includes(status)){setCallStatus(status==="declined"?"Call declined.":"Call ended.");if(status==="ended")showCallFeedback(ref.id,call.callee,type);cleanupCall(false)}});
 }catch(e){if(callDocId){try{await callRef(callDocId).update({status:"ended",endedAt:stamp()})}catch(_){}}cleanupCall(false);error(e)}
}
async function acceptPersonalCall(id){
 stopIncomingRingtone();
 try{
  const ref=callRef(id),snap=await ref.get();
  if(!snap.exists)throw Error("This call is no longer available.");
  const d=snap.data();
  if(d.callee!==S.user.uid||d.status!=="ringing")throw Error("This call is no longer ringing.");
  callDocId=id;callRole="callee";
  await ref.update({status:"active"});
  $("callTitle").textContent=d.type==="video"?"Personal video call":"Personal voice call";
  $("activeCall").classList.remove("hidden");setCallStatus("Joining call…");
  await joinLiveKitRoom(id,d.type);
  callUnsub=ref.onSnapshot(s=>{if(s.exists&&["declined","ended"].includes(s.data().status)){setCallStatus("Call ended.");if(s.data().status==="ended")showCallFeedback(id,d.caller,d.type);cleanupCall(false)}});
 }catch(e){cleanupCall(false);error(e)}
}
async function declinePersonalCall(id){if(incomingRingingIds.size<=1)stopIncomingRingtone();try{await callRef(id).update({status:"declined",endedAt:stamp()})}catch(e){error(e)}}
async function endPersonalCall(){const id=callDocId,role=callRole;if(id){try{const snap=await callRef(id).get(),d=snap.exists?snap.data():{};await callRef(id).update({status:"ended",endedAt:stamp()});showCallFeedback(id,role==="caller"?d.callee:d.caller,d.type||"voice")}catch(e){console.warn(e)}}cleanupCall(true)}
async function showCallFeedback(callId,otherUid,type){
 if(!callId||!S.user)return;
 if(feedbackPromptForCallId===String(callId)&&$("callFeedbackPanel")&&!$("callFeedbackPanel").classList.contains("hidden"))return;
 feedbackPromptForCallId=String(callId);
 feedbackCallId=String(callId);feedbackOtherUid=String(otherUid||"");feedbackCallType=type==="video"?"video":"voice";feedbackRating=0;
 const panel=$("callFeedbackPanel");if(!panel)return;
 panel.classList.remove("hidden");
 $("callFeedbackThanks").classList.add("hidden");
 $("callFeedbackForm").classList.remove("hidden");
 $("callFeedbackComment").value="";
 $("callFeedbackRating").replaceChildren();
 try{
  const existing=await db().collection("callFeedback").doc(feedbackCallId+"_"+S.user.uid).get();
  if(existing.exists){$("callFeedbackForm").classList.add("hidden");$("callFeedbackThanks").classList.remove("hidden");$("callFeedbackThanks").textContent="Thank you — you already submitted feedback for this call.";return}
 }catch(e){console.warn("Could not check previous call feedback",e)}
 for(let n=1;n<=5;n++){
  const b=safeButton("★",()=>{feedbackRating=n;[...$("callFeedbackRating").children].forEach((x,i)=>{x.classList.toggle("selected",i<n);x.setAttribute("aria-pressed",String(i<n))})},"call-rating-star");
  b.setAttribute("aria-label",n+" out of 5 stars");b.setAttribute("aria-pressed","false");$("callFeedbackRating").append(b);
 }
 $("callFeedbackTitle").textContent="Rate your "+feedbackCallType+" call";
 panel.scrollIntoView({behavior:"smooth",block:"nearest"});
}
async function submitCallFeedback(e){
 e.preventDefault();
 if(!feedbackCallId||!S.user)return;
 if(feedbackRating<1||feedbackRating>5)return msg("Please choose a star rating before submitting.",true);
 const button=$("callFeedbackSubmit"),comment=val("callFeedbackComment").trim();
 if(comment.length>1000)return msg("Your comment must be 1,000 characters or fewer.",true);
 button.disabled=true;
 try{
  const ref=db().collection("callFeedback").doc(feedbackCallId+"_"+S.user.uid);
  const prior=await ref.get();if(prior.exists)throw Error("You have already rated this call.");
  await ref.set({uid:S.user.uid,callId:feedbackCallId,otherUserId:feedbackOtherUid,type:feedbackCallType,rating:feedbackRating,comment,createdAt:stamp()});
  $("callFeedbackForm").classList.add("hidden");$("callFeedbackThanks").classList.remove("hidden");$("callFeedbackThanks").textContent="Thank you. Your call feedback was submitted privately to Unitary.";
 }catch(err){error(err)}finally{button.disabled=false}
}
function skipCallFeedback(){
 const panel=$("callFeedbackPanel");if(panel)panel.classList.add("hidden");
 feedbackCallId=null;feedbackOtherUid=null;feedbackRating=0;feedbackPromptForCallId=null;
}
function cleanupCall(hide=true){
 if(callRole==="callee")stopIncomingRingtone();
 if(callUnsub){callUnsub();callUnsub=null}
 if(liveKitRoom){const room=liveKitRoom;liveKitRoom=null;room.disconnect().catch(e=>console.warn("LiveKit disconnect:",e))}
 if($("localVideo")){$("localVideo").srcObject=null;$("localVideo").removeAttribute("src")}
 if($("remoteVideo")){$("remoteVideo").srcObject=null;$("remoteVideo").removeAttribute("src")}
 if($("remoteAudio")){$("remoteAudio").srcObject=null;$("remoteAudio").removeAttribute("src")}
 if(hide)$("activeCall").classList.add("hidden");
 callDocId=null;callRole=null
}
function listenIncomingCalls(){if(incomingUnsub)incomingUnsub();incomingUnsub=db().collection("calls").where("callee","==",S.user.uid).limit(50).onSnapshot(s=>{let box=$("incomingCalls");const ringing=[];s.forEach(d=>{if(d.data()?.status==="ringing")ringing.push(d.id)});setIncomingRinging(ringing);if(!box)return;box.replaceChildren();s.forEach(async d=>{let x=d.data();if(x.status!=="ringing")return;let callerName="another Unitary member";try{const profile=await db().collection("users").doc(x.caller).get();if(profile.exists&&profile.data()?.username)callerName="@"+profile.data().username}catch(e){console.warn("Could not load caller username",e)}if(!box.isConnected)return;let card=document.createElement("article");card.className="post";card.append(txt("b",(x.type==="video"?"Video":"Voice")+" call from "+callerName));card.append(safeButton("Accept",()=>acceptPersonalCall(d.id),"btn"),safeButton("Decline",()=>declinePersonalCall(d.id),"btn outline"));box.append(card)})},e=>console.warn("Incoming call listener:",e))}
async function loadCallHistory(){let box=$("callHistory");if(!box||!S.user)return;box.replaceChildren();try{let [a,b]=await Promise.all([db().collection("calls").where("caller","==",S.user.uid).limit(20).get(),db().collection("calls").where("callee","==",S.user.uid).limit(20).get()]);let all=[];a.forEach(d=>all.push({id:d.id,...d.data()}));b.forEach(d=>all.push({id:d.id,...d.data()}));all.sort((x,y)=>(y.createdAt?.toMillis?.()||0)-(x.createdAt?.toMillis?.()||0));if(!all.length)box.append(txt("p","No calls yet."));all.slice(0,20).forEach(x=>{let label=(x.type==="video"?"Video":"Voice")+" · "+(x.caller===S.user.uid?"Outgoing":"Incoming")+" · "+x.status;box.append(txt("article",label))})}catch(e){error(e)}}


async function createCapsule(e){e.preventDefault();const v=val("capsuleText"),date=val("capsuleDate"),reveal=new Date(date+"T00:00:00");if(!v||!date||!Number.isFinite(reveal.getTime())||reveal.getTime()<=Date.now())return msg("Choose a future date and enter a message.",true);try{await db().collection("timeCapsules").add({uid:S.user.uid,text:v,revealAt:UNITARY_COMPAT.Timestamp.fromDate(reveal),createdAt:stamp()});$("capsuleForm").reset();msg("Time Capsule sealed.");await loadCapsules()}catch(e){error(e)}}
async function loadCapsules(){const b=$("capsuleList");if(!b||!S.user)return;b.replaceChildren();try{const s=await db().collection("timeCapsules").where("uid","==",S.user.uid).where("revealAt","<=",UNITARY_COMPAT.Timestamp.now()).orderBy("revealAt","asc").limit(30).get();if(s.empty)b.append(txt("small","No sealed capsules yet."));s.forEach(d=>{const x=d.data(),open=x.revealAt?.toDate&&x.revealAt.toDate().getTime()<=Date.now(),c=document.createElement("article");c.className="feature-entry";c.append(txt("b",open?"Unlocked capsule":"Sealed until "+(x.revealAt?.toDate?x.revealAt.toDate().toLocaleDateString():"later")));c.append(txt("p",open?x.text:"Your message is waiting for its reveal date."));b.append(c)})}catch(e){error(e)}}
async function shareSkill(e){e.preventDefault();const offer=val("skillOffer");if(!offer)return;try{await db().collection("skillExchanges").add({uid:S.user.uid,author:S.user.displayName||"Unitary member",offer,want:val("skillWant"),description:val("skillDescription"),createdAt:stamp()});$("skillForm").reset();msg("Skill offer shared.");await loadSkills()}catch(e){error(e)}}
async function loadSkills(){const b=$("skillList");if(!b||!S.user)return;b.replaceChildren();try{const s=await db().collection("skillExchanges").orderBy("createdAt","desc").limit(20).get();if(s.empty)b.append(txt("small","No skill offers yet."));s.forEach(d=>{const x=d.data(),c=document.createElement("article");c.className="feature-entry";c.append(txt("b",x.offer),txt("small","By "+(x.author||"Member")));if(x.want)c.append(txt("p","Wants to learn: "+x.want));if(x.description)c.append(txt("p",x.description));b.append(c)})}catch(e){error(e)}}
async function createPoll(e){e.preventDefault();const q=val("pollQuestion"),o=val("pollOptions").split(",").map(x=>x.trim()).filter(Boolean);if(!q||o.length<2||o.length>5||new Set(o).size!==o.length)return msg("Add 2–5 different options separated by commas.",true);try{await db().collection("unitaryPolls").add({uid:S.user.uid,question:q,options:o,votes:{},createdAt:stamp()});$("pollForm").reset();msg("Poll created.");await loadPolls()}catch(e){error(e)}}
async function loadPolls(){const b=$("pollList");if(!b||!S.user)return;b.replaceChildren();try{const s=await db().collection("unitaryPolls").orderBy("createdAt","desc").limit(15).get();if(s.empty)b.append(txt("small","No polls yet."));s.forEach(d=>{const x=d.data(),c=document.createElement("article");c.className="feature-entry";c.append(txt("b",x.question));(x.options||[]).forEach((o,i)=>{const count=Object.values(x.votes||{}).filter(v=>v===i).length;c.append(safeButton(o+" · "+count+" votes",async()=>{try{await db().collection("unitaryPolls").doc(d.id).update({["votes."+S.user.uid]:i});await loadPolls()}catch(e){error(e)}},"text-btn small"))});b.append(c)})}catch(e){error(e)}}
async function addMemory(e){e.preventDefault();const title=val("memoryTitle"),date=val("memoryDate");if(!title||!date)return;try{await db().collection("memoryTimeline").add({uid:S.user.uid,title,date,note:val("memoryNote"),createdAt:stamp()});$("memoryForm").reset();msg("Memory added.");await loadMemories()}catch(e){error(e)}}
async function loadMemories(){const b=$("memoryList");if(!b||!S.user)return;b.replaceChildren();try{const s=await db().collection("memoryTimeline").where("uid","==",S.user.uid).orderBy("date","desc").limit(30).get();if(s.empty)b.append(txt("small","Your timeline is ready for its first memory."));s.forEach(d=>{const x=d.data(),c=document.createElement("article");c.className="feature-entry";c.append(txt("b",x.date+" · "+x.title));if(x.note)c.append(txt("p",x.note));b.append(c)})}catch(e){error(e)}}
async function saveCircle(e){e.preventDefault();const members=[...new Set(val("circleMembers").split(",").map(x=>x.trim()).filter(x=>x&&x!==S.user.uid))].slice(0,30);try{await db().collection("trustedCircles").doc(S.user.uid).set({uid:S.user.uid,members,updatedAt:stamp()});$("circleStatus").textContent=members.length+" trusted member ID(s) saved.";msg("Trusted Circle saved.")}catch(e){error(e)}}
async function saveLegacy(e){e.preventDefault();try{await db().collection("users").doc(S.user.uid).set({legacyPreference:val("legacyPreference")},{merge:true});msg("Preference saved. This is not an automatic account action.")}catch(e){error(e)}}
async function loadFeatureSettings(){if(!S.user)return;try{const [c,u]=await Promise.all([db().collection("trustedCircles").doc(S.user.uid).get(),db().collection("users").doc(S.user.uid).get()]);$("circleMembers").value=c.exists?(c.data().members||[]).join(", "):"";$("circleStatus").textContent=c.exists?(c.data().members||[]).length+" trusted member ID(s) saved.":"";$("legacyPreference").value=u.exists?(u.data().legacyPreference||"none"):"none";await Promise.all([loadCapsules(),loadSkills(),loadPolls(),loadMemories()])}catch(e){error(e)}}

function theme(t){S.theme=t;document.body.classList.toggle("dark",t==="dark");try{localStorage.setItem("unitary_theme",t)}catch(e){}}
function events(){document.querySelectorAll("[data-toggle-password]").forEach(button=>{button.addEventListener("click",()=>{const input=$(button.dataset.togglePassword);if(!input)return;const show=input.type==="password";input.type=show?"text":"password";button.textContent=show?"🙈":"👁";button.setAttribute("aria-label",show?"Hide password":"Show password");button.title=show?"Hide password":"Show password";});});const consent=$("termsConsent"),continueButtons=[$("openSignup"),$("openLogin")];const syncConsent=()=>{const accepted=!!consent?.checked;continueButtons.forEach(button=>{button.disabled=!accepted});const hint=$("termsConsentHint");if(hint)hint.textContent=accepted?"Thank you. You can now continue to Unitary.":"Tick the box to enable continuing to Unitary."};consent?.addEventListener("change",syncConsent);syncConsent();$("openSignup").onclick=()=>{if(!consent?.checked)return;page("authSection");mode("signup")};$("openLogin").onclick=()=>{if(!consent?.checked)return;page("authSection");mode("login")};$("backHome").onclick=()=>page("publicHome");$("loginTab").onclick=()=>mode("login");$("signupTab").onclick=()=>mode("signup");$("authForm").onsubmit=e=>{e.preventDefault();S.mode==="signup"?signup():login()};$("googleAuthBtn").onclick=googleAuth;$("authDisplayName").addEventListener("input",()=>{if(S.mode==="signup")usernameIdeas()});$("signupUsername").addEventListener("focus",()=>{if(!$("usernameSuggestions").children.length)usernameIdeas()});$("resetPasswordBtn").onclick=reset;$("recoveryForm").onsubmit=submitRecovery;$("logoutBtn").onclick=()=>auth().signOut().catch(error);$("themeBtn").onclick=()=>theme(S.theme==="dark"?"light":"dark");$("createPostForm").onsubmit=publish;$("profileForm").onsubmit=saveProfile;$("privateAccountToggle")?.addEventListener("change",savePrivacySetting);$("refreshFollowRequests")?.addEventListener("click",loadFollowRequests);document.querySelectorAll("[data-profile-list]").forEach(b=>b.onclick=()=>{const panel=$("profileRelationshipPanel");panel?.classList.remove("hidden");loadRelationshipList(b.dataset.profileList)});document.querySelectorAll("[data-profile-archive]").forEach(b=>b.onclick=()=>loadMyArchive(b.dataset.profileArchive));document.querySelectorAll("[data-member-profile-tab]").forEach(b=>b.onclick=()=>{if(activeMemberProfileUid)loadMemberProfile(activeMemberProfileUid,b.dataset.memberProfileTab)});$("closeMemberProfile").onclick=()=>{$("memberProfilePanel").classList.add("hidden");activeMemberProfileUid=null};$("statusForm").onsubmit=publishStatus;$("openStoryComposer").onclick=openStoryComposer;$("closeStoryComposer").onclick=closeStoryComposer;$("statusMedia").onchange=renderStoryPreview;$("storyComposer").addEventListener("click",e=>{if(e.target===$("storyComposer"))closeStoryComposer()});$("communityForm").onsubmit=makeCommunity;$("channelCreateForm").onsubmit=createChannel;$("refreshChannels").onclick=loadChannels;$("channelBackBtn").onclick=()=>{$("channelDetail").classList.add("hidden");$("channelDirectory").classList.remove("hidden");loadChannels()};$("channelPostForm").onsubmit=publishChannelPost;$("channelLiveToggle").onclick=toggleChannelLive;$("channelLeaveLive").onclick=()=>leaveChannelBroadcast().catch(error);$("channelCameraSwitchBtn").onclick=()=>switchChannelCamera();$("channelLiveChatForm").onsubmit=sendChannelLiveChat;$("communityPostForm").onsubmit=publishCommunityPost;$("refreshCommunityNotifications").onclick=loadCommunityNotifications;$("refreshMessageNotifications").onclick=loadMessageNotifications;$("communityBackBtn").onclick=()=>{$("communityDetail").classList.add("hidden");$("communityListView").classList.remove("hidden");activeCommunityId=null;loadCommunityNotifications()};$("groupForm").onsubmit=createGroup;$("groupMessageForm").onsubmit=sendGroupMessage;$("closeGroupChat").onclick=()=>{$("groupChatPanel").classList.add("hidden");currentGroup=null;if(groupUnsub){groupUnsub();groupUnsub=null}};$("reelForm").onsubmit=publishReel;$("capsuleForm").onsubmit=createCapsule;$("skillForm").onsubmit=shareSkill;$("pollForm").onsubmit=createPoll;$("memoryForm").onsubmit=addMemory;$("circleForm").onsubmit=saveCircle;$("legacyForm").onsubmit=saveLegacy;$("startGroupVoiceBtn").onclick=()=>startGroupCall("voice");$("startGroupVideoBtn").onclick=()=>startGroupCall("video");$("leaveGroupCallBtn").onclick=endGroupCall;$("voiceCallBtn").onclick=()=>startPersonalCall("voice");$("videoCallBtn").onclick=()=>startPersonalCall("video");$("enableCallRingtoneBtn").onclick=enableIncomingRingtone;$("endCallBtn").onclick=endPersonalCall;$("callFeedbackForm").onsubmit=submitCallFeedback;$("skipCallFeedback").onclick=skipCallFeedback;$("muteCallBtn").onclick=async()=>{if(!liveKitRoom)return;try{const enabled=liveKitRoom.localParticipant.isMicrophoneEnabled;await liveKitRoom.localParticipant.setMicrophoneEnabled(!enabled);$("muteCallBtn").textContent=enabled?"Unmute":"Mute"}catch(e){error(e)}};$("cameraCallBtn").onclick=async()=>{if(!liveKitRoom)return;try{const enabled=liveKitRoom.localParticipant.isCameraEnabled;await liveKitRoom.localParticipant.setCameraEnabled(!enabled);$("cameraCallBtn").textContent=enabled?"Camera on":"Camera off"}catch(e){error(e)}};$("messageForm").onsubmit=send;$("openGiphyPicker").onclick=()=>{let panel=$("giphyPicker");panel.classList.toggle("hidden");if(!panel.classList.contains("hidden"))loadGiphy("trending")};$("giphySearchBtn").onclick=()=>loadGiphy("search");$("giphySearch").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();loadGiphy("search")}};$("loadMessagesBtn").onclick=loadMessages;$("newMessageBtn").onclick=showMessageComposer;$("backToInboxBtn").onclick=()=>{showMessageInbox();loadConversationInbox()};$("refreshConversationInbox").onclick=loadConversationInbox;$("conversationSearch")?.addEventListener("input",filterConversationInbox);$("newMessageBtnWelcome")?.addEventListener("click",showMessageComposer);$("searchBtn").onclick=search;$("searchInput").onkeydown=e=>{if(e.key==="Enter")search()};$("refreshFeed").onclick=posts;document.querySelectorAll("[data-section]").forEach(b=>b.onclick=()=>nav(b.dataset.section));$("exitReelsBtn").onclick=()=>nav("home")}
async function submitRecovery(e){e.preventDefault();const password=$("recoveryPassword").value,confirm=$("recoveryConfirmPassword").value,button=$("recoverySubmitBtn");if(!recoveryData)return msg("This password reset link is no longer active. Request a new one.",true);if(!strongPassword(password))return msg("Use at least 8 characters with uppercase, lowercase, a number and a symbol.",true);if(password!==confirm)return msg("The passwords do not match.",true);button.disabled=true;try{await window.UNITARY_APPWRITE.account.updateRecovery({userId:recoveryData.userId,secret:recoveryData.secret,password});recoveryData=null;$("recoveryForm").classList.add("hidden");$("authForm").classList.remove("hidden");$("googleAuthBtn").classList.remove("hidden");$("resetPasswordBtn").classList.remove("hidden");$("recoveryForm").reset();mode("login");msg("Your password has been reset. You can now log in.");}catch(err){msg("Password reset link is invalid or expired. Please request another one.",true);}finally{button.disabled=false}}
function showAppUpdateNotice(registration){
 const id="unitaryUpdateNotice";
 let notice=document.getElementById(id);
 if(!notice){
  notice=document.createElement("div");notice.id=id;
  notice.setAttribute("role","status");notice.setAttribute("aria-live","polite");
  notice.style.cssText="position:fixed;z-index:99999;left:12px;right:12px;bottom:16px;max-width:520px;margin:auto;padding:14px 16px;border-radius:14px;background:#182235;color:#fff;box-shadow:0 8px 28px rgba(0,0,0,.25);display:flex;align-items:center;justify-content:space-between;gap:12px;font:14px/1.4 system-ui,sans-serif";
  const message=document.createElement("span");message.textContent="A new version of Unitary is ready.";
  const button=document.createElement("button");button.type="button";button.textContent="Update now";
  button.style.cssText="border:0;border-radius:9px;padding:9px 12px;background:#fff;color:#182235;font-weight:700;white-space:nowrap;cursor:pointer";
  button.addEventListener("click",()=>{
   button.disabled=true;button.textContent="Updating…";
   if(registration.waiting)registration.waiting.postMessage({type:"SKIP_WAITING"});
   else location.reload();
  });
  notice.append(message,button);document.body.append(notice);
 }
}
async function setupAutomaticUpdates(){
 if(!("serviceWorker" in navigator)||!window.isSecureContext)return;
 let reloading=false;
 navigator.serviceWorker.addEventListener("controllerchange",()=>{
  if(reloading)return;reloading=true;location.reload();
 });
 try{
  const registration=await navigator.serviceWorker.register("./sw.js",{scope:"./"});
  if(registration.waiting&&navigator.serviceWorker.controller)showAppUpdateNotice(registration);
  registration.addEventListener("updatefound",()=>{
   const worker=registration.installing;if(!worker)return;
   worker.addEventListener("statechange",()=>{
    if(worker.state==="installed"&&navigator.serviceWorker.controller)showAppUpdateNotice(registration);
   });
  });
  window.addEventListener("pageshow",()=>registration.update().catch(()=>{}));
 }catch(error){console.warn("Unitary automatic updates are unavailable in this browser:",error)}
}
async function start(){$("year").textContent=new Date().getFullYear();setTimeout(()=>{$("unitarySplash")?.classList.add("splash-hidden")},2400);try{theme(localStorage.getItem("unitary_theme")||"light")}catch(e){theme("light")}events();setupAutomaticUpdates();$("googleAuthBtn").disabled=true;$("googleAuthBtn").textContent="Google sign-in coming soon";mode("login");if(!window.UNITARY_APPWRITE_READY||!window.auth||!window.db||!window.storage){page("publicHome");console.error("Appwrite setup error",window.UNITARY_APPWRITE_ERROR);return}try{if(window.UNITARY_AUTH_PERSISTENCE)await window.UNITARY_AUTH_PERSISTENCE}catch(e){console.error(e)}const verifyParams=new URLSearchParams(location.search),verifyUserId=verifyParams.get("userId"),verifySecret=verifyParams.get("secret");if(verifyUserId&&verifySecret){page("authSection");mode("login");if(verifyParams.get("recovery")==="1"){recoveryData={userId:verifyUserId,secret:verifySecret};$("authForm").classList.add("hidden");$("googleAuthBtn").classList.add("hidden");$("resetPasswordBtn").classList.add("hidden");$("recoveryForm").classList.remove("hidden");$("authHeading").textContent="Choose a new password";msg("Enter and confirm your new password below.");}else{try{await window.UNITARY_APPWRITE.account.updateEmailVerification({userId:verifyUserId,secret:verifySecret});msg("Your email address has been verified. You can now log in.");}catch(verifyError){msg("Email verification could not be completed. Please log in and request a new verification email.",true);}}history.replaceState({},document.title,location.pathname);}try{const redirectResult=await auth().getRedirectResult();if(redirectResult?.user)await ensureGoogleProfile(redirectResult.user)}catch(e){error(e)}auth().onAuthStateChanged(async u=>{S.user=u||null;$("logoutBtn").classList.toggle("hidden",!u);if(!u){if(privateChatUnsub){privateChatUnsub();privateChatUnsub=null;privateChatId=null;privateChatRenderToken++}if(incomingUnsub){incomingUnsub();incomingUnsub=null}if(groupUnsub){groupUnsub();groupUnsub=null}cleanupCall(true);page("publicHome");return}page("appSection");try{await ensureGoogleProfile(u)}catch(profileError){error(profileError)}nav("home");listenIncomingCalls();await profile()})}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>{$("addFollowerBtn")?.addEventListener("click",addFollowerByUsername);$("openGiftPicker")?.addEventListener("click",()=>$("giftPicker")?.classList.toggle("hidden"));$("giftPicker")?.addEventListener("click",event=>{const button=event.target.closest("[data-gift]");if(button)sendVirtualGift(button.dataset.gift)});$("giftSearch")?.addEventListener("input",filterVirtualGifts);start()});else{$("addFollowerBtn")?.addEventListener("click",addFollowerByUsername);$("openGiftPicker")?.addEventListener("click",()=>$("giftPicker")?.classList.toggle("hidden"));$("giftPicker")?.addEventListener("click",event=>{const button=event.target.closest("[data-gift]");if(button)sendVirtualGift(button.dataset.gift)});$("giftSearch")?.addEventListener("input",filterVirtualGifts);start()}})();