import type { BookImage } from '../parsers/rich';

export type BookFormat = 'epub' | 'mobi' | 'txt' | 'md' | 'docx' | 'html' | 'rtf' | 'fb2' | 'odt' | 'paste';

/** What a parser returns. Plain text only; paragraphs inside a section are separated by a blank line ("\n\n"). */
export interface ParsedSection {
  title: string;
  text: string;
  /**
   * Formatted version of the section, one safe HTML block per entry (see src/parsers/rich.ts), when the
   * format has formatting. `text` is still filled in (word counts, titles); the reader shows `rich` if present.
   */
  rich?: string[];
}
export interface ParsedBook {
  title: string;
  author?: string;
  cover?: Blob;
  sections: ParsedSection[]; // at least one; chapters where the format has them
  images?: BookImage[]; // pictures referenced from `rich` as <img data-img="index">
}

/** Where the reader was: the block (heading or paragraph) at the top of the screen and how far into it. */
export interface ReadingSpot {
  block: number;
  offset: number; // 0..1 of that block's height
}

/** Library record (small; listed often). */
export interface Book {
  id: string;
  title: string;
  author: string; // '' if unknown
  format: BookFormat;
  fileName: string;
  fileSize: number;
  wordCount: number;
  addedAt: number;
  lastOpenedAt: number | null;
  cover?: Blob;
  spot: ReadingSpot | null;
  progress: number; // 0..1, how far through the book the reader has scrolled
}

/** Heavy record, loaded only when reading. */
export interface BookContent {
  bookId: string;
  sections: ParsedSection[];
  images?: BookImage[];
}
