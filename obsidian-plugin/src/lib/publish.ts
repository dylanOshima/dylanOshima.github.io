import { experimentSchema, pageSchema, postSchema } from '../../../src/lib/schema';

export type GitResult = { stdout: string; stderr: string; code: number };
/** Runs `git <args>` in the repo root. Injectable so tests never touch real git. */
export type GitRunner = (args: string[]) => Promise<GitResult>;

export interface PublishDeps {
  git: GitRunner;
  /** Read a repo-relative file (e.g. `content/posts/a.md`). */
  readFile: (repoPath: string) => Promise<string>;
  parseYaml: (text: string) => unknown;
  /** Resolve true to proceed with drafts. */
  confirmDrafts: (draftTitles: string[]) => Promise<boolean>;
  notify: (message: string) => void;
  actionsUrl: string;
}

export const ACTIONS_URL = 'https://github.com/dylanOshima/dylanOshima.github.io/actions';

export type PublishOutcome = 'no-changes' | 'invalid' | 'cancelled' | 'git-error' | 'published';

const SCHEMAS: Record<string, typeof postSchema | typeof pageSchema | typeof experimentSchema> = {
  posts: postSchema,
  experiments: experimentSchema,
  pages: pageSchema,
};

/** Parse `git status --porcelain` output into changed (non-deleted) markdown paths under content/. */
export function parseChangedFiles(porcelain: string): string[] {
  const out: string[] = [];
  for (const line of porcelain.split('\n')) {
    if (line.length < 4) continue;
    const status = line.slice(0, 2);
    if (status.includes('D')) continue;
    let p = line.slice(3);
    const arrow = p.indexOf(' -> ');
    if (arrow !== -1) p = p.slice(arrow + 4);
    p = p.replace(/^"|"$/g, '');
    if (!p.startsWith('content/') || p.startsWith('content/.obsidian/') || !p.endsWith('.md')) continue;
    out.push(p);
  }
  return out;
}

export function extractFrontmatter(text: string): string | null {
  const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  return m ? m[1] : null;
}

function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function gitFailure(step: string, r: GitResult): string {
  return `git ${step} failed:\n${(r.stderr || r.stdout).trim()}`;
}

export async function publish(deps: PublishDeps): Promise<PublishOutcome> {
  const { git, notify } = deps;

  const status = await git(['status', '--porcelain', '-uall', '--', 'content/']);
  if (status.code !== 0) {
    notify(gitFailure('status', status));
    return 'git-error';
  }
  const files = parseChangedFiles(status.stdout);
  if (files.length === 0) {
    notify('Nothing to publish: no changes under content/.');
    return 'no-changes';
  }

  const titles: string[] = [];
  const drafts: string[] = [];
  const problems: string[] = [];
  for (const file of files) {
    const folder = file.split('/')[1];
    const schema = SCHEMAS[folder];
    if (!schema) continue; // not a collection (e.g. _templates)
    try {
      const fm = extractFrontmatter(await deps.readFile(file));
      if (fm === null) {
        problems.push(`${file}: missing frontmatter`);
        continue;
      }
      const res = schema.safeParse(deps.parseYaml(fm));
      if (!res.success) {
        const detail = res.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ');
        problems.push(`${file}: ${detail}`);
        continue;
      }
      titles.push(res.data.title);
      if (res.data.draft) drafts.push(res.data.title);
    } catch (e) {
      problems.push(`${file}: ${errText(e)}`);
    }
  }
  if (problems.length) {
    notify(`Publish aborted, invalid frontmatter:\n${problems.join('\n')}`);
    return 'invalid';
  }
  if (drafts.length && !(await deps.confirmDrafts(drafts))) {
    notify('Publish cancelled.');
    return 'cancelled';
  }

  const message = `content: ${titles.join(', ')}`;
  const steps: [string, string[]][] = [
    ['add', ['add', 'content/']],
    ['commit', ['commit', '-m', message]],
    ['push', ['push']],
  ];
  for (const [name, args] of steps) {
    let r: GitResult;
    try {
      r = await git(args);
    } catch (e) {
      notify(`git ${name} failed:\n${errText(e)}`);
      return 'git-error';
    }
    if (r.code !== 0) {
      notify(gitFailure(name, r));
      return 'git-error';
    }
  }
  notify(`Published: ${message}\nBuild progress: ${deps.actionsUrl}`);
  return 'published';
}
