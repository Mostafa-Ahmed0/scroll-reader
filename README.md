# Scroll

A simple, private reader for ebooks and documents that don't have fixed pages (EPUB, MOBI and similar).
Add your books, open one and just scroll. Scroll remembers where you stopped in every book.

It is a stripped-down sibling of [Tempo](https://github.com/Mostafa-Ahmed0/tempo-reader): it uses the same
file readers, but has no speed reading. You read the text yourself.

## Features

- **Library:** add EPUB, MOBI/AZW3, Word (DOCX, DOC), ODT, RTF, FB2, HTML, Markdown and plain-text files
  (pick several at once, or drag and drop them on the window). Covers, reading progress, most recently read first.
- **Formatting and pictures:** EPUB, MOBI/AZW3, Word and HTML books keep their italics, bold, small caps,
  centred lines, lists, tables, quotes and code; EPUB, MOBI/AZW3 and Word also keep their pictures.
  (FB2, ODT, RTF and plain text are shown as plain text.)
- **Works offline and installs like an app:** after the first visit Scroll works without internet. In Chrome or
  Edge use "Install app"; on Android "Add to Home screen"; on iPhone Safari Share → "Add to Home Screen".
  When a new version is out, a small notice offers to reload (never while a book is open).
- **Reader:** the whole book as one scrolling page. Chapter list, chapter name and percentage at the bottom,
  bars that slide away while you read down and come back when you scroll up or tap the text.
- **Your spot is remembered** per book, by paragraph, so it stays right even after you change the text size.
- **Text settings:** light, sepia, dark and black themes; serif (Literata) or sans (Inter) fonts, built in;
  text size, line spacing, line width, justified text.
- PDFs are not supported on purpose: they have fixed pages, so use a PDF viewer for those.
  DRM-protected books cannot be opened.

**Privacy:** books, positions and settings are stored only in your browser (IndexedDB and localStorage).
There is no account and no server; nothing is uploaded. Each browser/device has its own library. After the first
book is added, Scroll asks the browser to keep its storage (so it is not cleared when space runs low).

**Safety:** book files are untrusted. Their markup is never shown as-is: the importer builds new HTML from a short
list of allowed tags, with no scripts, links, styles or event handlers (`src/parsers/rich.ts`). The built site also
sends a strict Content-Security-Policy, so even a mistake there could not run code or contact other sites.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install      # once
npm run dev      # http://localhost:5173
```

| Command             | What it does                                  |
| ------------------- | --------------------------------------------- |
| `npm run build`     | Type-checks and builds the site into `dist/`  |
| `npm run preview`   | Serves `dist/` locally                        |
| `npm test`          | Runs the tests                                |
| `npm run typecheck` | Checks the TypeScript code                    |
| `npm run icons`     | Rebuilds the icons from `resources/icon.svg`  |

## Hosting (GitHub Pages)

`.github/workflows/web.yml` type-checks, tests and builds on every push. Every push to `main` also
publishes `dist/` to GitHub Pages. One-time setup: repository **Settings → Pages → Source: GitHub Actions**.

## Code map

- `src/parsers/` – file readers (from Tempo, PDF removed). Each turns a file into chapters of plain text,
  plus safe formatted HTML and pictures where the format has them (`rich.ts`, `html.ts`).
- `src/core/` – the library database (Dexie) and the text settings.
- `src/library/` – the library screen and importing.
- `src/reader/` – the scrolling reader, chapter list and text settings panel.
