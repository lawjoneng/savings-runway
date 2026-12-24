/* 先用网络上的最新版，没有网络就用手机里存好的 */
const C='dujing-1',F=['app.html','serif.woff','app.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('dujing-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  const net=fetch(e.request).then(r=>{if(r.ok&&!r.redirected){const k=r.clone();caches.open(C).then(c=>c.put(e.request,k))}return r});
  const old=()=>caches.match(e.request,{ignoreSearch:true});
  const slow=new Promise(r=>setTimeout(r,2500)).then(old).then(r=>r||net);
  e.respondWith(Promise.race([net,slow]).catch(()=>old().then(r=>r||Response.error())));
});
