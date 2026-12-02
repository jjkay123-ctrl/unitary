/* Unitary Firebase-API compatibility bridge backed entirely by Supabase.
   This keeps the existing UI code working while its data calls use Postgres/Auth. */
(() => {
  "use strict";
  const sb = window.supabaseClient;
  if (!sb) throw new Error("Supabase client is unavailable.");
  const now = () => new Date().toISOString();
  const uuid = () => crypto.randomUUID();
  const serverTime = Object.freeze({ __unitaryServerTime: true });
  const arrayUnion = (...values) => ({ __unitaryArray: "union", values });
  const arrayRemove = (...values) => ({ __unitaryArray: "remove", values });
  const FV = { serverTimestamp: () => serverTime, arrayUnion, arrayRemove };
  window.firebase = { firestore: { FieldValue: FV } };

  const colMap = { users: "profiles", posts: "posts", communities: "communities",
    groups: "groups", reels: "reels", calls: "calls" };
  const aliases = {
    uid: "user_id", displayName: "display_name", photoURL: "avatar_url",
    createdAt: "created_at", mediaUrl: "media_url", mediaType: "media_type",
    owner: "creator_id", from: "sender_id", to: "receiver_id",
    text: "content", url: "video_path", caller: "caller_id", callee: "callee_id",
    type: "call_type", endedAt: "ended_at"
  };
  const reverse = Object.fromEntries(Object.entries(aliases).map(([a,b])=>[b,a]));
  const timeValue = v => v && v.__unitaryServerTime ? now() : v;
  const normalize = (table, obj) => {
    const out = {};
    for (const [k,raw] of Object.entries(obj || {})) {
      if (k === "id" || k === "author" || k === "members" || k === "likes" ||
          k === "media" || k === "photoURL" && table !== "profiles") continue;
      let key = aliases[k] || k; if (table === "profiles" && k === "uid") continue; if (table === "groups" && k === "owner") key = "owner_id";
      out[key] = timeValue(raw);
    }
    if (table === "posts") {
      if (obj.text !== undefined) out.content = obj.text;
      const media = Array.isArray(obj.media) ? obj.media[0] : null;
      if (media?.storagePath) { out.media_url = media.storagePath; out.media_type = media.type || "image"; }
    }
    if (table === "reels" && obj.url !== undefined) out.video_path = obj.url;
    return out;
  };
  const toLegacy = (table, row) => {
    if (!row) return null;
    const out = { ...row };
    for (const [a,b] of Object.entries(aliases)) if (b in out) { out[a] = out[b]; delete out[b]; }
    if (out.content !== undefined && table === "posts") { out.text = out.content; delete out.content; }
    if (out.content !== undefined && table === "messages") { out.text = out.content; delete out.content; }
    if (out.video_path !== undefined) { out.url = out.video_path; delete out.video_path; }
    if (out.created_at) {
      const d = new Date(out.created_at);
      d.toMillis = () => d.getTime();
      out.createdAt = d; delete out.created_at;
    }
    return out;
  };
  const makeSnap = (id, data) => ({ id, exists: !!data, data: () => data });
  const resultSnap = rows => {
    const docs = rows.map(r => makeSnap(r.id, r.__legacy));
    return { docs, size: docs.length, empty: !docs.length,
      forEach: fn => docs.forEach(fn), docChanges: () => docs.map(doc=>({type:"added",doc})) };
  };
  const split = path => path.split("/").filter(Boolean);
  const resolvePath = path => {
    const p = split(path);
    if (p[0] === "users") return { table:"profiles", id:p[1], kind:p.length===1?"collection":"doc" };
    if (["posts","communities","groups","reels","calls"].includes(p[0])) {
      if (p[0]==="groups" && p.length>=3 && p[2]==="messages") return {table:"group_messages",parent:p[1],kind:p.length===3?"collection":"doc"};
      if (p[0]==="calls" && p.length>=3 && p[2]==="candidates") return {table:"call_ice_candidates",parent:p[1],kind:p.length===3?"collection":"doc"};
      if ((p[0]==="posts"||p[0]==="reels") && p.length>=3 && p[2]==="comments") {
        const isReel=p[0]==="reels";
        if (p.length>=5 && p[4]==="replies") return {table:isReel?"reel_comment_replies":"comment_replies",parent:p[3],root:p[1],kind:p.length===5?"collection":"doc"};
        return {table:isReel?"reel_comments":"post_comments",parent:p[1],kind:p.length===3?"collection":"doc",id:p[3]};
      }
      return { table:colMap[p[0]], id:p[1], kind:p.length===1?"collection":"doc" };
    }
    if (p[0]==="chats" && p[2]==="messages") return {table:"messages",chatId:p[1],kind:p.length===3?"collection":"doc",id:p[3]};
    throw new Error("Unsupported Unitary data path: "+path);
  };
  const chatPair = id => {
    const p=String(id||"").split("_");
    if(p.length!==2) throw new Error("Invalid conversation reference.");
    return p;
  };
  async function hydrate(table,row) {
    if (!row) return null;
    let x={...row};
    if (table==="posts" || table==="reels") {
      const profile=await sb.from("profiles").select("display_name,username").eq("id",row.user_id).maybeSingle();
      x.author=profile.data?.display_name || profile.data?.username || "Unitary member";
      const likesTable=table==="posts"?"post_likes":"reel_likes";
      const likesCol=table==="posts"?"post_id":"reel_id";
      const likes=await sb.from(likesTable).select("user_id").eq(likesCol,row.id);
      x.likes=(likes.data||[]).map(v=>v.user_id);
      if(table==="posts") x.media=row.media_url?[{storagePath:row.media_url,type:row.media_type,name:""}]:[];
    }
    if(table==="groups") {
      const m=await sb.from("group_members").select("user_id").eq("group_id",row.id);
      x.members=(m.data||[]).map(v=>v.user_id);
    }
    if(table==="profiles") x.uid=row.id;
    return toLegacy(table,x);
  }
  function whereMap(table,field,value) {
    const f=aliases[field]||field;
    return [f,value];
  }
  class Query {
    constructor(path, filters=[], order=null, max=null) { this.path=path;this.filters=filters;this.order=order;this.max=max; }
    async add(value) { const ref=new DocRef(this.path+"/"+uuid()); await ref.set(value); return ref; }
    where(field,op,value) { if(op!=="==") throw new Error("Only equality filters are supported."); return new Query(this.path,[...this.filters,[field,value]],this.order,this.max); }
    orderBy(field,direction="asc") { return new Query(this.path,this.filters,[field,direction],this.max); }
    limit(n) { return new Query(this.path,this.filters,this.order,Math.min(1000,Math.max(1,n))); }
    doc(id) { return new DocRef(this.path+"/"+(id||uuid())); }
    async get() {
      const p=resolvePath(this.path); let q=sb.from(p.table).select("*");
      q=applyParent(q,p);
      for(const [field,value] of this.filters) {
        const [f,v]=whereMap(p.table,field,value);
        if(p.table==="calls" && field==="callee") q=q.eq("callee_id",v);
        else q=q.eq(f,timeValue(v));
      }
      if(this.order){const f=aliases[this.order[0]]||this.order[0];q=q.order(f,{ascending:this.order[1]!=="desc"});}
      if(this.max)q=q.limit(this.max);
      const {data,error}=await q;
      if(error)throw error;
      const rows=await Promise.all((data||[]).map(async row=>({...row,__legacy:await hydrate(p.table,row)})));
      if(p.table==="messages" && p.chatId) {
        const [a,b]=chatPair(p.chatId);
        const filtered=rows.filter(r=>(r.sender_id===a&&r.receiver_id===b)||(r.sender_id===b&&r.receiver_id===a));
        return resultSnap(filtered);
      }
      return resultSnap(rows);
    }
    onSnapshot(next,fail) {
      let active=true,channel;
      const refresh=async()=>{try{const snap=await this.get();if(active)next(snap)}catch(e){if(fail)fail(e);else console.error(e)}};
      refresh();
      const p=resolvePath(this.path);
      channel=sb.channel("legacy-"+uuid()).on("postgres_changes",{event:"*",schema:"public",table:p.table},refresh).subscribe();
      return ()=>{active=false;sb.removeChannel(channel);};
    }
  }
  function applyParent(q,p) {
    if(p.parent && p.table==="group_messages") q=q.eq("group_id",p.parent);
    if(p.parent && p.table==="call_ice_candidates") q=q.eq("call_id",p.parent);
    if(p.parent && (p.table==="post_comments"||p.table==="reel_comments")) q=q.eq(p.table==="post_comments"?"post_id":"reel_id",p.parent);
    if(p.parent && (p.table==="comment_replies"||p.table==="reel_comment_replies")) q=q.eq("comment_id",p.parent);
    if(p.chatId) {const [a,b]=chatPair(p.chatId);q=q.or("and(sender_id.eq."+a+",receiver_id.eq."+b+"),and(sender_id.eq."+b+",receiver_id.eq."+a+")");}
    return q;
  }
  class DocRef {
    constructor(path){this.path=path;this.id=split(path).at(-1);}
    collection(name){return new Query(this.path+"/"+name);}
    async get(){const p=resolvePath(this.path);let q=sb.from(p.table).select("*").eq("id",this.id).maybeSingle();
      if(p.table==="messages"){const parent=split(this.path).slice(0,2)[1];const [a,b]=chatPair(parent);q=sb.from(p.table).select("*").eq("id",this.id).maybeSingle();}
      const {data,error}=await q;if(error)throw error;return makeSnap(this.id,await hydrate(p.table,data));}
    async set(value,options={}){return this.write(value,options.merge?"update":"insert");}
    async update(value){return this.write(value,"update");}
    async write(value,mode){
      const p=resolvePath(this.path),table=p.table;
      if(table==="messages" && p.chatId){const [a,b]=chatPair(p.chatId);value={...value,from:value.from||a,to:value.to||b};}
      if(table==="groups" && mode==="insert"){
        const row=normalize(table,value);row.owner_id=row.owner_id||value.owner||sb.auth.getUser().then(x=>x.data.user.id);
        const user=await sb.auth.getUser();row.owner_id=user.data.user.id;
        const {data,error}=await sb.from("groups").insert(row).select("id").single();if(error)throw error;
        await sb.from("group_members").upsert({group_id:data.id,user_id:user.data.user.id});return data;
      }
      if((table==="posts"||table==="reels") && value.likes){
        const likeTable=table==="posts"?"post_likes":"reel_likes",key=table==="posts"?"post_id":"reel_id";
        const user=(await sb.auth.getUser()).data.user?.id;
        const existing=await sb.from(likeTable).select("user_id").eq(key,this.id).eq("user_id",user).maybeSingle();
        const wants=value.likes;
        if(wants.__unitaryArray==="union"&&!existing.data) { const {error}=await sb.from(likeTable).insert({[key]:this.id,user_id:user}); if(error)throw error; }
        if(wants.__unitaryArray==="remove"&&existing.data) { const {error}=await sb.from(likeTable).delete().eq(key,this.id).eq("user_id",user); if(error)throw error; }
        value={...value};delete value.likes;
      }
      if(table==="groups" && value.members?.__unitaryArray){
        const user=(await sb.auth.getUser()).data.user.id;
        if(value.members.__unitaryArray==="union") { const {error}=await sb.from("group_members").upsert({group_id:this.id,user_id:user}); if(error)throw error; }
        value={...value};delete value.members;
      }
      const row=normalize(table,value);
      if(table==="posts" && row.user_id===undefined && mode==="insert") row.user_id=(await sb.auth.getUser()).data.user.id;
      if(table==="reels" && row.user_id===undefined && mode==="insert") row.user_id=(await sb.auth.getUser()).data.user.id;
      if(table==="communities" && row.creator_id===undefined && mode==="insert") row.creator_id=(await sb.auth.getUser()).data.user.id;
      if(table==="messages"){row.sender_id=row.sender_id||value.from;row.receiver_id=row.receiver_id||value.to;row.content=row.content??value.text;row.message_type=value.message_type||"text";}
      if(table==="group_messages") row.group_id=p.parent;
      if(table==="call_ice_candidates") row.call_id=p.parent;
      if(table==="post_comments") row.post_id=p.parent;
      if(table==="reel_comments") row.reel_id=p.parent;
      if(table==="comment_replies" || table==="reel_comment_replies") row.comment_id=p.parent;
      if(table==="group_messages"){row.sender_id=row.sender_id||value.from;row.content=row.content??value.text;}
      if(table==="call_ice_candidates"){row.sender_id=row.sender_id||value.from;row.candidate=row.candidate||value.candidate;}
      if(table==="calls"){row.caller_id=row.caller_id||value.caller;row.callee_id=row.callee_id||value.callee;row.call_type=row.call_type||value.type;}
      if(table==="post_comments"||table==="reel_comments"){row.user_id=row.user_id||value.uid;row.content=row.content??value.text;}
      if(table==="comment_replies"||table==="reel_comment_replies"){row.user_id=row.user_id||value.uid;row.content=row.content??value.text;}
      if(table==="profiles"){row.id=this.id;delete row.user_id;}
      if(table==="posts"||table==="reels"){delete row.author;}
      if(mode==="update"){if(Object.keys(row).length){const {error}=await sb.from(table).update(row).eq("id",this.id);if(error)throw error;}}
      else {row.id=this.id;const {error}=await sb.from(table).insert(row);if(error)throw error;}
      return {id:this.id};
    }
    async add(value){const ref=new DocRef(this.path+"/"+uuid());await ref.set(value);return ref;}
    async delete(){const p=resolvePath(this.path);const {error}=await sb.from(p.table).delete().eq("id",this.id);if(error)throw error;}
    onSnapshot(next,fail){let active=true,channel;const refresh=async()=>{try{const snap=await this.get();if(active)next(snap)}catch(e){if(fail)fail(e)}};refresh();const p=resolvePath(this.path);channel=sb.channel("legacy-doc-"+uuid()).on("postgres_changes",{event:"*",schema:"public",table:p.table,filter:"id=eq."+this.id},refresh).subscribe();return()=>{active=false;sb.removeChannel(channel)};}
  }
  const db = () => ({ collection: name => new Query(name) });
  window.db = db();
  window.storage = {};
  const userShape = u => u ? Object.assign({},u,{uid:u.id,displayName:u.user_metadata?.display_name||u.user_metadata?.full_name||"",updateProfile:async profile=>{const session=await sb.auth.getSession();if(!session.data.session){currentUser.displayName=profile.displayName;return {};}const {data,error}=await sb.auth.updateUser({data:{display_name:profile.displayName}});if(error)throw error;currentUser.displayName=profile.displayName;return data;},sendEmailVerification:async()=>({})}) : null;
  let currentUser=null;
  const authFacade = {
    get currentUser(){return currentUser;},
    createUserWithEmailAndPassword:async(email,password)=>{const displayName=(document.getElementById("authDisplayName")?.value||"").trim();
        const base=displayName.toLowerCase().replace(/[^a-z0-9_]/g,"").slice(0,15)||"member"; const username=base+"_"+uuid().slice(0,6);
        const {data,error}=await sb.auth.signUp({email,password,options:{data:{display_name:displayName,username},emailRedirectTo:window.location.origin+window.location.pathname}});if(error)throw error;currentUser=userShape(data.user);return {user:currentUser};},
    signInWithEmailAndPassword:async(email,password)=>{const {data,error}=await sb.auth.signInWithPassword({email,password});if(error)throw error;currentUser=userShape(data.user);return {user:currentUser};},
    sendPasswordResetEmail:async email=>{const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});if(error)throw error;},
    signOut:async()=>{const {error}=await sb.auth.signOut();if(error)throw error;currentUser=null;},
    onAuthStateChanged:callback=>{sb.auth.getSession().then(({data})=>{currentUser=userShape(data.session?.user);callback(currentUser)});const {data}=sb.auth.onAuthStateChange((_event,session)=>{currentUser=userShape(session?.user);callback(currentUser)});return()=>data.subscription.unsubscribe();}
  };
  window.auth=()=>authFacade;
  sb.auth.getSession().then(({data})=>{currentUser=userShape(data.session?.user);});
  window.UNITARY_FIREBASE_READY=true;
  window.UNITARY_AUTH_PERSISTENCE=Promise.resolve();
  window.UNITARY_SUPABASE_READY=true;
})();