/* Unitary update worker: deliberately does not cache app data or API responses. */
self.addEventListener("install",event=>{
 event.waitUntil(Promise.resolve());
});
self.addEventListener("activate",event=>{
 event.waitUntil(self.clients.claim());
});
self.addEventListener("message",event=>{
 if(event.data&&event.data.type==="SKIP_WAITING")self.skipWaiting();
});
