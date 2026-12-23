// Update VERSION with every deployment that changes a cached file.
const VERSION="1.0.0";
const PREFIX="soccerstats-pwa:"+self.registration.scope+":";
const CACHE=PREFIX+VERSION;
const ASSETS=["./","./index.html","./style.css","./model.js","./app.js","./pdf.js","./manifest.webmanifest","./icon-180.png","./icon-192.png","./icon-512.png"];
const URLS=new Set(ASSETS.map(p=>new URL(p,self.registration.scope).href));
self.addEventListener("install",event=>{
 event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll(ASSETS.map(p=>new Request(new URL(p,self.registration.scope),{cache:"reload"})));await self.skipWaiting()})());
});
self.addEventListener("activate",event=>{
 event.waitUntil((async()=>{for(const key of await caches.keys()){if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key)}await self.clients.claim()})());
});
self.addEventListener("fetch",event=>{
 const req=event.request;
 if(req.method!=="GET")return;
 const url=new URL(req.url);
 // Cache the application shell only, never imported records or remote responses.
 if(req.mode==="navigate"&&url.origin===self.location.origin&&(url.pathname===new URL(self.registration.scope).pathname||url.pathname===new URL("index.html",self.registration.scope).pathname)){
  event.respondWith((async()=>{const cache=await caches.open(CACHE);return (await cache.match(new URL("index.html",self.registration.scope).href))||fetch(req)})());return;
 }
 if(!URLS.has(url.href))return;
 event.respondWith((async()=>{const cache=await caches.open(CACHE);return (await cache.match(req))||fetch(req)})());
});
