const prefix='flickdrop:'+self.registration.scope+':';
const cacheName=prefix+'5.2.0';
const root=new URL('./',self.location);
const files=['index.html','icon.png','app.webmanifest'].map(p=>new URL(p,root).href);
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
 const u=new URL(req.url);u.search='';
 const key=u.href===root.href?files[0]:u.href;
 if(!files.includes(key))return;
 // A new worker version installs a complete fresh copy. Open cached pages
 // immediately, including on Wi-Fi that has no route to the internet.
 event.respondWith((async()=>{
  const cache=await caches.open(cacheName);
  const cached=await cache.match(key);
  if(cached)return cached;
  const response=await fetch(key,{cache:'no-cache'});
  if(response.ok)await cache.put(key,response.clone());
  return response;
 })());
});
