import { describe, expect, it } from 'vitest';
import { slugify } from '../../obsidian-plugin/src/lib/slugify';
import { fillTemplate, notePath, slugExists } from '../../obsidian-plugin/src/lib/templates';

describe('slugify', () => {
  it('lowercases and hyphenates', () => expect(slugify('Hello, World!')).toBe('hello-world'));
  it('strips diacritics and apostrophes', () => expect(slugify("Café d'Été")).toBe('cafe-dete'));
  it('collapses and trims separators', () => expect(slugify('  --A  &  B--  ')).toBe('a-b'));
  it('returns empty for symbols only', () => expect(slugify('!!!')).toBe(''));
});

describe('fillTemplate', () => {
  const tpl = '---\ntitle: "{{title}}"\ndate: {{ date }}\nslug: {{slug}}\n---\n{{title}} {{other}}';
  it('fills all occurrences and leaves unknown keys', () => {
    expect(fillTemplate(tpl, { title: 'T', date: '2026-01-02', slug: 't' })).toBe(
      '---\ntitle: "T"\ndate: 2026-01-02\nslug: t\n---\nT {{other}}',
    );
  });
});

describe('collision', () => {
  it('builds the note path per kind', () => expect(notePath('experiment', 'x')).toBe('experiments/x.md'));
  it('detects file and folder-note collisions', () => {
    expect(slugExists('post', 'a', ['posts/a.md'])).toBe(true);
    expect(slugExists('post', 'a', ['posts/a/index.md'])).toBe(true);
    expect(slugExists('post', 'a', ['pages/a.md'])).toBe(false);
  });
});
