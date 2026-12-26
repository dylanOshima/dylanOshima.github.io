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

  it('links to the meeting page and keeps its script local', () => {
    const loader = /book\.astro[^"']*\.js/;
    expect(html('book')).toMatch(loader);
    // Standalone canvas experiment has no Base footer.
    expect(html('lab/canvas-sketch')).not.toMatch(loader);
    expect(html('book')).not.toContain('href="/book/"');
    for (const route of ['', 'blog', 'blog/hello-world', 'blog/harmonographs', 'bio', 'work', 'lab', 'lab/harmonograph-playground']) {
      expect(html(route), `/${route}`).not.toMatch(loader);
      expect(html(route), `/${route}`).toContain('href="/book/"');
    }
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

describe('home page fidelity (regressions from the 2021 site)', () => {
  it('keeps the original intro blurb with its dynamic greeting, age and location', () => {
    const home = html('');
    expect(home).toContain('id="welcome-msg"');
    expect(home).toContain('id="curr-age"');
    expect(home).toContain('id="curr-loc"');
    expect(home).toContain('Come get to know me!');
  });

  it('orders the nav Bio, Blog, Work with whitespace between items so text-align: justify spreads them', () => {
    const nav = html('').match(/<ul[^>]*site-nav[^>]*>([\s\S]*?)<\/ul>/)?.[1] ?? '';
    const labels = [...nav.matchAll(/<a[^>]*>([^<]+)<\/a>/g)].map((m) => m[1].trim());
    expect(labels).toEqual(['Bio', 'Blog', 'Work']);
    expect(nav).not.toMatch(/<\/li><li/);
  });

  it('constrains main content to the centred text column', () => {
    const cssFiles = [...html('').matchAll(/href="(\/_astro\/[^"]+\.css)"/g)].map((m) => m[1]);
    const css = cssFiles.map((f) => readFileSync(join(out, f), 'utf8')).join('\n') + html('');
    expect(css).toMatch(/main\{[^}]*width:var\(--text-width\)[^}]*\}|main\{[^}]*max-width:var\(--text-width\)/);
  });
});
