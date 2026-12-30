import { z } from 'zod';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

export const str = z.string().regex(/\S/),
  id = z.string().regex(/^[a-zA-Z0-9_-]+$/);
export const hash = (x) =>
  createHash('sha256')
    .update(typeof x === 'string' ? x : JSON.stringify(x))
    .digest('hex');
export function check(ok, message = 'Invalid reference or duplicate ID') {
  if (!ok) throw Error(message);
}
export const unique = (a) => new Set(a).size === a.length;
const positive = z.int().positive();
const Document = z.strictObject({
  authorId: id,
  authorName: str,
  language: str,
  register: str,
  workId: id,
  documentId: id,
  path: str,
  title: str,
  edition: str,
  citation: str,
  permission: z.enum(['private', 'approved', 'unknown']).default('unknown'),
  split: z.enum(['train', 'test', 'reserve', 'reference', 'holdback']),
  start: z.int().nonnegative().optional(),
  end: positive.optional(),
  url: z.url({ protocol: /^https$/ }).optional(),
  locator: str.optional(),
  attribution: str.optional(),
  rights: str.optional(),
  aliases: z.array(str).default([]),
});
export const Manifest = z
  .strictObject({
    schemaVersion: z.literal(1),
    revision: str,
    splitRevision: str,
    profileVersion: str,
    synthetic: z.boolean(),
    packId: id,
    model: str,
    settings: str,
    documents: z.array(Document).nonempty(),
    limits: z
      .strictObject({
        minWords: positive.default(90),
        maxWords: positive.default(180),
        minParagraphs: positive.default(2),
        maxParagraphs: positive.default(3),
        perAuthor: positive.default(4),
      })
      .prefault({}),
    exclusions: z.array(str).default([]),
  })
  .refine(
    (m) =>
      unique(m.documents.map((d) => d.documentId)) &&
      m.limits.minWords <= m.limits.maxWords &&
      m.limits.minParagraphs <= m.limits.maxParagraphs,
  );
export const words = (s) =>
  s.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) ?? [];
export const paragraphs = (s) => s.trim().split(/\n[ \t]*\n+/);
export const sentences = (s) =>
  paragraphs(s).flatMap((p) =>
    p.split(/(?<!\b[A-Z]\.)(?<!\b(?:Mr|Dr|Mrs|Ms)\.)(?<=[.!?…][”’"']?)\s+/u),
  );
const norm = (s) => words(s.toLowerCase().replaceAll('’', "'"));
const grams = (a, n) =>
  new Set(a.slice(n - 1).map((_, i) => a.slice(i, i + n).join(' ')));
export function overlap(a, b, n = 8) {
  const left = norm(a),
    right = norm(b);
  const g = grams(left, n),
    h = grams(right, n);
  return [...g].some((x) => h.has(x)) || near(a, b);
}
function near(a, b) {
  const x = norm(a),
    y = norm(b);
  if (x.join(' ') === y.join(' ')) return true;
  const l = grams(x, 3),
    r = grams(y, 3);
  return (
    Math.min(l.size, r.size) > 0 &&
    [...l].filter((v) => r.has(v)).length >= 0.7 * Math.min(l.size, r.size)
  );
}
function summary(a) {
  const sorted = [...a].sort((x, y) => x - y);
  const [q1, median, q3] = [0.25, 0.5, 0.75].map(
    (q) => sorted[Math.floor(q * (a.length - 1))] ?? null,
  );
  return { count: a.length, q1, median, q3 };
}
function stats(text) {
  const w = norm(text),
    s = sentences(text),
    lengths = s.map((x) => words(x).length);
  const counts = Object.fromEntries(
    [...new Set([...text.matchAll(/\p{P}/gu)].map((m) => m[0]))].map((c) => [
      c,
      text.split(c).length - 1,
    ]),
  );
  for (const token of 'the and but for in of a an on to it he she they was were that'.split(
    ' ',
  ))
    counts[token] = w.filter((x) => x === token).length;
  counts.contractions = w.filter((x) =>
    /(n't|'re|'ll|'ve|'d|'m|'s)$/.test(x),
  ).length;
  return {
    words: w.length,
    sentences: summary(lengths),
    paragraphs: summary(paragraphs(text).map((x) => words(x).length)),
    changes: summary(lengths.slice(1).map((l, i) => Math.abs(l - lengths[i]))),
    openings: Object.entries(Object.groupBy(s, (x) => norm(x)[0]))
      .map(([key, v]) => [key, v.length])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8),
    counts,
    per1000: Object.fromEntries(
      Object.entries(counts).map(([k, n]) => [k, (1000 * n) / w.length]),
    ),
  };
}
export const Rule = z.strictObject({
  authorId: id,
  register: str,
  trigger: str,
  action: str,
  support: z.array(str).nonempty(),
  exceptions: z.array(str),
  paraphrase: str,
});
function load(d, base) {
  const raw = new TextDecoder('utf8', { fatal: true }).decode(
    readFileSync(resolve(base, d.path)),
  );
  check(
    (d.end ?? raw.length) <= raw.length &&
      (d.start ?? 0) < (d.end ?? raw.length),
    'Invalid offsets',
  );
  let text = raw.slice(d.start, d.end);
  const transformations = [];
  for (const [name, re, sub] of [
    ['line endings', /\r\n?/g, '\n'],
    ['front matter', /^---\n[\s\S]*?\n---\n/, ''],
    [
      'notes and navigation',
      /<!--[\s\S]*?-->|<nav\b[^>]*>[\s\S]*?<\/nav>|^(?:\[\^.+?\]:.*|\[?(?:editor.s note|navigation):.*|\[(?:next|previous|home)\]\(.*\))$/gim,
      '',
    ],
    ['outer whitespace', /^\s+|\s+$/g, ''],
  ]) {
    const next = text.replace(re, sub);
    if (next !== text)
      transformations.push({ name, before: hash(text), after: hash(next) });
    text = next;
  }
  check(words(text).length, 'Empty passage');
  return { ...d, text, sourceHash: hash(raw), transformations };
}
export function capture(input, base, rules = []) {
  const manifest = Manifest.parse(input);
  const docs = manifest.documents.map((d) => load(d, base));
  for (const [i, d] of docs.entries())
    for (const other of docs.slice(0, i)) {
      if (d.authorId === other.authorId)
        check(d.authorName === other.authorName, 'Author mismatch');
      const same = d.workId === other.workId;
      const split = (x) => (x.split === 'reserve' ? 'test' : x.split);
      if (split(d) !== split(other))
        check(!same && !overlap(d.text, other.text), 'Split leakage');
      else if (split(d) !== 'train') {
        check(!near(d.text, other.text), 'Duplicate excerpt');
        if (same)
          check(
            d.sourceHash === other.sourceHash &&
              ((d.end ?? Infinity) <= (other.start ?? 0) ||
                (other.end ?? Infinity) <= (d.start ?? 0)),
            'Unverified disjointness',
          );
      }
    }
  const training = docs.filter((d) => d.split === 'train');
  const index = training.flatMap((d) =>
    paragraphs(d.text).map((text, i) => ({
      span: d.documentId + ':' + (i + 1),
      text,
    })),
  );
  const reviewed = z.array(Rule).parse(rules);
  check(reviewed.every((r) => training.some((d) => d.authorId === r.authorId)));
  const profiles = Object.entries(
    Object.groupBy(training, (d) => d.authorId),
  ).map(([authorId, group]) => {
    const measured = group.map((d) => ({
      documentId: d.documentId,
      ...stats(d.text),
    }));
    const general = stats(group.map((d) => d.text).join('\n\n'));
    const candidates = reviewed.filter((r) => r.authorId === authorId);
    if (!candidates.length) {
      const short = index.filter(
        (x) =>
          group.some((d) => d.documentId === x.span.split(':')[0]) &&
          words(sentences(x.text)[0]).length <= general.sentences.median,
      );
      const evidence = short.length
        ? short
        : [index.find((x) => x.span === group[0].documentId + ':1')];
      candidates.push({
        authorId,
        register: '*',
        trigger: 'When opening a paragraph',
        action: short.length
          ? 'Consider a shorter opening sentence.'
          : 'Allow an extended first sentence.',
        support: evidence.map((x) => x.span),
        exceptions: index
          .filter(
            (x) =>
              !evidence.includes(x) &&
              group.some((d) => x.span.startsWith(d.documentId + ':')),
          )
          .map((x) => x.span),
        paraphrase:
          'Quantitative observation only. Qualitative review pending.',
      });
    }
    const enriched = candidates.map((r) => {
      const eligible = group.filter(
        (d) => r.register === '*' || d.register === r.register,
      );
      check(
        unique([...r.support, ...r.exceptions]) &&
          [...r.support, ...r.exceptions].every(
            (span) =>
              index.some((x) => x.span === span) &&
              eligible.some((d) => span.startsWith(d.documentId + ':')),
          ),
        'Unknown span',
      );
      const supporting = new Set(r.support.map((x) => x.split(':')[0])).size;
      return {
        ...r,
        supporting,
        eligible: eligible.length,
        label: supporting > 1 ? 'observed' : 'tentative',
      };
    });
    return {
      authorId,
      version: manifest.profileVersion,
      extraction: '1',
      general,
      measured,
      rules: enriched,
      warnings:
        new Set(group.map((d) => d.workId)).size < 2
          ? ['Provisional. Independent works needed.']
          : [],
    };
  });
  check(profiles.length, 'No training material');
  return { manifest, docs, profiles, index };
}
export function write(c, authorId, brief, draft) {
  const profile = c.profiles.find((p) => p.authorId === authorId);
  check(profile, 'Unknown author');
  const request = {
    instructions: 'Plan, draft, check and revise once. Return prose only.',
    brief: str.parse(brief),
    profile,
  };
  if (!draft) return request;
  return {
    draft: str.parse(draft),
    provenance: {
      authorId,
      profileVersion: profile.version,
      model: c.manifest.model,
      request,
      revision: c.manifest.revision,
      digest: hash(draft),
    },
  };
}
