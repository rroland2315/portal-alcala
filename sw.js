const prefix='alcala-fotos:'+self.registration.scope+':';
const version=prefix+'7.2.1';
const assets=['./','./index.html','./manifest.json','./icon.svg','./zip.js','./app.js','./ui.css'].map(p=>new URL(p,self.registration.scope).href);
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(assets))));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys()) if(k.startsWith(prefix)&&k!==version) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!assets.includes(e.request.url.split('?')[0])) return;
  e.respondWith(caches.open(version).then(async c=>(await c.match(e.request,{ignoreSearch:true}))||fetch(e.request)));
});
