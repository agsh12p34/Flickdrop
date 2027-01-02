const prefix='flickdrop:'+self.registration.scope+':';
const cacheName=prefix+'passprep-10.1-lesson';
const root=new URL('./',self.location);
const files=['index.html','icon.png','source-reader.js','app.webmanifest'].map(p=>new URL(p,root).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(cacheName);
 await cache.addAll(files.map(url=>new Request(url,{cache:'reload'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==cacheName)await caches.delete(name);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET')return;
 const u=new URL(req.url);u.search='';u.hash='';
 const key=u.href===root.href?files[0]:u.href;
 if(!files.includes(key))return;
 event.respondWith((async()=>{
  const cache=await caches.open(cacheName);
  // A navigation checks for fresh HTML while online, with a bounded offline fallback.
  if(key===files[0]&&req.mode==='navigate'){
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),2500);
   try{
    const response=await fetch(key,{cache:'no-cache',signal:controller.signal});
    if(response.ok){await cache.put(key,response.clone());return response}
   }catch{}finally{clearTimeout(timer)}
  }
  const cached=await cache.match(key);if(cached)return cached;
  const response=await fetch(key,{cache:'no-cache'});
  if(response.ok)await cache.put(key,response.clone());
  return response;
 })());
});
