import { describe, it, expect } from 'vitest';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import { remarkObsidianComments } from '../../src/lib/markdown/comments';

const render = (md: string) =>
  String(
    unified()
      .use(remarkParse)
      .use(remarkObsidianComments)
      .use(remarkRehype)
      .use(rehypeStringify)
      .processSync(md),
  );

describe('remarkObsidianComments', () => {
  it('strips an inline %%comment%% and keeps surrounding text', () => {
    const html = render('Visible %%hidden%% text.');
    expect(html).toContain('Visible');
    expect(html).toContain('text.');
    expect(html).not.toContain('hidden');
    expect(html).not.toContain('%%');
  });

  it('strips a single-paragraph block comment', () => {
    const html = render('%%\nsecret\n%%\n\nShown');
    expect(html).not.toContain('secret');
    expect(html).toContain('Shown');
  });

  it('strips a block comment spanning several paragraphs', () => {
    const html = render('%%\n\nsecret one\n\nsecret two\n%%\n\nShown');
    expect(html).not.toContain('secret');
    expect(html).not.toContain('%%');
    expect(html).toContain('<p>Shown</p>');
  });

  it('leaves %% inside inline code untouched', () => {
    const html = render('Use `%%keep%%` literally.');
    expect(html).toContain('%%keep%%');
  });
});
