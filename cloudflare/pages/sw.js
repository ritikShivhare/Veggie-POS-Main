// Retire the former POS offline shell on hosts moved to Pages.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith('aatmyam-shell-')) await caches.delete(key);
  }
  await self.registration.unregister();
})()));
