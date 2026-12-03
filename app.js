/* Unitary Firebase web client */
(()=>{"use strict";const $=id=>document.getElementById(id),S={user:null,mode:"login",theme:"light"},db=()=>window.db,auth=()=>window.auth,storage=()=>window.storage;let reelObserver=null;
const msg=(t,err=false)=>{const el=$("appSection")&&!$("appSection").classList.contains("hidden")?$("dashboardStatus"):$("authStatus");if(el){el.textContent=t;el.classList.toggle("error",err)}},val=id=>($(id)?.value||"").trim(),txt=(tag,t)=>{const e=document.createElement(tag);e.textContent=t||"";return e},stamp=()=>firebase.firestore.FieldValue.serverTimestamp(),chat=(a,b)=>[a,b].sort().join("_");
function page(id){["publicHome","authSection","appSection"].forEach(x=>$(x).classList.toggle("hidden",x!==id))}
function mode(m){S.mode=m;let up=m==="signup";$("authHeading").textContent=up?"Create your account":"Welcome back";$("nameLabel").classList.toggle("hidden",!up);$("confirmLabel").classList.toggle("hidden",!up);$("authDisplayName").required=up;$("confirmPassword").required=up;$("submitBtn").textContent=up?"Create account":"Log in";$("loginTab").classList.toggle("active",!up);$("signupTab").classList.toggle("active",up);$("resetPasswordBtn").classList.toggle("hidden",up);$("authStatus").textContent=""}
function nav(s){document.querySelectorAll("[data-section-panel]").forEach(e=>e.classList.toggle("hidden",e.dataset.sectionPanel!==s));document.querySelectorAll("[data-section]").forEach(e=>e.classList.toggle("active",e.dataset.section===s));if(s==="home")posts();if(s==="profile")profile();if(s==="communities")communities();if(s==="saved")saved();if(s==="groups")loadGroups();if(s==="reels")loadReels();if(s==="calls")loadCallHistory()}
function error(e){console.error(e);msg(e?.message||"Something went wrong.",true)}
async function signup(){let n=val("authDisplayName"),p=$("password").value;if(n.length<2||p.length<8||p!==$("confirmPassword").value){msg("Enter your name, use at least 8 password characters and make both passwords match.",true);return}try{let r=await auth().createUserWithEmailAndPassword(val("email"),p);await r.user.updateProfile({displayName:n});await db().collection("users").doc(r.user.uid).set({uid:r.user.uid,displayName:n,username:n.toLowerCase().replace(/[^a-z0-9_]/g,"").slice(0,24),bio:"",photoURL:"",createdAt:stamp()});try{await r.user.sendEmailVerification();msg("Account created. Verification email requested.")}catch(e){msg("Account created, but Firebase could not send the verification email. Check Firebase email settings.")}}catch(e){error(e)}}
async function login(){try{await auth().signInWithEmailAndPassword(val("email"),$("password").value)}catch(e){error(e)}}
async function reset(){if(!val("email"))return msg("Enter your email first.",true);try{await auth().sendPasswordResetEmail(val("email"));msg("Password reset email requested.")}catch(e){error(e)}}
async function upload(file,folder,limit=50){if(!window.UNITARY_SUPABASE_READY||!window.supabaseClient)throw Error("Supabase Storage is not connected. Check the Supabase Storage connection and bucket policies.");if(!S.user)throw Error("Sign in before uploading.");if(file.size>limit*1024*1024)throw Error("File exceeds "+limit+" MB.");let bucket=({profiles:"avatars",posts:"post-media",reels:"post-media"})[folder];if(!bucket)throw Error("Unknown upload destination.");let name=file.name.replace(/[^a-zA-Z0-9._-]/g,"_"),path=S.user.uid+"/"+Date.now()+"_"+name;let result=await window.supabaseClient.storage.from(bucket).upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});if(result.error)throw result.error;return bucket+"/"+path}
async function mediaUrl(reference){if(!reference)return "";if(reference.startsWith("https://")||reference.startsWith("http://"))return reference;let parts=reference.split("/"),bucket=parts.shift(),path=parts.join("/");if(!path||!["avatars","post-media","chat-files","community-media"].includes(bucket))throw Error("Invalid stored media reference.");let result=await window.supabaseClient.storage.from(bucket).createSignedUrl(path,3600);if(result.error)throw result.error;return result.data.signedUrl}
async function profile(){if(!S.user)return;try{let snap=await db().collection("users").doc(S.user.uid).get(),d=snap.exists?snap.data():{};$("displayName").value=d.displayName||S.user.displayName||"";$("username").value=d.username||"";$("bio").value=d.bio||"";$("profileEmail").textContent=S.user.email||"";$("userIdLabel").textContent="User ID: "+S.user.uid;$("miniName").textContent=d.displayName||S.user.displayName||"Member";$("miniEmail").textContent=S.user.email||"";$("miniAvatar").textContent=(d.displayName||"U").charAt(0).toUpperCase();if(d.photoURL)$("profileAvatar").src=await mediaUrl(d.photoURL)}catch(e){error(e)}}
async function saveProfile(e){e.preventDefault();try{let n=val("displayName"),u=val("username").toLowerCase(),b=val("bio");if(!/^[a-z0-9_]{3,24}$/.test(u))throw Error("Username must be 3–24 letters, numbers or underscores.");let d={displayName:n,username:u,bio:b},f=$("profilePicture").files[0];if(f){if(!f.type.startsWith("image/"))throw Error("Choose an image.");d.photoURL=await upload(f,"profiles",5);$("profileAvatar").src=await mediaUrl(d.photoURL)}await db().collection("users").doc(S.user.uid).set(d,{merge:true});await S.user.updateProfile({displayName:n});$("miniName").textContent=n;msg("Profile saved.")}catch(e){error(e)}}
async function publish(e){e.preventDefault();let t=val("postText"),f=$("postMedia").files[0];if(!t&&!f)return msg("Write a post or select media.",true);try{let media=[];if(f){if(!/^(image|video)\//.test(f.type))throw Error("Choose an image or video.");media.push({storagePath:await upload(f,"posts",50),type:f.type,name:f.name})}await db().collection("posts").add({uid:S.user.uid,author:S.user.displayName||"Unitary member",text:t,media,likes:[],createdAt:stamp()});$("createPostForm").reset();msg("Post published.");await posts()}catch(e){error(e)}}
function commentsSection(parentCollection,parentId,lazy=false){let wrap=document.createElement("section");wrap.className="comments-section";let heading=txt("h4","Comments");let list=document.createElement("div");list.className="comments-list";let form=document.createElement("form");form.className="comment-compose";let input=document.createElement("input");input.maxLength=1000;input.placeholder="Write a comment…";input.required=true;let sendBtn=txt("button","Comment");sendBtn.type="submit";sendBtn.className="btn small";form.append(input,sendBtn);form.onsubmit=async e=>{e.preventDefault();let text=input.value.trim();if(!text)return;sendBtn.disabled=true;try{await db().collection(parentCollection).doc(parentId).collection("comments").add({uid:S.user.uid,author:S.user.displayName||"Unitary member",text,createdAt:stamp()});input.value="";await refreshComments()}catch(err){error(err)}finally{sendBtn.disabled=false}};wrap.append(heading,list,form);async function refreshComments(){list.replaceChildren(txt("p","Loading comments…"));try{let snap=await db().collection(parentCollection).doc(parentId).collection("comments").orderBy("createdAt","asc").limit(100).get();list.replaceChildren();heading.textContent="Comments ("+snap.size+")";if(snap.empty)list.append(txt("p","No comments yet."));snap.forEach(doc=>{let d=doc.data(),item=document.createElement("article");item.className="comment-item";let line=document.createElement("p");line.append(txt("b",d.author||"Member"),document.createTextNode(" "+(d.text||"")));item.append(line);let replyBtn=safeButton("Reply",()=>replyForm.classList.toggle("hidden"),"text-btn small");let replyForm=document.createElement("form");replyForm.className="comment-compose hidden";let replyInput=document.createElement("input");replyInput.maxLength=1000;replyInput.placeholder="Write a reply…";replyInput.required=true;let replySend=txt("button","Reply");replySend.type="submit";replySend.className="btn small";replyForm.append(replyInput,replySend);replyForm.onsubmit=async ev=>{ev.preventDefault();let value=replyInput.value.trim();if(!value)return;replySend.disabled=true;try{await db().collection(parentCollection).doc(parentId).collection("comments").doc(doc.id).collection("replies").add({uid:S.user.uid,author:S.user.displayName||"Unitary member",text:value,createdAt:stamp()});await refreshComments()}catch(err){error(err)}finally{replySend.disabled=false}};item.append(replyBtn,replyForm);let replies=document.createElement("div");replies.className="comment-replies";item.append(replies);db().collection(parentCollection).doc(parentId).collection("comments").doc(doc.id).collection("replies").orderBy("createdAt","asc").limit(50).get().then(rs=>{rs.forEach(r=>{let rd=r.data(),p=document.createElement("p");p.className="comment-reply";p.append(txt("b",rd.author||"Member"),document.createTextNode(" "+(rd.text||"")));replies.append(p)})}).catch(error);list.append(item)})}catch(err){list.replaceChildren(txt("p","Comments could not be loaded."));error(err)}}wrap.loadComments=refreshComments;if(!lazy)refreshComments();return wrap}function render(id,d,box){let c=document.createElement("article");c.className="post";c.append(txt("h3",d.author||"Unitary member"));if(d.text)c.append(txt("p",d.text));(d.media||[]).forEach(m=>{let reference=m.storagePath||m.url;if(!reference)return;let el=document.createElement(m.type?.startsWith("video/")?"video":"img");el.className="post-media";el.controls=el.tagName==="VIDEO";el.alt="Shared media";el.loading="lazy";c.append(el);mediaUrl(reference).then(url=>{el.src=url}).catch(error)});let a=document.createElement("div");a.className="post-actions";let like=txt("button","Like ("+(d.likes||[]).length+")");like.type="button";like.onclick=()=>toggleLike(id,d.likes||[]);let save=txt("button","Save");save.type="button";save.onclick=()=>bookmark(id);a.append(like,save);c.append(a,commentsSection("posts",id));box.append(c)}
let feedRun=0;async function posts(){if(!S.user)return;const run=++feedRun;const box=$("feedContainer");if(!box)return;box.replaceChildren(txt("p","Loading posts…"));let timer;try{const request=db().collection("posts").orderBy("createdAt","desc").limit(40).get();const snap=await Promise.race([request,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error("Loading posts timed out. Please tap Refresh.")),12000)})]);if(run!==feedRun)return;box.replaceChildren();if(snap.empty)box.append(txt("p","No posts yet. Be the first to share."));snap.forEach(d=>render(d.id,d.data(),box))}catch(e){if(run===feedRun){box.replaceChildren(txt("p",e?.message||"Unable to load posts. Please try Refresh."));error(e)}}finally{clearTimeout(timer)}}
async function toggleLike(id,likes){try{let op=likes.includes(S.user.uid)?"arrayRemove":"arrayUnion";await db().collection("posts").doc(id).update({likes:firebase.firestore.FieldValue[op](S.user.uid)});await posts()}catch(e){error(e)}}
const savedKey=()=>"unitary_saved_"+S.user.uid;
function bookmark(id){try{let a=JSON.parse(localStorage.getItem(savedKey())||"[]");if(!a.includes(id))a.push(id);localStorage.setItem(savedKey(),JSON.stringify(a));msg("Post saved on this device.")}catch(e){error(e)}}
async function saved(){let box=$("savedContainer");box.replaceChildren();try{let a=JSON.parse(localStorage.getItem(savedKey())||"[]");if(!a.length){box.append(txt("p","No saved posts."));return}for(let id of a){let d=await db().collection("posts").doc(id).get();if(d.exists)render(d.id,d.data(),box)}}catch(e){error(e)}}
async function search(){let q=val("searchInput").toLowerCase(),box=$("searchResults");box.replaceChildren();if(!q)return box.append(txt("p","Enter a search term."));try{let s=await db().collection("posts").orderBy("createdAt","desc").limit(80).get(),n=0;s.forEach(d=>{let x=d.data();if((x.text||"").toLowerCase().includes(q)||(x.author||"").toLowerCase().includes(q)){render(d.id,x,box);n++}});if(!n)box.append(txt("p","No matches in the latest posts."))}catch(e){error(e)}}
async function makeCommunity(e){e.preventDefault();let n=val("communityName");if(!n)return;try{await db().collection("communities").add({name:n,owner:S.user.uid,createdAt:stamp()});$("communityForm").reset();msg("Community created.");await communities()}catch(e){error(e)}}
async function communities(){let box=$("communitiesContainer");box.replaceChildren();try{let s=await db().collection("communities").orderBy("createdAt","desc").limit(50).get();if(s.empty)box.append(txt("p","No communities yet."));s.forEach(d=>{let c=document.createElement("article");c.className="post";c.append(txt("h3",d.data().name));box.append(c)})}catch(e){error(e)}}
async function loadMessages(){let to=val("recipientUid");if(!to||to===S.user.uid)return msg("Enter another user's valid ID.",true);let box=$("messagesContainer");box.replaceChildren();try{let s=await db().collection("chats").doc(chat(S.user.uid,to)).collection("messages").orderBy("createdAt").limit(100).get();if(s.empty)box.append(txt("p","No messages yet."));for(const d of s.docs){let x=d.data(),p=txt("p",(x.from===S.user.uid?"You: ":"Them: ")+(x.text||""));p.className="message-bubble"+(x.from===S.user.uid?" mine":"");box.append(p);if(x.attachment?.path||x.attachment?.externalUrl){let url=x.attachment.externalUrl||await mediaUrl(x.attachment.path);if(x.attachment.type==="image/gif"){let gif=document.createElement("img");gif.src=url;gif.alt=x.attachment.name||"GIF message";gif.loading="lazy";gif.className="chat-gif";box.append(gif)}let link=txt("a",x.attachment.name||"Open attachment");link.href=url;link.target="_blank";link.rel="noopener noreferrer";link.className="text-btn";box.append(link)}}box.scrollTop=box.scrollHeight}catch(e){error(e)}}
async function send(e){e.preventDefault();let to=val("recipientUid"),t=val("messageInput"),file=$("messageAttachment")?.files[0],selectedGif=window.UNITARY_SELECTED_GIF;if(!to||(!t&&!file&&!selectedGif)||to===S.user.uid)return msg("Enter a recipient ID and a message or attachment.",true);try{let attachment=null;if(selectedGif){attachment={externalUrl:selectedGif.url,name:selectedGif.name||"GIF from GIPHY",type:"image/gif"}}else if(file){if(file.type==="image/gif"&&file.size>10*1024*1024)throw Error("GIF files must be 10 MB or smaller.");if(file.size>25*1024*1024)throw Error("Chat attachment must be 25 MB or smaller.");if(!window.supabaseClient)throw Error("Supabase Storage is not connected yet.");let name=file.name.replace(/[^a-zA-Z0-9._-]/g,"_"),path=S.user.uid+"/"+to+"/"+Date.now()+"_"+name;let result=await window.supabaseClient.storage.from("chat-files").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});if(result.error)throw result.error;attachment={path:"chat-files/"+path,name:file.name,type:file.type}}await db().collection("chats").doc(chat(S.user.uid,to)).collection("messages").add({from:S.user.uid,to,text:t,attachment,createdAt:stamp()});$("messageInput").value="";if($("messageAttachment"))$("messageAttachment").value="";window.UNITARY_SELECTED_GIF=null;await loadMessages()}catch(e){error(e)}}

async function loadGiphy(mode="trending"){const key=window.UNITARY_GIPHY_API_KEY,box=$("giphyResults"),query=val("giphySearch");if(!key||key==="ADD_GIPHY_API_KEY_HERE"){msg("Add your GIPHY API key in config.js before searching.",true);return}box.replaceChildren(txt("p","Loading GIFs…"));try{let endpoint=mode==="search"&&query?"search":"trending",url=new URL("https://api.giphy.com/v1/gifs/"+endpoint);url.searchParams.set("api_key",key);url.searchParams.set("limit","18");url.searchParams.set("rating","g");if(endpoint==="search")url.searchParams.set("q",query);let response=await fetch(url);if(!response.ok)throw Error("GIPHY could not load GIFs. Please try again.");let data=await response.json();box.replaceChildren();if(!data.data?.length){box.append(txt("p","No GIFs found. Try another search."));return}data.data.forEach(gif=>{let image=document.createElement("img");image.src=gif.images?.fixed_width?.url||gif.images?.downsized?.url||gif.images?.original?.url;image.alt=gif.title||"GIF";image.loading="lazy";image.className="giphy-result";image.title="Select this GIF";image.onclick=()=>selectGiphyGif(gif);box.append(image)})}catch(e){box.replaceChildren(txt("p",e.message||"GIF search failed."));console.error(e)}}
async function selectGiphyGif(gif){try{let url=gif.images?.fixed_width?.url||gif.images?.downsized?.url||gif.images?.original?.url;if(!url)throw Error("This GIF is unavailable. Choose another.");window.UNITARY_SELECTED_GIF={url,name:(gif.title||"GIF from GIPHY").slice(0,100)};$("messageAttachment").value="";$("giphyPicker").classList.add("hidden");msg("GIF selected. Press Send to share it in your conversation.");$("messageInput").focus()}catch(e){error(e)}}

let currentGroup=null,groupUnsub=null,callPC=null,callStream=null,callDocId=null,callRole=null,callUnsub=null,candidateUnsub=null,incomingUnsub=null,pendingIce=[];
function safeButton(label,fn,cls="btn outline small"){let b=txt("button",label);b.type="button";b.className=cls;b.onclick=fn;return b}
async function createGroup(e){e.preventDefault();let name=val("groupName");if(!name)return;try{await db().collection("groups").add({name,owner:S.user.uid,members:[S.user.uid],createdAt:stamp()});$("groupForm").reset();msg("Group created.");await loadGroups()}catch(e){error(e)}}
async function loadGroups(){let box=$("groupsContainer");if(!box)return;box.replaceChildren(txt("p","Loading groups…"));try{let snap=await db().collection("groups").orderBy("createdAt","desc").limit(60).get();box.replaceChildren();if(snap.empty)box.append(txt("p","No groups yet. Create one to get started."));snap.forEach(doc=>{let d=doc.data(),card=document.createElement("article");card.className="post";card.append(txt("h3",d.name||"Group"),txt("p",(d.members||[]).length+" members"));let joined=(d.members||[]).includes(S.user.uid);card.append(safeButton(joined?"Open group":"Join group",async()=>{try{if(!joined)await db().collection("groups").doc(doc.id).update({members:firebase.firestore.FieldValue.arrayUnion(S.user.uid)});await openGroup(doc.id,d.name)}catch(e){error(e)}}));box.append(card)})}catch(e){error(e)}}
async function openGroup(id,name){currentGroup=id;$("groupChatTitle").textContent=name||"Group chat";$("groupChatPanel").classList.remove("hidden");let box=$("groupMessages");box.replaceChildren(txt("p","Loading messages…"));if(groupUnsub)groupUnsub();groupUnsub=db().collection("groups").doc(id).collection("messages").orderBy("createdAt","asc").limit(100).onSnapshot(snap=>{box.replaceChildren();if(snap.empty)box.append(txt("p","No messages yet."));snap.forEach(d=>{let x=d.data(),p=txt("p",(x.from===S.user.uid?"You: ":((x.author||"Member")+": "))+(x.text||""));p.className="message-bubble"+(x.from===S.user.uid?" mine":"");box.append(p)});box.scrollTop=box.scrollHeight},error)}
async function sendGroupMessage(e){e.preventDefault();let t=val("groupMessageInput");if(!currentGroup||!t)return;try{await db().collection("groups").doc(currentGroup).collection("messages").add({from:S.user.uid,author:S.user.displayName||"Member",text:t,createdAt:stamp()});$("groupMessageInput").value=""}catch(e){error(e)}}
async function publishReel(e){e.preventDefault();const form=$("reelForm"),button=form.querySelector("button[type=submit],button:not([type])");if(button)button.disabled=true;try{const file=$("reelFile").files[0],caption=val("reelCaption");if(!file||!file.type.startsWith("video/"))throw Error("Choose a video file.");if(file.size>50*1024*1024)throw Error("Video must be 50 MB or smaller.");msg("Checking video details…");const objectUrl=URL.createObjectURL(file);let duration;try{duration=await new Promise((resolve,reject)=>{const v=document.createElement("video");v.preload="metadata";const timeout=setTimeout(()=>reject(Error("This phone could not read the video details. Try a different MP4 video.")),15000);v.onloadedmetadata=()=>{clearTimeout(timeout);resolve(v.duration)};v.onerror=()=>{clearTimeout(timeout);reject(Error("Could not read this video. Try a different MP4 video."))};v.src=objectUrl;v.load()})}finally{URL.revokeObjectURL(objectUrl)}if(!Number.isFinite(duration)||duration>90)throw Error("Reels must be 90 seconds or shorter.");msg("Uploading Reel video…");const url=await upload(file,"reels",50);msg("Saving your Reel…");await db().collection("reels").add({uid:S.user.uid,author:S.user.displayName||"Unitary member",caption,url,duration,createdAt:stamp(),likes:[]});form.reset();msg("Reel published successfully.");await loadReels()}catch(e){error(e)}finally{if(button)button.disabled=false}}
async function toggleReelLike(id,likes){try{let op=(likes||[]).includes(S.user.uid)?"arrayRemove":"arrayUnion";await db().collection("reels").doc(id).update({likes:firebase.firestore.FieldValue[op](S.user.uid)});await loadReels()}catch(e){error(e)}}
async function downloadWatermarkedReel(videoUrl,author,button){
 let sourceUrl="",video=null,recorder=null,raf=0;
 try{
  if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream)throw Error("Watermarked video export is not supported in this browser. Try an updated Chrome browser.");
  if(button){button.disabled=true;button.textContent="Preparing download…"}
  msg("Preparing the complete Reel for download…");
  const controller=new AbortController(),fetchTimer=setTimeout(()=>controller.abort(),90000);
  let response;try{response=await fetch(videoUrl,{signal:controller.signal})}finally{clearTimeout(fetchTimer)}
  if(!response.ok)throw Error("Could not retrieve this Reel. Check your connection and try again.");
  const blob=await response.blob();
  if(!blob.type.startsWith("video/"))throw Error("The Reel file could not be read as a video.");
  sourceUrl=URL.createObjectURL(blob);
  video=document.createElement("video");
  video.src=sourceUrl;video.muted=true;video.playsInline=true;video.preload="auto";
  await new Promise((resolve,reject)=>{
   video.onloadedmetadata=resolve;
   video.onerror=()=>reject(Error("This video format cannot be processed on this device."));
   video.load();
  });
  const width=video.videoWidth||720,height=video.videoHeight||1280;
  const scale=Math.min(1,720/Math.max(width,height));
  const canvas=document.createElement("canvas");
  canvas.width=Math.max(2,Math.round(width*scale));canvas.height=Math.max(2,Math.round(height*scale));
  const ctx=canvas.getContext("2d");
  if(!ctx)throw Error("Video export is unavailable.");
  const stream=canvas.captureStream(24);
  if(typeof video.captureStream==="function"){
   const audioStream=video.captureStream();
   audioStream.getAudioTracks().forEach(track=>stream.addTrack(track));
  }
  const mime=["video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"].find(type=>MediaRecorder.isTypeSupported(type));
  if(!mime)throw Error("This browser cannot export a watermarked video.");
  const chunks=[];
  recorder=new MediaRecorder(stream,{mimeType:mime});
  recorder.ondataavailable=event=>{if(event.data&&event.data.size)chunks.push(event.data)};
  const stopped=new Promise((resolve,reject)=>{
   recorder.onstop=resolve;
   recorder.onerror=()=>reject(Error("Video export failed while recording."));
  });
  const drawFrame=()=>{
   if(!video||video.readyState<2)return;
   ctx.drawImage(video,0,0,canvas.width,canvas.height);
   if(Number.isFinite(video.duration)&&video.duration-video.currentTime<=3){
   const pad=Math.max(12,canvas.width*.025),fontSize=Math.max(18,canvas.width*.045);
   ctx.font="bold "+fontSize+"px Arial";
   const label="UNITARY",wordWidth=ctx.measureText(label).width,icon=fontSize*1.18,gap=fontSize*.34,total=icon+gap+wordWidth;
   const left=canvas.width-total-pad*2,top=canvas.height-fontSize-pad*1.7;
   ctx.fillStyle="rgba(0,0,0,.58)";ctx.fillRect(left,top,total+pad*2,fontSize+pad*1.35);
   ctx.strokeStyle="#fff";ctx.lineWidth=Math.max(2,fontSize*.15);ctx.lineCap="round";ctx.lineJoin="round";
   ctx.beginPath();ctx.moveTo(left+pad+icon*.2,top+fontSize*.16);ctx.lineTo(left+pad+icon*.2,top+fontSize*.66);
   ctx.quadraticCurveTo(left+pad+icon*.2,top+fontSize*.94,left+pad+icon*.5,top+fontSize*.94);
   ctx.quadraticCurveTo(left+pad+icon*.8,top+fontSize*.94,left+pad+icon*.8,top+fontSize*.66);
   ctx.lineTo(left+pad+icon*.8,top+fontSize*.16);ctx.stroke();
   ctx.fillStyle="#fff";ctx.beginPath();ctx.moveTo(left+pad+icon*.82,top+fontSize*.02);
   ctx.lineTo(left+pad+icon*.94,top+fontSize*.2);ctx.lineTo(left+pad+icon*.82,top+fontSize*.38);
   ctx.lineTo(left+pad+icon*.7,top+fontSize*.2);ctx.closePath();ctx.fill();
   ctx.fillStyle="#fff";ctx.textAlign="left";ctx.textBaseline="middle";
   ctx.fillText(label,left+pad+icon+gap,top+fontSize*.48);
   ctx.font=Math.max(11,fontSize*.42)+"px Arial";ctx.textAlign="right";ctx.textBaseline="bottom";
   ctx.fillText("@"+String(author||"Unitary").replace(/^@/,"").slice(0,28),canvas.width-pad,canvas.height-pad-fontSize*.95);
   }
  };
  let frameLoop=true,lastProgress=-1;
  const animate=()=>{if(!frameLoop)return;drawFrame();const elapsed=Math.floor(video.currentTime||0);if(elapsed!==lastProgress){lastProgress=elapsed;msg("Preparing download… "+elapsed+" / "+Math.ceil(video.duration||0)+" seconds")}raf=requestAnimationFrame(animate)};
  const ended=new Promise((resolve,reject)=>{
   video.onended=resolve;
   video.onerror=()=>reject(Error("Video playback failed during export."));
  });
  recorder.start(500);
  await video.play();
  drawFrame();
  animate();
  await ended;
  frameLoop=false;if(raf)cancelAnimationFrame(raf);
  drawFrame();
  if(recorder.state!=="inactive")recorder.stop();
  await stopped;
  const out=new Blob(chunks,{type:mime});
  if(!out.size)throw Error("The video export was empty. Please try again.");
  const outUrl=URL.createObjectURL(out),link=document.createElement("a");
  link.href=outUrl;link.download="unitary-reel-"+Date.now()+".webm";
  document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(outUrl),60000);
  msg("Complete Reel exported. Save the video file to your device.");
 }catch(e){
  if(recorder&&recorder.state!=="inactive"){try{recorder.stop()}catch{}}
  error(e);
 }finally{
  if(raf)cancelAnimationFrame(raf);
  if(video){video.pause();video.removeAttribute("src");video.load()}
  if(sourceUrl)URL.revokeObjectURL(sourceUrl);
  if(button){button.disabled=false;button.textContent="Download"}
 }
}
async function toggleReelFollow(uid){
 if(!uid||uid===S.user.uid)return msg("This is your Reel.",true);
 try{
  const ref=db().collection("users").doc(S.user.uid),snap=await ref.get(),data=snap.exists?snap.data():{},following=Array.isArray(data.following)?data.following:[];
  const isFollowing=following.includes(uid);
  await ref.set({following:isFollowing?firebase.firestore.FieldValue.arrayRemove(uid):firebase.firestore.FieldValue.arrayUnion(uid)},{merge:true});
  await loadReels();
 }catch(e){error(e)}
}
async function shareReel(id){
 const url=location.origin+location.pathname+"#reel-"+encodeURIComponent(id);
 try{
  if(navigator.share){await navigator.share({title:"Watch this Reel on Unitary",text:"Check out this Reel on Unitary",url});return}
  if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(url);msg("Reel link copied. You can share it anywhere.");return}
  window.prompt("Copy this Reel link:",url);
 }catch(e){if(e&&e.name!=="AbortError")error(e)}
}
async function loadReels(){
 const box=$("reelsContainer");if(!box)return;
 if(reelObserver){reelObserver.disconnect();reelObserver=null}
 box.querySelectorAll("video").forEach(v=>{try{v.pause()}catch(e){}});
 box.replaceChildren(txt("p","Loading Reels…"));
 try{
  const [snap,ownSnap]=await Promise.all([
   db().collection("reels").orderBy("createdAt","desc").limit(40).get(),
   db().collection("users").doc(S.user.uid).get()
  ]);
  const own=ownSnap.exists?ownSnap.data():{},following=Array.isArray(own.following)?own.following:[];
  box.replaceChildren();
  if(snap.empty){box.append(txt("p","No Reels yet. Share the first short video."));return}
  const reelDocs=snap.docs.slice(0,8);const reelResults=await Promise.all(reelDocs.map(async doc=>{try{return {doc,url:await mediaUrl(doc.data().url)}}catch(err){console.warn("Skipping Reel with unavailable media",doc.id,err);return null}}));const reelUrls=reelResults.filter(Boolean);
  if(!reelUrls.length){box.append(txt("p","Reels could not be loaded. Check your connection and try Refresh."));return}
  for(const entry of reelUrls){
   const d=entry.doc;
   const x=d.data(),card=document.createElement("article");card.className="reel-card";card.id="reel-"+d.id;
   const stage=document.createElement("div");stage.className="reel-stage";
   const v=document.createElement("video");v.src=entry.url;v.controls=true;v.playsInline=true;v.preload="none";v.loading="lazy";v.loop=true;v.addEventListener("play",()=>{box.querySelectorAll("video").forEach(other=>{if(other!==v&&!other.paused)other.pause()})});
   const overlay=document.createElement("div");overlay.className="reel-overlay";
   const info=document.createElement("div");info.className="reel-info";
   const poster=document.createElement("div");poster.className="reel-poster";
   poster.append(txt("b",x.author||"Unitary member"));
   if(x.uid&&x.uid!==S.user.uid){
    const follow=safeButton(following.includes(x.uid)?"Following":"Follow",()=>toggleReelFollow(x.uid),"reel-follow-btn");
    poster.append(follow);
   }else if(x.uid===S.user.uid){poster.append(txt("span","Your Reel"))}
   info.append(poster);
   if(x.caption)info.append(txt("p",x.caption));
   const rail=document.createElement("div");rail.className="reel-rail";
   const liked=(x.likes||[]).includes(S.user.uid);
   const like=safeButton((liked?"♥":"♡")+"\n"+((x.likes||[]).length),()=>toggleReelLike(d.id,x.likes||[]),"reel-action");
   const commentPanel=commentsSection("reels",d.id,true);commentPanel.classList.add("reel-comments-panel","hidden");
   const commentToggle=safeButton("Comment",()=>{const opening=commentPanel.classList.contains("hidden");commentPanel.classList.toggle("hidden");if(opening&&!commentPanel.dataset.loaded){commentPanel.dataset.loaded="1";commentPanel.loadComments()}},"reel-action");
   const share=safeButton("↗\nShare",()=>shareReel(d.id),"reel-action");
   const more=document.createElement("details");more.className="reel-more";
   const summary=txt("summary","⋯");summary.setAttribute("aria-label","More Reel options");
   const download=safeButton("Download",()=>{mediaUrl(x.url).then(url=>downloadWatermarkedReel(url,x.author,download)).catch(error);more.open=false},"reel-download-option");
   more.append(summary,download);rail.append(like,commentToggle,share,more);overlay.append(info,rail);stage.append(v,overlay,commentPanel);
   card.append(stage);box.append(card);
  }
  if("IntersectionObserver" in window){reelObserver=new IntersectionObserver(entries=>{entries.forEach(entry=>{const video=entry.target;if(!entry.isIntersecting&&!video.paused)video.pause();if(entry.isIntersecting&&entry.intersectionRatio>=0.6){box.querySelectorAll("video").forEach(other=>{if(other!==video&&!other.paused)other.pause()})}})},{threshold:0.15,rootMargin:"100px"});box.querySelectorAll("video").forEach(video=>reelObserver.observe(video))}
  if(location.hash.startsWith("#reel-")){
   const target=document.getElementById(decodeURIComponent(location.hash.slice(1)));
   if(target)target.scrollIntoView({behavior:"smooth",block:"start"});
  }
 }catch(e){error(e)}
}

async function startGroupCall(type){if(!currentGroup)return msg("Open a group before starting a call.",true);if(!window.UnitaryGroupCalls)return msg("Group calling module is still loading. Refresh and try again.",true);try{await window.UnitaryGroupCalls.join(currentGroup,type,S.user);$("groupCallStage").classList.remove("hidden");$("groupCallStatus").textContent=type==="video"?"Joining group video call…":"Joining group voice call…";$("startGroupVoiceBtn").disabled=true;$("startGroupVideoBtn").disabled=true}catch(e){error(e)}}
async function endGroupCall(){try{if(window.UnitaryGroupCalls)await window.UnitaryGroupCalls.leave()}catch(e){console.warn(e)}$("groupCallStage").classList.add("hidden");$("groupCallStatus").textContent="You left the group call.";$("groupCallMedia").replaceChildren();$("startGroupVoiceBtn").disabled=false;$("startGroupVideoBtn").disabled=false}
function callRef(id){return db().collection("calls").doc(id)}
function setCallStatus(t){if($("callStatus"))$("callStatus").textContent=t}
function attachCallMedia(type){$("activeCall").classList.remove("hidden");$("localVideo").srcObject=callStream;$("localVideo").classList.toggle("hidden",type!=="video");$("remoteVideo").classList.toggle("hidden",type!=="video");}
async function setupPeer(type){let constraints=type==="video"?{audio:true,video:true}:{audio:true,video:false};callStream=await navigator.mediaDevices.getUserMedia(constraints);callPC=new RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"}]});callStream.getTracks().forEach(t=>callPC.addTrack(t,callStream));callPC.ontrack=e=>{if(e.streams&&e.streams[0]){if(type==="video")$("remoteVideo").srcObject=e.streams[0];else $("remoteAudio").srcObject=e.streams[0]}};callPC.onconnectionstatechange=()=>{if(callPC&&callPC.connectionState==="connected")setCallStatus("Connected");if(callPC&&["failed","disconnected"].includes(callPC.connectionState))setCallStatus("Connection interrupted")};callPC.onicecandidate=e=>{if(e.candidate&&callDocId)callRef(callDocId).collection("candidates").add({from:S.user.uid,candidate:e.candidate.toJSON(),createdAt:stamp()}).catch(error)};attachCallMedia(type)}
async function watchCandidates(){if(candidateUnsub)candidateUnsub();candidateUnsub=callRef(callDocId).collection("candidates").onSnapshot(s=>s.docChanges().forEach(ch=>{let x=ch.doc.data();if(ch.type!=="added"||x.from===S.user.uid)return;let c=new RTCIceCandidate(x.candidate);if(callPC&&callPC.remoteDescription)callPC.addIceCandidate(c).catch(error);else pendingIce.push(c)}),error)}
async function drainIce(){for(let c of pendingIce.splice(0)){try{await callPC.addIceCandidate(c)}catch(e){console.warn(e)}}}
async function startPersonalCall(type){let to=val("callRecipientUid");if(!to||to===S.user.uid)return msg("Enter another user's valid ID.",true);if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)return msg("This browser does not support voice/video calls.",true);try{await setupPeer(type);let ref=db().collection("calls").doc();callDocId=ref.id;callRole="caller";let offer=await callPC.createOffer();await ref.set({caller:S.user.uid,callee:to,type,status:"ringing",offer:{type:offer.type,sdp:offer.sdp},createdAt:stamp()});await callPC.setLocalDescription(offer);$("callTitle").textContent=type==="video"?"Personal video call":"Personal voice call";setCallStatus("Calling… Waiting for the other person.");await watchCandidates();callUnsub=ref.onSnapshot(async snap=>{if(!snap.exists)return;let d=snap.data();if(d.answer&&callPC&&!callPC.remoteDescription){await callPC.setRemoteDescription(new RTCSessionDescription(d.answer));await drainIce();setCallStatus("Connecting…")}if(["declined","ended"].includes(d.status)){setCallStatus(d.status==="declined"?"Call declined.":"Call ended.");cleanupCall(false)}})}catch(e){cleanupCall(false);error(e)}}
async function acceptPersonalCall(id){try{let ref=callRef(id),snap=await ref.get();if(!snap.exists)throw Error("This call is no longer available.");let d=snap.data();if(d.callee!==S.user.uid||d.status!=="ringing")throw Error("This call is no longer ringing.");callDocId=id;callRole="callee";await setupPeer(d.type);await callPC.setRemoteDescription(new RTCSessionDescription(d.offer));await drainIce();let answer=await callPC.createAnswer();await callPC.setLocalDescription(answer);await ref.update({answer:{type:answer.type,sdp:answer.sdp},status:"active"});$("callTitle").textContent=d.type==="video"?"Personal video call":"Personal voice call";setCallStatus("Connecting…");await watchCandidates();callUnsub=ref.onSnapshot(s=>{if(s.exists&&["declined","ended"].includes(s.data().status)){setCallStatus("Call ended.");cleanupCall(false)}})}catch(e){cleanupCall(false);error(e)}}
async function declinePersonalCall(id){try{await callRef(id).update({status:"declined",endedAt:stamp()})}catch(e){error(e)}}
async function endPersonalCall(){if(callDocId){try{await callRef(callDocId).update({status:"ended",endedAt:stamp()})}catch(e){console.warn(e)}}cleanupCall(true)}
function cleanupCall(hide=true){if(callUnsub){callUnsub();callUnsub=null}if(candidateUnsub){candidateUnsub();candidateUnsub=null}if(callPC){callPC.onicecandidate=null;callPC.close();callPC=null}if(callStream){callStream.getTracks().forEach(t=>t.stop());callStream=null}pendingIce=[];if($("localVideo"))$("localVideo").srcObject=null;if($("remoteVideo"))$("remoteVideo").srcObject=null;if($("remoteAudio"))$("remoteAudio").srcObject=null;if(hide)$("activeCall").classList.add("hidden");callDocId=null;callRole=null}
function listenIncomingCalls(){if(incomingUnsub)incomingUnsub();incomingUnsub=db().collection("calls").where("callee","==",S.user.uid).limit(50).onSnapshot(s=>{let box=$("incomingCalls");if(!box)return;box.replaceChildren();s.forEach(d=>{let x=d.data();if(x.status!=="ringing")return;let card=document.createElement("article");card.className="post";card.append(txt("b",(x.type==="video"?"Video":"Voice")+" call from "+x.caller));card.append(safeButton("Accept",()=>acceptPersonalCall(d.id),"btn"),safeButton("Decline",()=>declinePersonalCall(d.id)));box.append(card)})},e=>console.warn("Incoming call listener:",e))}
async function loadCallHistory(){let box=$("callHistory");if(!box||!S.user)return;box.replaceChildren();try{let [a,b]=await Promise.all([db().collection("calls").where("caller","==",S.user.uid).limit(20).get(),db().collection("calls").where("callee","==",S.user.uid).limit(20).get()]);let all=[];a.forEach(d=>all.push({id:d.id,...d.data()}));b.forEach(d=>all.push({id:d.id,...d.data()}));all.sort((x,y)=>(y.createdAt?.toMillis?.()||0)-(x.createdAt?.toMillis?.()||0));if(!all.length)box.append(txt("p","No calls yet."));all.slice(0,20).forEach(x=>{let label=(x.type==="video"?"Video":"Voice")+" · "+(x.caller===S.user.uid?"Outgoing":"Incoming")+" · "+x.status;box.append(txt("article",label))})}catch(e){error(e)}}

function theme(t){S.theme=t;document.body.classList.toggle("dark",t==="dark");try{localStorage.setItem("unitary_theme",t)}catch(e){}}
function events(){$("openSignup").onclick=()=>{page("authSection");mode("signup")};$("openLogin").onclick=()=>{page("authSection");mode("login")};$("backHome").onclick=()=>page("publicHome");$("loginTab").onclick=()=>mode("login");$("signupTab").onclick=()=>mode("signup");$("authForm").onsubmit=e=>{e.preventDefault();S.mode==="signup"?signup():login()};$("resetPasswordBtn").onclick=reset;$("logoutBtn").onclick=()=>auth().signOut().catch(error);$("themeBtn").onclick=()=>theme(S.theme==="dark"?"light":"dark");$("createPostForm").onsubmit=publish;$("profileForm").onsubmit=saveProfile;$("communityForm").onsubmit=makeCommunity;$("groupForm").onsubmit=createGroup;$("groupMessageForm").onsubmit=sendGroupMessage;$("closeGroupChat").onclick=()=>{$("groupChatPanel").classList.add("hidden");currentGroup=null;if(groupUnsub){groupUnsub();groupUnsub=null}};$("reelForm").onsubmit=publishReel;$("startGroupVoiceBtn").onclick=()=>startGroupCall("voice");$("startGroupVideoBtn").onclick=()=>startGroupCall("video");$("leaveGroupCallBtn").onclick=endGroupCall;$("voiceCallBtn").onclick=()=>startPersonalCall("voice");$("videoCallBtn").onclick=()=>startPersonalCall("video");$("endCallBtn").onclick=endPersonalCall;$("muteCallBtn").onclick=()=>{if(callStream){let t=callStream.getAudioTracks()[0];if(t){t.enabled=!t.enabled;$("muteCallBtn").textContent=t.enabled?"Mute":"Unmute"}}};$("cameraCallBtn").onclick=()=>{if(callStream){let t=callStream.getVideoTracks()[0];if(t){t.enabled=!t.enabled;$("cameraCallBtn").textContent=t.enabled?"Camera off":"Camera on"}}};$("messageForm").onsubmit=send;$("openGiphyPicker").onclick=()=>{let panel=$("giphyPicker");panel.classList.toggle("hidden");if(!panel.classList.contains("hidden"))loadGiphy("trending")};$("giphySearchBtn").onclick=()=>loadGiphy("search");$("giphySearch").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();loadGiphy("search")}};$("loadMessagesBtn").onclick=loadMessages;$("searchBtn").onclick=search;$("searchInput").onkeydown=e=>{if(e.key==="Enter")search()};$("refreshFeed").onclick=posts;document.querySelectorAll("[data-section]").forEach(b=>b.onclick=()=>nav(b.dataset.section))}
async function start(){$("year").textContent=new Date().getFullYear();try{theme(localStorage.getItem("unitary_theme")||"light")}catch(e){theme("light")}events();mode("login");if(!window.UNITARY_FIREBASE_READY||!window.auth||!window.db||!window.storage){page("publicHome");console.error("Firebase setup error",window.UNITARY_FIREBASE_ERROR);return}try{if(window.UNITARY_AUTH_PERSISTENCE)await window.UNITARY_AUTH_PERSISTENCE}catch(e){console.error(e)}auth().onAuthStateChanged(async u=>{S.user=u||null;$("logoutBtn").classList.toggle("hidden",!u);if(!u){if(incomingUnsub){incomingUnsub();incomingUnsub=null}if(groupUnsub){groupUnsub();groupUnsub=null}cleanupCall(true);page("publicHome");return}page("appSection");nav("home");listenIncomingCalls();await profile()})}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start()})();