// @vitest-environment happy-dom
import { expect, test, vi } from 'vitest';
import { fixture } from '../src/lib/reverse/fixture';
import { Store } from '../src/lib/reverse/storage';
import { update, type State } from '../src/lib/reverse/state';
import { describeHits, scorecard, review } from '../src/lib/reverse/results';

function finish(hits: number[]) {
  let state: State = update(fixture, {}, 'start');
  for (const { robotSide, authorId } of state.active!.order) {
    const hit = hits[Number(authorId.slice(1))]-- > 0;
    state = update(fixture, state, {
      chosenSide: hit ? robotSide : robotSide === 'A' ? 'B' : 'A',
      recognised: true,
      confidence: 80,
      note: '<b>private</b>',
    });
    state = update(fixture, state, 'next');
  }
  return state.active!;
}

test.each([
  [[0, 0, 0], 'No imitations'],
  [[4, 4, 4], 'Every imitation'],
  [[2, 2, 2], 'Even across'],
  [[3, 1, 3], 'Test voice 1 and Test voice 3'],
  [[1, 4, 2], 'Test voice 2'],
] as const)('scores by author %j', (hits, insight) => {
  const card = scorecard(fixture, finish([...hits]), () => {});
  expect(card.querySelector('h2')?.textContent).toContain(hits.reduce<number>((a, b) => a + b, 0) + ' / 12');
  expect(card.querySelector('.insight')?.textContent).toContain(insight);
  expect(card.querySelectorAll('.tally li')).toHaveLength(12);
  expect([...card.querySelectorAll('.authors li')].map((li) => li.textContent)).toEqual(
    hits.map((n, i) => 'Test voice ' + (i + 1) + ' ' + n + ' / 4'),
  );
});

test('review steps through the saved order and renders private text literally', () => {
  const active = finish([3, 1, 2]);
  const page = review(fixture, active);
  const buttons = page.querySelectorAll<HTMLButtonElement>('nav button');
  expect(buttons).toHaveLength(12);
  for (const [i, round] of active.rounds.entries()) {
    buttons[i].click();
    expect(buttons[i].getAttribute('aria-current')).toBe('step');
    const item = fixture.items.find((item) => item.itemId === round.itemId)!;
    const text = page.querySelector('article')!.textContent;
    for (const part of [
      item.original[0],
      item.variants[round.arm].paragraphs[0],
      '<b>private</b>',
      '80%',
      item.title,
    ])
      expect(text).toContain(part);
  }
  buttons[11].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
  expect(buttons[10].getAttribute('aria-current')).toBe('step');
});

test('early review cannot start a session or bypass the last reveal', async () => {
  vi.stubGlobal('navigator', { locks: { request: async (_: string, run: () => void) => run() } });
  vi.stubGlobal('fetch', async () => ({ json: async () => fixture }));
  document.body.innerHTML =
    '<div id="notice"></div><section id="intro"><p id="sharing"><input id="share-game" type="checkbox"></p><button id="begin"></button></section><section id="play" hidden><div id="stage"></div><button id="stop-sharing"></button></section><details id="privacy"><button id="clear"></button><button id="erase"></button></details>';
  history.replaceState(null, '', '#review');
  const { start } = await import('../src/lib/reverse/game');
  await start();
  expect(location.hash).toBe('#intro');
  const store = await Store.open(fixture);
  expect(store.state.seen).toBeUndefined();
  await store.apply('start');
  for (let i = 0; i < 12; i++) {
    if (i) await store.apply('next');
    await store.apply({ chosenSide: 'A', recognised: false });
  }
  location.hash = 'review';
  await vi.waitFor(() => expect(location.hash).toBe('#play'));
  expect(document.querySelector('#review')).toBeNull();
  expect(document.querySelector('.sheet')).toBeTruthy();
  document.querySelector<HTMLButtonElement>('#stage > button')!.click();
  await vi.waitFor(() => expect(document.querySelector('#scorecard')).toBeTruthy());
  location.hash = 'review';
  await vi.waitFor(() => expect(document.querySelector('#review article')).toBeTruthy());
  vi.unstubAllGlobals();
  localStorage.clear();
});

test('a five-way tie stays short for a six-writer game', () => {
  const authors = [2, 2, 2, 2, 2, 1].map((hits, i) => ({ name: 'Writer ' + i, hits }));
  expect(describeHits(authors)).toBe('You spotted both imitations for 5 of 6 writers.');
});
