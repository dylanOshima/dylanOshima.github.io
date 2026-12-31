import { execFileSync } from 'node:child_process';
import { bookingOpen } from '../src/lib/booking/open';
import { cpSync, symlinkSync, writeFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// One production build into a temp outDir, shared by every assertion.
let out: string;
const html = (route: string) => readFileSync(join(out, route, 'index.html'), 'utf8');
const exists = (route: string) => existsSync(join(out, route, 'index.html'));

function build(out: string, cwd = process.cwd(), comments = false) {
  execFileSync('npx', ['astro', 'build', '--outDir', out], {
    cwd,
    // Vitest leaks DEV/MODE/TEST into process.env, which would make Astro
    // treat this as a dev build (drafts included). Reset to production.
    env: { ...process.env, PUBLIC_BLOG_COMMENTS: String(comments), NODE_ENV: 'production', MODE: 'production', DEV: '', PROD: '1', TEST: '', VITEST: '' },
    stdio: 'pipe',
  });
}

beforeAll(() => {
  out = mkdtempSync(join(tmpdir(), 'dro-build-'));
  build(out);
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

  it('visually hides only headings that repeat the selected section label', () => {
    for (const label of ['Bio', 'Blog', 'Work', 'Lab']) {
      const route = label.toLowerCase();
      const page = html(route);
      expect(page).toContain(`href="/${route}/" aria-current="page">${label}</a>`);
      expect(page).toContain(`<main id="main"><div class="visually-hidden"><div><h1>${label}</h1>`);
    }
    for (const route of ['', 'blog/hello-world', 'lab/harmonograph-playground', 'lab/writer-detector', 'privacy', 'book']) {
      const main = html(route).split('<main id="main">')[1].split('</main>')[0];
      expect(main, route).toContain('<h1');
      expect(main, route).not.toContain('class="visually-hidden"');
    }
  });

  it('lists Writer Detector only with a public edition', () => {
    const route = 'lab/writer-detector';
    const legacy = 'lab/reverse-turing-test';
    const canonical = 'https://www.dro.place/' + route + '/';
    expect(html(route)).toContain('<title>Writer Detector |');
    expect(html(route)).toContain('rel="canonical" href="' + canonical + '"');
    expect(html('privacy')).toContain('Writer Detector');
    expect(html('lab')).not.toContain(legacy);
    const sitemap = readFileSync(join(out, 'sitemap-0.xml'), 'utf8');
    expect(sitemap).toContain(canonical);
    expect(sitemap).not.toContain(legacy);
    expect(html(legacy)).toContain('location.replace("/lab/writer-detector/" + location.search + location.hash)');
    expect(readFileSync(join(out, legacy, 'edition.json')))
      .toEqual(readFileSync(join(out, route, 'edition.json')));
    const selected = !!process.env.REVERSE_PACK || existsSync('src/data/reverse-approved.json');
    expect(html('lab').split('href="/' + route + '/"').length - 1).toBe(selected ? 1 : 0);
    expect(html(route).includes('currently unavailable')).toBe(!selected);
    const pack = JSON.parse(readFileSync(join(out, route, 'edition.json'), 'utf8'));
    if (selected) expect(pack.synthetic).toBe(false);
    else expect(pack).toBeNull();
  });

  it('keeps meeting links out of shared pages and its script local', () => {
    const loader = /book\.astro[^"']*\.js/;
    expect(html('book')).toMatch(loader);
    // Standalone canvas experiment has no Base footer.
    expect(html('lab/canvas-sketch')).not.toMatch(loader);
    expect(html('book')).not.toContain('href="/book/"');
    for (const route of ['', 'blog', 'blog/hello-world', 'blog/harmonographs', 'bio', 'work', 'lab', 'lab/harmonograph-playground']) {
      expect(html(route), `/${route}`).not.toMatch(loader);
      expect(html(route), `/${route}`).not.toContain('href="/book/"');
    }
  });

  it('keeps the shared masthead and decorative harmonograph on the booking page', () => {
    const page = html('book');
    expect(page).toContain('class="site-title"');
    expect(page).toContain('aria-label="Main"');
    expect(page).toMatch(/<div[^>]+id="bg-harmonograph"[^>]+aria-hidden="true"/);
  });

  it('links the public privacy policy from home and the form without disclosing private links', () => {
    const policy = html('privacy');
    expect(policy).toContain('Privacy policy');
    expect(policy).toContain('rel="canonical" href="https://www.dro.place/privacy/"');
    expect(policy).not.toMatch(/noindex|Draft for review/i);
    expect(policy).toContain('mailto:privacy@dro.place');
    const text = policy.replace(/<[^>]*>/g, '');
    expect(text).toContain('GitHub Pages and Cloudflare');
    expect(text).toContain('The fonts are served from this site.');
    expect(text).toContain('the Google API Services User Data Policy');
    expect(html('book').replace(/<[^>]*>/g, '')).toContain('meeting. Privacy policy');
    expect(policy).not.toContain('href="/book/"');
    expect(html('')).toContain('href="/privacy/"');
    expect(html('book')).toMatch(/<a [^>]*href="\/privacy\/"[^>]*rel="noopener noreferrer"/);
  });

  it('keeps production booking direct-only and supports opt-in indexing', () => {
    function verify(dir: string, open: boolean) {
      const read = (file: string) => readFileSync(join(dir, file), 'utf8');
      for (const file of ['index.html', 'blog/harmonographs/index.html', 'privacy/index.html']) {
        expect(read(file), file).not.toContain('href="/book/"');
      }
      expect(read('book/index.html').includes('name="robots" content="noindex"')).toBe(!open);
      const index = read('sitemap-index.xml');
      expect(index).not.toContain('/book/');
      const children = readdirSync(dir).filter(file => file !== 'sitemap-index.xml' && /^sitemap.*\.xml$/.test(file));
      expect(children.length).toBeGreaterThan(0);
      for (const file of children) {
        expect(index).toContain(`<loc>https://www.dro.place/${file}</loc>`);
      }
      const pages = children.map(read).join('\n');
      for (const path of ['/', '/blog/', '/privacy/']) {
        expect(pages).toContain(`<loc>https://www.dro.place${path}</loc>`);
      }
      expect(pages.includes('https://www.dro.place/book/')).toBe(open);
    }
    expect(bookingOpen).toBe(false);
    verify(out, false);
    // Build the opposite setting in isolation, leaving the actual site untouched.
    const root = mkdtempSync(join(tmpdir(), 'dro-launch-'));
    try {
      for (const file of ['src', 'skills/capture-writing-style/public.mjs', 'content', 'brand', 'astro.config.mjs', 'package.json', 'tsconfig.json']) {
        cpSync(file, join(root, file), { recursive: true });
      }
      symlinkSync(join(process.cwd(), 'node_modules'), join(root, 'node_modules'), 'junction');
      writeFileSync(join(root, 'src/lib/booking/open.ts'), `export const bookingOpen = ${!bookingOpen};`);
      const alternate = join(root, 'dist');
      build(alternate, root);
      verify(alternate, !bookingOpen);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 180_000);

  it('enables independent threads only on published articles when opted in', () => {
    expect(html('blog/hello-world')).not.toContain('data-comments');
    const enabled = mkdtempSync(join(tmpdir(), 'dro-comments-'));
    try {
      build(enabled, process.cwd(), true);
      const read = (route: string) => readFileSync(join(enabled, route, 'index.html'), 'utf8');
      for (const slug of ['hello-world', 'harmonographs']) {
        const post = read(`blog/${slug}`);
        const path = `content/posts/${slug}.md`;
        expect(post).toContain(`data-term="${path}"`);
        expect(post).toContain(`href="https://github.com/dylanOshima/dylanOshima.github.io/blob/main/${path}"`);
        expect(post).toContain('discussions_q=');
        expect(post).not.toMatch(/<(script|iframe)[^>]*src="https:\/\/giscus/);
      }
      for (const route of ['', 'blog', 'work', 'bio', 'privacy', 'book', 'lab', 'lab/canvas-sketch', 'lab/harmonograph-playground']) {
        expect(read(route)).not.toMatch(/data-comments|Comments\.astro/);
      }
      expect(readFileSync(join(enabled, 'rss.xml'), 'utf8')).not.toContain('data-comments');
      expect(existsSync(join(enabled, 'blog/draft-fixture/index.html'))).toBe(false);
    } finally {
      rmSync(enabled, { recursive: true, force: true });
    }
  }, 180_000);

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

  it('counts views on articles only, and links those pages to the privacy policy', () => {
    const counts = (route: string) => {
      const page = html(route);
      const files = [...page.matchAll(/<script[^>]+src="(\/_astro\/[^"]+\.js)"/g)].map((m) => readFileSync(join(out, m[1]!), 'utf8'));
      return [page, ...files].some((text) => text.includes('/api/views'));
    };
    for (const route of ['blog/hello-world', 'blog/harmonographs']) {
      expect(counts(route), `/${route}`).toBe(true);
      expect(html(route)).toContain('href="/privacy/"');
    }
    for (const route of ['', 'blog', 'bio', 'work', 'lab', 'lab/harmonograph-playground', 'lab/canvas-sketch', 'book', 'privacy']) {
      expect(counts(route), `/${route}`).toBe(false);
    }
    expect(html('privacy')).toContain('Counting article views');
    expect(html('privacy')).not.toContain('I don’t use analytics');
  });

  it('resolves a wikilink between posts to the right href', () => {
    expect(html('blog/hello-world')).toContain('href="/blog/harmonographs/"');
  });
});

describe('Fine Line home page', () => {
  const styles = () => [...html('').matchAll(/href="(\/_astro\/[^"]+\.css)"/g)]
    .map((m) => readFileSync(join(out, m[1]!), 'utf8')).join('\n');

  it('introduces Dylan and links to the publishing instructions and experiment', () => {
    const home = html('');
    expect(home).toContain('id="welcome-msg"');
    expect(home).toContain('I’m Dylan R. Oshima.');
    expect(home).toContain('I build software and write about the decisions behind it.');
    expect(home).toContain('href="https://github.com/dylanOshima/dylanOshima.github.io/blob/main/README.md#publish"');
    expect(home).toContain('How I publish this site from Obsidian');
    expect(home).toContain('href="/lab/harmonograph-playground/"');
  });

  it('keeps the decorative background outside the reading column', () => {
    for (const route of ['bio', 'work', 'blog', 'blog/hello-world', 'lab', 'lab/writer-detector']) {
      const [before, main] = html(route).split('<main');
      expect(before).toContain('class="curve-background" aria-hidden="true"');
      expect(before).toContain('data-curve="background"');
      expect(main).not.toContain('data-curve=');
    }
    expect(html('')).toContain('data-curve="home"');
    for (const route of ['', 'book', 'privacy']) expect(html(route)).not.toContain('class="curve-background"');
  });

  it('links Bio to current and earlier experience on Work', () => {
    expect(html('bio')).toContain('href="/work/"');
    const work = html('work');
    expect(work).toContain('I’m a software engineer based in London. I work at Meta.');
    expect(work).toContain('<h2 id="earlier-experience">Earlier experience</h2>');
    expect(work).not.toMatch(/<h2[^>]*>(Publishing from Obsidian|Harmonograph)<\/h2>/);
  });

  it('includes Lab in the main navigation and marks the active section', () => {
    const nav = html('').match(/<ul[^>]*site-nav[^>]*>([\s\S]*?)<\/ul>/)?.[1] ?? '';
    const labels = [...nav.matchAll(/<a[^>]*>([^<]+)<\/a>/g)].map((m) => m[1]!.trim());
    expect(labels).toEqual(['Bio', 'Blog', 'Work', 'Lab']);
    expect(html('lab/harmonograph-playground')).toContain('href="/lab/" aria-current="page"');
  });

  it('ships the fonts locally', () => {
    const css = styles();
    expect(html('') + css).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    const fonts = [...css.matchAll(/url\(["']?(\/_astro\/[^"')]+\.woff2)/g)].map((m) => m[1]!);
    for (const family of ['karla', 'lato', 'ubuntu-mono']) {
      expect(fonts.some((url) => url.startsWith('/_astro/' + family + '-'))).toBe(true);
    }
    for (const font of fonts) expect(existsSync(join(out, font)), font).toBe(true);
  });

  it('renders the icon, wordmark and still drawing as SVGs', () => {
    const home = html('');
    const icon = home.match(/type="image\/svg\+xml" href="([^"]+)"/)?.[1];
    const images = [...home.matchAll(/<img src="([^"]+)"/g)].map((m) => m[1]);
    expect(images).toHaveLength(2);
    for (const url of [icon, ...images]) {
      expect(url).toMatch(/^(data:image\/svg\+xml,|\/_astro\/.*\.svg$)/);
      const svg = url!.startsWith('data:') ? decodeURIComponent(url!) : readFileSync(join(out, url!), 'utf8');
      expect(svg).toContain('<svg');
      expect(svg).not.toMatch(/<(animate|script)/);
    }
  });

  it('constrains main content to the centred text column', () => {
    expect(styles()).toMatch(/main[^{]*\{[^}]*width:var\(--text-width\)[^}]*margin-inline:auto/);
  });
});
