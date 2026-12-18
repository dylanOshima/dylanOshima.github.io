import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// One production build into a temp outDir, shared by every assertion.
let out: string;
const html = (route: string) => readFileSync(join(out, route, 'index.html'), 'utf8');
const exists = (route: string) => existsSync(join(out, route, 'index.html'));

beforeAll(() => {
  out = mkdtempSync(join(tmpdir(), 'dro-build-'));
  execFileSync('npx', ['astro', 'build', '--outDir', out], {
    cwd: process.cwd(),
    // Vitest leaks DEV/MODE/TEST into process.env, which would make Astro
    // treat this as a dev build (drafts included). Reset to production.
    env: { ...process.env, NODE_ENV: 'production', MODE: 'production', DEV: '', PROD: '1', TEST: '', VITEST: '' },
    stdio: 'pipe',
  });
}, 180_000);

afterAll(() => {
  if (out) rmSync(out, { recursive: true, force: true });
});

describe('astro build', () => {
  it('emits routes for index, blog, posts, pages, lab and experiments', () => {
    for (const route of [
      '',
      'blog',
      'blog/hello-world',
      'blog/harmonographs',
      'bio',
      'work',
      'lab',
      'lab/harmonograph-playground',
      'lab/canvas-sketch',
    ]) {
      expect(exists(route), `/${route}`).toBe(true);
    }
    expect(existsSync(join(out, 'rss.xml'))).toBe(true);
  });

  it('excludes the fixture draft from dist and rss.xml', () => {
    expect(exists('blog/draft-fixture')).toBe(false);
    const rss = readFileSync(join(out, 'rss.xml'), 'utf8');
    expect(rss).not.toContain('draft-fixture');
    expect(rss).not.toContain('Draft fixture');
    expect(html('blog')).not.toContain('draft-fixture');
    expect(html('')).not.toContain('draft-fixture');
  });

  it('loads the widget script only on pages that use widgets', () => {
    const loader = /WidgetLoader[^"']*\.js/;
    expect(html('lab/harmonograph-playground')).toMatch(loader);
    for (const route of ['', 'blog', 'blog/hello-world', 'blog/harmonographs', 'bio', 'work']) {
      expect(html(route), `/${route}`).not.toMatch(loader);
    }
  });

  it('resolves a wikilink between posts to the right href', () => {
    expect(html('blog/hello-world')).toContain('href="/blog/harmonographs/"');
  });
});
