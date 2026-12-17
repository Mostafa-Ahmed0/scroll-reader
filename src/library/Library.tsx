import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { addBook, db, deleteBook, keepStorage, sortForLibrary } from '../core/db';
import type { Book } from '../core/types';
import { FORMAT_CAVEAT, supportedFormatsText } from '../parsers/formats';

interface ImportJob {
  name: string;
  state: 'reading' | 'done' | 'error';
  message?: string;
}

/** Import files one after another; the parsers chunk is only loaded once something is imported. */
function useImporter() {
  const [jobs, setJobs] = useState<ImportJob[]>([]);
  const run = async (files: File[]) => {
    if (!files.length) return;
    const { parseFile, detectFormatAsync } = await import('../parsers');
    setJobs(files.map((f) => ({ name: f.name, state: 'reading' })));
    for (const [i, file] of files.entries()) {
      const set = (j: Partial<ImportJob>) => setJobs((all) => all.map((x, k) => (k === i ? { ...x, ...j } : x)));
      try {
        const parsed = await parseFile(file);
        const format = (await detectFormatAsync(file)) ?? 'txt';
        await addBook(parsed, { name: file.name, size: file.size, format });
        set({ state: 'done' });
      } catch (e) {
        set({ state: 'error', message: e instanceof Error ? e.message : String(e) });
      }
    }
    void keepStorage();
    // Successful imports show up in the library; keep only the failures on screen.
    setJobs((all) => all.filter((j) => j.state === 'error'));
  };
  return { jobs, run, clear: () => setJobs([]) };
}

function Cover({ book }: { book: Book }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!book.cover) return;
    const u = URL.createObjectURL(book.cover);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [book.cover]);
  if (url) return <img className="cover" src={url} alt="" />;
  // No cover in the file: a plain one with a colour picked from the title.
  let h = 0;
  for (const c of book.title) h = (h * 31 + c.charCodeAt(0)) % 360;
  return (
    <div className="cover cover-plain" style={{ background: `hsl(${h} 35% 38%)` }} aria-hidden>
      <span>{book.title}</span>
    </div>
  );
}

export function Library({ onOpen }: { onOpen: (id: string) => void }) {
  const books = useLiveQuery(() => db.books.toArray().then(sortForLibrary), []);
  const { jobs, run, clear } = useImporter();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [accept, setAccept] = useState('');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    void import('../parsers').then((m) => setAccept(m.ACCEPT_ATTR));
  }, []);

  useEffect(() => {
    const over = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      setDragging(true);
    };
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) setDragging(false);
    };
    const drop = (e: DragEvent) => {
      e.preventDefault();
      setDragging(false);
      void run([...(e.dataTransfer?.files ?? [])]);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  });

  const busy = jobs.some((j) => j.state === 'reading');

  return (
    <main className="library">
      <header className="library-head">
        <h1>Library</h1>
        <button className="btn primary" onClick={() => input.current?.click()} disabled={busy}>
          {busy ? 'Adding…' : 'Add books'}
        </button>
        <input
          ref={input}
          type="file"
          multiple
          accept={accept}
          hidden
          onChange={(e) => {
            void run([...(e.target.files ?? [])]);
            e.target.value = '';
          }}
        />
      </header>

      {jobs.length > 0 && (
        <section className="jobs" aria-live="polite">
          {jobs.map((j, i) => (
            <p key={i} className={`job ${j.state}`}>
              <strong>{j.name}</strong> {j.state === 'reading' ? 'reading…' : j.state === 'done' ? 'added' : j.message}
            </p>
          ))}
          {!busy && (
            <button className="btn" onClick={clear}>
              Dismiss
            </button>
          )}
        </section>
      )}

      {books && books.length === 0 && (
        <div className="empty">
          <p>No books yet.</p>
          <p className="muted">
            Add {supportedFormatsText()} files, or drop them on this window. {FORMAT_CAVEAT} Your books stay in this browser and are never
            uploaded.
          </p>
        </div>
      )}

      <ul className="shelf">
        {books?.map((b) => (
          <li key={b.id} className="book">
            <button className="book-open" onClick={() => onOpen(b.id)} title={`Read ${b.title}`}>
              <Cover book={b} />
              <span className="book-title">{b.title}</span>
              {b.author && <span className="book-author">{b.author}</span>}
              <span className="book-progress">
                <span className="bar">
                  <span style={{ width: `${Math.round(b.progress * 100)}%` }} />
                </span>
                {b.lastOpenedAt ? `${Math.round(b.progress * 100)}%` : 'New'}
              </span>
            </button>
            <button
              className="book-remove"
              aria-label={`Remove ${b.title}`}
              title="Remove from library"
              onClick={() => {
                if (confirm(`Remove “${b.title}” from your library?`)) void deleteBook(b.id);
              }}
            >
              ×
            </button>
          </li>
        ))}
      </ul>

      {dragging && <div className="drop-overlay">Drop books to add them</div>}
    </main>
  );
}
