# Scroll

A simple, private reader for ebooks and documents that don't have fixed pages (EPUB, MOBI and similar).
Add your books, open one and just scroll. Scroll remembers where you stopped in every book.

It is a stripped-down sibling of [Tempo](https://github.com/Mostafa-Ahmed0/tempo-reader): it uses the same
file readers, but has no speed reading. You read the text yourself.

## Features

- **Library:** add EPUB, MOBI/AZW3, Word (DOCX, DOC), ODT, RTF, FB2, HTML, Markdown and plain-text files
  (pick several at once, or drag and drop them on the window). Covers, reading progress, most recently read first.
- **Reader:** the whole book as one scrolling page. Chapter list, chapter name and percentage at the bottom,
  bars that slide away while you read down and come back when you scroll up or tap the text.
- **Your spot is remembered** per book, by paragraph, so it stays right even after you change the text size.
- **Text settings:** light, sepia, dark and black themes; serif (Literata) or sans (Inter) fonts, built in;
  text size, line spacing, line width, justified text.
- PDFs are not supported on purpose: they have fixed pages, so use a PDF viewer for those.
  DRM-protected books cannot be opened.

**Privacy:** books, positions and settings are stored only in your browser (IndexedDB and localStorage).
There is no account and no server; nothing is uploaded. Each browser/device has its own library.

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

## Hosting (GitHub Pages)

`.github/workflows/web.yml` type-checks, tests and builds on every push. Every push to `main` also
publishes `dist/` to GitHub Pages. One-time setup: repository **Settings → Pages → Source: GitHub Actions**.

## Code map

- `src/parsers/` – file readers (copied from Tempo, PDF removed). Each turns a file into plain-text chapters.
- `src/core/` – the library database (Dexie) and the text settings.
- `src/library/` – the library screen and importing.
- `src/reader/` – the scrolling reader, chapter list and text settings panel.
