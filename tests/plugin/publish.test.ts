import { describe, expect, it, vi } from 'vitest';
import { publish, type GitResult, type PublishDeps } from '../../obsidian-plugin/src/lib/publish';

const ok = (stdout = ''): GitResult => ({ stdout, stderr: '', code: 0 });

function yaml(text: string): unknown {
  const o: Record<string, unknown> = {};
  for (const l of text.split('\n')) {
    const [k, ...v] = l.split(': ');
    const s = v.join(': ');
    o[k] = s === 'true' ? true : s === 'false' ? false : s;
  }
  return o;
}

function setup(opts: { status?: string; files?: Record<string, string>; fail?: string; confirm?: boolean } = {}) {
  const calls: string[][] = [];
  const notes: string[] = [];
  const deps: PublishDeps = {
    git: async (args) => {
      calls.push(args);
      if (args[0] === 'status') return ok(opts.status ?? '');
      if (opts.fail === args[0]) return { stdout: '', stderr: `${args[0]} boom`, code: 1 };
      return ok();
    },
    readFile: async (p) => opts.files?.[p] ?? '',
    parseYaml: yaml,
    confirmDrafts: vi.fn(async () => opts.confirm ?? true),
    notify: (m) => notes.push(m),
    actionsUrl: 'https://example.test/actions',
  };
  return { deps, calls, notes };
}

const doc = (title: string, extra = '') => `---\ntitle: ${title}\ndate: 2026-01-02\n${extra}---\nbody`;
const status = ' M content/posts/a.md\n?? content/posts/b.md\n M content/.obsidian/x.md\n';
const files = { 'content/posts/a.md': doc('Alpha'), 'content/posts/b.md': doc('Beta') };

describe('publish', () => {
  it('notices when there are no changes', async () => {
    const { deps, calls, notes } = setup();
    expect(await publish(deps)).toBe('no-changes');
    expect(calls).toHaveLength(1);
    expect(notes[0]).toMatch(/nothing to publish/i);
  });

  it('aborts before commit on invalid frontmatter', async () => {
    const { deps, calls, notes } = setup({ status, files: { ...files, 'content/posts/b.md': '---\ndate: nope\n---\n' } });
    expect(await publish(deps)).toBe('invalid');
    expect(calls.map((c) => c[0])).toEqual(['status']);
    expect(notes[0]).toContain('content/posts/b.md');
  });

  it('requires confirmation for drafts and stops if declined', async () => {
    const { deps, calls } = setup({ status, files: { ...files, 'content/posts/a.md': doc('Alpha', 'draft: true\n') }, confirm: false });
    expect(await publish(deps)).toBe('cancelled');
    expect(deps.confirmDrafts).toHaveBeenCalledWith(['Alpha']);
    expect(calls.map((c) => c[0])).toEqual(['status']);
  });

  it('adds, commits, pushes in order on success', async () => {
    const { deps, calls, notes } = setup({ status, files });
    expect(await publish(deps)).toBe('published');
    expect(deps.confirmDrafts).not.toHaveBeenCalled();
    expect(calls.slice(1)).toEqual([['add', 'content/'], ['commit', '-m', 'content: Alpha, Beta'], ['push']]);
    expect(notes[0]).toContain('https://example.test/actions');
  });

  it('proceeds with drafts when confirmed', async () => {
    const { deps, calls } = setup({ status, files: { ...files, 'content/posts/a.md': doc('Alpha', 'draft: true\n') } });
    expect(await publish(deps)).toBe('published');
    expect(calls.at(-1)).toEqual(['push']);
  });

  it('surfaces push failure verbatim without retry', async () => {
    const { deps, calls, notes } = setup({ status, files, fail: 'push' });
    expect(await publish(deps)).toBe('git-error');
    expect(calls.filter((c) => c[0] === 'push')).toHaveLength(1);
    expect(notes[0]).toContain('push boom');
  });
});
