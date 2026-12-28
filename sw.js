/* Retires the old offline copy at this address. */
self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('va-2')).map(x=>caches.delete(x)))).then(()=>self.registration.unregister())));
