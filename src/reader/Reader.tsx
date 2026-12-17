import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getContent, saveSpot } from '../core/db';
import type { ReadingSpot } from '../core/types';
import { useSettings } from '../core/settings';
import { chapterAt, toBlocks, withPictures } from './blocks';
import { SettingsPanel } from './SettingsPanel';

const SAVE_DELAY = 400;
/** The reading spot is the line just below the top bar, so a restored paragraph is never hidden under it. */
const READ_LINE = 72;

/** Distance from the top of the document to the top of `el`. */
const docTop = (el: Element) => el.getBoundingClientRect().top + window.scrollY;

/**
 * Object URLs for the book's pictures while it is open (released when it closes). `ready` turns true once
 * they exist, so the reading spot is restored only after the pictures have their space on the page.
 */
function usePictureUrls(images: { blob: Blob }[] | undefined): { urls: string[]; ready: boolean } {
  const [state, setState] = useState<{ for: unknown; urls: string[] }>({ for: null, urls: [] });
  useEffect(() => {
    if (!images?.length) return;
    const urls = images.map((im) => URL.createObjectURL(im.blob));
    setState({ for: images, urls });
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [images]);
  const ready = !images?.length || state.for === images;
  return { urls: ready ? state.urls : [], ready };
}

export function Reader({ bookId, onClose }: { bookId: string; onClose: () => void }) {
  const book = useLiveQuery(() => db.books.get(bookId).then((b) => b ?? null), [bookId]);
  const content = useLiveQuery(() => getContent(bookId).then((c) => c ?? null), [bookId]);
  const settings = useSettings();
  const { blocks, chapters } = useMemo(() => toBlocks(content?.sections ?? []), [content]);
  const pictures = usePictureUrls(content?.images ?? undefined);
  const htmls = useMemo(() => blocks.map((b) => (b.html ? withPictures(b.html, pictures.urls) : '')), [blocks, pictures.urls]);

  const article = useRef<HTMLElement>(null);
  const spot = useRef<ReadingSpot>({ block: 0, offset: 0 });
  const restored = useRef(false);
  const fraction = useRef(0); // updated while scrolling; read when saving, since the page may already be gone
  const [chapter, setChapter] = useState(-1);
  const [progress, setProgress] = useState(0);
  const [barsHidden, setBarsHidden] = useState(false);
  const [panel, setPanel] = useState<'none' | 'toc' | 'settings'>('none');

  const blockEls = useCallback(() => article.current?.children ?? null, []);

  /** Which block is at the top of the screen, found by binary search (blocks are in document order). */
  const measure = useCallback((): ReadingSpot => {
    const els = blockEls();
    if (!els || !els.length) return { block: 0, offset: 0 };
    const y = window.scrollY + READ_LINE + 4; // a few px of slack for sub-pixel rounding
    let lo = 0;
    let hi = els.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (docTop(els[mid]) <= y) lo = mid;
      else hi = mid - 1;
    }
    const el = els[lo] as HTMLElement;
    const h = el.offsetHeight || 1;
    // In the gap below a block (e.g. the space above a chapter heading): that belongs to the next block.
    if (y >= docTop(el) + h && lo + 1 < els.length) return { block: lo + 1, offset: 0 };
    return { block: lo, offset: Math.max(0, Math.min(1, (y - docTop(el)) / h)) };
  }, [blockEls]);

  const scrollToSpot = useCallback(
    (s: ReadingSpot) => {
      const els = blockEls();
      const el = els?.[Math.min(s.block, els.length - 1)] as HTMLElement | undefined;
      if (!el) return;
      const top = s.block === 0 && s.offset === 0 ? 0 : docTop(el) + s.offset * el.offsetHeight - READ_LINE;
      window.scrollTo({ top: Math.max(0, top), behavior: 'instant' });
    },
    [blockEls],
  );

  const scrolledFraction = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    return max > 0 ? window.scrollY / max : 1;
  };

  // Put the reader back where it was, once the text is on screen (and again once the fonts have loaded).
  useLayoutEffect(() => {
    if (restored.current || !book || !content || !blocks.length || !pictures.ready) return;
    restored.current = true;
    spot.current = book.spot ?? { block: 0, offset: 0 };
    scrollToSpot(spot.current);
    setChapter(chapterAt(chapters, spot.current.block));
    fraction.current = scrolledFraction();
    setProgress(fraction.current);
    void document.fonts?.ready.then(() => scrollToSpot(spot.current));
  }, [book, content, blocks, chapters, scrollToSpot, pictures.ready]);

  // Changing the text size or width moves everything: keep the same paragraph at the top.
  useLayoutEffect(() => {
    if (restored.current) scrollToSpot(spot.current);
  }, [settings.fontSize, settings.lineHeight, settings.width, settings.font, settings.justify, scrollToSpot]);

  useEffect(() => {
    if (!content) return;
    let timer = 0;
    let lastY = window.scrollY;
    const save = () => void saveSpot(bookId, spot.current, fraction.current);
    const onScroll = () => {
      if (!restored.current) return;
      const y = window.scrollY;
      spot.current = measure();
      setChapter(chapterAt(chapters, spot.current.block));
      fraction.current = scrolledFraction();
      setProgress(fraction.current);
      // Bars get out of the way while reading down, come back when scrolling up or at either end.
      const atEdge = y < 40 || y + window.innerHeight >= document.documentElement.scrollHeight - 40;
      if (atEdge || y < lastY - 6) setBarsHidden(false);
      else if (y > lastY + 6) setBarsHidden(true);
      lastY = y;
      clearTimeout(timer);
      timer = window.setTimeout(save, SAVE_DELAY);
    };
    const onHide = () => {
      if (document.visibilityState === 'hidden') save();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', save);
    return () => {
      clearTimeout(timer);
      if (restored.current) save();
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', save);
    };
  }, [bookId, content, chapters, measure]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (panel !== 'none') setPanel('none');
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panel, onClose]);

  useEffect(() => {
    document.title = book ? `${book.title} – Scroll` : 'Scroll';
    return () => {
      document.title = 'Scroll';
    };
  }, [book]);

  if (book === null || content === null) {
    return (
      <div className="missing">
        <p>This book is not in your library any more.</p>
        <button className="btn" onClick={onClose}>
          Back to library
        </button>
      </div>
    );
  }
  if (!book || !content) return <p className="loading">Opening…</p>;

  const goTo = (block: number) => {
    setPanel('none');
    spot.current = { block, offset: 0 };
    scrollToSpot(spot.current);
  };

  // Tapping the text toggles the bars (but not when selecting text).
  const onTextClick = () => {
    if (window.getSelection()?.toString()) return;
    if (panel !== 'none') setPanel('none');
    else setBarsHidden((h) => !h);
  };

  const showBars = !barsHidden || panel !== 'none';

  return (
    <div className="reader">
      <header className={`reader-bar top ${showBars ? '' : 'hidden'}`}>
        <button className="icon-btn" onClick={onClose} aria-label="Back to library" title="Library (Esc)">
          ←
        </button>
        <div className="reader-title">
          <strong>{book.title}</strong>
          {book.author && <span>{book.author}</span>}
        </div>
        {chapters.length > 1 && (
          <button className="icon-btn" onClick={() => setPanel(panel === 'toc' ? 'none' : 'toc')} aria-label="Chapters" title="Chapters">
            ☰
          </button>
        )}
        <button className="icon-btn aa" onClick={() => setPanel(panel === 'settings' ? 'none' : 'settings')} aria-label="Text settings" title="Text settings">
          Aa
        </button>
      </header>

      {panel === 'toc' && (
        <nav className="panel toc" aria-label="Chapters">
          <ol>
            {chapters.map((c, i) => (
              <li key={i}>
                <button className={i === chapter ? 'current' : ''} onClick={() => goTo(c.block)}>
                  {c.title}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}
      {panel === 'settings' && <SettingsPanel />}

      <article ref={article} className="text" onClick={onTextClick}>
        {blocks.map((b, i) =>
          b.kind === 'h' ? (
            <h2 key={i}>{b.text}</h2>
          ) : b.html ? (
            <div key={i} className="rb" dangerouslySetInnerHTML={{ __html: htmls[i] }} />
          ) : (
            <p key={i}>{b.text}</p>
          ),
        )}
      </article>
      <div className="the-end">— The end —</div>

      <footer className={`reader-bar bottom ${showBars ? '' : 'hidden'}`}>
        <span className="chapter-name">{chapters[chapter]?.title ?? ''}</span>
        <span className="percent">{Math.round(progress * 100)}%</span>
        <span className="progress-line" style={{ width: `${progress * 100}%` }} />
      </footer>
    </div>
  );
}
