import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const asset = (name: string) => readFileSync('public/favicon/' + name);

it('ships matching tab icons in the ICO and standalone PNG files', () => {
  const ico = asset('favicon.ico');
  expect(readFileSync('public/favicon.ico')).toEqual(ico);
  expect(ico.readUInt16LE(4)).toBe(3);
  for (const [index, size] of [16, 32, 48].entries()) {
    const entry = 6 + 16 * index;
    const offset = ico.readUInt32LE(entry + 12);
    const png = ico.subarray(offset, offset + ico.readUInt32LE(entry + 8));
    expect([ico[entry], ico[entry + 1]]).toEqual([size, size]);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size]);
    if (size <= 32) expect(png).toEqual(asset(`favicon-${size}x${size}.png`));
  }
});

it('advertises the actual dimensions of the installed icons', () => {
  const manifest = JSON.parse(asset('site.webmanifest').toString());
  expect(manifest.icons.length).toBeGreaterThan(0);
  for (const icon of manifest.icons) {
    const png = readFileSync('public' + new URL(icon.src, 'https://www.dro.place').pathname);
    expect(icon.sizes).toBe(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`);
  }
});
