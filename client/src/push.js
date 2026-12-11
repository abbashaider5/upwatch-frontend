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
export function validateFirebaseWebConfig(config) {
  if (!/^AIza[A-Za-z0-9_-]{35}$/.test(config?.apiKey || '')) {
    throw new Error('Enter the Web API key (apiKey) from Firebase → Project settings → Your apps → your Web app.');
  }
  const webApp = /^1:(\d+):web:[a-f0-9]+$/i.exec(config.appId || '');
  if (!webApp || webApp[1] !== config.messagingSenderId) {
    throw new Error('Copy the App ID and Messaging Sender ID from the same Firebase Web app configuration.');
  }
}
async function messaging(config) {
  const [{ deleteApp, getApps, initializeApp }, sdk] = await Promise.all([import('@firebase/app'), loadMessaging()]);
  if (!await sdk.isSupported()) throw new Error('Push is unavailable in this browser. Try an installed app or a supported browser.');
  const name = config.publicConfig.projectId + ':' + config.publicConfig.appId;
  let app = getApps().find(item => item.name === name);
  if (app && Object.entries(config.publicConfig).some(([key, value]) => app.options[key] !== value)) {
    await deleteApp(app);
    app = undefined;
  }
  app ??= initializeApp(config.publicConfig, name);
  return { sdk, client: sdk.getMessaging(app) };
}
export async function enableDevice(config, user) {
  if (!config.configured) throw new Error('Save the Firebase configuration first.');
  validateFirebaseWebConfig(config.publicConfig);
  if (!registration) throw new Error('The service worker is unavailable. Open UpWatch over HTTPS and reload.');
  if (Notification.permission === 'denied') throw new Error('Allow UpWatch notifications in your browser settings.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notification permission was not granted.');
  const { client, sdk } = await messaging(config);
  await navigator.serviceWorker.ready;
  let token;
  try {
    token = await sdk.getToken(client, { vapidKey: config.vapidKey, serviceWorkerRegistration: registration });
  } catch (error) {
    if (/api key not valid|API_KEY_INVALID/i.test(error.message || '')) {
      throw new Error('Firebase rejected the saved Web API key. Copy apiKey from the Web app in Firebase Project settings, save it here, and try again.');
    }
    if (/API_KEY_HTTP_REFERRER_BLOCKED|API_KEY_SERVICE_BLOCKED|403.*(blocked|permission)/i.test(error.message || '')) {
      throw new Error('Firebase rejected this origin or API. Check allowed referrers and Firebase API restrictions.');
    }
    throw error;
  }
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
