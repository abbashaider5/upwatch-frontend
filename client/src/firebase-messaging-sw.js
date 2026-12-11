import { createHandlerBoundToURL, matchPrecache, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute, setCatchHandler } from 'workbox-routing';
precacheAndRoute(self.__WB_MANIFEST);
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/api(?:\/|$)/] }));
setCatchHandler(async ({ request }) => request.mode === 'navigate' && !new URL(request.url).pathname.startsWith('/api/')
  ? await matchPrecache('/offline.html') || Response.error() : Response.error());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});
const safePath = value => /^\/(dashboard|settings|websites\/[a-f\d]{24}(?:\/security)?)$/.test(value || '') ? value : '/dashboard';
self.addEventListener('push', event => {
  let data;
  try { data = event.data?.json()?.data; } catch { return; }
  if (!data?.title) return;
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const focused = tabs.find(tab => tab.focused && tab.visibilityState === 'visible');
    if (focused) {
      focused.postMessage({ type: 'UPWATCH_PUSH', title: data.title, body: data.body, path: safePath(data.path) });
      return;
    }
    await self.registration.showNotification(data.title, {
      body: data.body, data: { path: safePath(data.path) }, icon: '/icons/icon-192.png', tag: data.tag,
    });
  })());
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const target = new URL(safePath(event.notification.data?.path), self.location.origin).href;
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const tab = tabs.find(item => item.url === target) || tabs[0];
    if (!tab) return self.clients.openWindow(target);
    if (tab.url !== target) await tab.navigate(target);
    return tab.focus();
  })());
});
