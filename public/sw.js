// Only same-origin static app resources. Firebase and personal data are never cached here.
const CACHE='cajas-shell-v3';
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(['/manifest.webmanifest','/app-192.png','/app-512.png','/offline.html'])).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('cajas-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==self.location.origin)return;
 if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).catch(()=>caches.match('/offline.html')));return}
 // Network first so deployment updates cannot be masked by a stale cached bundle.
 if(/^\/assets\//.test(u.pathname)||['/app-192.png','/app-512.png','/manifest.webmanifest'].includes(u.pathname)){
 e.respondWith(fetch(e.request).then(r=>{if(r.ok&&r.type==='basic'){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy)).catch(()=>{})}return r}).catch(async()=>await caches.match(e.request)||Response.error()));
 }
});

self.addEventListener('push',event=>event.waitUntil((async()=>{
 const {kind,count,at}=event.data.json();
 const body={game:'Tu pareja ha empezado una partida',date:'Hay una cita preparada',memory:'Nuevo recuerdo en el Diario',review:'Nueva valoración',edit:'Recuerdo actualizado',reviewEdit:'Opinión actualizada',proposal:'Nueva propuesta',approved:'Sitio aprobado'}[kind];
 if(!body)return;
 await self.registration.showNotification('Cajas Sorpresas',{body,icon:'/app-192.png',tag:kind+at,data:{kind}});
 await navigator.setAppBadge?.(count).catch(()=>{});
 for(const client of await self.clients.matchAll({type:'window'}))client.postMessage('refresh');
})()));
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil(self.clients.openWindow('/?aviso='+encodeURIComponent(event.notification.data.kind)));
});
