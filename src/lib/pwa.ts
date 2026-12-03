/** Home-screen install support (PWA). */
type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
let deferred: BIP | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as BIP; emit(); });
  window.addEventListener('appinstalled', () => { deferred = null; emit(); });
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => { navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}); });
  }
}
export const onInstallChange = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const canPrompt = () => !!deferred;
export async function promptInstall() {
  if (!deferred) return false;
  await deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null; emit();
  return outcome === 'accepted';
}

const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
export const isStandalone = () => typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
export const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && typeof document !== 'undefined' && 'ontouchend' in document);
export const isAndroid = /Android/.test(ua);
export const isMobile = isIOS || isAndroid;
/** LINE / Facebook / Instagram in-app browsers cannot add to the home screen. */
export const inAppBrowser = /Line\/|FBAN|FBAV|Instagram|MicroMessenger/i.test(ua) ? (/Line\//.test(ua) ? 'LINE' : /Instagram/i.test(ua) ? 'Instagram' : /MicroMessenger/i.test(ua) ? 'WeChat' : 'Facebook') : null;
export const iosNotSafari = isIOS && /CriOS|FxiOS|EdgiOS/.test(ua);
