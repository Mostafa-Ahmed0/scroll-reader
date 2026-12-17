import { describe, expect, it } from 'vitest';
import { addBook, db, deleteBook, getContent, saveSpot, sortForLibrary } from './db';
import { DEFAULT_SETTINGS, sanitizeSettings } from './settings';

describe('library database', () => {
  it('adds, remembers the reading spot and deletes a book', async () => {
    const book = await addBook({ title: ' Story ', sections: [{ title: 'Ch 1', text: 'a b c\n\nd' }] }, { name: 's.epub', size: 10, format: 'epub' });
    expect(book.title).toBe('Story');
    expect(book.wordCount).toBe(4);
    expect((await getContent(book.id))?.sections[0].title).toBe('Ch 1');

    await saveSpot(book.id, { block: 3, offset: 0.5 }, 1.7);
    const saved = await db.books.get(book.id);
    expect(saved?.spot).toEqual({ block: 3, offset: 0.5 });
    expect(saved?.progress).toBe(1);
    expect(saved?.lastOpenedAt).toBeTypeOf('number');

    await deleteBook(book.id);
    expect(await db.books.get(book.id)).toBeUndefined();
    expect(await getContent(book.id)).toBeUndefined();
  });

  it('sorts recently opened books first', () => {
    const b = (id: string, addedAt: number, lastOpenedAt: number | null) => ({ id, addedAt, lastOpenedAt }) as never;
    expect(sortForLibrary([b('old', 1, null), b('opened', 2, 100), b('new', 50, null)]).map((x: { id: string }) => x.id)).toEqual(['opened', 'new', 'old']);
  });
});

describe('settings', () => {
  it('falls back to defaults and clamps bad values', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings({ theme: 'neon', fontSize: 99, lineHeight: 'x', width: 10 })).toMatchObject({
      theme: 'light',
      fontSize: 32,
      lineHeight: DEFAULT_SETTINGS.lineHeight,
      width: 35,
    });
  });
});
