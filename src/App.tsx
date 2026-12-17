import { useEffect, useSyncExternalStore } from 'react';
import { useSettings } from './core/settings';
import { Library } from './library/Library';
import { Reader } from './reader/Reader';

// Hash routes ("#/read/<id>") so the app works from any folder, including GitHub Pages.
const subscribe = (l: () => void) => {
  window.addEventListener('hashchange', l);
  return () => window.removeEventListener('hashchange', l);
};
const useHash = () => useSyncExternalStore(subscribe, () => location.hash);

export function App() {
  const hash = useHash();
  const s = useSettings();

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = s.theme;
    root.style.setProperty('--reader-font', s.font === 'serif' ? 'var(--font-serif)' : 'var(--font-sans)');
    root.style.setProperty('--reader-size', `${s.fontSize}px`);
    root.style.setProperty('--reader-leading', String(s.lineHeight));
    root.style.setProperty('--reader-width', `${s.width}ch`);
    root.style.setProperty('--reader-align', s.justify ? 'justify' : 'start');
  }, [s]);

  const m = /^#\/read\/(.+)$/.exec(hash);
  if (m) {
    const id = decodeURIComponent(m[1]);
    return <Reader key={id} bookId={id} onClose={() => (location.hash = '')} />;
  }
  return <Library onOpen={(id) => (location.hash = `/read/${encodeURIComponent(id)}`)} />;
}
