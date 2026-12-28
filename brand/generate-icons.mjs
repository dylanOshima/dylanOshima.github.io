// Run from the repository root after npm ci.
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const mark = readFileSync('brand/assets/logo-mark.svg');
const save = (name, data) => writeFileSync('public/favicon/' + name, data);
const render = size => sharp(mark, { density: 384 }).resize(size).png().toBuffer();
for (const [size, name] of [
  [150, 'mstile-150x150'], [180, 'apple-touch-icon'],
  [192, 'android-chrome-192x192'], [256, 'android-chrome-256x256'],
]) save(name + '.png', await render(size));

// ICO directory followed by the same PNG payloads used for browser tabs.
const sizes = [16, 32, 48];
const header = Buffer.alloc(6 + sizes.length * 16);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
const parts = [header];
let offset = header.length;
for (const [index, size] of sizes.entries()) {
  const png = await render(size);
  if (size <= 32) save(`favicon-${size}x${size}.png`, png);
  const entry = 6 + index * 16;
  header.set([size, size, 0, 0, 1, 0, 32, 0], entry);
  header.writeUInt32LE(png.length, entry + 8);
  header.writeUInt32LE(offset, entry + 12);
  parts.push(png);
  offset += png.length;
}
const ico = Buffer.concat(parts);
save('favicon.ico', ico);
writeFileSync('public/favicon.ico', ico);
