// Builds the wikilink index (note file name / slug -> URL) from the content
// folders on disk. Runs at config time, before Astro's collections exist, so it
// mirrors the collection loader's id rules (frontmatter slug, folder/index.md).
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { parse as parseYaml } from 'yaml';

export interface LinkIndexOptions {
  /** Root of the content vault (contains posts/, experiments/, pages/). */
  contentDir: string;
  /** Folder of custom lab pages (src/pages/lab). Optional. */
  labDir?: string;
  /** Include entries marked `draft: true` (dev only). */
  includeDrafts: boolean;
}

const COLLECTIONS: Array<[dir: string, url: (slug: string) => string]> = [
  ['posts', (s) => `/blog/${s}/`],
  ['experiments', (s) => `/lab/${s}/`],
  ['pages', (s) => `/${s}/`],
];

function listMarkdown(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    if (name.startsWith('_') || name.startsWith('.')) return [];
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return listMarkdown(full);
    return /\.mdx?$/.test(name) ? [full] : [];
  });
}

function frontmatter(file: string): Record<string, unknown> {
  const m = readFileSync(file, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return {};
  try {
    return (parseYaml(m[1]) as Record<string, unknown>) ?? {};
  } catch {
    return {};
  }
}

export function buildLinkIndex(options: LinkIndexOptions): Map<string, string> {
  const index = new Map<string, string>();
  const add = (key: string, url: string) => {
    const k = key.trim().toLowerCase();
    if (k && !index.has(k)) index.set(k, url);
  };

  for (const [dir, toUrl] of COLLECTIONS) {
    const base = join(options.contentDir, dir);
    for (const file of listMarkdown(base)) {
      const data = frontmatter(file);
      if (data.draft === true && !options.includeDrafts) continue;
      const id = relative(base, file).replace(/\.mdx?$/, '').replace(/\/index$/, '');
      const slug = typeof data.slug === 'string' && data.slug ? data.slug : id;
      const url = toUrl(slug);
      const fileName = basename(file).replace(/\.mdx?$/, '');
      add(slug, url);
      add(fileName === 'index' ? basename(id) : fileName, url);
    }
  }

  if (options.labDir && existsSync(options.labDir)) {
    for (const name of readdirSync(options.labDir)) {
      if (!name.endsWith('.astro') || name.startsWith('_') || name.startsWith('[') || name === 'index.astro') continue;
      const slug = name.replace(/\.astro$/, '');
      add(slug, `/lab/${slug}/`);
    }
  }
  return index;
}
