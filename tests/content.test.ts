import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';
import { experimentSchema, pageSchema, postSchema } from '../src/lib/schema';

const root = fileURLToPath(new URL('..', import.meta.url));
const contentDir = (...parts: string[]) => join(root, 'content', ...parts);

/** Recursively lists .md files, skipping `_`-prefixed names (templates, drafts of tooling). */
function listEntries(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    if (name.startsWith('_') || name.startsWith('.')) return [];
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return listEntries(full);
    return name.endsWith('.md') || name.endsWith('.mdx') ? [full] : [];
  });
}

function frontmatter(file: string): Record<string, unknown> {
  const src = readFileSync(file, 'utf8');
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) throw new Error(`${relative(root, file)}: missing frontmatter block`);
  return parseYaml(m[1]) ?? {};
}

const collections = [
  { dir: 'posts', schema: postSchema },
  { dir: 'pages', schema: pageSchema },
  { dir: 'experiments', schema: experimentSchema },
] as const;

describe('content entries validate against the frontmatter schema', () => {
  for (const { dir, schema } of collections) {
    const files = listEntries(contentDir(dir));
    it(`content/${dir} has entries that all validate`, () => {
      for (const file of files) {
        const result = schema.safeParse(frontmatter(file));
        const detail = result.success ? '' : JSON.stringify(result.error.issues);
        expect(result.success, `${relative(root, file)}: ${detail}`).toBe(true);
      }
    });
  }
});

describe('migrated content', () => {
  const expected: Array<[string, string]> = [
    ['posts', 'harmonographs'],
    ['posts', 'hello-world'],
    ['pages', 'bio'],
    ['pages', 'work'],
    ['experiments', 'harmonograph-playground'],
  ];
  for (const [dir, name] of expected) {
    it(`content/${dir}/${name}.md exists`, () => {
      expect(existsSync(contentDir(dir, `${name}.md`))).toBe(true);
    });
  }

  it('pages declare nav positions: bio = 1, work = 3 (Blog sits at 2)', () => {
    expect(frontmatter(contentDir('pages', 'bio.md')).nav).toBe(1);
    expect(frontmatter(contentDir('pages', 'work.md')).nav).toBe(3);
  });

  it('the harmonograph playground uses a widget block', () => {
    const src = readFileSync(contentDir('experiments', 'harmonograph-playground.md'), 'utf8');
    expect(src).toMatch(/^```widget harmonograph$/m);
  });
});

describe('templates', () => {
  for (const name of ['post', 'experiment', 'page']) {
    it(`content/_templates/${name}.md contains {{title}} {{date}} {{slug}}`, () => {
      const file = contentDir('_templates', `${name}.md`);
      expect(existsSync(file), `${basename(file)} exists`).toBe(true);
      const src = readFileSync(file, 'utf8');
      for (const placeholder of ['{{title}}', '{{date}}', '{{slug}}']) {
        expect(src, `${name} template contains ${placeholder}`).toContain(placeholder);
      }
    });
  }
});

describe('custom lab page', () => {
  it('src/pages/lab/canvas-sketch.astro exports meta', () => {
    const src = readFileSync(join(root, 'src', 'pages', 'lab', 'canvas-sketch.astro'), 'utf8');
    expect(src).toMatch(/export const meta = \{/);
  });
});
