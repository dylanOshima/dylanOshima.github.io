import { z } from 'zod';

const object = z.strictObject;
const text = z
  .string()
  .regex(/\S/)
  .refine((s) => !/<\/?[a-z][^>]*>/i.test(s));
const id = z.string().regex(/^[a-zA-Z0-9_.-]+$/);
const paragraphs = z.array(text).nonempty();
const variant = { runId: id, paragraphs };
const item = object({
  itemId: id,
  excerptId: id,
  authorId: id,
  authorName: text,
  workId: id,
  title: text,
  edition: text,
  locator: text,
  attribution: text,
  rights: text,
  url: z.url({ protocol: /^https$/ }).refine((s) => {
    const u = URL.parse(s);
    return u && !u.username && !u.password;
  }),
  approved: z.literal(true),
  original: paragraphs,
  variants: object({ brief: object(variant), profile: object({ ...variant, profileVersion: text }) }),
});
const header = { schemaVersion: z.literal(1), packId: id, revision: text, model: text };
const unique = (values) => new Set(values).size === values.length;
const groups = (rows) => Object.values(Object.groupBy(rows, (r) => r.authorId));
function balanced(rows, validGroup) {
  const authors = groups(rows);
  return [3, 6].includes(authors.length) &&
    authors.every(g => g.length === 12 / authors.length && validGroup(g));
}
export const PublicPack = object({
  ...header,
  generatedAt: z.iso.datetime(),
  methodNotes: text,
  synthetic: z.boolean(),
  items: z.array(item).length(12),
}).refine(
  ({ items }) =>
    unique(items.map((i) => i.itemId)) &&
    unique(items.map((i) => i.excerptId)) &&
    unique(items.flatMap((i) => Object.values(i.variants).map((v) => v.runId))) &&
    balanced(items, (g) => g.every((i) => i.authorName === g[0].authorName)) &&
    items.every((i) => Object.values(i.variants).every((v) => v.paragraphs.length === i.original.length)),
);

function count(rows) {
  const hits = rows.filter((r) => r.chosenSide === r.robotSide).length;
  return { hits, total: rows.length };
}

export function score(rounds, mode) {
  function analysis(rows) {
    function arm(name) {
      const subset = rows.filter((r) => r.arm === name);
      return {
        ...count(subset),
        recognised: subset.filter((r) => r.recognised).length,
        repeat: subset.filter((r) => r.exposure === 'repeat').length,
        unknown: subset.filter((r) => r.exposure === 'unknown').length,
        authors: groups(rounds).map(([{ authorId }]) => ({
          authorId,
          ...count(subset.filter((r) => r.authorId === authorId)),
        })),
      };
    }
    const brief = arm('brief'),
      profile = arm('profile');
    return {
      ...count(rows),
      brief,
      profile,
      ...(brief.total && profile.total
        ? { delta: 100 * (brief.hits / brief.total - profile.hits / profile.total) }
        : {}),
    };
  }
  const first = rounds.filter((r) => mode === 'scored' && r.exposure === 'first');
  return {
    game: analysis(rounds),
    primary: analysis(first),
    sensitivity: analysis(first.filter((r) => !r.recognised)),
  };
}

const side = z.enum(['A', 'B']);
export const Round = object({
  itemId: id,
  excerptId: id,
  authorId: id,
  arm: z.enum(['brief', 'profile']),
  runId: id,
  profileVersion: text.optional(),
  robotSide: side,
  chosenSide: side,
  recognised: z.boolean(),
  exposure: z.enum(['first', 'repeat', 'unknown']),
  confidence: z.int().min(50).max(100).optional(),
  note: z.string().max(4000).optional(),
  displayedAt: z.iso.datetime(),
  committedAt: z.iso.datetime(),
}).refine(
  (r) =>
    (r.arm === 'profile') === (r.profileVersion !== undefined) &&
    Date.parse(r.displayedAt) <= Date.parse(r.committedAt),
);

const n = z.int().nonnegative();
const counts = { hits: n, total: n };
const armStats = object({
  ...counts,
  recognised: n,
  repeat: n,
  unknown: n,
  authors: z.array(object({ authorId: id, ...counts })),
});
const analysis = object({ ...counts, brief: armStats, profile: armStats, delta: z.number().optional() });
export const Session = object({
  ...header,
  sessionId: id,
  mode: z.enum(['practice', 'scored']),
  startedAt: z.iso.datetime(),
  completedAt: z.iso.datetime(),
  rounds: z.array(Round).length(12),
  scores: object({ game: analysis, primary: analysis, sensitivity: analysis }),
}).refine(
  (s) =>
    unique(s.rounds.map((r) => r.itemId)) &&
    unique(s.rounds.map((r) => r.excerptId)) &&
    unique(s.rounds.map((r) => r.runId)) &&
    balanced(s.rounds, (g) => g.filter((r) => r.arm === 'brief').length === g.length / 2) &&
    s.rounds.every(
      (r, i) => Date.parse(r.displayedAt) >= Date.parse(s.rounds[i - 1]?.committedAt ?? s.startedAt),
    ) &&
    Date.parse(s.completedAt) >= Date.parse(s.rounds.at(-1).committedAt) &&
    JSON.stringify(s.scores) === JSON.stringify(score(s.rounds, s.mode)),
);

export function validateSession(session, pack) {
  const s = Session.parse(session);
  const p = PublicPack.parse(pack);
  if (
    s.packId !== p.packId ||
    s.revision !== p.revision ||
    s.model !== p.model ||
    (p.synthetic && s.mode !== 'practice') ||
    !s.rounds.every((r) => {
      const i = p.items.find((i) => i.itemId === r.itemId);
      return (
        i &&
        i.authorId === r.authorId &&
        i.excerptId === r.excerptId &&
        i.variants[r.arm].runId === r.runId &&
        i.variants[r.arm].profileVersion === r.profileVersion
      );
    })
  )
    throw new Error('Session does not match edition');
  return s;
}
