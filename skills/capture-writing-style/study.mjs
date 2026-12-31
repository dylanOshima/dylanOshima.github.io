import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { check, str, id, unique } from './capture.mjs';
import { Private } from './prepare.mjs';
import { validateSession } from './public.mjs';

const now = () => new Date().toISOString();
const side = z.enum(['A', 'B']);
export const Preference = z
  .strictObject({
    schemaVersion: z.literal(1),
    studyId: id,
    readerId: id,
    referenceId: id,
    targetId: id,
    examplesRunId: id,
    profileRunId: id,
    examplesSide: side,
    profileSide: side,
    choice: z.enum(['A', 'B', 'tie']),
    reason: str.optional(),
    editingEffort: str.optional(),
    exclusion: str.optional(),
    displayedAt: z.iso.datetime(),
    committedAt: z.iso.datetime(),
  })
  .refine(
    (r) =>
      r.profileSide !== r.examplesSide &&
      r.examplesRunId !== r.profileRunId &&
      r.referenceId !== r.targetId &&
      Date.parse(r.committedAt) >= Date.parse(r.displayedAt),
  );
function reference(p, item) {
  const target = p.manifest.documents.find(
    (d) => d.documentId === item.documentId,
  );
  const ref = p.manifest.documents.find(
    (d) =>
      d.authorId === target.authorId &&
      d.language === target.language &&
      d.register === target.register &&
      d.split === 'reference' &&
      d.workId !== target.workId,
  );
  check(ref, 'Independent reference needed');
  return ref;
}
export async function prefer(c, input, studyId, readerId, ask) {
  const p = Private.parse(input),
    rows = [];
  for (const item of p.items) {
    const ref = reference(p, item);
    const referenceText = p.sources.find(
      (d) => d.documentId === ref.documentId,
    ).text;
    const { examples, profile } = item.variants;
    const left = randomInt(2) === 0;
    const displayedAt = now();
    const answer = await ask({
      reference: referenceText,
      A: (left ? examples : profile).paragraphs,
      B: (left ? profile : examples).paragraphs,
    });
    rows.push(
      Preference.parse({
        ...answer,
        schemaVersion: 1,
        studyId,
        readerId,
        referenceId: ref.documentId,
        targetId: item.documentId,
        examplesRunId: examples.runId,
        profileRunId: profile.runId,
        examplesSide: left ? 'A' : 'B',
        profileSide: left ? 'B' : 'A',
        displayedAt,
        committedAt: now(),
      }),
    );
  }
  return rows;
}
function recurring(values) {
  return Object.entries(
    Object.groupBy(values.filter(Boolean), (s) => s.trim().toLowerCase()),
  )
    .filter(([, v]) => v.length > 1)
    .map(([text, v]) => ({ text, count: v.length }));
}
export function report(input, pack) {
  const p = Private.parse(pack);
  const rows = z.array(Preference).nonempty().parse(input);
  check(
    unique(rows.map((r) => r.targetId)) &&
      rows.length === p.items.length &&
      rows.every(
        (r) => r.readerId === rows[0].readerId && r.studyId === rows[0].studyId,
      ),
  );
  const grouped = Object.groupBy(rows, (r) => {
    const item = p.items.find((i) => i.documentId === r.targetId);
    check(
      item &&
        item.variants.profile.runId === r.profileRunId &&
        item.variants.examples.runId === r.examplesRunId,
    );
    const ref = reference(p, item);
    check(ref.documentId === r.referenceId);
    return ref.authorId;
  });
  return Object.fromEntries(
    Object.entries(grouped).map(([author, all]) => {
      const valid = all.filter((r) => !r.exclusion);
      return [
        author,
        {
          wins: valid.filter((r) => r.choice === r.profileSide).length,
          losses: valid.filter((r) => r.choice === r.examplesSide).length,
          ties: valid.filter((r) => r.choice === 'tie').length,
          exclusions: all.length - valid.length,
          edits: recurring(valid.map((r) => r.editingEffort)),
          reasons: recurring(valid.map((r) => r.reason)),
        },
      ];
    }),
  );
}
export function compare(pack, sessions) {
  const verified = sessions.map((s) => validateSession(s, pack));
  check(verified.length && unique(verified.map((s) => s.sessionId)));
  return verified.map(({ sessionId, mode, scores, rounds }) => {
    const tells = recurring(rounds.map((r) => r.note));
    return {
      sessionId,
      mode,
      scores,
      tells,
      proposals: tells.map(
        ({ text }) =>
          'Check training evidence and exceptions before adjusting rules for “' +
          text +
          '”.',
      ),
      limitations:
        'Small samples, familiarity, facts and chance affect detection. Detection does not establish imitation.',
    };
  });
}
