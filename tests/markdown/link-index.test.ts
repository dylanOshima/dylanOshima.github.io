import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildLinkIndex } from '../../src/lib/markdown/link-index';

function fixture(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'link-index-'));
  for (const [path, body] of Object.entries(files)) {
    const full = join(root, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, body);
  }
  return root;
}

const fm = (extra = '') => `---\ntitle: T\ndate: 2026-01-01\n${extra}---\n\nBody\n`;

describe('buildLinkIndex', () => {
  const root = fixture({
    'content/posts/hello-world.md': fm(),
    'content/posts/renamed.md': fm('slug: custom-slug\n'),
    'content/posts/folder-post/index.md': fm(),
    'content/posts/secret.md': fm('draft: true\n'),
    'content/posts/_template.md': fm(),
    'content/experiments/playground.md': fm(),
    'content/pages/bio.md': fm(),
    'src/pages/lab/canvas-sketch.astro': '---\n---\n',
  });
  const contentDir = join(root, 'content');
  const labDir = join(root, 'src/pages/lab');

  it('maps file names and slugs to collection URLs', () => {
    const index = buildLinkIndex({ contentDir, labDir, includeDrafts: false });
    expect(index.get('hello-world')).toBe('/blog/hello-world/');
    expect(index.get('renamed')).toBe('/blog/custom-slug/');
    expect(index.get('custom-slug')).toBe('/blog/custom-slug/');
    expect(index.get('folder-post')).toBe('/blog/folder-post/');
    expect(index.get('playground')).toBe('/lab/playground/');
    expect(index.get('bio')).toBe('/bio/');
    expect(index.get('canvas-sketch')).toBe('/lab/canvas-sketch/');
  });

  it('skips _-prefixed files and excludes drafts unless asked', () => {
    expect(buildLinkIndex({ contentDir, labDir, includeDrafts: false }).has('_template')).toBe(false);
    expect(buildLinkIndex({ contentDir, labDir, includeDrafts: false }).has('secret')).toBe(false);
    expect(buildLinkIndex({ contentDir, labDir, includeDrafts: true }).get('secret')).toBe('/blog/secret/');
  });
});
