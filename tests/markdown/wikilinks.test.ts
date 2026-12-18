import { describe, expect, it, vi } from 'vitest';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import { VFile } from 'vfile';
import type { Root } from 'mdast';
import { remarkWikilinks, type WikilinkOptions } from '../../src/lib/markdown/wikilinks';

const index = {
  'hello-world': '/blog/hello-world/',
  'my-experiment': '/lab/my-experiment/',
  about: '/about/',
};

function run(md: string, opts: Partial<WikilinkOptions> = {}) {
  const processor = unified()
    .use(remarkParse)
    .use(remarkWikilinks, { index, onWarning: () => {}, ...opts });
  const file = new VFile({ path: '/content/posts/note.md', value: md });
  const tree = processor.runSync(processor.parse(file), file) as Root;
  return { tree, file };
}

function paragraph(tree: Root) {
  const p = tree.children[0];
  if (p.type !== 'paragraph') throw new Error('expected paragraph');
  return p.children;
}

describe('remarkWikilinks', () => {
  it('resolves a hit to a link with the note name as label', () => {
    const { tree } = run('See [[hello-world]] now.');
    const kids = paragraph(tree);
    expect(kids).toHaveLength(3);
    expect(kids[0]).toMatchObject({ type: 'text', value: 'See ' });
    expect(kids[1]).toMatchObject({
      type: 'link',
      url: '/blog/hello-world/',
      children: [{ type: 'text', value: 'hello-world' }],
    });
    expect(kids[2]).toMatchObject({ type: 'text', value: ' now.' });
  });

  it('matches index keys case-insensitively', () => {
    const { tree } = run('[[About]]');
    expect(paragraph(tree)[0]).toMatchObject({ type: 'link', url: '/about/' });
  });

  it('uses the alias as label', () => {
    const { tree } = run('[[my-experiment|the experiment]]');
    expect(paragraph(tree)[0]).toMatchObject({
      type: 'link',
      url: '/lab/my-experiment/',
      children: [{ type: 'text', value: 'the experiment' }],
    });
  });

  it('appends a slugified heading anchor', () => {
    const { tree } = run('[[hello-world#Getting Started!]]');
    expect(paragraph(tree)[0]).toMatchObject({
      type: 'link',
      url: '/blog/hello-world/#getting-started',
      children: [{ type: 'text', value: 'hello-world > Getting Started!' }],
    });
  });

  it('supports heading plus alias', () => {
    const { tree } = run('[[hello-world#Intro|intro]]');
    expect(paragraph(tree)[0]).toMatchObject({
      type: 'link',
      url: '/blog/hello-world/#intro',
      children: [{ type: 'text', value: 'intro' }],
    });
  });

  it('resolves a same-page heading link', () => {
    const { tree } = run('[[#Some Section]]');
    expect(paragraph(tree)[0]).toMatchObject({ type: 'link', url: '#some-section' });
  });

  it('handles multiple links in one text node', () => {
    const { tree } = run('[[about]] and [[hello-world]]');
    const kids = paragraph(tree);
    expect(kids.map((k) => k.type)).toEqual(['link', 'text', 'link']);
  });

  it('ignores image embeds (![[...]])', () => {
    const { tree } = run('![[about]]');
    expect(paragraph(tree)).toEqual([expect.objectContaining({ type: 'text', value: '![[about]]' })]);
  });

  it('ignores wikilink syntax inside inline code', () => {
    const { tree } = run('`[[about]]`');
    expect(paragraph(tree)[0]).toMatchObject({ type: 'inlineCode', value: '[[about]]' });
  });

  it('miss in dev: warns and renders a .broken-link', () => {
    const onWarning = vi.fn();
    const { tree, file } = run('Go to [[nowhere|somewhere]].', { onWarning });
    const broken = paragraph(tree)[1];
    expect(broken).toMatchObject({
      data: { hName: 'span', hProperties: { className: ['broken-link'] } },
      children: [{ type: 'text', value: 'somewhere' }],
    });
    expect(onWarning).toHaveBeenCalledOnce();
    expect(onWarning.mock.calls[0][0]).toContain('nowhere');
    expect(onWarning.mock.calls[0][0]).toContain('/content/posts/note.md');
    expect(file.messages).toHaveLength(1);
  });

  it('miss when strict: throws with file and target', () => {
    expect(() => run('[[nowhere]]', { strict: true })).toThrow(/nowhere.*note\.md|note\.md.*nowhere/);
  });

  it('accepts a Map index', () => {
    const { tree } = run('[[x]]', { index: new Map([['x', '/x/']]) });
    expect(paragraph(tree)[0]).toMatchObject({ type: 'link', url: '/x/' });
  });
});
