import { describe, expect, it } from 'vitest';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import type { Root } from 'mdast';
import remarkWidgets from '../../src/lib/markdown/remark-widgets';

async function run(md: string, strict: boolean): Promise<Root> {
  const p = unified().use(remarkParse).use(remarkWidgets, { strict });
  return (await p.run(p.parse({ value: md, path: 'content/posts/x.md' } as any), { path: 'content/posts/x.md' } as any)) as unknown as Root;
}

describe('remarkWidgets', () => {
  it('emits a div with validated props', async () => {
    const tree = await run('hi\n\n```widget text-transition\nwords: [a, b]\n```\n', true);
    const html = (tree.children[1] as any).value as string;
    expect(html).toMatch(/^<div data-widget="text-transition" data-props='/);
    expect(html).toContain('&quot;a&quot;');
  });

  it('accepts an empty body (defaults)', async () => {
    const tree = await run('```widget harmonograph\n```\n', true);
    expect((tree.children[0] as any).value).toContain('data-widget="harmonograph"');
  });

  it('leaves other code blocks alone', async () => {
    const tree = await run('```js\nx\n```\n', true);
    expect(tree.children[0].type).toBe('code');
  });

  it('strict: unknown widget throws with file:line', async () => {
    await expect(run('a\n\n```widget nope\n```\n', true)).rejects.toThrow(/content\/posts\/x\.md:3.*nope/);
  });

  it('dev: unknown widget renders .widget-error', async () => {
    const tree = await run('a\n\n```widget nope\n```\n', false);
    const html = (tree.children[1] as any).value as string;
    expect(html).toContain('class="widget-error"');
    expect(html).toContain('x.md:3');
  });

  it('strict: invalid props throws with file:line', async () => {
    await expect(run('```widget harmonograph\ndamping: not-a-number\n```\n', true)).rejects.toThrow(/x\.md:1.*damping/);
  });

  it('dev: invalid props renders .widget-error', async () => {
    const tree = await run('```widget harmonograph\ndamping: not-a-number\n```\n', false);
    expect((tree.children[0] as any).value).toContain('widget-error');
  });
});
