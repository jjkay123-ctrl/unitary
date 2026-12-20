/* Unitary Appwrite compatibility layer — browser-safe client only. */
(()=>{"use strict";
 const CFG={endpoint:"https://sgp.cloud.appwrite.io/v1",projectId:"6b15246600225c07055d",databaseId:"unitary_main",bucketId:"unitary_media"};
 const A=window.Appwrite;
 if(!A){window.UNITARY_APPWRITE_ERROR=new Error("Appwrite SDK did not load.");return;}
 const client=new A.Client().setEndpoint(CFG.endpoint).setProject(CFG.projectId);
 const account=new A.Account(client),tables=new A.TablesDB(client),storage=new A.Storage(client),functions=new A.Functions(client);
 const listeners=new Set(), OP="__unitary_op", DATE="__unitary_date";
 const iso=d=>d instanceof Date?d.toISOString():d;
 const marker=(kind,values=[])=>({[OP]:kind,values});
 const timestamp=d=>({[DATE]:iso(d),toDate:()=>new Date(iso(d)),toMillis:()=>new Date(iso(d)).getTime()});
 const convertIn=v=>{
  if(v&&v[DATE])return v[DATE];
  if(v&&v[OP])return v;
  if(v instanceof Date)return v.toISOString();
  if(Array.isArray(v))return v.map(convertIn);
  if(v&&typeof v==="object"){const o={};Object.keys(v).forEach(k=>o[k]=convertIn(v[k]));return o;}
  return v;
 };
 const convertOut=v=>{
  if(Array.isArray(v))return v.map(convertOut);
  if(v&&typeof v==="object"){const o={};Object.keys(v).forEach(k=>o[k]=convertOut(v[k]));return o;}
  if(typeof v==="string"&&v.length>19&&v[4]==="-"&&v[7]==="-"&&v.includes("T"))return timestamp(v);
  return v;
 };
 const hashId=s=>{
  s=String(s||"");
  if(/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(s))return s;
  let h1=2166136261,h2=2246822519;
  for(let i=0;i<s.length;i++){h1=Math.imul(h1^s.charCodeAt(i),16777619);h2=Math.imul(h2^s.charCodeAt(i),3266489917);}
  return "d"+(h1>>>0).toString(36)+(h2>>>0).toString(36);
 };
 const hashRowId=(name,id,parentId=null)=>hashId(String(name)+"|"+String(parentId||"")+"|"+String(id));
 const current=()=>window.UNITARY_CURRENT_USER||null;
 const publicCollections=new Set(["usernames","display_names","communities","community_members","groups","group_members","follows","skillExchanges","unitaryPolls","post_reactions","reel_reactions","channels","channel_subscriptions","channel_posts"]);
 const privateCollections=new Set(["messages","calls","chats","notifications","saved","timeCapsules","skillExchanges","unitaryPolls","memoryTimeline","trustedCircles"]);
 const roleUser=id=>{
  if(id&&typeof id==="object")id=id.$id||id.userId||id.uid||id.id||"";
  if(typeof id!=="string"&&typeof id!=="number")return null;
  const clean=String(id).trim().replace(/^user:/,"").replace(/\/(?:verified|unverified)$/,"");
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(clean)?A.Role.user(clean):null;
 };
 async function permissionsFor(name,data,parentId){
  const perms=[],owner=data.uid||data.userId||data.ownerId||data.from||data.caller||data.authorId||current()?.$id;
  const visibility=String(data.visibility||"public").toLowerCase();
  const rawPeople=[owner,data.to,data.recipientId,data.callee,data.caller,...(Array.isArray(data.participants)?data.participants:[]),...(Array.isArray(data.participantIds)?data.participantIds:[])];
  const people=new Set(rawPeople.map(id=>{if(id&&typeof id==="object")return id.$id||id.userId||id.uid||id.id||"";return id;}).filter(id=>typeof id==="string"||typeof id==="number").map(String).filter(id=>!!roleUser(id)));
  const addPermission=(method,id)=>{const role=roleUser(id);if(role)perms.push(A.Permission[method](role));};
  let publicRow=publicCollections.has(name);
  if(name==="users")publicRow=true;
  if(["posts","reels","statuses"].includes(name)){
   let privateOwner=false;if(owner){try{const profile=await getDoc("users",owner);privateOwner=profile?.isPrivate===true;}catch(_){}}
   publicRow=!privateOwner&&visibility==="public";
   if(privateOwner){try{const followers=await listDocs("users",null,[{field:"following",op:"array-contains",value:String(owner)}],null,100);followers.forEach(f=>{if(roleUser(f.id))people.add(String(f.id));});}catch(_){}}
  }
  if(["comments","replies"].includes(name))publicRow=visibility==="public";
  if(publicRow)perms.push(A.Permission.read(A.Role.any()));else addPermission("read",owner);
  if(name==="messages"&&parentId){try{const members=await listDocs("group_members",null,[{field:"groupId",op:"==",value:String(parentId)}],null,100);members.forEach(m=>{const uid=m.data()?.userId;if(roleUser(uid))people.add(String(uid));});}catch(_){}}
  people.forEach(id=>addPermission("read",id));
  addPermission("update",owner);addPermission("delete",owner);
  if(name==="calls")people.forEach(id=>addPermission("update",id));
  return [...new Set(perms)];
 }
 class Snap{
  constructor(id,data){this.id=id;this._data=data;this.exists=!!data;}
  data(){return this._data?convertOut(this._data):undefined;}
  get ref(){return null;}
 }
 class QuerySnap{
  constructor(docs){this.docs=docs;this.size=docs.length;this.empty=!docs.length;}
  forEach(fn){this.docs.forEach(fn);}
 }
 class DocRef{
  constructor(name,id,parentId=null){this.name=name;this.id=String(id);this.parentId=parentId;}
  async get(){try{return new Snap(this.id,await getDoc(this.name,this.id,this.parentId));}catch(e){if(e.code===404||e.type==="row_not_found")return new Snap(this.id,null);throw e;}}
  async set(data,options={}){const prior=options.merge?await this.get():null;const merged=prior?.exists?mergeData(prior.data(),data):data;return saveDoc(this.name,this.id,merged,this.parentId,!!prior?.exists);}
  async update(data){const prior=await this.get();if(!prior.exists)throw Error("This item no longer exists.");return saveDoc(this.name,this.id,mergeData(prior.data(),data),this.parentId,true);}
  async delete(){const id=hashRowId(this.name,this.id,this.parentId);return tables.deleteRow({databaseId:CFG.databaseId,tableId:"unitary_documents",rowId:id});}
  collection(name){return new CollectionRef(name,this.id);}
  onSnapshot(next,fail){return watch(this.name,this.id,this.parentId,next,fail);}
 }
 class CollectionRef{
  constructor(name,parentId=null){this.name=name;this.parentId=parentId;this.filters=[];this.sort=null;this.max=100;}
  doc(id){return new DocRef(this.name,id||A.ID.unique(),this.parentId);}
  where(field,op,value){this.filters.push({field,op,value:convertIn(value)});return this;}
  orderBy(field,direction="asc"){this.sort={field,direction};return this;}
  limit(n){this.max=Math.max(1,Math.min(100,Number(n)||100));return this;}
  async add(data){const id=A.ID.unique();await saveDoc(this.name,id,data,this.parentId,false);return {id};}
  async get(){return new QuerySnap(await listDocs(this.name,this.parentId,this.filters,this.sort,this.max));}
  onSnapshot(next,fail){return watch(this.name,null,this.parentId,next,fail,this.filters,this.sort,this.max);}
 }
 function mergeData(oldData,newData){
  const out={...(oldData||{})};
  Object.keys(newData||{}).forEach(k=>{
   const v=newData[k];
   if(v&&v[OP]==="arrayUnion"){const a=Array.isArray(out[k])?out[k].slice():[];v.values.forEach(x=>{if(!a.some(y=>JSON.stringify(y)===JSON.stringify(x)))a.push(x)});out[k]=a;}
   else if(v&&v[OP]==="arrayRemove"){const a=Array.isArray(out[k])?out[k]:[];out[k]=a.filter(x=>!v.values.some(y=>JSON.stringify(y)===JSON.stringify(x)));}
   else out[k]=v;
  });
  return out;
 }
 async function getDoc(name,id,parentId=null){
  const row=await tables.getRow({databaseId:CFG.databaseId,tableId:"unitary_documents",rowId:hashRowId(name,id,parentId)});
  if(row.collectionName!==name||String(row.parentId||"")!==String(parentId?hashId(parentId):""))throw Object.assign(new Error("Row not found"),{code:404});
  const stored=JSON.parse(row.payload||"{}");
  return stored.data||stored;
 }
 async function saveDoc(name,id,data,parentId=null,update=false){
  const safe=mergeData({},data||{});
  if(name==="messages"){
   if(update)throw new Error("Private messages cannot be edited from this client.");
   if(!parentId)throw new Error("A conversation is required to send a message.");
   const senderId=String(current()?.$id||"");
   const recipientId=String(safe.to||"");
   if(!senderId)throw new Error("Sign in before sending a private message.");
   if(String(safe.from||"")!==senderId)throw new Error("Sender identity does not match the signed-in account.");
   if(!recipientId||recipientId===senderId)throw new Error("Choose a valid recipient.");
   let execution;
   try{
    // Use the already-authenticated browser client. Appwrite's Web SDK
    // automatically sends the signed-in session for function executions.
    execution=await functions.createExecution({
     functionId:"unitary-message-access",
     body:JSON.stringify({id:String(id),parentId:String(parentId),data:convertIn(safe)}),
     async:false,
     method:"POST",
     path:"/"
    });
   }catch(e){
    throw new Error("Private message request could not reach Appwrite. "+(e?.message||"Network request failed."));
   }
   let result={};
   try{result=JSON.parse(execution.responseBody||"{}");}
   catch(_){throw new Error("The Appwrite message service returned an unreadable response.");}
   if(Number(execution.responseStatusCode)>=400||!result.ok)throw new Error(result.error||("Appwrite rejected the message (HTTP "+execution.responseStatusCode+")."));
   return {$id:String(id)};
  }
  if(name==="calls"){
   let execution;
   try{
    execution=await functions.createExecution({functionId:"unitary-message-access",body:JSON.stringify({mode:update?"update-call":"create-call",id:String(id),data:convertIn(safe)}),async:false,method:"POST",path:"/"});
   }catch(e){throw new Error("Secure call service could not be reached. "+(e?.message||"Network request failed."));}
   let result={};try{result=JSON.parse(execution.responseBody||"{}");}catch(_){throw new Error("Secure call service returned an unreadable response.");}
   if(Number(execution.responseStatusCode)>=400||!result.ok)throw new Error(result.error||("Call record was rejected (HTTP "+execution.responseStatusCode+")."));
   return {$id:String(id)};
  }
  const owner=safe.uid||safe.userId||safe.ownerId||safe.from||safe.caller||safe.authorId||current()?.$id||"";
  const rowId=hashRowId(name,id,parentId),payload=JSON.stringify(convertIn(safe)),permissions=await permissionsFor(name,safe,parentId);
  const row={collectionName:name,firestoreId:rowId,parentId:parentId?hashId(parentId):null,ownerId:owner||null,visibility:publicCollections.has(name)?"public":"private",payload:JSON.stringify({__id:String(id),data:JSON.parse(payload)}),createdAt:(safe.createdAt?.[DATE]||safe.createdAt||new Date().toISOString())};
  if(update)return tables.updateRow({databaseId:CFG.databaseId,tableId:"unitary_documents",rowId,data:row,permissions});
  return tables.createRow({databaseId:CFG.databaseId,tableId:"unitary_documents",rowId,data:row,permissions});
 }
 function compare(v,op,target){
  if(v&&v.toMillis)v=v.toMillis();
  if(target&&target[DATE])target=new Date(target[DATE]).getTime();
  else if(target&&target.toMillis)target=target.toMillis();
  if(v instanceof Date)v=v.getTime();
  if(typeof v==="string"&&v.length>19&&v[4]==="-"&&v[7]==="-"&&v.includes("T"))v=new Date(v).getTime();
  if(op==="==")return v===target||String(v)===String(target);
  if(op==="!=")return v!==target;
  if(op===">")return v>target;
  if(op===">=")return v>=target;
  if(op==="<")return v<target;
  if(op==="<=")return v<=target;
  if(op==="array-contains")return Array.isArray(v)&&v.some(x=>String(x)===String(target));
  if(op==="in")return Array.isArray(target)&&target.some(x=>String(x)===String(v));
  return false;
 }
 async function listDocs(name,parentId,filters=[],sort=null,max=100){
  const all=[];let offset=0;
  while(offset<1000){
   const queries=[A.Query.equal("collectionName",name),A.Query.limit(100),A.Query.offset(offset)];
   if(parentId)queries.push(A.Query.equal("parentId",hashId(parentId)));
   const page=await tables.listRows({databaseId:CFG.databaseId,tableId:"unitary_documents",queries});
   page.rows.forEach(row=>{try{const stored=JSON.parse(row.payload||"{}");all.push({id:stored.__id||row.firestoreId,data:stored.data||stored});}catch(_){}});
   if(page.rows.length<100)break;offset+=100;
  }
  let filtered=all.filter(x=>filters.every(f=>compare(x.data[f.field],f.op,f.value)));
  if(sort)filtered.sort((a,b)=>{let x=a.data[sort.field],y=b.data[sort.field];x=x?.toMillis?x.toMillis():x;y=y?.toMillis?y.toMillis():y;return (x<y?-1:x>y?1:0)*(sort.direction==="desc"?-1:1)});
  return filtered.slice(0,max).map(x=>new Snap(x.id,x.data));
 }
 function watch(name,id,parentId,next,fail,filters=[],sort=null,max=100){
  let closed=false,sub=null,realtime=null;
  const refresh=async()=>{if(closed)return;try{if(id){const s=await new DocRef(name,id,parentId).get();next(s);}else{const q=new CollectionRef(name,parentId);q.filters=filters;q.sort=sort;q.max=max;next(await q.get());}}catch(e){if(fail)fail(e);}};
  const channel="tablesdb."+CFG.databaseId+".tables.unitary_documents.rows";
  try{realtime=new A.Realtime(client);Promise.resolve(realtime.subscribe(A.Channel.tablesdb(CFG.databaseId).table("unitary_documents").row(),()=>refresh())).then(value=>{sub=value;if(closed){try{if(typeof sub==="function")sub();else if(sub?.unsubscribe)sub.unsubscribe();else sub?.close?.();}catch(_){}}}).catch(e=>console.warn("Realtime subscription unavailable.",e));}catch(e){console.warn("Realtime subscription unavailable; using initial load only.",e);}
  refresh();
  return ()=>{closed=true;try{if(typeof sub==="function")sub();else if(sub?.close)sub.close();else if(sub?.unsubscribe)sub.unsubscribe();}catch(_){}};
 }
 const dbFacade={
  collection:name=>new CollectionRef(name),
  runTransaction:async fn=>{
   const writes=[];
   const tx={get:ref=>ref.get(),set:(ref,data)=>{const write=ref.set(data);writes.push(write);return write;},delete:ref=>{const write=ref.delete();writes.push(write);return write;}};
   const result=await fn(tx);
   await Promise.all(writes);
   return result;
  }
 };
 const userObject=u=>u?{
  uid:u.$id,displayName:u.name||"",email:u.email||"",emailVerified:!!u.emailVerification,photoURL:"",
  sendEmailVerification:async()=>account.createEmailVerification({url:location.origin+location.pathname}),
  updateProfile:async p=>{if(p.displayName)await account.updateName({name:p.displayName});},
  getIdToken:async()=>{const j=await account.createJWT();return j.jwt;}
 }:null;
 const authFacade={
  onAuthStateChanged:cb=>{listeners.add(cb);let active=true;account.get().then(u=>{if(active){window.UNITARY_CURRENT_USER=u;cb(userObject(u));}}).catch(()=>{if(active){window.UNITARY_CURRENT_USER=null;cb(null);}});return()=>{active=false;listeners.delete(cb);};},
  createUserWithEmailAndPassword:async(email,password)=>{const name=(document.getElementById("authDisplayName")?.value||"Unitary member").trim();const u=await account.create({userId:A.ID.unique(),email,password,name});await account.createEmailPasswordSession({email,password});window.UNITARY_CURRENT_USER=await account.get();notifyAuth();return {user:userObject(window.UNITARY_CURRENT_USER)};},
  signInWithEmailAndPassword:async(email,password)=>{await account.createEmailPasswordSession({email,password});window.UNITARY_CURRENT_USER=await account.get();notifyAuth();return {user:userObject(window.UNITARY_CURRENT_USER)};},
  sendPasswordResetEmail:async email=>{const recoveryUrl=new URL(location.href);recoveryUrl.search="";recoveryUrl.hash="";recoveryUrl.searchParams.set("recovery","1");return account.createRecovery({email,url:recoveryUrl.toString()});},
  signOut:async()=>{try{await account.deleteSession({sessionId:"current"});}finally{window.UNITARY_CURRENT_USER=null;notifyAuth();}},
  getRedirectResult:async()=>null,
  signInWithPopup:async()=>{throw new Error("Google sign-in will be enabled after its Appwrite provider is configured. Use email and password for now.");},
  signInWithRedirect:async(provider,success,failure)=>account.createOAuth2Session(provider,success,failure),
  onIdTokenChanged:cb=>authFacade.onAuthStateChanged(cb)
 };
 function notifyAuth(){const u=userObject(window.UNITARY_CURRENT_USER);listeners.forEach(fn=>{try{fn(u)}catch(e){console.error(e)}});}
 const authFn=()=>authFacade;
 authFn.Auth={Persistence:{LOCAL:"local"}};
 window.UNITARY_COMPAT={FieldValue:{serverTimestamp:()=>({[DATE]:new Date().toISOString()}),arrayUnion:(...values)=>marker("arrayUnion",values),arrayRemove:(...values)=>marker("arrayRemove",values)},Timestamp:{fromDate:d=>timestamp(d),now:()=>timestamp(new Date())}};
 window.auth=authFacade;window.db=dbFacade;window.storage={};window.UNITARY_APPWRITE={client,account,tables,storage,functions,config:CFG};
 window.UNITARY_APPWRITE_READY=true;window.UNITARY_AUTH_PERSISTENCE=Promise.resolve();
 window.UNITARY_LEGACY_SUPABASE_DISABLED=false;
 window.UNITARY_STORAGE_PROVIDER="supabase";
 window.UNITARY_CURRENT_USER=null;
 window.UNITARY_APPWRITE_ERROR=null;
 function getDocPublic(name,id){return getDoc(name,id);}
 window.UNITARY_GET_DOC=getDocPublic;
 window.UNITARY_SAVE_DOC=saveDoc;
 window.UNITARY_SOCIAL_ACTION=async(action,payload={})=>{const execution=await functions.createExecution({functionId:"unitary-social-access",body:JSON.stringify({action,...payload}),async:false,method:"POST",path:"/"});let result={};try{result=JSON.parse(execution.responseBody||"{}")}catch(_){throw new Error("The social access service returned an unreadable response.")}if(Number(execution.responseStatusCode)>=400||!result.ok)throw new Error(result.error||("Social access request failed (HTTP "+execution.responseStatusCode+")."));return result;};
 const STORAGE_FUNCTION=["https://xyjpstrnyeiqhbajkxbs","supabase","co"].join(".")+"/functions/v1/unitary-storage";
 const STORAGE_PUBLIC_KEY="sb_publishable_ivrgL8JNJQSWOGZCnihbMw_qbcf2bKD";
 async function storageRequest(options){
  const jwt=(await account.createJWT()).jwt;
  const headers={Authorization:"Bearer "+jwt,apikey:STORAGE_PUBLIC_KEY};
  const response=await fetch(STORAGE_FUNCTION,{method:"POST",headers:{...headers,...(options.headers||{})},body:options.body});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(result.error||"Supabase storage request failed.");
  return result;
 }
 const CALLS_FUNCTION="https://xyjpstrnyeiqhbajkxbs.supabase.co/functions/v1/unitary-calls";
 const GIPHY_FUNCTION="https://xyjpstrnyeiqhbajkxbs.supabase.co/functions/v1/unitary-giphy";
 window.UNITARY_GIPHY_REQUEST=async payload=>{
  const jwt=(await account.createJWT()).jwt;
  const response=await fetch(GIPHY_FUNCTION,{method:"POST",headers:{Authorization:"Bearer "+jwt,apikey:STORAGE_PUBLIC_KEY,"Content-Type":"application/json"},body:JSON.stringify(payload||{})});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(result.error||"GIF service request failed.");
  return result;
 };
 window.UNITARY_CALL_TOKEN=async payload=>{
  const jwt=(await account.createJWT()).jwt;
  const response=await fetch(CALLS_FUNCTION,{method:"POST",headers:{Authorization:"Bearer "+jwt,apikey:STORAGE_PUBLIC_KEY,"Content-Type":"application/json"},body:JSON.stringify(payload||{})});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(result.error||"Secure calling service could not create a token.");
  if(!result.token||!result.serverUrl)throw new Error("Calling service returned incomplete connection details.");
  return result;
 };
 window.UNITARY_MEDIA_URL=async ref=>{
  if(!ref)return "";
  if(ref.startsWith("https://")||ref.startsWith("http://"))return ref;
  if(String(ref).startsWith("unitary_media/")){
   const parts=String(ref).split("/");
   return storage.getFileView({bucketId:CFG.bucketId,fileId:parts[1]}).toString();
  }
  const result=await storageRequest({headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"sign",reference:String(ref)})});
  return result.url;
 };
 window.UNITARY_UPLOAD=async(file,folder,recipientId=null,mediaType="")=>{
  if(!window.UNITARY_CURRENT_USER?.$id)throw new Error("Sign in before uploading.");
  const form=new FormData();
  const uploadFile=mediaType&&file.type!==mediaType?new File([file],file.name||"upload",{type:mediaType,lastModified:file.lastModified||Date.now()}):file;
   form.append("file",uploadFile,uploadFile.name||"upload");
  form.append("folder",folder);
  if(recipientId)form.append("recipientId",String(recipientId));
  const result=await storageRequest({body:form});
  return result.reference;
 };
 function setupSplash(){document.getElementById("unitarySplash")?.classList.add("splash-hidden");}
 window.addEventListener("load",()=>setTimeout(setupSplash,500));
})();