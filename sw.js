// No-op service worker: lets the page install as an app without caching anything,
// so friends always get the latest build.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
