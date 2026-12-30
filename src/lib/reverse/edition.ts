import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PublicPack } from '../../../skills/capture-writing-style/public.mjs';

async function selected() {
  if (import.meta.env.DEV && process.env.REVERSE_PREVIEW === 'synthetic')
    return (await import('./fixture')).fixture;
  const path = process.env.REVERSE_PACK ?? resolve('src/data/reverse-approved.json');
  if (!process.env.REVERSE_PACK && !existsSync(path)) return null;
  try {
    const pack = PublicPack.parse(JSON.parse(readFileSync(path, 'utf8')));
    if (!pack.synthetic || import.meta.env.DEV) return pack;
  } catch {
    // Never include the candidate or Zod issues in build output.
  }
  throw Error('Missing, invalid or unapproved Reverse-Turing Test edition');
}
export const edition = await selected();
