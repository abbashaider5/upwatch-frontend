import { registerSW } from 'virtual:pwa-register';
import { api } from './api.js';

let registration;
const loadMessaging = () => import('@firebase/messaging');
export async function pushSupported() {
  return Boolean(globalThis.Notification && navigator.serviceWorker && globalThis.PushManager) &&
    await (await loadMessaging()).isSupported();
}
export function registerWorker(update, error) {
  return registerSW({ immediate: true, onNeedRefresh: update, onRegisterError: error,
    onRegisteredSW: (_url, value) => {
      registration = value;
      if (value) setInterval(() => value.update().catch(() => {}), 60 * 60 * 1000);
    },
  });
}
export function savedDevice(user) {
  try { return JSON.parse(localStorage.getItem('upwatch-device:' + user.id)); } catch { return null; }
}
async function messaging(config) {
  const [{ getApps, initializeApp }, sdk] = await Promise.all([import('@firebase/app'), loadMessaging()]);
  if (!await sdk.isSupported()) throw new Error('Push is unavailable in this browser. Try an installed app or a supported browser.');
  const name = config.publicConfig.projectId + ':' + config.publicConfig.appId;
  const app = getApps().find(item => item.name === name) || initializeApp(config.publicConfig, name);
  return { sdk, client: sdk.getMessaging(app) };
}
export async function enableDevice(config, user) {
  if (!config.configured) throw new Error('Save the Firebase configuration first.');
  if (!registration) throw new Error('The service worker is unavailable. Open UpWatch over HTTPS and reload.');
  if (Notification.permission === 'denied') throw new Error('Allow UpWatch notifications in your browser settings.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notification permission was not granted.');
  const { client, sdk } = await messaging(config);
  await navigator.serviceWorker.ready;
  const token = await sdk.getToken(client, { vapidKey: config.vapidKey, serviceWorkerRegistration: registration });
  if (!token) throw new Error('Firebase did not issue a device token.');
  const browser = /Edg\//.test(navigator.userAgent) ? 'Edge' : /Firefox\//.test(navigator.userAgent) ? 'Firefox' :
    /Chrome\//.test(navigator.userAgent) ? 'Chrome' : 'Safari';
  const deviceType = /Mobile|Android/i.test(navigator.userAgent) ? 'Mobile' : 'Desktop';
  const data = await api('/devices/register', 'POST', { token, projectId: config.publicConfig.projectId, browser, deviceType });
  localStorage.setItem('upwatch-device:' + user.id, JSON.stringify({ ...data, projectId: config.publicConfig.projectId }));
  return data;
}
export async function removeDevice(id, config, user) {
  await api('/devices/' + id, 'DELETE');
  if (savedDevice(user)?.id === id) {
    localStorage.removeItem('upwatch-device:' + user.id);
    if (config.configured) {
      try {
        const { client, sdk } = await messaging(config);
        await sdk.deleteToken(client);
      } catch { /* The server has already removed the device. */ }
    }
  }
}
