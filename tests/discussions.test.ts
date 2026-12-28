import { describe, expect, it } from 'vitest';
import { discussionsById } from '../src/lib/discussions';
import { postSchema } from '../src/lib/schema';

const hello = 'content/posts/hello-world.md';
const harmonographs = 'content/posts/harmonographs.md';
const root = 'https://github.com/dylanOshima/dylanOshima.github.io/blob/main/';
const metadata = { title: 'Hello', date: '2026-12-28' };
const post = (id: string, filePath?: string) => ({ id, filePath, data: { draft: false } });

describe('post discussions', () => {
  it('keeps separate terms for actual files, including MDX and folder entries', () => {
    const posts = [
      post('hello-world', hello),
      post('harmonographs', harmonographs),
      post('hello-world-extra', 'content/posts/hello-world-extra.mdx'),
      post('series/part', 'content/posts/series/part/index.md'),
    ];
    const discussions = discussionsById(posts);
    for (const { id, filePath } of posts) {
      expect(discussions.get(id)).toEqual({ term: filePath, sourceUrl: root + filePath });
    }
  });

  it('ignores changes to slug, title and body', () => {
    const data = postSchema.parse({ ...metadata, title: 'New title', slug: 'new-url' });
    const edited = { id: data.slug!, data, filePath: hello, body: 'Rewritten' };
    expect(discussionsById([edited]).get('new-url')).toEqual(
      discussionsById([post('hello-world', hello)]).get('hello-world'),
    );
  });

  it('retains the original discussion after a move and encodes the current source link', () => {
    const data = postSchema.parse({ ...metadata, discussionPath: hello });
    const moved = { id: 'new', data, filePath: 'content/posts/Notes #1/index.mdx' };
    expect(discussionsById([moved]).get('new')).toEqual({
      term: hello,
      sourceUrl: root + 'content/posts/Notes%20%231/index.mdx',
    });
  });

  it('rejects missing metadata even with a preserved term', () => {
    expect(() => discussionsById([{ id: 'missing', data: { draft: false, discussionPath: hello } }]))
      .toThrow(/filePath.*missing/);
  });

  it.each(['', '/tmp/content/posts/a.md', 'content/pages/a.md', 'content/posts/../a.md',
    'content/posts/./a.md', 'content/posts//a.md', 'content/posts/a\\b.md',
    'content/posts/a.md\n', 'content/posts/a.html', 'content/posts/.md'])(
    'rejects invalid current or original path %j', (path) => {
      expect(() => discussionsById([post('bad', path)])).toThrow(/filePath/);
      expect(postSchema.safeParse({ ...metadata, discussionPath: path }).success).toBe(false);
    },
  );

  it('rejects a reused term and names both posts', () => {
    const data = postSchema.parse({ ...metadata, discussionPath: hello });
    expect(() => discussionsById([post('first', hello), { ...post('second', harmonographs), data }]))
      .toThrow(/Duplicate discussion term.*first.*second/);
  });

  it('skips drafts before path validation and collision checks', () => {
    const draft = { draft: true, discussionPath: hello };
    const discussions = discussionsById([post('live', hello), { id: 'preview', data: draft }]);
    expect([...discussions.keys()]).toEqual(['live']);
  });
});
