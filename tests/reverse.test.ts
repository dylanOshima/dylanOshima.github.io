import { expect, test } from 'vitest';
import { score, PublicPack } from '../skills/capture-writing-style/public.mjs';

test('score before rounding and keep recognised hits in primary', () => {
  const rounds = Array.from({ length: 12 }, (_, i) => ({
    arm: i < 6 ? 'brief' : 'profile',
    authorId: 'a',
    robotSide: 'A',
    chosenSide: i % 6 < 3 ? 'A' : 'B',
    exposure: 'first',
    recognised: i === 6 || i === 7,
  }));
  expect(score(rounds, 'scored').primary.delta).toBe(0);
  expect(score(rounds, 'scored').sensitivity.delta).toBe(25);
  rounds[3].chosenSide = rounds[4].chosenSide = 'A';
  rounds[8].chosenSide = 'B';
  expect(score(rounds, 'scored').game.hits).toBe(7);
  expect(score(rounds, 'scored').game.delta).toBeCloseTo(50);
  expect(score(rounds, 'practice').primary.delta).toBeUndefined();
  rounds.forEach((r) => (r.exposure = 'unknown'));
  expect(score(rounds, 'scored').primary.total).toBe(0);
});
test('reject incomplete pack', () => expect(PublicPack.safeParse({}).success).toBe(false));

import { fixture } from '../src/lib/reverse/fixture';
import { update, restore, download, schedule, canShare } from '../src/lib/reverse/state';
import { validateSession } from '../skills/capture-writing-style/public.mjs';
const pack = { ...fixture, synthetic: false };
test('schedule balances each author independently of side', () => {
  let seed = 42;
  for (let i = 0; i < 100; i++) {
    const rows = schedule(pack, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
    expect(new Set(rows.map((r) => r.itemId)).size).toBe(12);
    for (const author of new Set(rows.map((r) => r.authorId)))
      expect(rows.filter((r) => r.authorId === author && r.arm === 'brief')).toHaveLength(2);
  }
  for (const n of [0, 0.9])
    expect(schedule(pack, () => n).every((r) => r.robotSide === (n ? 'B' : 'A'))).toBe(true);
});
test('abandon, refresh, repack, erase, complete, reject altered results', () => {
  const first = update(pack, {}, 'start');
  expect(restore(pack, JSON.stringify(first))).toEqual(first);
  const changed = {
    ...pack,
    revision: '2',
    items: pack.items.map((i) => ({ ...i, itemId: 'new' + i.itemId })),
  };
  expect(() => restore(changed, JSON.stringify(first))).toThrow();
  let state = update(changed, first, 'clear');
  expect(state.seen).toContain(first.active!.order[0].excerptId);
  state = update(changed, state, 'start');
  for (let i = 0; i < 12; i++) {
    const seen = state.seen;
    state = update(changed, state, { chosenSide: 'A', recognised: false });
    expect(state.active!.reveal).toBe(true);
    expect(state.active!.current).toBeUndefined();
    expect(state.seen).toEqual(seen);
    expect(restore(changed, JSON.stringify(state))).toEqual(state);
    expect(() => update(changed, state, { chosenSide: 'B', recognised: true })).toThrow();
    state = update(changed, state, 'next');
    expect(state.active!.reveal).toBeUndefined();
    expect(Boolean(state.active!.current)).toBe(i < 11);
    expect(() => update(changed, state, 'next')).toThrow();
  }
  expect(restore(changed, JSON.stringify(state))).toEqual(state);
  const result = download(changed, state.active!);
  expect(result.rounds.some((r) => r.exposure === 'repeat')).toBe(true);
  expect(validateSession(JSON.parse(JSON.stringify(result)), changed)).toEqual(result);
  result.scores.game.hits++;
  expect(() => validateSession(result, changed)).toThrow();
  expect(update(pack, state, 'erase')).toEqual({});
});

test('score boundaries and empty denominators', () => {
  for (const hits of [0, 12]) {
    const rounds = schedule(pack).map((row) => ({
      ...row,
      exposure: 'first',
      recognised: true,
      chosenSide: hits ? row.robotSide : row.robotSide === 'A' ? 'B' : 'A',
    }));
    const scores = score(rounds, 'scored');
    expect(scores.game.hits).toBe(hits);
    expect(scores.primary.total).toBe(12);
    expect(scores.sensitivity.delta).toBeUndefined();
  }
});

test('reject extra fields, unsafe URLs, unapproved items and reused IDs', () => {
  for (const patch of [
    { privatePath: 'private' },
    { url: 'http://example.org/' },
    { approved: false },
    { excerptId: pack.items[1].excerptId },
    { original: [' '] },
  ]) {
    const altered = structuredClone(pack);
    Object.assign(altered.items[0], patch);
    expect(PublicPack.safeParse(altered).success).toBe(false);
  }
});

test('only open first views in scored games offer anonymous sharing', () => {
  const first = update(pack, {}, 'start');
  expect(canShare(first.active!)).toBe(true);
  expect(canShare(update(pack, {}, 'practice').active!)).toBe(false);
  expect(canShare(update(pack, {}, 'start', false).active!)).toBe(false);
  const seen = pack.items.map((item) => item.excerptId);
  expect(canShare(update(pack, { seen }, 'start').active!)).toBe(false);
  expect(canShare(update(pack, first, { chosenSide: 'A', recognised: false }).active!)).toBe(false);
});
