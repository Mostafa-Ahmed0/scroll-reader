/**
 * Rich text (formatting and pictures) for the reader.
 *
 * Book files are untrusted. We never pass their markup through: the walkers in html.ts build NEW markup
 * from a short allow-list of tags (emphasis, lists, tables, ...), with text escaped, no attributes except
 * a few numeric ones, no links, styles or scripts. Pictures become `<img data-img="N">`, where N indexes
 * the book's picture list; the reader swaps that for a blob: URL when it shows the book.
 */

export interface BookImage {
  blob: Blob;
  width?: number;
  height?: number;
}

/** Formatting we take over from a book's CSS classes or style attributes (all inherited in CSS too). */
export type StyleFlag = 'i' | 'b' | 'c' | 'r' | 'sc';
export type ClassStyles = Map<string, Set<StyleFlag>>;

/** Inline tags kept as they are. */
export const INLINE_TAGS = new Set(['em', 'i', 'strong', 'b', 'u', 's', 'strike', 'del', 'ins', 'sub', 'sup', 'small', 'mark', 'code', 'kbd', 'var', 'cite', 'q', 'abbr', 'dfn']);
/** Tags that make one indivisible block in rich mode (their structure matters). */
export const ATOMIC_TAGS = new Set(['ul', 'ol', 'dl', 'table', 'blockquote', 'pre']);
/** Structural tags allowed inside atomic blocks. */
const STRUCT_TAGS = new Set([
  'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'blockquote', 'pre', 'p', 'br', 'hr',
  'figure', 'figcaption', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
]);
/** Map old/odd tags to the ones we output. */
const RENAME: Record<string, string> = { i: 'em', b: 'strong', strike: 's', del: 's' };

export const escapeHtml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Plain text of one of our own rich fragments (for comparisons; not for display). */
export function richText(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---------------------------------------------------------------------------
// Styles from CSS
// ---------------------------------------------------------------------------

/** Flags for one CSS declaration block ("font-style: italic; text-align: center"). */
export function flagsOfDeclarations(css: string): Set<StyleFlag> {
  const f = new Set<StyleFlag>();
  const d = css.toLowerCase();
  if (/font-style\s*:\s*(italic|oblique)/.test(d)) f.add('i');
  if (/font-weight\s*:\s*(bold|bolder|[6-9]00)/.test(d)) f.add('b');
  if (/text-align\s*:\s*center/.test(d)) f.add('c');
  if (/text-align\s*:\s*(right|end)/.test(d)) f.add('r');
  if (/font-variant(?:-caps)?\s*:\s*small-caps/.test(d)) f.add('sc');
  return f;
}

/** Collect single-class rules (".x", "p.x", "span.x") from a style sheet. Good enough for most ebooks. */
export function parseClassStyles(css: string, into: ClassStyles = new Map()): ClassStyles {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media[^{]*\{([\s\S]*?\})\s*\}/g, '$1');
  for (const m of src.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
    const flags = flagsOfDeclarations(m[2]);
    const normal = /font-style\s*:\s*normal/i.test(m[2]) || /font-weight\s*:\s*(normal|[1-4]00)/i.test(m[2]);
    if (!flags.size && !normal) continue;
    for (const sel of m[1].split(',')) {
      const cm = /^\s*[a-z0-9]*\.([\w-]+)\s*$/i.exec(sel);
      if (!cm) continue;
      const cur = into.get(cm[1]) ?? new Set<StyleFlag>();
      flags.forEach((x) => cur.add(x));
      into.set(cm[1], cur);
    }
  }
  return into;
}

/** Formatting of one element: its classes plus its style attribute. */
export function flagsOf(el: Element, classes?: ClassStyles): Set<StyleFlag> {
  const out = new Set<StyleFlag>();
  const cls = el.getAttribute('class');
  if (cls && classes) for (const c of cls.split(/\s+/)) classes.get(c)?.forEach((f) => out.add(f));
  const style = el.getAttribute('style');
  if (style) flagsOfDeclarations(style).forEach((f) => out.add(f));
  return out;
}

// ---------------------------------------------------------------------------
// Pictures
// ---------------------------------------------------------------------------

/** Width and height from the first bytes of a PNG, JPEG, GIF or WebP; null if unknown. */
export function imageSize(b: Uint8Array): { width: number; height: number } | null {
  const u16be = (i: number) => (b[i] << 8) | b[i + 1];
  const u16le = (i: number) => b[i] | (b[i + 1] << 8);
  const u32be = (i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  const ok = (w: number, h: number) => (w > 0 && h > 0 && w < 100000 && h < 100000 ? { width: w, height: h } : null);
  if (b.length >= 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return ok(u32be(16), u32be(20));
  if (b.length >= 10 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return ok(u16le(6), u16le(8));
  if (b.length >= 30 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45) {
    const kind = String.fromCharCode(b[12], b[13], b[14], b[15]);
    if (kind === 'VP8 ') return ok(u16le(26) & 0x3fff, u16le(28) & 0x3fff);
    if (kind === 'VP8L') {
      const v = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
      return ok((v & 0x3fff) + 1, ((v >>> 14) & 0x3fff) + 1);
    }
    if (kind === 'VP8X') return ok(1 + (b[24] | (b[25] << 8) | (b[26] << 16)), 1 + (b[27] | (b[28] << 8) | (b[29] << 16)));
    return null;
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) {
        i++;
        continue;
      }
      const marker = b[i + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        i += 2;
        continue;
      }
      // SOF0..SOF15 except DHT (C4), JPG (C8) and DAC (CC) carry the size.
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return ok(u16be(i + 7), u16be(i + 5));
      i += 2 + u16be(i + 2);
    }
  }
  return null;
}

const IMAGE_MIME = /^image\/(jpeg|png|gif|webp|svg\+xml|avif|bmp)$/;

/** Pictures of one book. Format readers add them; the walkers ask for the `<img>` markup. */
export class ImageStore {
  readonly images: BookImage[] = [];
  private byKey = new Map<string, number>();
  /** Total bytes, to stop picture-heavy files from filling the device. */
  private bytes = 0;
  static readonly MAX_BYTES = 300 * 1024 * 1024;

  /** Register picture bytes under a key (e.g. its path in the archive). Returns its index, or null if refused. */
  add(key: string, data: Uint8Array, mime?: string): number | null {
    const known = this.byKey.get(key);
    if (known !== undefined) return known;
    const type = mime && IMAGE_MIME.test(mime) ? mime : sniffMime(data);
    if (!type || this.bytes + data.length > ImageStore.MAX_BYTES) return null;
    this.bytes += data.length;
    const size = type === 'image/svg+xml' ? null : imageSize(data);
    this.images.push({ blob: new Blob([data as BlobPart], { type }), ...(size ?? {}) });
    this.byKey.set(key, this.images.length - 1);
    return this.images.length - 1;
  }

  has(key: string): boolean {
    return this.byKey.has(key);
  }

  /** `<img>` markup for a registered key, or '' when there is no such picture. */
  tag(key: string, alt = ''): string {
    const i = this.byKey.get(key);
    if (i === undefined) return '';
    const im = this.images[i];
    const size = im.width && im.height ? ` width="${im.width}" height="${im.height}"` : '';
    return `<img data-img="${i}"${size} alt="${escapeHtml(alt)}">`;
  }
}

function sniffMime(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57) return 'image/webp';
  if (b[0] === 0x42 && b[1] === 0x4d) return 'image/bmp';
  const head = new TextDecoder().decode(b.subarray(0, 256));
  if (/<svg[\s>]/i.test(head) || /<\?xml[\s\S]*<svg/i.test(head)) return 'image/svg+xml';
  return null;
}

/** Decode a data: URL (as mammoth produces for Word pictures). */
export function dataUrlBytes(url: string): { data: Uint8Array; mime: string } | null {
  const m = /^data:([\w/+.-]+)?(;base64)?,([\s\S]*)$/i.exec(url);
  if (!m || !m[2]) return null;
  try {
    const bin = atob(m[3].replace(/\s+/g, ''));
    const data = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
    return { data, mime: (m[1] ?? '').toLowerCase() };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Serialising atomic blocks
// ---------------------------------------------------------------------------

export interface RichContext {
  images?: ImageStore;
  /** Picture key for an <img src> / <image href> (path resolution is format specific). */
  imageKey?: (src: string, el: Element) => string | null;
  classes?: ClassStyles;
  /** Elements to leave out entirely (tags like script, notes refs, hidden). */
  skip: (el: Element, name: string) => boolean;
}

export function imageMarkup(el: Element, ctx: RichContext): string {
  if (!ctx.images || !ctx.imageKey) return '';
  const src = el.getAttribute('src') ?? el.getAttribute('xlink:href') ?? el.getAttribute('href') ?? el.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ?? '';
  const key = ctx.imageKey(src, el); // src may be empty: old MOBI pictures only have recindex
  return key ? ctx.images.tag(key, el.getAttribute('alt') ?? '') : '';
}

const lname = (el: Element) => (el.localName || el.nodeName).replace(/^.*:/, '').toLowerCase();

/** Pictures inside an <svg> (cover pages often wrap the picture in one). */
export function svgImages(el: Element, ctx: RichContext): string {
  let out = '';
  const all = el.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) if (lname(all[i]) === 'image') out += imageMarkup(all[i], ctx);
  return out;
}

/** Open/close tags for formatting flags on an inline element. */
export function flagTags(flags: Set<StyleFlag>): [string, string] {
  let open = '';
  let close = '';
  if (flags.has('i')) {
    open += '<em>';
    close = '</em>' + close;
  }
  if (flags.has('b')) {
    open += '<strong>';
    close = '</strong>' + close;
  }
  if (flags.has('sc')) {
    open += '<span class="sc">';
    close = '</span>' + close;
  }
  return [open, close];
}

/** Class attribute for block-level flags. */
export function blockClass(flags: Iterable<StyleFlag>): string {
  const names = [...flags].sort();
  return names.length ? ` class="${names.join(' ')}"` : '';
}

/** Safe copy of an element and its content, keeping only allowed tags. Used for lists, tables, quotes, code. */
export function serializeRich(node: Node, ctx: RichContext, inPre = false): string {
  if (node.nodeType === 3 || node.nodeType === 4) {
    const v = node.nodeValue ?? '';
    return escapeHtml(inPre ? v : v.replace(/\s+/g, ' '));
  }
  if (node.nodeType !== 1) return '';
  const el = node as Element;
  const name = lname(el);
  if (name === 'img' || name === 'image') return imageMarkup(el, ctx);
  if (name === 'svg') return svgImages(el, ctx);
  if (ctx.skip(el, name)) return '';
  const pre = inPre || name === 'pre';
  let inner = '';
  for (let c = el.firstChild; c; c = c.nextSibling) inner += serializeRich(c, ctx, pre);
  if (name === 'br') return '<br>';
  if (name === 'hr') return '<hr>';
  const flags = flagsOf(el, ctx.classes);
  if (INLINE_TAGS.has(name)) {
    const t = RENAME[name] ?? name;
    return `<${t}>${inner}</${t}>`;
  }
  if (STRUCT_TAGS.has(name)) {
    let attrs = '';
    if (name === 'td' || name === 'th') {
      for (const a of ['colspan', 'rowspan']) {
        const v = el.getAttribute(a);
        if (v && /^\d{1,3}$/.test(v)) attrs += ` ${a}="${v}"`;
      }
    }
    if (name === 'ol') {
      const start = el.getAttribute('start');
      if (start && /^-?\d{1,6}$/.test(start)) attrs += ` start="${start}"`;
    }
    const [o, c] = /^(li|td|th|dt|dd|caption|p|figcaption)$/.test(name) ? flagTags(flags) : ['', ''];
    const align = flags.has('c') ? ' class="c"' : flags.has('r') ? ' class="r"' : '';
    return `<${name}${attrs}${align}>${o}${inner}${c}</${name}>`;
  }
  // Anything else (span, a, div, font, section, ...) only passes its content on, with its formatting.
  const [o, c] = flagTags(flags);
  return o + inner + c;
}
