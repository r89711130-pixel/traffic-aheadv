const C="ta-shell-3",T="ta-tiles-1",LF="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.";
const CORE=["/","/app.js","/auth.js","/manifest.json","/cameras.json","/icon-192.png",LF+"min.js",LF+"css"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>Promise.all(CORE.map(u=>c.add(u).catch(()=>{})))));self.skipWaiting()});
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!==T).map(x=>caches.delete(x)))).then(()=>clients.claim())));
function keep(n,r){return caches.open(n).then(c=>c.put(r.req,r.res))}
self.addEventListener("fetch",e=>{
  const q=e.request,u=new URL(q.url);
  if(q.method!=="GET")return;
  if(u.origin===location.origin&&u.pathname.startsWith("/api/"))return;            // never cache account or API data
  if(u.hostname==="api.tomtom.com"&&u.pathname.startsWith("/map/")){               // recently viewed base-map tiles, capped
    e.respondWith(caches.open(T).then(c=>c.match(q).then(m=>m||fetch(q).then(r=>{c.put(q,r.clone()).then(()=>c.keys()).then(k=>{if(k.length>500)c.delete(k[0])});return r}))));return}
  if(u.hostname==="cdnjs.cloudflare.com"){
    e.respondWith(caches.match(q).then(m=>m||fetch(q).then(r=>{const c=r.clone();caches.open(C).then(x=>x.put(q,c));return r})));return}
  if(u.origin!==location.origin)return;
  e.respondWith(fetch(q).then(r=>{if(r.ok){const c=r.clone();caches.open(C).then(x=>x.put(q,c))}return r}).catch(()=>caches.match(q).then(m=>m||caches.match("/"))))});
