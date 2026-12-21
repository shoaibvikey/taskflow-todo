const CACHE='taskflow-v4';
const BASE=new URL('./',self.location.href).href;
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    const response=await fetch(BASE,{cache:'reload'});
    const html=await response.clone().text();
    await cache.put(BASE,response);
    const assets=[...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map(m=>new URL(m[1],BASE).href);
    await cache.addAll([...assets,new Request(new URL('manifest.webmanifest',BASE),{cache:'reload'}),new URL('icon-192.png',BASE).href,new URL('icon-512.png',BASE).href]);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys()) if(name.startsWith('taskflow-')&&name!==CACHE) await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==self.location.origin||!req.url.startsWith(BASE)) return;
  if(req.mode==='navigate') {
    // A standalone page must never replace the cached workspace shell.
    if(url.pathname!==new URL(BASE).pathname && url.pathname!==new URL('index.html',BASE).pathname) return;
    event.respondWith((async()=>{
      try {const r=await fetch(req);if(r.ok){const c=await caches.open(CACHE);await c.put(BASE,r.clone());}return r;}
      catch {return await caches.match(BASE)||Response.error();}
    })());
  } else if(url.pathname.endsWith('.webmanifest')) {
    event.respondWith((async()=>{
      try {
        const r=await fetch(req,{cache:'no-cache'});
        if(r.ok){const c=await caches.open(CACHE);await c.put(req,r.clone());}
        return r;
      } catch {return await caches.match(req)||Response.error();}
    })());
  } else if(url.pathname.includes('/assets/')||/\.png$/.test(url.pathname)) {
    event.respondWith((async()=>{const cached=await caches.match(req);if(cached)return cached;const r=await fetch(req);if(r.ok){const c=await caches.open(CACHE);await c.put(req,r.clone());}return r;})());
  }
});
self.addEventListener('push',event=>{
  let data={};try{data=event.data?.json()||{};}catch{}
  event.waitUntil(self.registration.showNotification(data.title||'Taskflow reminder',{body:data.body||'A task is approaching.',icon:new URL('icon-192.png',BASE).href,tag:data.tag,data:{taskId:data.taskId}}));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const url=new URL(BASE);if(event.notification.data?.taskId)url.searchParams.set('task',event.notification.data.taskId);
  event.waitUntil((async()=>{
    const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const client=clients.find(c=>c.url.startsWith(BASE));
    if(client){await client.navigate(url.href);return client.focus();}
    return self.clients.openWindow(url.href);
  })());
});
