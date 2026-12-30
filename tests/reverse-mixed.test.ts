import { expect, test } from 'vitest';
import { PublicPack } from '../skills/capture-writing-style/public.mjs';
import { fixture } from '../src/lib/reverse/fixture';
import { restore, update } from '../src/lib/reverse/state';

test('mixed schedules balance both arms per author even on restore', () => {
  const pack = structuredClone(fixture);
  pack.items.forEach((item, index) => {
    item.authorName = item.authorId = 'writer' + Math.floor(index / 2);
  });
  PublicPack.parse(pack);
  const state = update(pack, {}, 'start');
  const order = state.active!.order;
  for (const item of pack.items) {
    expect(order.filter(r => r.authorId === item.authorId).map(r => r.arm).sort()).toEqual(['brief', 'profile']);
  }
  expect(restore(pack, JSON.stringify(state))).toEqual(state);
  const row = order.find(r => r.arm === 'profile')!;
  row.arm = 'brief';
  row.runId = pack.items.find(i => i.itemId === row.itemId)!.variants.brief.runId;
  delete row.profileVersion;
  expect(() => restore(pack, JSON.stringify(state))).toThrow();
  pack.items[0].authorName = pack.items[0].authorId = 'writer1';
  expect(PublicPack.safeParse(pack).success).toBe(false);
});
