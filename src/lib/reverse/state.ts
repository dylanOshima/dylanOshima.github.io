import { z } from 'zod';
import { Round, PublicPack, score, validateSession } from '../../../skills/capture-writing-style/public.mjs';

export type Pack = z.infer<typeof PublicPack>;
export type Answer = Pick<z.infer<typeof Round>, 'chosenSide' | 'recognised' | 'confidence' | 'note'>;
const assignment = z.strictObject({
  itemId: z.string(),
  authorId: z.string(),
  excerptId: z.string(),
  runId: z.string(),
  arm: z.enum(['brief', 'profile']),
  robotSide: z.enum(['A', 'B']),
  profileVersion: z.string().optional(),
});
const display = z.strictObject({
  displayedAt: z.iso.datetime(),
  exposure: z.enum(['first', 'repeat', 'unknown']),
});
const activeSchema = z.strictObject({
  sessionId: z.uuid(),
  packId: z.string(),
  revision: z.string(),
  startedAt: z.iso.datetime(),
  mode: z.enum(['scored', 'practice']),
  order: z.array(assignment).length(12),
  rounds: z.array(Round).max(12),
  current: display.optional(),
  reveal: z.literal(true).optional(),
});
const ledger = z.strictObject({
  seen: z.array(z.string()).optional(),
  active: z.unknown().optional(),
});
export type Active = z.infer<typeof activeSchema>;
export type State = { seen?: string[]; active?: Active };
export type Action = 'next' | 'start' | 'practice' | 'clear' | 'erase' | Answer;

export function canShare(active: Active) {
  return active.mode === 'scored' && active.current?.exposure === 'first';
}

export function schedule(pack: Pack, random = Math.random) {
  function shuffle<T>(items: T[]) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }
  return shuffle(
    [...new Set(pack.items.map((i) => i.authorId))].flatMap((authorId) =>
      shuffle(pack.items.filter((i) => i.authorId === authorId)).map(
        ({ itemId, excerptId, variants }, index, group) => {
          const arm = index < group.length / 2 ? 'brief' : 'profile';
          return assignment.parse({
            itemId,
            authorId,
            excerptId,
            arm,
            runId: variants[arm].runId,
            ...(arm === 'profile' ? { profileVersion: variants.profile.profileVersion } : {}),
            robotSide: random() < 0.5 ? 'A' : 'B',
          });
        },
      ),
    ),
  );
}

export function download(pack: Pack, active: Active) {
  const { order, current, reveal, ...session } = active;
  return validateSession(
    {
      ...session,
      schemaVersion: 1,
      model: pack.model,
      completedAt: session.rounds.at(-1)?.committedAt,
      scores: score(session.rounds, session.mode),
    },
    pack,
  );
}

export function restore(pack: Pack, raw: string | null): State {
  const { seen, active: value } = ledger.parse(JSON.parse(raw ?? '{}'));
  if (value === undefined) return { seen };
  const active = activeSchema.parse(value);
  const { order, rounds, current } = active;
  // Validate even unplayed assignments against the complete session contract.
  const reading = !active.reveal && rounds.length < order.length;
  if (
    !!current !== reading ||
    (active.reveal && !rounds.length) ||
    order.some((row, index) => {
      const round = rounds[index];
      return (
        (index < rounds.length + Number(!!current) && !seen?.includes(row.excerptId)) ||
        (round && Object.entries(row).some(([key, v]) => round[key as keyof typeof round] !== v))
      );
    })
  )
    throw Error('Invalid progress');
  const time = current?.displayedAt ?? rounds.at(-1)!.committedAt;
  download(pack, {
    ...active,
    rounds: order.map(
      (row, index) =>
        rounds[index] ?? {
          ...row,
          chosenSide: 'A',
          recognised: false,
          displayedAt: time,
          committedAt: time,
          exposure: 'unknown',
        },
    ),
  });
  return { seen, active };
}

export function update(pack: Pack, state: State, action: Action, local = true): State {
  if (action === 'erase') return {};
  const seen = new Set(state.seen);
  if (action === 'clear') return { seen: [...seen] };
  const now = new Date().toISOString();
  let active: Active;
  if (action === 'next') {
    if (!state.active?.reveal) throw Error('No answer to advance from');
    active = { ...state.active };
    delete active.reveal;
  } else if (typeof action === 'string') {
    active = {
      packId: pack.packId,
      revision: pack.revision,
      sessionId: crypto.randomUUID(),
      mode: pack.synthetic || action === 'practice' ? 'practice' : 'scored',
      startedAt: now,
      order: schedule(pack),
      rounds: [],
    };
  } else {
    const a = state.active!;
    if (!a.current) throw Error('No open question');
    const round = Round.parse({
      ...a.order[a.rounds.length],
      ...a.current,
      ...action,
      committedAt: now,
    });
    const { current, ...session } = a;
    return {
      ...state,
      active: { ...session, rounds: [...a.rounds, round], reveal: true },
    };
  }
  const next = active.order[active.rounds.length];
  if (next) {
    active.current = {
      displayedAt: now,
      exposure: !local ? 'unknown' : seen.has(next.excerptId) ? 'repeat' : 'first',
    };
    seen.add(next.excerptId);
  } else delete active.current;
  return { seen: [...seen], active };
}
