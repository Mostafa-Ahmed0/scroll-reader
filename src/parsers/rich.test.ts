import { describe, expect, it } from 'vitest';
import { buildDocx, buildEpub, buildMobi, fileOf } from './__fixtures__/builders';
import { bodyOf, domToBlocks, parseMarkup } from './html';
import { parseFile } from './index';
import { dataUrlBytes, imageSize, parseClassStyles, richText } from './rich';
import { toBlocks, withPictures } from '../reader/blocks';

/** A PNG header that says 2 x 3 pixels (enough for the size sniffer; it never gets decoded here). */
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 2, 0, 0, 0, 3, 8, 6, 0, 0, 0]);

const richOf = (html: string) => domToBlocks(bodyOf(parseMarkup(`<html><body>${html}</body></html>`, false)), { rich: {} });

describe('rich text: safe formatting', () => {
  it('keeps emphasis, lists, tables and quotes', () => {
    const blocks = richOf(
      '<p>Plain <i>italic</i> and <b>bold</b> and <span style="font-style:italic">styled</span>.</p>' +
        '<ul><li>one</li><li>two</li></ul><table><tr><td colspan="2">cell</td></tr></table><blockquote><p>quoted</p></blockquote>',
    );
    expect(blocks.map((b) => b.html)).toEqual([
      '<p>Plain <em>italic</em> and <strong>bold</strong> and <em>styled</em>.</p>',
      '<ul><li>one</li><li>two</li></ul>',
      '<table><tbody><tr><td colspan="2">cell</td></tr></tbody></table>',
      '<blockquote><p>quoted</p></blockquote>',
    ]);
    // the plain text is what it always was
    expect(blocks.map((b) => b.text)).toEqual(['Plain italic and bold and styled.', 'one\n\ntwo', 'cell', 'quoted']);
  });

  it('never lets scripts, handlers, links or styles through', () => {
    const blocks = richOf(
      '<p onclick="alert(1)" style="color:red">Hi <a href="javascript:alert(1)">there</a><script>alert(1)</script>' +
        '<img src="x" onerror="alert(1)"><iframe src="https://example.com"></iframe></p>' +
        '<ul><li onmouseover="x()"><a href="https://example.com" style="x">link</a> &lt;b&gt;</li></ul><svg><script>bad()</script></svg>',
    );
    const all = blocks.map((b) => b.html).join('');
    expect(all).toBe('<p>Hi there</p><ul><li>link &lt;b&gt;</li></ul>');
    expect(all).not.toMatch(/script|on\w+=|href|style=|iframe|javascript/i);
  });

  it('keeps the inline formatting open across a line break', () => {
    expect(richOf('<p><i>one<br/>two</i></p>').map((b) => b.html)).toEqual(['<p><em>one</em></p>', '<p><em>two</em></p>']);
  });

  it('reads italic/bold/centred classes from CSS', () => {
    const cls = parseClassStyles('.it { font-style: italic } p.ctr, .x { text-align:center } div .nested { font-weight: bold }');
    expect([...(cls.get('it') ?? [])]).toEqual(['i']);
    expect([...(cls.get('ctr') ?? [])]).toEqual(['c']);
    expect(cls.has('nested')).toBe(false);
  });

  it('measures pictures and decodes data URLs', () => {
    expect(imageSize(PNG)).toEqual({ width: 2, height: 3 });
    expect(imageSize(Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 10, 0, 20, 0]))).toEqual({ width: 10, height: 20 });
    // JPEG: SOI, APP0 (len 4), SOF0 with height 0x0100, width 0x0200
    const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 1, 0, 2, 0, 3, 0, 0, 0, 0]);
    expect(imageSize(jpeg)).toEqual({ width: 512, height: 256 });
    expect(imageSize(Uint8Array.from([1, 2, 3]))).toBeNull();
    expect(dataUrlBytes('data:image/png;base64,iVBORw==')?.data).toEqual(PNG.slice(0, 4));
  });
});

describe('rich text: books', () => {
  it('EPUB keeps formatting from tags and CSS, and its pictures', async () => {
    const epub = await buildEpub({
      title: 'Rich',
      chapters: [
        {
          id: 'c1',
          title: 'One',
          body: '<h1>One</h1><p class="it">All italic.</p><p>Some <em>stress</em>.</p><div><img src="../images/pic.png" alt="A map"/></div><ol><li>first</li></ol>',
        },
        { id: 'c2', title: 'Two', body: '<h1>Two</h1><p>More.</p>' },
      ],
      extraFiles: {
        'styles/book.css': { data: '.it { font-style: italic }', mediaType: 'text/css' },
        'images/pic.png': { data: PNG, mediaType: 'image/png' },
      },
    });
    const book = await parseFile(fileOf(epub, 'rich.epub'));
    expect(book.sections[0].text).toBe('All italic.\n\nSome stress.\n\nfirst');
    expect(book.sections[0].rich).toEqual([
      '<p class="i">All italic.</p>',
      '<p>Some <em>stress</em>.</p>',
      '<div class="fig"><img data-img="0" width="2" height="3" alt="A map"></div>',
      '<ol><li>first</li></ol>',
    ]);
    expect(book.images).toHaveLength(1);
    expect(book.images![0]).toMatchObject({ width: 2, height: 3 });
    expect(book.images![0].blob.type).toBe('image/png');
  });

  it('a page of pictures only joins the chapter before it', async () => {
    const epub = await buildEpub({
      title: 'Pics',
      nav: 'none',
      chapters: [
        { id: 'cover', body: '<img src="../images/pic.png"/>' },
        { id: 'c1', body: '<h1>Start</h1><p>Text.</p>' },
        { id: 'plate', body: '<img src="../images/pic.png"/>' },
      ],
      extraFiles: { 'images/pic.png': { data: PNG, mediaType: 'image/png' } },
    });
    const book = await parseFile(fileOf(epub, 'p.epub'));
    expect(book.sections.map((s) => s.title)).toEqual(['Start']);
    expect(book.sections[0].rich?.at(-1)).toContain('data-img="0"');
  });

  it('MOBI pictures come from their records (recindex and kindle:embed)', async () => {
    const mobi6 = await parseFile(fileOf(buildMobi({ html: '<p>Hello there.</p><p><img recindex="00001"/></p>', cover: PNG }), 'a.mobi'));
    expect(mobi6.sections[0].rich?.join('')).toContain('<img data-img="0" width="2" height="3"');
    expect(mobi6.images).toHaveLength(1);
    const kf8 = await parseFile(fileOf(buildMobi({ version: 8, html: '<html><body><p>Hi <i>you</i>.</p><img src="kindle:embed:0001?mime=image/png"/></body></html>', cover: PNG }), 'b.azw3'));
    expect(kf8.sections[0].rich).toEqual(['<p>Hi <em>you</em>.</p>', '<div class="fig"><img data-img="0" width="2" height="3" alt=""></div>']);
  });

  it('Word documents keep their formatting', async () => {
    const docx = await buildDocx([{ style: 'Heading1', text: 'Intro' }, { text: 'Body text.' }]);
    const book = await parseFile(fileOf(docx, 'd.docx'));
    expect(book.sections[0].rich).toEqual(['<p>Body text.</p>']);
  });
});

describe('reader blocks', () => {
  it('uses rich blocks, drops a repeated title and wires pictures', () => {
    const { blocks } = toBlocks([{ title: 'One', text: 'One\n\nx', rich: ['<h1>One</h1>', '<p>x <img data-img="0" alt=""></p>'] }]);
    expect(blocks.map((b) => b.kind + ':' + (b.html ?? b.text))).toEqual(['h:One', 'p:<p>x <img data-img="0" alt=""></p>']);
    expect(withPictures(blocks[1].html!, ['blob:a'])).toBe('<p>x <img src="blob:a" loading="lazy" decoding="async" alt=""></p>');
    expect(withPictures('<img data-img="5">', [])).toBe('<img hidden>');
    expect(richText('<p>a &amp; <em>b</em></p>')).toBe('a & b');
  });
});
