import Dexie, { type EntityTable } from 'dexie';
import type { Book, BookContent, BookFormat, ParsedBook, ReadingSpot } from './types';

export class ScrollDB extends Dexie {
  books!: EntityTable<Book, 'id'>;
  contents!: EntityTable<BookContent, 'bookId'>;

  constructor(name = 'scroll-reader') {
    super(name);
    this.version(1).stores({
      books: 'id, addedAt, lastOpenedAt',
      contents: 'bookId',
    });
  }
}

export const db = new ScrollDB();

export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function stripExtension(name: string): string {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(0, i) : name;
}

export async function addBook(parsed: ParsedBook, file: { name: string; size: number; format: BookFormat }): Promise<Book> {
  const sections = parsed.sections.length ? parsed.sections : [{ title: '', text: '' }];
  const book: Book = {
    id: crypto.randomUUID(),
    title: parsed.title?.trim() || stripExtension(file.name) || 'Untitled',
    author: parsed.author?.trim() ?? '',
    format: file.format,
    fileName: file.name,
    fileSize: file.size,
    wordCount: sections.reduce((n, s) => n + countWords(s.text), 0),
    addedAt: Date.now(),
    lastOpenedAt: null,
    ...(parsed.cover ? { cover: parsed.cover } : {}),
    spot: null,
    progress: 0,
  };
  await db.transaction('rw', db.books, db.contents, async () => {
    await db.books.add(book);
    await db.contents.add({ bookId: book.id, sections, ...(parsed.images?.length ? { images: parsed.images } : {}) });
  });
  return book;
}

/**
 * Ask the browser not to clear the library when space runs low (Safari otherwise may after a week unused).
 * Browsers decide silently or ask once; asking again later is harmless.
 */
export async function keepStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // not supported: nothing to do
  }
}

export async function getContent(bookId: string): Promise<BookContent | undefined> {
  return db.contents.get(bookId);
}

/** Remember where the reader is. No-op if the book was deleted meanwhile. */
export async function saveSpot(id: string, spot: ReadingSpot, progress: number): Promise<void> {
  const p = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  await db.books.update(id, { spot, progress: p, lastOpenedAt: Date.now() });
}

export async function deleteBook(id: string): Promise<void> {
  await db.transaction('rw', db.books, db.contents, async () => {
    await db.books.delete(id);
    await db.contents.delete(id);
  });
}

/** Most recently opened first, then newest added. */
export function sortForLibrary(books: Book[]): Book[] {
  return [...books].sort((a, b) => (b.lastOpenedAt ?? b.addedAt) - (a.lastOpenedAt ?? a.addedAt));
}
