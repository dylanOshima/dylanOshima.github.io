import { describe, expect, it } from 'vitest';
import { pageSchema, postSchema, experimentSchema } from '../src/lib/schema';

describe('frontmatter schema', () => {
  it('parses valid frontmatter with defaults', () => {
    const r = postSchema.parse({ title: 'Hi', date: '2026-01-02' });
    expect(r.tags).toEqual([]);
    expect(r.draft).toBe(false);
    expect(r.date).toBeInstanceOf(Date);
    expect(r.slug).toBeUndefined();
  });

  it('accepts a Date object (YAML-parsed) and optional fields', () => {
    const r = experimentSchema.parse({
      title: 'x',
      date: new Date('2026-01-02'),
      updated: '2026-02-01',
      description: 'd',
      tags: ['a'],
      slug: 's',
      layout: 'bare',
    });
    expect(r.slug).toBe('s');
    expect(r.tags).toEqual(['a']);
  });

  it('fails when title is missing', () => {
    const r = postSchema.safeParse({ date: '2026-01-02' });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0].path).toEqual(['title']);
  });

  it('fails on bad date', () => {
    expect(postSchema.safeParse({ title: 't', date: 'not-a-date' }).success).toBe(false);
    expect(postSchema.safeParse({ title: 't' }).success).toBe(false);
  });

  it('accepts nav only on pages', () => {
    expect(pageSchema.parse({ title: 't', date: '2026-01-01', nav: 2 }).nav).toBe(2);
    expect(pageSchema.safeParse({ title: 't', date: '2026-01-01', nav: 'x' }).success).toBe(false);
    expect(postSchema.safeParse({ title: 't', date: '2026-01-01', nav: 2 }).success).toBe(false);
    expect(experimentSchema.safeParse({ title: 't', date: '2026-01-01', nav: 2 }).success).toBe(false);
  });
});
