import { describe, it, expect } from 'vitest';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import { remarkCallouts } from '../../src/lib/markdown/callouts';

const render = (md: string) =>
  String(
    unified()
      .use(remarkParse)
      .use(remarkCallouts)
      .use(remarkRehype)
      .use(rehypeStringify)
      .processSync(md),
  );

describe('remarkCallouts', () => {
  it('turns a titled callout into an aside with type class and title', () => {
    const html = render('> [!note] Heads up\n> Body text.');
    expect(html).toContain('<aside class="callout callout-note">');
    expect(html).toContain('class="callout-title">Heads up</div>');
    expect(html).toContain('Body text.');
    expect(html).not.toContain('[!note]');
  });

  it('defaults the title to the capitalised type when none is given', () => {
    const html = render('> [!warning]\n> Careful.');
    expect(html).toContain('<aside class="callout callout-warning">');
    expect(html).toContain('class="callout-title">Warning</div>');
  });

  it('lowercases the type in the class name', () => {
    const html = render('> [!TIP] Shout\n> Quiet.');
    expect(html).toContain('callout-tip');
  });

  it('strips foldable markers (+ and -) from the header', () => {
    const html = render('> [!tip]- Folded\n> Hidden body.');
    expect(html).toContain('<aside class="callout callout-tip">');
    expect(html).toContain('class="callout-title">Folded</div>');
    expect(html).not.toContain(']-');
  });

  it('keeps multi-paragraph bodies inside the callout', () => {
    const html = render('> [!info] Two\n> First.\n>\n> Second.');
    const aside = html.slice(html.indexOf('<aside'), html.indexOf('</aside>'));
    expect(aside).toContain('First.');
    expect(aside).toContain('Second.');
  });

  it('leaves ordinary blockquotes alone', () => {
    const html = render('> just a quote');
    expect(html).toContain('<blockquote>');
    expect(html).not.toContain('callout');
  });
});
