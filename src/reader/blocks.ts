import type { ParsedSection } from '../core/types';
import { richText } from '../parsers/rich';

/** One thing on the reading page: a chapter heading or a paragraph. Its index is what the reading spot remembers. */
export interface Block {
  kind: 'h' | 'p';
  text: string;
  section: number;
  /** Safe formatted HTML (lists, emphasis, pictures as <img data-img>), from the import. */
  html?: string;
}

export interface Chapter {
  title: string;
  block: number; // index of its heading block
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/** Flatten sections into headings and paragraphs (formatted blocks when the import kept formatting). */
export function toBlocks(sections: ParsedSection[]): { blocks: Block[]; chapters: Chapter[] } {
  const blocks: Block[] = [];
  const chapters: Chapter[] = [];
  sections.forEach((s, i) => {
    const title = s.title.trim();
    const body: Omit<Block, 'section'>[] = s.rich?.length
      ? s.rich.map((html) => ({ kind: 'p', text: richText(html), html }))
      : s.text
          .split(/\n[ \t]*\n/)
          .map((p) => p.trim())
          .filter(Boolean)
          .map((text) => ({ kind: 'p', text }));
    // Many books repeat the chapter title as their first paragraph; show it once.
    if (title && body[0] && norm(body[0].text) === norm(title)) body.shift();
    if (title) {
      chapters.push({ title, block: blocks.length });
      blocks.push({ kind: 'h', text: title, section: i });
    }
    for (const b of body) blocks.push({ ...b, section: i });
  });
  return { blocks, chapters };
}

/**
 * Point the book's <img data-img="N"> at the picture's object URL. The markup is our own (made by the
 * import's sanitizer), so a simple replace is enough; unknown pictures are dropped.
 */
export function withPictures(html: string, urls: string[]): string {
  return html.replace(/<img data-img="(\d+)"/g, (_m, n: string) => {
    const url = urls[Number(n)];
    return url ? `<img src="${url}" loading="lazy" decoding="async"` : '<img hidden';
  });
}

/** Index of the chapter that contains `block` (-1 before the first chapter). */
export function chapterAt(chapters: Chapter[], block: number): number {
  let lo = 0;
  let hi = chapters.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (chapters[mid].block <= block) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}
