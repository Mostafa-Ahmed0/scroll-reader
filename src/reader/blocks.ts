import type { ParsedSection } from '../core/types';

/** One thing on the reading page: a chapter heading or a paragraph. Its index is what the reading spot remembers. */
export interface Block {
  kind: 'h' | 'p';
  text: string;
  section: number;
}

export interface Chapter {
  title: string;
  block: number; // index of its heading block
}

/** Flatten sections into headings and paragraphs (paragraphs are separated by blank lines). */
export function toBlocks(sections: ParsedSection[]): { blocks: Block[]; chapters: Chapter[] } {
  const blocks: Block[] = [];
  const chapters: Chapter[] = [];
  sections.forEach((s, i) => {
    const title = s.title.trim();
    const paras = s.text
      .split(/\n[ \t]*\n/)
      .map((p) => p.trim())
      .filter(Boolean);
    // Many books repeat the chapter title as their first paragraph; show it once.
    if (title && paras[0] && paras[0].replace(/\s+/g, ' ') === title) paras.shift();
    if (title) {
      chapters.push({ title, block: blocks.length });
      blocks.push({ kind: 'h', text: title, section: i });
    }
    for (const p of paras) blocks.push({ kind: 'p', text: p, section: i });
  });
  return { blocks, chapters };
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
