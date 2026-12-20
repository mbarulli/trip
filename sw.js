const F=["./", "style.css", "app.js", "trip.bin", "app.webmanifest", "icon-192.png", "icon-180.png", "icon-512.png", "f/b400.woff2", "f/b600.woff2", "f/s600.woff2", "f/s700.woff2"];
self.addEventListener("install",e=>e.waitUntil(caches.open("trip").then(c=>Promise.all(F.map(f=>fetch(f,{cache:"no-store"}).then(r=>{if(!r.ok)throw Error(f);return c.put(f,r)})))).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==location.origin||e.request.cache==="no-store"||u.pathname.endsWith("version.json"))return;
e.respondWith(caches.open("trip").then(c=>c.match(e.request.mode==="navigate"?"./":e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request))))});
