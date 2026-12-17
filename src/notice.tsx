import { useSyncExternalStore } from 'react';

/** One small message at the bottom of the screen at a time (app updates, offline ready, storage). */
interface Notice {
  id: number;
  text: string;
  action?: { label: string; onClick: () => void };
}

let current: Notice | null = null;
let nextId = 1;
let timer = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function showNotice(text: string, action?: Notice['action']): void {
  current = { id: nextId++, text, action };
  clearTimeout(timer);
  // Notices with a button stay until used or closed; plain ones fade after a few seconds.
  if (!action) timer = window.setTimeout(dismissNotice, 5000);
  emit();
}

export function dismissNotice(): void {
  current = null;
  emit();
}

export function NoticeBar() {
  const n = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
  if (!n) return null;
  return (
    <div className="notice" role="status" key={n.id}>
      <span>{n.text}</span>
      {n.action && (
        <button
          className="btn primary"
          onClick={() => {
            dismissNotice();
            n.action!.onClick();
          }}
        >
          {n.action.label}
        </button>
      )}
      <button className="notice-close" aria-label="Close" onClick={dismissNotice}>
        ×
      </button>
    </div>
  );
}
