// Serve solo per poter installare l'app sul telefono. L'app usa sempre internet: niente cache.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
