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

// A network-only fetch handler enables installability without caching unfinished app data.
self.addEventListener("fetch",event=>{
 if(event.request.method!=="GET") return;
 const requestUrl=new URL(event.request.url);
 if(requestUrl.origin!==self.location.origin) return;
 event.respondWith(fetch(event.request));
});
