const prefix='alcala-fotos:'+self.registration.scope+':';
const version=prefix+'10.0.0';
const assets=['./','./index.html','./manifest.json','./icon.svg','./zip.js','./qr.js','./pro.js','./lux.js','./app.js','./studio.js','./ocr/tesseract.min.js','./ocr/worker.min.js','./ocr/tesseract-core-lstm.js','./ocr/tesseract-core-lstm.wasm','./ocr/eng.traineddata','./ui.css'].map(p=>new URL(p,self.registration.scope).href);
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(assets))));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys()) if(k.startsWith(prefix)&&k!==version) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!assets.includes(e.request.url.split('?')[0])) return;
  e.respondWith(caches.open(version).then(async c=>(await c.match(e.request,{ignoreSearch:true}))||fetch(e.request)));
});
