self.addEventListener('push', event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = { title: 'Unitary', body: event.data?.text() || 'You have a new notification.' }; }
  const title = payload.title || 'Incoming Unitary call';
  const options = {
    body: payload.body || 'Someone is calling you.',
    icon: '/unitary-icon-192.png',
    badge: '/unitary-icon-192.png',
    tag: payload.tag || 'unitary-call',
    renotify: true,
    requireInteraction: true,
    vibrate: [500, 250, 500, 250, 900],
    data: { url: payload.url || '/', callId: payload.callId || null }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        await client.focus();
        if (event.notification.data?.callId) client.postMessage({ type: 'UNITARY_INCOMING_CALL', callId: event.notification.data.callId });
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
