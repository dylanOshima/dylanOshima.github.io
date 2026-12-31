import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PublicPack } from '../../../skills/capture-writing-style/public.mjs';

const fiction = resolve('src/data/reverse-approved.json');
const mixed = resolve('src/data/mixed-approved.json');

function read(path: string) {
  try {
    const pack = PublicPack.parse(JSON.parse(readFileSync(path, 'utf8')));
    if (!pack.synthetic || import.meta.env.DEV) return pack;
  } catch {
    // Never include the candidate or Zod issues in build output.
  }
  throw Error('Missing, invalid or unapproved Writer Detector edition');
}

async function selected() {
  if (import.meta.env.DEV && process.env.REVERSE_PREVIEW === 'synthetic')
    return (await import('./fixture')).fixture;
  if (process.env.REVERSE_PACK) return read(process.env.REVERSE_PACK);
  if (existsSync(mixed)) return read(mixed);
  return existsSync(fiction) ? read(fiction) : null;
}
export const edition = await selected();
export const legacy = edition && !edition.synthetic && existsSync(fiction) ? read(fiction) : null;
