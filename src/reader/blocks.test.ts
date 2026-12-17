import { describe, expect, it } from 'vitest';
import { chapterAt, toBlocks } from './blocks';

describe('toBlocks', () => {
  it('turns sections into headings and paragraphs', () => {
    const { blocks, chapters } = toBlocks([
      { title: 'One', text: 'One\n\nFirst para.\n\n\nSecond\nline two.' },
      { title: 'Two', text: 'Third.' },
    ]);
    expect(blocks.map((b) => `${b.kind}:${b.text}`)).toEqual(['h:One', 'p:First para.', 'p:Second\nline two.', 'h:Two', 'p:Third.']);
    expect(chapters).toEqual([
      { title: 'One', block: 0 },
      { title: 'Two', block: 3 },
    ]);
  });
  it('finds the chapter for a block', () => {
    const chapters = [
      { title: 'a', block: 2 },
      { title: 'b', block: 10 },
    ];
    expect(chapterAt(chapters, 0)).toBe(-1);
    expect(chapterAt(chapters, 2)).toBe(0);
    expect(chapterAt(chapters, 9)).toBe(0);
    expect(chapterAt(chapters, 50)).toBe(1);
  });
});
