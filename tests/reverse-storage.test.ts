// @vitest-environment happy-dom
import { afterEach, expect, test, vi } from 'vitest';
import { Store } from '../src/lib/reverse/storage';
import { fixture } from '../src/lib/reverse/fixture';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

test('a stale commit reloads the winning answer and preserves that display', async () => {
  vi.stubGlobal('navigator', { locks: { request: async (_: string, run: () => void) => run() } });
  const a = await Store.open(fixture);
  await a.apply('start');
  const b = await Store.open(fixture);
  await Promise.all([
    a.apply({ chosenSide: 'A', recognised: false }),
    b.apply({ chosenSide: 'B', recognised: true }),
  ]);
  expect(b.stale).toBe(true);
  expect(a.state.active!.rounds).toHaveLength(1);
  expect(b.state).toEqual(a.state);
  expect((await Store.open(fixture)).state).toEqual(a.state);
  expect(b.state.active!.reveal).toBe(true);
  expect(b.state.seen).toHaveLength(1);
  await a.apply('next');
  await a.apply({ chosenSide: 'B', recognised: false });
  await b.apply('next');
  expect(b.stale).toBe(true);
  expect(b.state).toEqual(a.state);
  expect(b.state.seen).toHaveLength(2);
  expect(b.state.active!.reveal).toBe(true);
  const altered = structuredClone(fixture);
  altered.items[0].original[0] += ' Different content.';
  expect((await Store.open(altered)).conflict).toBe(true);
});

test('storage failure falls back to unknown history', async () => {
  vi.stubGlobal('navigator', {
    locks: {
      request: async () => {
        throw Error('blocked');
      },
    },
  });
  const store = await Store.open(fixture);
  await store.apply('start');
  expect(store.persistent).toBe(false);
  expect(store.state.active!.current?.exposure).toBe('unknown');
});

test('resume a fiction reveal, then switch once without forgetting seen excerpts', async () => {
  vi.stubGlobal('navigator', { locks: { request: async (_: string, run: () => void) => run() } });
  const old = await Store.open(fixture);
  await old.apply('start');
  await old.apply({ chosenSide: 'B', recognised: false, note: 'saved' });
  const current = structuredClone(fixture);
  current.packId = 'current';
  for (const item of current.items) item.excerptId += '-new';
  const resumed = await Store.open(current, fixture);
  const other = await Store.open(current, fixture);
  expect(resumed.pack).toBe(fixture);
  expect(resumed.state).toEqual(old.state);
  await resumed.apply('start');
  expect(resumed.pack).toBe(current);
  expect(resumed.state.active?.rounds).toEqual([]);
  expect(resumed.state.seen).toHaveLength(2);
  expect(resumed.state.seen).toContain(old.state.seen![0]);
  await other.apply('start');
  expect(other.stale).toBe(true);
  expect(other.pack).toBe(current);
  expect(other.state).toEqual(resumed.state);
  expect((await Store.open(current)).state).toEqual(resumed.state);
});
