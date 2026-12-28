import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from './supabaseClient.js';
import DirectMessages from './DirectMessages.jsx';
import GroupMessages from './GroupMessages.jsx';
import { Camera, ImagePlus, Heart, ThumbsDown, Bookmark, MessageCircle, Send, X, ChevronLeft, ChevronRight, Plus, Video, LoaderCircle, MoreHorizontal, Volume2, Trash2 } from 'lucide-react';

const MAX_MEDIA = 24;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const POST_BUCKET = 'unitary-posts';
const STORY_BUCKET = 'unitary-stories';
const NOTE_BUCKET = 'post-media';

function mediaKind(file) {
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('audio/')) return 'audio';
  return 'image';
}
function publicUrl(bucket, path) {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
function timeAgo(value) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return 'now';
  if (seconds < 3600) return Math.floor(seconds / 60) + 'm';
  if (seconds < 86400) return Math.floor(seconds / 3600) + 'h';
  return Math.floor(seconds / 86400) + 'd';
}
function Avatar({ profile, fallback = 'U', size = 'h-10 w-10' }) {
  const name = profile?.display_name || profile?.full_name || profile?.username || fallback;
  const path = profile?.avatar_url || (profile?.avatar_path ? publicUrl('unitary-avatars', profile.avatar_path) : '');
  return path
    ? <img src={path} alt="" className={size + ' rounded-full border border-white/15 object-cover'} />
    : <div className={size + ' flex shrink-0 items-center justify-center rounded-full border border-purple-200/20 bg-purple-500/20 font-semibold text-white'}>{String(name).slice(0,1).toUpperCase()}</div>;
}

export default function HomeFeed({ user, view = 'home', onOpenMemos = () => {} }) {
  const [messageMode,setMessageMode]=useState('direct');
  const [posts, setPosts] = useState([]);
  const [stories, setStories] = useState([]);
  const [memos, setMemos] = useState([]);
  const [notes, setNotes] = useState([]);
  const [noteViewer, setNoteViewer] = useState(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [noteFiles, setNoteFiles] = useState([]);
  const [noteBusy, setNoteBusy] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState({});
  const [replyOpen, setReplyOpen] = useState({});
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [composerOpen, setComposerOpen] = useState(false);
  const [storyBusy, setStoryBusy] = useState(false);
  const [storyComposerOpen, setStoryComposerOpen] = useState(false);
  const [storyCaption, setStoryCaption] = useState('');
  const [storyFiles, setStoryFiles] = useState([]);
  const [storyViewCounts, setStoryViewCounts] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [storyViewer, setStoryViewer] = useState(null);
  const [commentDrafts, setCommentDrafts] = useState({});
  const [commentOpen, setCommentOpen] = useState({});
  const [busyIds, setBusyIds] = useState({});
  const storyInput = useRef(null);

  const loadFeed = useCallback(async () => {
    if (!supabase || !user?.id) return;
    setError('');
    try {
      const [profileResult, postResult, storyResult, memoResult] = await Promise.all([
        supabase.from('profiles').select('id,username,display_name,full_name,avatar_url,avatar_path').eq('id', user.id).maybeSingle(),
        supabase.from('posts').select('id,user_id,content,media_path,visibility,created_at').order('created_at', { ascending: false }).limit(40),
        Promise.resolve({data:[],error:null}),
        supabase.from('statuses').select('id,user_id,media_type,media_url,audio_url,thumbnail_url,text_content,caption,background_color,font_style,created_at,expires_at').gt('expires_at',new Date().toISOString()).order('created_at',{ascending:false}).limit(40)
      ]);
      // Load the post rows first so a failure in optional profile, media,
      // likes, saves, comments, or stories lookups cannot hide a published post.
      if (postResult.error) throw postResult.error;
      if (memoResult.error) throw memoResult.error;
      const postRows = postResult.data || [];
      setPosts(postRows.map(p => ({
        ...p,
        profile: null,
        media: p.media_path ? [{media_path:p.media_path,media_type:'image',url:publicUrl(POST_BUCKET,p.media_path)}] : [],
        likes: [],
        dislikes: [],
        saved: false,
        comments: []
      })));
      if (profileResult.error) throw profileResult.error;
      if (storyResult.error) throw storyResult.error;
      setProfile(profileResult.data);
      const memoRows = memoResult.data || [];
      const ids = [...new Set([...postRows.map(p => p.user_id),...memoRows.map(m => m.user_id)])];
      const postIds = postRows.map(p => p.id);
      const [profilesResult, mediaResult, likesResult, dislikesResult, savesResult, commentsResult] = await Promise.all([
        ids.length ? supabase.from('profiles').select('id,username,display_name,full_name,avatar_url,avatar_path').in('id',ids) : Promise.resolve({data:[],error:null}),
        postIds.length ? supabase.from('post_media').select('id,post_id,media_path,media_type,sort_order').in('post_id',postIds).order('sort_order') : Promise.resolve({data:[],error:null}),
        postIds.length ? supabase.from('likes').select('id,post_id,user_id').in('post_id',postIds) : Promise.resolve({data:[],error:null}),
        postIds.length ? supabase.from('post_dislikes').select('post_id,user_id').in('post_id',postIds) : Promise.resolve({data:[],error:null}),
        postIds.length ? supabase.from('saved_posts').select('post_id,user_id').eq('user_id',user.id).in('post_id',postIds) : Promise.resolve({data:[],error:null}),
        postIds.length ? supabase.from('comments').select('id,post_id,user_id,content,created_at,parent_id').in('post_id',postIds).order('created_at',{ascending:true}) : Promise.resolve({data:[],error:null})
      ]);
      for (const result of [profilesResult,mediaResult,likesResult,dislikesResult,savesResult,commentsResult]) if (result.error) throw result.error;
      const profileMap = new Map((profilesResult.data || []).map(p => [p.id,p]));
      const mediaMap = new Map();
      for (const item of mediaResult.data || []) {
        const list = mediaMap.get(item.post_id) || [];
        list.push({...item,url:publicUrl(POST_BUCKET,item.media_path)});
        mediaMap.set(item.post_id,list);
      }
      const commentRows = commentsResult.data || [];
      const commentUserIds = [...new Set(commentRows.map(c => c.user_id))];
      const commentProfilesResult = commentUserIds.length
        ? await supabase.from('profiles').select('id,username,display_name,full_name,avatar_url,avatar_path').in('id',commentUserIds)
        : {data:[],error:null};
      if (commentProfilesResult.error) throw commentProfilesResult.error;
      const commentProfileMap = new Map((commentProfilesResult.data || []).map(p => [p.id,p]));
      const commentsByPost = new Map();
      for (const c of commentRows) {
        const list = commentsByPost.get(c.post_id) || [];
        list.push({...c,profile:commentProfileMap.get(c.user_id)});
        commentsByPost.set(c.post_id,list);
      }
      const memoItems = await Promise.all(memoRows.map(async memo => {
        const [mediaSigned,audioSigned,posterSigned] = await Promise.all([
          memo.media_url ? supabase.storage.from('status').createSignedUrl(memo.media_url,3600) : Promise.resolve({data:{signedUrl:''},error:null}),
          memo.audio_url ? supabase.storage.from('status').createSignedUrl(memo.audio_url,3600) : Promise.resolve({data:{signedUrl:''},error:null}),
          memo.thumbnail_url ? supabase.storage.from('status').createSignedUrl(memo.thumbnail_url,3600) : Promise.resolve({data:{signedUrl:''},error:null})
        ]);
        if(mediaSigned.error) throw mediaSigned.error;
        if(audioSigned.error) throw audioSigned.error;
        if(posterSigned.error) throw posterSigned.error;
        return {...memo,profile:profileMap.get(memo.user_id),mediaSigned:mediaSigned.data.signedUrl,audioSigned:audioSigned.data.signedUrl,posterSigned:posterSigned.data.signedUrl};
      }));
      setMemos(memoItems);
      setPosts(postRows.map(p => ({
        ...p,
        profile:profileMap.get(p.user_id),
        media:mediaMap.get(p.id)?.length ? mediaMap.get(p.id) : (p.media_path ? [{media_path:p.media_path,media_type:'image',url:publicUrl(POST_BUCKET,p.media_path)}] : []),
        likes:(likesResult.data || []).filter(l => l.post_id === p.id),
        dislikes:(dislikesResult.data || []).filter(d => d.post_id === p.id),
        saved:(savesResult.data || []).some(s => s.post_id === p.id),
        comments:commentsByPost.get(p.id) || []
      })));
      const storyRows = storyResult.data || [];
      const storyIds = [...new Set(storyRows.map(s => s.user_id))];
      const storyProfilesResult = storyIds.length
        ? await supabase.from('profiles').select('id,username,display_name,full_name,avatar_url,avatar_path').in('id',storyIds)
        : {data:[],error:null};
      if (storyProfilesResult.error) throw storyProfilesResult.error;
      const storyProfiles = new Map((storyProfilesResult.data || []).map(p => [p.id,p]));
      setStories(storyRows.map(s => ({...s,profile:storyProfiles.get(s.user_id),url:publicUrl(STORY_BUCKET,s.media_path)})));
      const {data:noteRows,error:notesError}=await supabase.from('unitary_notes').select('id,user_id,content,created_at,expires_at').gt('expires_at',new Date().toISOString()).order('created_at',{ascending:false}).limit(40);
      if(notesError) throw notesError;
      const noteIds=(noteRows||[]).map(n=>n.id);
      const noteUsers=[...new Set((noteRows||[]).map(n=>n.user_id))];
      const [noteMediaResult,noteProfilesResult]=await Promise.all([
        noteIds.length?supabase.from('unitary_note_media').select('id,note_id,user_id,media_path,media_type,sort_order').in('note_id',noteIds).order('sort_order'):{data:[],error:null},
        noteUsers.length?supabase.from('profiles').select('id,username,display_name,full_name,avatar_url,avatar_path').in('id',noteUsers):{data:[],error:null}
      ]);
      if(noteMediaResult.error) throw noteMediaResult.error;
      if(noteProfilesResult.error) throw noteProfilesResult.error;
      const noteProfileMap=new Map((noteProfilesResult.data||[]).map(p=>[p.id,p]));
      const noteMediaMap=new Map();
      for(const m of noteMediaResult.data||[]){const {data:signed,error:signedError}=await supabase.storage.from(NOTE_BUCKET).createSignedUrl(m.media_path,60*60);if(signedError) throw signedError;const list=noteMediaMap.get(m.note_id)||[];list.push({...m,url:signed.signedUrl});noteMediaMap.set(m.note_id,list);}
      setNotes((noteRows||[]).map(n=>({...n,profile:noteProfileMap.get(n.user_id),media:noteMediaMap.get(n.id)||[]})));
    } catch (e) {
      setError(e?.message || 'Could not load the home feed.');
    } finally {
      setLoading(false);
    }
  },[user?.id]);

  useEffect(() => {
    loadFeed();
    if (!supabase || !user?.id) return undefined;
    const channel = supabase.channel('unitary-home-feed-' + user.id)
      .on('postgres_changes',{event:'*',schema:'public',table:'posts'},loadFeed)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'likes'},({new:row}) => {
        setPosts(old => old.map(p => {
          if(p.id !== row.post_id) return p;
          if(p.likes.some(l => l.user_id === row.user_id)) {
            return {...p,likes:p.likes.map(l => l.user_id === row.user_id ? row : l)};
          }
          return {...p,likes:[...p.likes,row]};
        }));
      })
      .on('postgres_changes',{event:'DELETE',schema:'public',table:'likes'},({old:row}) => {
        setPosts(old => old.map(p => ({...p,likes:p.likes.filter(l => l.id !== row.id)})));
      })
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'post_dislikes'},({new:row}) => {
        setPosts(old => old.map(p => {
          if(p.id !== row.post_id) return p;
          if(p.dislikes.some(item => item.user_id === row.user_id)) {
            return {...p,dislikes:p.dislikes.map(item => item.user_id === row.user_id ? row : item)};
          }
          return {...p,dislikes:[...p.dislikes,row]};
        }));
      })
      .on('postgres_changes',{event:'DELETE',schema:'public',table:'post_dislikes'},({old:row}) => {
        setPosts(old => old.map(p => p.id !== row.post_id ? p : {...p,dislikes:p.dislikes.filter(d => d.user_id !== row.user_id)}));
      })
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'comments'},async ({new:row}) => {
        const {data:commentProfile} = await supabase.from('profiles')
          .select('id,username,display_name,full_name,avatar_url,avatar_path').eq('id',row.user_id).maybeSingle();
        setPosts(old => old.map(p => p.id !== row.post_id || p.comments.some(c => c.id === row.id)
          ? p : {...p,comments:[...p.comments,{...row,profile:commentProfile}]}));
      })
      .on('postgres_changes',{event:'DELETE',schema:'public',table:'comments'},({old:row}) => {
        setPosts(old => old.map(p => ({...p,comments:p.comments.filter(c => c.id !== row.id)})));
      })
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'saved_posts'},({new:row}) => {
        if(row.user_id === user.id) setPosts(old => old.map(p => p.id === row.post_id ? {...p,saved:true} : p));
      })
      .on('postgres_changes',{event:'DELETE',schema:'public',table:'saved_posts'},({old:row}) => {
        if(row.user_id === user.id) setPosts(old => old.map(p => p.id === row.post_id ? {...p,saved:false} : p));
      })
      .on('postgres_changes',{event:'*',schema:'public',table:'statuses'},loadFeed)
      .on('postgres_changes',{event:'*',schema:'public',table:'stories'},loadFeed)
      .on('postgres_changes',{event:'*',schema:'public',table:'unitary_notes'},loadFeed)
      .on('postgres_changes',{event:'*',schema:'public',table:'unitary_note_media'},loadFeed)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  },[loadFeed,user?.id]);

  const setBusy = (key,value) => setBusyIds(old => ({...old,[key]:value}));
  const toggleLike = async post => {
    const key='like-'+post.id; if (busyIds[key]) return; setBusy(key,true);
    const already=post.likes.some(l=>l.user_id===user.id);
    const wasDisliked=post.dislikes.some(d=>d.user_id===user.id);
    setPosts(old=>old.map(p=>p.id!==post.id?p:{
      ...p,
      likes:already?p.likes.filter(l=>l.user_id!==user.id):[...p.likes,{id:'pending-'+user.id,post_id:p.id,user_id:user.id}],
      dislikes:!already&&wasDisliked?p.dislikes.filter(d=>d.user_id!==user.id):p.dislikes
    }));
    let result;
    if(already) result=await supabase.from('likes').delete().eq('post_id',post.id).eq('user_id',user.id);
    else {
      if(wasDisliked) result=await supabase.from('post_dislikes').delete().eq('post_id',post.id).eq('user_id',user.id);
      if(!result?.error) result=await supabase.from('likes').insert({post_id:post.id,user_id:user.id});
    }
    if(result?.error){
      setError(result.error.message);
      setPosts(old=>old.map(p=>p.id===post.id?{...p,likes:post.likes,dislikes:post.dislikes}:p));
    }
    setBusy(key,false);
  };
  const toggleDislike = async post => {
    const key='dislike-'+post.id; if (busyIds[key]) return; setBusy(key,true);
    const already=post.dislikes.some(d=>d.user_id===user.id);
    const wasLiked=post.likes.some(l=>l.user_id===user.id);
    setPosts(old=>old.map(p=>p.id!==post.id?p:{
      ...p,
      dislikes:already?p.dislikes.filter(d=>d.user_id!==user.id):[...p.dislikes,{post_id:p.id,user_id:user.id}],
      likes:!already&&wasLiked?p.likes.filter(l=>l.user_id!==user.id):p.likes
    }));
    let result;
    if(already) result=await supabase.from('post_dislikes').delete().eq('post_id',post.id).eq('user_id',user.id);
    else {
      if(wasLiked) result=await supabase.from('likes').delete().eq('post_id',post.id).eq('user_id',user.id);
      if(!result?.error) result=await supabase.from('post_dislikes').insert({post_id:post.id,user_id:user.id});
    }
    if(result?.error){
      setError(result.error.message);
      setPosts(old=>old.map(p=>p.id===post.id?{...p,likes:post.likes,dislikes:post.dislikes}:p));
    }
    setBusy(key,false);
  };
  const toggleSave = async post => {
    const key='save-'+post.id; if(busyIds[key]) return; setBusy(key,true);
    const next=!post.saved; setPosts(old=>old.map(p=>p.id===post.id?{...p,saved:next}:p));
    const result=next?await supabase.from('saved_posts').insert({post_id:post.id,user_id:user.id}):await supabase.from('saved_posts').delete().eq('post_id',post.id).eq('user_id',user.id);
    if(result.error){setError(result.error.message);setPosts(old=>old.map(p=>p.id===post.id?{...p,saved:!next}:p));}
    setBusy(key,false);
  };
  const addComment = async post => {
    const content=(commentDrafts[post.id]||'').trim(); if(!content) return;
    const key='comment-'+post.id; if(busyIds[key]) return; setBusy(key,true);
    // Reaction and comment notifications are handled by the database triggers.
    const {data,error:insertError}=await supabase.from('comments').insert({post_id:post.id,user_id:user.id,content}).select('id,post_id,user_id,content,created_at,parent_id').single();
    if(insertError) setError(insertError.message);
    else {
      setCommentDrafts(old=>({...old,[post.id]:''}));
      const item={...data,profile};
      setPosts(old=>old.map(p=>p.id===post.id?{...p,comments:[...p.comments,item]}:p));
    }
    setBusy(key,false);
  };
  const deletePost = async post => {
    if(!window.confirm('Delete this post? This cannot be undone.')) return;
    const {error:deleteError}=await supabase.from('posts').delete().eq('id',post.id).eq('user_id',user.id);
    if(deleteError){setError(deleteError.message);return;}
    setPosts(old=>old.filter(p=>p.id!==post.id));
  };

  const createPost = async ({caption,files}) => {
    setError(''); setNotice('');
    const {data:post,error:postError}=await supabase.from('posts').insert({user_id:user.id,content:caption,visibility:'public'}).select('id').single();
    if(postError) throw postError;
    const uploaded=[];
    try {
      for(let i=0;i<files.length;i++){
        const file=files[i];
        const extension=(file.name.split('.').pop()||'bin').replace(/[^a-zA-Z0-9]/g,'').toLowerCase();
        const path=user.id+'/'+post.id+'/'+String(i).padStart(2,'0')+'-'+crypto.randomUUID()+'.'+extension;
        const {error:uploadError}=await supabase.storage.from(POST_BUCKET).upload(path,file,{contentType:file.type||'application/octet-stream',upsert:false});
        if(uploadError) throw uploadError;
        uploaded.push({post_id:post.id,user_id:user.id,media_path:path,media_type:mediaKind(file),sort_order:i});
      }
      if(uploaded.length){
        const {error:mediaError}=await supabase.from('post_media').insert(uploaded);
        if(mediaError) throw mediaError;
        const {error:updateError}=await supabase.from('posts').update({media_path:uploaded[0].media_path}).eq('id',post.id).eq('user_id',user.id);
        if(updateError) throw updateError;
      }
    } catch(e) {
      await supabase.from('posts').delete().eq('id',post.id).eq('user_id',user.id);
      if(uploaded.length) await supabase.storage.from(POST_BUCKET).remove(uploaded.map(x=>x.media_path));
      throw e;
    }
    setComposerOpen(false);
    setNotice('Your post has been published.');
    await loadFeed();
  };

  const createNote = async () => {
    const content=noteText.trim();
    if(!content&&!noteFiles.length){setError('Add a message or choose a photo, video or audio note.');return;}
    if(noteFiles.length>MAX_MEDIA){setError('Choose up to 24 note attachments.');return;}
    if(noteFiles.some(file=>file.size>MAX_FILE_BYTES)){setError('Each note file must be 25 MB or smaller.');return;}
    if(noteFiles.some(file=>!/^image\//.test(file.type)&&!/^video\//.test(file.type)&&!/^audio\//.test(file.type))){setError('Choose image, video or audio files only.');return;}
    setNoteBusy(true);setError('');setNotice('');
    let noteId=null;const uploadedPaths=[];
    try{
      const {data:note,error:noteError}=await supabase.from('unitary_notes').insert({user_id:user.id,content,expires_at:new Date(Date.now()+24*60*60*1000).toISOString()}).select('id').single();
      if(noteError) throw noteError; noteId=note.id;
      for(let i=0;i<noteFiles.length;i++){
        const file=noteFiles[i];const ext=(file.name.split('.').pop()||'bin').replace(/[^a-zA-Z0-9]/g,'').toLowerCase();
        const path=user.id+'/notes/'+noteId+'/'+String(i).padStart(2,'0')+'-'+crypto.randomUUID()+'.'+ext;
        const {error:uploadError}=await supabase.storage.from(NOTE_BUCKET).upload(path,file,{contentType:file.type||'application/octet-stream'});
        if(uploadError) throw uploadError;uploadedPaths.push(path);
      }
      if(uploadedPaths.length){const rows=noteFiles.map((file,i)=>({note_id:noteId,user_id:user.id,media_path:uploadedPaths[i],media_type:mediaKind(file),sort_order:i}));const {error:mediaError}=await supabase.from('unitary_note_media').insert(rows);if(mediaError) throw mediaError;}
      setNoteText('');setNoteFiles([]);setNoteOpen(false);setNotice('Your note is live for 24 hours.');await loadFeed();
    }catch(e){if(noteId) await supabase.from('unitary_notes').delete().eq('id',noteId).eq('user_id',user.id);if(uploadedPaths.length) await supabase.storage.from(NOTE_BUCKET).remove(uploadedPaths);setError(e?.message||'Could not publish thought.');}
    finally{setNoteBusy(false);}
  };

  const addReply = async (post, parentId) => {
    const key=post.id+':'+parentId;const content=(replyDrafts[key]||'').trim();if(!content)return;
    const {data,error:replyError}=await supabase.from('comments').insert({post_id:post.id,user_id:user.id,content,parent_id:parentId}).select('id,post_id,user_id,content,created_at,parent_id').single();
    if(replyError){setError(replyError.message);return;}
    setReplyDrafts(old=>({...old,[key]:''}));setReplyOpen(old=>({...old,[key]:false}));
    setPosts(old=>old.map(p=>p.id===post.id?{...p,comments:[...p.comments,{...data,profile}]}:p));
  };

  const createStory = async (files, caption = '') => {
    const text = caption.trim();
    if(!files.length && !text){setError('Write a status or choose a photo, video or audio clip.');return;}
    if(files.length>MAX_MEDIA){setError('Choose up to 24 story files at once.');return;}
    if(files.some(file=>file.size>MAX_FILE_BYTES)){setError('Each story file must be 25 MB or smaller.');return;}
    if(files.some(file=>!/^image\//.test(file.type) && !/^video\//.test(file.type) && !/^audio\//.test(file.type))){setError('Stories support photos, videos and audio clips only.');return;}
    setStoryBusy(true);setError('');setNotice('');
    const uploadedPaths=[];
    try{
      const entries=files.length?files:[null];
      for(let i=0;i<entries.length;i++){
        const file=entries[i];let path=null;
        if(file){const extension=(file.name.split('.').pop()||'bin').replace(/[^a-zA-Z0-9]/g,'').toLowerCase();path=user.id+'/story-'+crypto.randomUUID()+'.'+extension;const {error:uploadError}=await supabase.storage.from(STORY_BUCKET).upload(path,file,{contentType:file.type||'application/octet-stream'});if(uploadError) throw uploadError;uploadedPaths.push(path);}
        const {error:storyError}=await supabase.from('stories').insert({user_id:user.id,caption:text,media_path:path,media_type:file?mediaKind(file):'text',expires_at:new Date(Date.now()+24*60*60*1000).toISOString(),status:'PUBLISHED',published_at:new Date().toISOString()});
        if(storyError) throw storyError;
      }
      setStoryCaption('');setStoryFiles([]);setStoryComposerOpen(false);
      setNotice(entries.length>1?entries.length+' statuses are live for 24 hours.':'Your status is live for 24 hours.');
      await loadFeed();
    }catch(e){if(uploadedPaths.length) await supabase.storage.from(STORY_BUCKET).remove(uploadedPaths);setError(e?.message||'Could not publish story.');}
    finally{setStoryBusy(false);if(storyInput.current)storyInput.current.value='';}
  };

  const deleteStory = async story => {
    if(story.user_id!==user.id) return;
    if(!window.confirm('Delete this status?')) return;
    const {error:deleteError}=await supabase.from('stories').delete().eq('id',story.id).eq('user_id',user.id);
    if(deleteError){setError(deleteError.message);return;}
    if(story.media_path) await supabase.storage.from(STORY_BUCKET).remove([story.media_path]);
    setStories(old=>old.filter(item=>item.id!==story.id));
    setStoryViewer(current=>{
      if(!current) return null;
      const items=current.items.filter(item=>item.id!==story.id);
      return items.length?{...current,items,index:Math.min(current.index,items.length-1)}:null;
    });
    setNotice('Status deleted.');
  };

  const openStoryGroup = async group => {
    setStoryViewer({items:group.items,index:0});
    const ids=group.items.map(item=>item.id);
    if(group.userId===user.id){
      const {data,error:viewError}=await supabase.from('story_views').select('story_id,viewer_id').in('story_id',ids);
      if(!viewError){
        const counts={};
        for(const view of data||[]) counts[view.story_id]=(counts[view.story_id]||0)+1;
        setStoryViewCounts(counts);
      }
    }else{
      const rows=ids.map(story_id=>({story_id,viewer_id:user.id}));
      const {error:viewError}=await supabase.from('story_views').upsert(rows,{onConflict:'story_id,viewer_id',ignoreDuplicates:true});
      if(viewError) console.warn('Could not record story view:',viewError.message);
    }
  };

  const storyGroups=useMemo(()=>{
    const map=new Map();
    for(const story of stories){const group=map.get(story.user_id)||[];group.push(story);map.set(story.user_id,group);}
    return [...map.entries()].map(([userId,items])=>({userId,profile:items[0].profile,items}));
  },[stories]);

  return <div className="space-y-5">
    {(error||notice)&&<div role={error?'alert':'status'} className={'rounded-xl border px-4 py-3 text-sm '+(error?'border-rose-300/25 bg-rose-400/10 text-rose-100':'border-emerald-300/20 bg-emerald-400/10 text-emerald-100')}>{error||notice}<button onClick={()=>{setError('');setNotice('');}} className="float-right ml-3" aria-label="Dismiss">×</button></div>}
    {view === 'home' && <>
    <div className="flex items-center justify-between gap-3">
      <div><p className="text-xs font-semibold uppercase tracking-[0.22em] text-purple-200/60">Your space</p><h1 className="mt-1 text-2xl font-bold sm:text-3xl">Welcome to Unitary</h1></div>
      <button onClick={()=>setComposerOpen(true)} className="flex h-11 items-center gap-2 rounded-full bg-violet-600 px-4 text-sm font-semibold text-white shadow-lg shadow-violet-950/30"><Plus size={18}/> Create</button>
    </div>
    <div className="rounded-3xl border border-purple-200/15 bg-gradient-to-r from-violet-700/20 via-purple-500/10 to-fuchsia-700/20 p-4">
      <div className="flex items-center gap-3"><div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-400/15 text-xl">✦</div><div><h2 className="font-semibold">Connect · Share · Belong</h2><p className="mt-1 text-xs leading-5 text-purple-100/65">Share a moment with your community.</p></div></div>
    </div>
    <section className="rounded-3xl border border-white/10 bg-[#10091f]/75 p-4 backdrop-blur-xl">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-purple-500/20"><Camera size={22}/></div>
        <div className="min-w-0 flex-1"><h2 className="font-semibold">Memos</h2><p className="mt-1 text-xs text-purple-200/55">Share photos, videos and daily updates that disappear after 24 hours.</p></div>
        <button type="button" onClick={onOpenMemos} className="shrink-0 rounded-full bg-violet-600 px-4 py-2 text-xs font-semibold">Open</button>
      </div>
    </section>
    </>}
    {view === 'messages' && <section className="space-y-4">
      <div><p className="text-xs font-semibold uppercase tracking-[0.22em] text-purple-200/60">Inbox</p><h1 className="mt-1 text-2xl font-bold">Messages</h1></div>
      <section className="rounded-3xl border border-white/10 bg-[#10091f]/75 p-4">
      <div className="mb-3 flex items-center justify-between"><div><h2 className="font-semibold">Thoughts</h2><p className="mt-1 text-xs text-purple-200/50">Quick thoughts, text, photos and updates.</p></div><button onClick={()=>setNoteOpen(true)} className="rounded-full bg-violet-600 px-3 py-1.5 text-xs font-semibold">Your thought +</button></div>
      <div className="flex gap-3 overflow-x-auto pb-2">
        {notes.map(note=><div key={note.id} role="button" tabIndex={0} onClick={()=>setNoteViewer(note)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setNoteViewer(note);}}} className="w-40 min-w-0 shrink-0 cursor-pointer rounded-2xl border border-purple-200/15 bg-purple-500/10 p-3"><div className="mb-2 flex items-center gap-2"><Avatar profile={note.profile} size="h-8 w-8"/><span className="truncate text-xs font-semibold">{note.profile?.username?'@'+note.profile.username:'Member'}</span></div>{note.content&&<p className="whitespace-pre-wrap text-xs leading-5">{note.content}</p>}{note.media.map(m=><div key={m.id} className="mt-2">{m.media_type==='audio'?<audio controls src={m.url} onClick={e=>e.stopPropagation()} className="w-full"/>:m.media_type==='video'?<video controls playsInline src={m.url} onClick={e=>e.stopPropagation()} className="max-h-28 w-full rounded-lg"/>:<img src={m.url} alt="Note attachment" className="max-h-28 w-full rounded-lg object-cover"/>}</div>)}<p className="mt-2 text-[10px] text-purple-100/45">24-hour thought</p></div>)}
        {!notes.length&&<button onClick={()=>setNoteOpen(true)} className="w-40 shrink-0 rounded-2xl border border-dashed border-purple-200/25 p-4 text-left text-xs text-purple-100/55">Share a quick thought, photo or update…</button>}
      </div>
    </section>
    <section className="rounded-3xl border border-white/10 bg-[#10091f]/75 p-5">
      <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Messages</h2><span className="text-xs text-purple-100/45">Private chats and calls</span></div>
      <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-black/20 p-1">
        <button type="button" onClick={()=>setMessageMode('direct')} className={'rounded-lg px-3 py-2 text-xs font-semibold '+(messageMode==='direct'?'bg-violet-600 text-white':'text-purple-100/60')}>Direct messages</button>
        <button type="button" onClick={()=>setMessageMode('groups')} className={'rounded-lg px-3 py-2 text-xs font-semibold '+(messageMode==='groups'?'bg-violet-600 text-white':'text-purple-100/60')}>Group chats</button>
      </div>
      {messageMode==='direct'?<DirectMessages user={user}/>:<GroupMessages user={user}/>}
    </section>
    </section>}
    {view === 'home' && <>
    {memos.length>0&&<section className="space-y-3"><div className="flex items-center justify-between px-1"><h2 className="text-lg font-semibold">Memos</h2><button onClick={onOpenMemos} className="text-xs text-purple-200/70">Open Memos</button></div>{memos.map(memo=><MemoFeedCard key={memo.id} memo={memo}/>)}</section>}
    <div className="flex items-center justify-between px-1"><h2 className="text-lg font-semibold">For you</h2><button onClick={loadFeed} className="text-xs text-purple-200/70">Refresh</button></div>
    {loading?<div className="flex items-center justify-center gap-2 py-12 text-sm text-purple-100/70"><LoaderCircle className="animate-spin" size={18}/> Loading your feed…</div>:posts.length===0?<div className="rounded-3xl border border-white/10 bg-[#10091f]/75 px-6 py-12 text-center"><div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-500/15 text-purple-100"><ImagePlus size={25}/></div><h2 className="text-lg font-semibold">Your feed is waiting for its first post</h2><p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-purple-100/60">Create a post or follow people to see their public updates here.</p><button onClick={()=>setComposerOpen(true)} className="mt-5 rounded-full bg-violet-600 px-5 py-2.5 text-sm font-semibold">Create your first post</button></div>:posts.map(post=><PostCard key={post.id} post={post} user={user} onLike={()=>toggleLike(post)} onDislike={()=>toggleDislike(post)} onSave={()=>toggleSave(post)} onDelete={()=>deletePost(post)} commentOpen={!!commentOpen[post.id]} setCommentOpen={v=>setCommentOpen(old=>({...old,[post.id]:v}))} draft={commentDrafts[post.id]||''} setDraft={v=>setCommentDrafts(old=>({...old,[post.id]:v}))} onComment={()=>addComment(post)} onReply={parentId=>addReply(post,parentId)} replyDrafts={replyDrafts} setReplyDrafts={setReplyDrafts} replyOpen={replyOpen} setReplyOpen={setReplyOpen} busy={!!busyIds['comment-'+post.id]}/>)}
    </>}
    {composerOpen&&<PostComposer onClose={()=>setComposerOpen(false)} onPublish={createPost}/>}
    {noteViewer&&<NoteViewer note={noteViewer} onClose={()=>setNoteViewer(null)} userId={user.id}/>}
    {noteOpen&&<div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"><div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#10091f] p-5"><div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Create a thought</h2><button onClick={()=>setNoteOpen(false)} aria-label="Close note"><X/></button></div><textarea value={noteText} onChange={e=>setNoteText(e.target.value)} maxLength={500} rows={3} placeholder="What’s on your mind?" className="w-full rounded-xl border border-white/10 bg-black/20 p-3 text-sm outline-none"/><label className="mt-3 block text-xs text-purple-100/70">Optional photos, videos or audio (up to 24)<input type="file" multiple accept="image/*,video/*,audio/*" multiple onChange={e=>setNoteFiles(Array.from(e.target.files||[]))} className="mt-2 block w-full text-xs"/></label>{noteFiles.length>0&&<p className="mt-2 text-xs text-purple-100/60">{noteFiles.length} attachment(s): {noteFiles.map(f=>f.name).join(', ')}</p>}<button disabled={noteBusy} onClick={createNote} className="mt-4 w-full rounded-xl bg-violet-600 px-4 py-3 text-sm font-semibold disabled:opacity-50">{noteBusy?'Publishing…':'Publish thought'}</button></div></div>}
    {storyComposerOpen&&<div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"><div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#10091f] p-5"><div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Create a status</h2><button onClick={()=>{setStoryComposerOpen(false);setStoryFiles([]);if(storyInput.current)storyInput.current.value='';}} aria-label="Close status composer"><X/></button></div><textarea value={storyCaption} onChange={e=>setStoryCaption(e.target.value)} maxLength={700} rows={4} placeholder="Share a text status…" className="w-full rounded-xl border border-white/10 bg-black/20 p-3 text-sm outline-none"/><label className="mt-3 block text-xs text-purple-100/70">Optional photos, videos or audio clips (up to 24)<input type="file" multiple accept="image/*,video/*,audio/*" onChange={e=>{setStoryFiles(old=>[...old,...Array.from(e.target.files||[])]);e.target.value='';}} className="mt-2 block w-full text-xs"/></label>{storyFiles.length>0&&<p className="mt-2 text-xs text-purple-100/60">{storyFiles.length} selected: {storyFiles.map(f=>f.name).join(', ')}</p>}<button disabled={storyBusy||(!storyCaption.trim()&&!storyFiles.length)} onClick={()=>createStory(storyFiles,storyCaption)} className="mt-4 w-full rounded-xl bg-violet-600 px-4 py-3 text-sm font-semibold disabled:opacity-50">{storyBusy?'Sharing…':'Share status'}</button><p className="mt-2 text-center text-[11px] text-purple-100/45">Statuses disappear after 24 hours.</p></div></div>}
    {storyViewer&&<StoryViewer data={storyViewer} onChange={setStoryViewer} onClose={()=>setStoryViewer(null)} onDelete={deleteStory} currentUserId={user.id} viewCounts={storyViewCounts}/>}
  </div>;
}

function MemoFeedCard({memo}){
  const isText=memo.media_type==='text';
  return <article className="overflow-hidden rounded-3xl border border-white/10 bg-[#10091f]/85 shadow-xl">
    <div className="flex items-center gap-3 p-4"><Avatar profile={memo.profile}/><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{memo.profile?.display_name||memo.profile?.full_name||memo.profile?.username||'Unitary member'}</p><p className="text-xs text-purple-100/50">{timeAgo(memo.created_at)} · Memos · 24 hours</p></div></div>
    {isText?<div className="px-5 py-12 text-center text-xl font-semibold" style={{background:memo.background_color||'#6d28d9',fontFamily:memo.font_style||'sans'}}>{memo.text_content}</div>:memo.media_type==='video'?<video src={memo.mediaSigned} poster={memo.posterSigned||undefined} controls playsInline preload="metadata" className="max-h-[70vh] w-full bg-black object-contain"/>:memo.media_type==='audio'?<div className="p-5"><audio src={memo.mediaSigned} controls preload="none" className="w-full"/></div>:memo.mediaSigned?<img src={memo.mediaSigned} alt="Memo" loading="lazy" className="max-h-[70vh] w-full bg-black object-contain"/>:null}
    {memo.audioSigned&&<div className="border-t border-white/10 p-4"><p className="mb-2 text-xs text-purple-100/60">Audio attached</p><audio src={memo.audioSigned} controls preload="none" className="w-full"/></div>}
    {memo.caption&&<p className="whitespace-pre-wrap px-4 py-3 text-sm">{memo.caption}</p>}
  </article>;
}

function PostComposer({onClose,onPublish}){
  const [caption,setCaption]=useState('');
  const [files,setFiles]=useState([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const input=useRef(null);
  const addFiles=event=>{
    const chosen=Array.from(event.target.files||[]);
    const next=[...files,...chosen];
    if(next.length>MAX_MEDIA){setError('A post can contain up to 24 photos, videos or audio files.');return;}
    const tooLarge=next.find(f=>f.size>MAX_FILE_BYTES);
    if(tooLarge){setError('Each media file must be 25 MB or smaller.');return;}
    if(next.some(f=>!/^image\//.test(f.type)&&!/^video\//.test(f.type)&&!/^audio\//.test(f.type))){setError('Choose image, video or audio files only.');return;}
    setError('');setFiles(next);event.target.value='';
  };
  const publish=async()=>{
    if(!caption.trim()&&!files.length){setError('Add a caption or at least one media file.');return;}
    setBusy(true);setError('');
    try{await onPublish({caption:caption.trim(),files});}catch(e){setError(e?.message||'Could not publish your post.');setBusy(false);}
  };
  return <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
    <div className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-white/10 bg-[#10091f] p-5 shadow-2xl sm:rounded-3xl">
      <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold">Create post</h2><button onClick={onClose} disabled={busy} aria-label="Close"><X/></button></div>
      <textarea value={caption} onChange={e=>setCaption(e.target.value)} maxLength={2200} rows={4} placeholder="What would you like to share?" className="w-full resize-y rounded-2xl border border-white/10 bg-black/20 p-3 text-sm text-white outline-none placeholder:text-purple-100/40 focus:border-purple-400/50"/>
      <div className="mt-3 flex flex-wrap items-center gap-2"><button onClick={()=>input.current?.click()} className="flex items-center gap-2 rounded-xl border border-purple-200/20 bg-purple-500/10 px-3 py-2 text-sm"><ImagePlus size={17}/> Add photos / videos / audio</button><span className="text-xs text-purple-100/45">{files.length}/24 selected</span><input ref={input} type="file" multiple accept="image/*,video/*,audio/*" className="hidden" onChange={addFiles}/></div>
      {files.length>0&&<div className="mt-3 grid grid-cols-3 gap-2">{files.map((f,i)=><div key={i} className="relative overflow-hidden rounded-xl border border-white/10 bg-black/20 p-2 text-xs"><div className="mb-1 flex items-center gap-1 text-purple-100/75">{mediaKind(f)==='video'?<Video size={14}/>:mediaKind(f)==='audio'?<Volume2 size={14}/>:<ImagePlus size={14}/>}<span className="truncate">{f.name}</span></div><button onClick={()=>setFiles(old=>old.filter((_,n)=>n!==i))} className="absolute right-1 top-1 rounded-full bg-black/70 p-1" aria-label={'Remove '+f.name}><X size={13}/></button></div>)}</div>}
      {error&&<p role="alert" className="mt-3 text-sm text-rose-200">{error}</p>}
      <button onClick={publish} disabled={busy} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-3 text-sm font-semibold disabled:opacity-50">{busy?<><LoaderCircle className="animate-spin" size={17}/> Publishing…</>:'Share post'}</button>
    </div>
  </div>;
}

function PostCard({post,user,onLike,onDislike,onSave,onDelete,commentOpen,setCommentOpen,draft,setDraft,onComment,onReply,replyDrafts,setReplyDrafts,replyOpen,setReplyOpen,busy}){
  const [slide,setSlide]=useState(0);
  const [showAllComments,setShowAllComments]=useState(false);
  const liked=post.likes.some(l=>l.user_id===user.id);
  const disliked=(post.dislikes||[]).some(d=>d.user_id===user.id);
  const media=post.media||[];
  return <article className="overflow-hidden rounded-3xl border border-white/10 bg-[#10091f]/85 shadow-xl shadow-black/10 backdrop-blur-xl">
    <div className="flex items-center gap-3 p-4">
      <Avatar profile={post.profile} fallback="U"/>
      <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{post.profile?.display_name||post.profile?.full_name||'Unitary member'}</p><p className="text-xs text-purple-100/50">{post.profile?.username?'@'+post.profile.username+' · ':''}{timeAgo(post.created_at)}</p></div>
      {post.user_id===user.id?<button onClick={onDelete} aria-label="Delete post" title="Delete post" className="rounded-full p-2 text-purple-100/60 hover:bg-white/10"><Trash2 size={17}/></button>:<MoreHorizontal className="text-purple-100/50"/>}
    </div>
    {post.content&&<p className="whitespace-pre-wrap px-4 pb-3 text-sm leading-6 text-white/90">{post.content}</p>}
    {media.length>0&&<div className="relative bg-black/30">
      {media[slide]?.media_type==='video'?<video key={media[slide].url} src={media[slide].url} controls playsInline className="max-h-[70vh] w-full object-contain"/>:media[slide]?.media_type==='audio'?<div className="p-8"><audio src={media[slide].url} controls className="w-full"/></div>:<img src={media[slide]?.url} alt="Post media" loading="eager" decoding="async" className="max-h-[70vh] w-full object-contain"/>}
      {media.length>1&&<><button onClick={()=>setSlide((slide-1+media.length)%media.length)} aria-label="Previous media" className="absolute left-2 top-1/2 rounded-full bg-black/60 p-2"><ChevronLeft size={20}/></button><button onClick={()=>setSlide((slide+1)%media.length)} aria-label="Next media" className="absolute right-2 top-1/2 rounded-full bg-black/60 p-2"><ChevronRight size={20}/></button><span className="absolute right-3 top-3 rounded-full bg-black/60 px-2 py-1 text-xs">{slide+1}/{media.length}</span><div className="flex justify-center gap-1.5 py-2">{media.map((_,i)=><button key={i} onClick={()=>setSlide(i)} aria-label={'Show item '+(i+1)} className={'h-1.5 w-1.5 rounded-full '+(slide===i?'bg-purple-300':'bg-white/30')}/>)}</div></>}
    </div>}
    <div className="flex items-center gap-5 px-4 py-3"><button onClick={onLike} className={'flex items-center gap-2 text-sm '+(liked?'text-pink-300':'text-purple-100/80')} aria-label={liked?'Unlike post':'Like post'}><Heart size={21} fill={liked?'currentColor':'none'}/><span>{post.likes.length}</span></button><button onClick={onDislike} className={'flex items-center gap-2 text-sm '+(disliked?'text-amber-300':'text-purple-100/80')} aria-label={disliked?'Remove dislike':'Dislike post'}><ThumbsDown size={20} fill={disliked?'currentColor':'none'}/><span>{(post.dislikes||[]).length}</span></button><button onClick={()=>setCommentOpen(!commentOpen)} aria-label="Comments" className="flex items-center gap-2 text-sm text-purple-100/80"><MessageCircle size={21}/><span>{post.comments.length}</span></button><button onClick={onSave} className={'ml-auto text-purple-100/80 '+(post.saved?'text-purple-300':'')} aria-label={post.saved?'Unsave post':'Save post'}><Bookmark size={21} fill={post.saved?'currentColor':'none'}/></button></div>
    {post.comments.length>0&&<div className="px-4 pb-3">{(showAllComments?post.comments:post.comments.filter(c=>!c.parent_id).slice(-2)).filter(c=>!c.parent_id).map(c=><div key={c.id} className="mb-2 text-xs leading-5"><p><span className="font-semibold text-purple-100">{c.profile?.username?'@'+c.profile.username:'Member'} </span><span className="text-white/80">{c.content}</span></p><button onClick={()=>setReplyOpen(old=>({...old,[c.id]:!old[c.id]}))} className="mt-1 text-[11px] text-purple-200/70">Reply</button>{post.comments.filter(r=>r.parent_id===c.id).map(r=><p key={r.id} className="ml-4 mt-1 border-l border-purple-300/20 pl-2"><span className="font-semibold text-purple-100">{r.profile?.username?'@'+r.profile.username:'Member'} </span><span className="text-white/80">{r.content}</span></p>)}{replyOpen[c.id]&&<form onSubmit={e=>{e.preventDefault();onReply(c.id);}} className="ml-4 mt-2 flex gap-2"><input value={replyDrafts[post.id+':'+c.id]||''} onChange={e=>setReplyDrafts(old=>({...old,[post.id+':'+c.id]:e.target.value}))} placeholder="Write a reply…" className="min-w-0 flex-1 rounded-full border border-white/10 bg-black/20 px-3 py-2 text-xs"/><button type="submit" className="rounded-full bg-violet-600 px-3 text-xs">Send</button></form>}</div>)}{post.comments.filter(c=>!c.parent_id).length>2&&!showAllComments&&<button onClick={()=>setShowAllComments(true)} className="mt-1 text-xs text-purple-200/60">View all comments</button>}</div>}
    {commentOpen&&<form onSubmit={e=>{e.preventDefault();onComment();}} className="flex items-center gap-2 border-t border-white/10 p-3"><input value={draft} onChange={e=>setDraft(e.target.value)} maxLength={1000} placeholder="Write a comment…" className="min-w-0 flex-1 rounded-full border border-white/10 bg-black/20 px-4 py-2.5 text-sm outline-none placeholder:text-purple-100/40"/><button type="submit" disabled={busy||!draft.trim()} aria-label="Send comment" className="rounded-full bg-violet-600 p-2.5 disabled:opacity-40"><Send size={16}/></button></form>}
  </article>;
}


function NoteViewer({note,onClose,userId}){
  return <div className="fixed inset-0 z-[65] flex items-center justify-center bg-black/90 p-3" onClick={onClose}>
    <div className="relative flex max-h-[94dvh] w-full max-w-md flex-col overflow-y-auto rounded-3xl border border-white/10 bg-[#120a24] p-4" onClick={e=>e.stopPropagation()}>
      <div className="mb-3 flex items-center justify-between"><div className="flex items-center gap-2"><Avatar profile={note.profile} size="h-9 w-9"/><div><p className="text-sm font-semibold">{note.profile?.username?'@'+note.profile.username:'Member'}</p><p className="text-[10px] text-white/50">24-hour thought</p></div></div><button onClick={onClose} aria-label="Close note" className="rounded-full bg-white/10 p-2"><X size={18}/></button></div>
      {note.content&&<p className="mb-3 whitespace-pre-wrap text-sm leading-6">{note.content}</p>}
      <div className="space-y-3">{(note.media||[]).map(m=><div key={m.id}>{m.media_type==='audio'?<audio controls src={m.url} className="w-full"/>:m.media_type==='video'?<video controls playsInline src={m.url} className="max-h-[45vh] w-full rounded-xl"/>:<img src={m.url} alt="Note attachment" className="max-h-[45vh] w-full rounded-xl object-contain"/>}</div>)}</div>
      <div className="mt-4 border-t border-white/10 pt-3"><SocialActions kind="note" itemId={note.id} userId={userId}/></div>
    </div>
  </div>;
}

function SocialActions({kind,itemId,userId}){
  const story=kind==='story';
  const foreignKey=story?'story_id':'note_id';
  const reactionTable=story?'story_reactions':'unitary_note_reactions';
  const commentTable=story?'story_comments':'unitary_note_comments';
  const saveTable=story?'saved_stories':'unitary_saved_notes';
  const [reactions,setReactions]=useState([]);
  const [comments,setComments]=useState([]);
  const [saved,setSaved]=useState(false);
  const [profiles,setProfiles]=useState({});
  const [draft,setDraft]=useState('');
  const [replyTo,setReplyTo]=useState(null);
  const [replyDraft,setReplyDraft]=useState('');
  const [commentsOpen,setCommentsOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const load=useCallback(async()=>{
    const [r,c,s]=await Promise.all([
      supabase.from(reactionTable).select('user_id,reaction_type').eq(foreignKey,itemId),
      supabase.from(commentTable).select('id,user_id,parent_id,content,created_at').eq(foreignKey,itemId).order('created_at',{ascending:true}),
      supabase.from(saveTable).select('user_id').eq(foreignKey,itemId).eq('user_id',userId).maybeSingle()
    ]);
    if(r.error||c.error||s.error){setError(r.error?.message||c.error?.message||s.error?.message||'Could not load interactions.');return;}
    setReactions(r.data||[]);setComments(c.data||[]);setSaved(!!s.data);
    const ids=[...new Set((c.data||[]).map(x=>x.user_id))];
    if(ids.length){
      const p=await supabase.from('profiles').select('id,username,display_name,full_name,avatar_url,avatar_path').in('id',ids);
      if(!p.error){const map={};for(const row of p.data||[])map[row.id]=row;setProfiles(map);}
    }
  },[reactionTable,commentTable,saveTable,foreignKey,itemId,userId]);
  useEffect(()=>{load();},[load]);
  const myReaction=reactions.find(x=>x.user_id===userId)?.reaction_type||null;
  const toggleReaction=async type=>{
    if(busy)return;setBusy(true);setError('');
    const previous=reactions;const exists=previous.find(x=>x.user_id===userId);
    const next=exists?.reaction_type===type?null:type;
    setReactions(next?[...previous.filter(x=>x.user_id!==userId),{user_id:userId,reaction_type:next}]:previous.filter(x=>x.user_id!==userId));
    const result=next
      ?await supabase.from(reactionTable).upsert({[foreignKey]:itemId,user_id:userId,reaction_type:next},{onConflict:foreignKey+',user_id'})
      :await supabase.from(reactionTable).delete().eq(foreignKey,itemId).eq('user_id',userId);
    if(result.error){setReactions(previous);setError(result.error.message);}
    setBusy(false);
  };
  const toggleSaved=async()=>{
    if(busy)return;setBusy(true);setError('');const next=!saved;setSaved(next);
    const result=next
      ?await supabase.from(saveTable).insert({[foreignKey]:itemId,user_id:userId})
      :await supabase.from(saveTable).delete().eq(foreignKey,itemId).eq('user_id',userId);
    if(result.error){setSaved(!next);setError(result.error.message);}
    setBusy(false);
  };
  const sendComment=async(parentId=null)=>{
    const content=(parentId?replyDraft:draft).trim();if(!content||busy)return;
    setBusy(true);setError('');
    const row={[foreignKey]:itemId,user_id:userId,parent_id:parentId,content};
    const {data,error:insertError}=await supabase.from(commentTable).insert(row).select('id,user_id,parent_id,content,created_at').single();
    if(insertError)setError(insertError.message);
    else{
      setComments(old=>[...old,data]);setProfiles(old=>({...old,[userId]:old[userId]||null}));
      if(parentId){setReplyDraft('');setReplyTo(null);}else setDraft('');
    }
    setBusy(false);
  };
  const count=type=>reactions.filter(x=>x.reaction_type===type).length;
  return <div onClick={e=>e.stopPropagation()} className="rounded-2xl border border-white/10 bg-black/70 p-3 text-white shadow-xl backdrop-blur-md">
    <div className="flex items-center justify-between gap-2">
      <button disabled={busy} onClick={()=>toggleReaction('like')} className={'flex items-center gap-1.5 text-xs '+(myReaction==='like'?'text-pink-300':'text-white/80')} aria-label="Like"><Heart size={18} fill={myReaction==='like'?'currentColor':'none'}/><span>{count('like')}</span></button>
      <button disabled={busy} onClick={()=>toggleReaction('dislike')} className={'flex items-center gap-1.5 text-xs '+(myReaction==='dislike'?'text-amber-300':'text-white/80')} aria-label="Dislike"><ThumbsDown size={18} fill={myReaction==='dislike'?'currentColor':'none'}/><span>{count('dislike')}</span></button>
      <button onClick={()=>setCommentsOpen(v=>!v)} className="flex items-center gap-1.5 text-xs text-white/80" aria-label="Comments"><MessageCircle size={18}/><span>{comments.length}</span></button>
      <button disabled={busy} onClick={toggleSaved} className={'flex items-center gap-1.5 text-xs '+(saved?'text-violet-300':'text-white/80')} aria-label={saved?'Unsave':'Save'}><Bookmark size={18} fill={saved?'currentColor':'none'}/></button>
    </div>
    {commentsOpen&&<div className="mt-3 max-h-44 space-y-2 overflow-y-auto border-t border-white/10 pt-3">
      {comments.filter(x=>!x.parent_id).map(comment=><div key={comment.id} className="text-xs">
        <p><span className="font-semibold text-purple-200">{profiles[comment.user_id]?.username?'@'+profiles[comment.user_id].username:comment.user_id===userId?'You':'Member'} </span>{comment.content}</p>
        <button onClick={()=>{setReplyTo(comment.id);setReplyDraft('');}} className="mt-1 text-[10px] text-purple-200/80">Reply</button>
        {comments.filter(x=>x.parent_id===comment.id).map(reply=><p key={reply.id} className="ml-4 mt-1 border-l border-white/15 pl-2"><span className="font-semibold text-purple-200">{profiles[reply.user_id]?.username?'@'+profiles[reply.user_id].username:reply.user_id===userId?'You':'Member'} </span>{reply.content}</p>)}
        {replyTo===comment.id&&<form onSubmit={e=>{e.preventDefault();sendComment(comment.id);}} className="mt-2 flex gap-2"><input value={replyDraft} onChange={e=>setReplyDraft(e.target.value)} maxLength={1000} placeholder="Write a reply…" className="min-w-0 flex-1 rounded-full border border-white/15 bg-white/10 px-3 py-2 text-xs"/><button disabled={busy||!replyDraft.trim()} className="rounded-full bg-violet-600 px-3 text-xs">Send</button></form>}
      </div>)}
      {!comments.length&&<p className="text-xs text-white/50">No comments yet. Start the conversation.</p>}
      <form onSubmit={e=>{e.preventDefault();sendComment();}} className="flex gap-2"><input value={draft} onChange={e=>setDraft(e.target.value)} maxLength={1000} placeholder="Add a comment…" className="min-w-0 flex-1 rounded-full border border-white/15 bg-white/10 px-3 py-2 text-xs"/><button disabled={busy||!draft.trim()} className="rounded-full bg-violet-600 px-3 text-xs"><Send size={14}/></button></form>
    </div>}
    {error&&<p role="alert" className="mt-2 text-[10px] text-rose-200">{error}</p>}
  </div>;
}


function StoryViewer({data,onChange,onClose,onDelete,currentUserId,viewCounts}){
  const story=data.items[data.index];
  useEffect(()=>{if(story?.media_type==='video'||story?.media_type==='audio')return undefined;const timer=setTimeout(()=>{if(data.index<data.items.length-1)onChange({...data,index:data.index+1});else onClose();},7000);return()=>clearTimeout(timer);},[data,onChange,onClose,story?.media_type]);
  if(!story)return null;
  return <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black">
    <div className="relative flex h-[100dvh] w-full max-w-md items-center justify-center overflow-hidden bg-[#120a24] sm:h-[92dvh] sm:rounded-2xl">
      <div className="absolute left-3 right-3 top-3 z-20 flex gap-1">{data.items.map((_,i)=><span key={i} className="h-1 flex-1 rounded-full bg-white/30"><span className={'block h-full rounded-full '+(i<=data.index?'bg-white':'bg-transparent')}/></span>)}</div>
      <div className="absolute left-3 top-7 z-20 flex items-center gap-2"><Avatar profile={story.profile} size="h-9 w-9"/><span className="text-sm font-semibold">{story.profile?.username?'@'+story.profile.username:'Member'}</span><span className="text-xs text-white/60">{timeAgo(story.created_at)}</span></div>
      <button onClick={onClose} className="absolute right-3 top-7 z-30 rounded-full bg-black/40 p-2" aria-label="Close story"><X/></button>
      {story.user_id===currentUserId&&<button onClick={()=>onDelete(story)} className="absolute right-14 top-7 z-30 rounded-full bg-black/40 p-2" aria-label="Delete your status"><Trash2 size={19}/></button>}
      {story.media_type==='video'?<video key={story.id} src={story.url} autoPlay playsInline preload="auto" controls className="max-h-full w-full object-contain" onError={()=>{const el=document.getElementById('unitary-story-video-error');if(el)el.hidden=false;}} onEnded={()=>data.index<data.items.length-1?onChange({...data,index:data.index+1}):onClose()}/>:story.media_type==='audio'?<div className="w-full max-w-sm px-6 text-center"><div className="mb-5 flex justify-center"><Volume2 size={64}/></div><p className="mb-4 text-sm font-semibold">Audio status</p><audio key={story.id} src={story.url} autoPlay controls className="w-full" onEnded={()=>data.index<data.items.length-1?onChange({...data,index:data.index+1}):onClose()}/></div>:story.media_type==='text'?<div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-violet-800 via-purple-700 to-fuchsia-700 px-10 py-24 text-center"><p className="whitespace-pre-wrap break-words text-2xl font-semibold leading-relaxed">{story.caption}</p></div>:<><img src={story.url} alt="Story" className="max-h-full w-full object-contain"/>{story.caption&&<p className="absolute bottom-16 left-5 right-5 z-10 rounded-xl bg-black/45 px-4 py-3 text-center text-sm">{story.caption}</p>}</>}
      {story.media_type==='video'&&<p id="unitary-story-video-error" hidden className="absolute bottom-16 left-4 right-4 z-30 rounded-xl bg-rose-950/90 p-3 text-center text-xs text-white">This video could not play in this browser. Try an MP4 video encoded with H.264 and AAC audio.</p>}{story.user_id===currentUserId&&<div className="absolute bottom-5 left-5 z-20 rounded-full bg-black/55 px-3 py-2 text-xs text-white/90">Seen by {viewCounts?.[story.id]||0}</div>}
      <div className="absolute bottom-4 left-3 right-3 z-30"><SocialActions kind="story" itemId={story.id} userId={currentUserId}/></div>
      <button onClick={()=>data.index>0?onChange({...data,index:data.index-1}):onClose()} className="absolute inset-y-16 left-0 z-10 w-1/3" aria-label="Previous status"/><button onClick={()=>data.index<data.items.length-1?onChange({...data,index:data.index+1}):onClose()} className="absolute inset-y-16 right-0 z-10 w-1/3" aria-label="Next status"/>
    </div>
  </div>;
}
