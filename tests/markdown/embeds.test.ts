import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import { VFile } from 'vfile';
import type { Root } from 'mdast';
import { remarkEmbeds, type EmbedOptions } from '../../src/lib/markdown/embeds';

let root: string;
let contentDir: string;
let notePath: string;

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'embeds-'));
  contentDir = join(root, 'content');
  mkdirSync(join(contentDir, 'posts', 'my-post'), { recursive: true });
  mkdirSync(join(contentDir, 'attachments'), { recursive: true });
  notePath = join(contentDir, 'posts', 'my-post', 'index.md');
  writeFileSync(notePath, '');
  writeFileSync(join(contentDir, 'posts', 'my-post', 'local.png'), '');
  writeFileSync(join(contentDir, 'posts', 'my-post', 'both.png'), '');
  writeFileSync(join(contentDir, 'attachments', 'shared.png'), '');
  writeFileSync(join(contentDir, 'attachments', 'both.png'), '');
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

function run(md: string, opts: Partial<EmbedOptions> = {}) {
  const processor = unified()
    .use(remarkParse)
    .use(remarkEmbeds, { attachmentsDir: join(contentDir, 'attachments'), onWarning: () => {}, ...opts });
  const file = new VFile({ path: notePath, value: md });
  const tree = processor.runSync(processor.parse(file), file) as Root;
  return { tree, file };
}

function paragraph(tree: Root) {
  const p = tree.children[0];
  if (p.type !== 'paragraph') throw new Error('expected paragraph');
  return p.children;
}

describe('remarkEmbeds', () => {
  it("resolves an embed from the note's folder", () => {
    const { tree } = run('![[local.png]]');
    expect(paragraph(tree)[0]).toEqual({ type: 'image', url: './local.png', alt: 'local', title: null });
  });

  it('uses the alias as alt text', () => {
    const { tree } = run('Look: ![[local.png|A local diagram]] here');
    const kids = paragraph(tree);
    expect(kids[0]).toMatchObject({ type: 'text', value: 'Look: ' });
    expect(kids[1]).toMatchObject({ type: 'image', url: './local.png', alt: 'A local diagram' });
    expect(kids[2]).toMatchObject({ type: 'text', value: ' here' });
  });

  it('falls back to content/attachments/ with a path relative to the note', () => {
    const { tree } = run('![[shared.png|Shared]]');
    expect(paragraph(tree)[0]).toMatchObject({
      type: 'image',
      url: '../../attachments/shared.png',
      alt: 'Shared',
    });
  });

  it("prefers the note's folder over attachments", () => {
    const { tree } = run('![[both.png]]');
    expect(paragraph(tree)[0]).toMatchObject({ type: 'image', url: './both.png' });
  });

  it('encodes spaces in file names', () => {
    writeFileSync(join(contentDir, 'attachments', 'my pic.png'), '');
    const { tree } = run('![[my pic.png]]');
    expect(paragraph(tree)[0]).toMatchObject({ type: 'image', url: '../../attachments/my%20pic.png' });
  });

  it('missing embed in dev: warns and renders a .broken-embed', () => {
    const onWarning = vi.fn();
    const { tree, file } = run('![[missing.png]]', { onWarning });
    expect(paragraph(tree)[0]).toMatchObject({
      data: { hName: 'span', hProperties: { className: ['broken-embed'] } },
      children: [{ type: 'text', value: 'missing.png' }],
    });
    expect(onWarning).toHaveBeenCalledOnce();
    expect(onWarning.mock.calls[0][0]).toContain('missing.png');
    expect(file.messages).toHaveLength(1);
  });

  it('missing embed when strict: throws', () => {
    expect(() => run('![[missing.png]]', { strict: true })).toThrow(/missing\.png/);
  });

  it('leaves plain wikilinks and non-image embeds alone', () => {
    const { tree } = run('[[note]] and ![[other-note]]');
    expect(paragraph(tree)).toEqual([
      expect.objectContaining({ type: 'text', value: '[[note]] and ![[other-note]]' }),
    ]);
  });
});
