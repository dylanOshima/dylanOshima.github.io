import { getCollection, type CollectionEntry } from 'astro:content';

type Name = 'posts' | 'experiments' | 'pages';

/** Entries visible in this build: drafts in dev only. */
export async function published<C extends Name>(name: C): Promise<CollectionEntry<C>[]> {
  return (await getCollection(name, (e) => import.meta.env.DEV || !e.data.draft)) as CollectionEntry<C>[];
}

export const byDateDesc = (a: { data: { date: Date } }, b: { data: { date: Date } }) =>
  b.data.date.valueOf() - a.data.date.valueOf();

/** True when the entry's markdown contains a ```widget block (so the loader is needed). */
export const hasWidgets = (body: string | undefined) => /^\s*(```|~~~)\s*widget\b/m.test(body ?? '');

export const isoDate = (d: Date) => d.toISOString().slice(0, 10);
