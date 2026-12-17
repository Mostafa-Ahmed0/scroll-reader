#!/usr/bin/env node
/**
 * Generates the favicon and PWA icons from resources/icon.svg (run `npm run icons` after changing it).
 * Uses sharp (dev dependency).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const master = fs.readFileSync(path.join(root, 'resources/icon.svg'), 'utf8');
const BG = '#2f6f5e';
const MARK = master.match(/<g id="mark" [\s\S]*<\/g>\s*(?=<\/svg>)/)?.[0];
if (!MARK) throw new Error('resources/icon.svg: <g id="mark"> not found');

const mark = (scale) => MARK.replace(/scale\([\d.]+\)/, `scale(${scale})`);
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${body}</svg>`;

const any = svg(`<rect width="512" height="512" rx="112" fill="${BG}"/>${mark(0.69)}`);
const square = svg(`<rect width="512" height="512" fill="${BG}"/>${mark(0.69)}`);
// Maskable: full bleed, content inside the 80 % safe circle.
const maskable = svg(`<rect width="512" height="512" fill="${BG}"/>${mark(0.54)}`);

async function png(text, size, out) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await sharp(Buffer.from(text), { density: Math.max(72, (72 * size) / 512) * 2 }).resize(size, size).png({ compressionLevel: 9 }).toFile(out);
}

const pub = (p) => path.join(root, 'public', p);
fs.writeFileSync(pub('favicon.svg'), any + '\n');
await Promise.all([
  png(any, 32, pub('icons/favicon-32.png')),
  png(any, 192, pub('icons/icon-192.png')),
  png(any, 512, pub('icons/icon-512.png')),
  png(maskable, 192, pub('icons/maskable-192.png')),
  png(maskable, 512, pub('icons/maskable-512.png')),
  png(square, 180, pub('icons/apple-touch-icon.png')),
]);
console.log('icons written to public/');
