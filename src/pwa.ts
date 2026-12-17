/**
 * Offline support (service worker from vite-plugin-pwa, "prompt" mode). A new version never replaces the
 * running one behind the reader's back: a small notice offers to reload, and waits while a book is open.
 */
import { registerSW } from 'virtual:pwa-register';
import { showNotice } from './notice';

const UPDATE_CHECK_MS = 60 * 60 * 1000;
const isReading = () => location.hash.startsWith('#/read/');

function whenNotReading(fn: () => void): void {
  if (!isReading()) return fn();
  const onHash = () => {
    if (isReading()) return;
    window.removeEventListener('hashchange', onHash);
    fn();
  };
  window.addEventListener('hashchange', onHash);
}

export function initPwa(): void {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV || import.meta.env.MODE === 'test') return;
  const updateSW = registerSW({
    onNeedRefresh() {
      whenNotReading(() => showNotice('A new version of Scroll is ready.', { label: 'Reload', onClick: () => void updateSW(true) }));
    },
    onOfflineReady() {
      showNotice('Scroll now works offline.');
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      setInterval(() => {
        if (navigator.onLine !== false) void registration.update().catch(() => {});
      }, UPDATE_CHECK_MS);
    },
  });
}
