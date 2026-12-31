// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { fixture } from '../src/lib/reverse/fixture';
import { download } from '../src/lib/reverse/state';
import { Store } from '../src/lib/reverse/storage';

const pack = { ...fixture, synthetic: false };
const locks = { request: async (_: string, run: () => void) => run() };
const send = vi.fn(async (_url: string, _options: RequestInit) => Response.json({ hits: 0, total: 0 }));
beforeEach(() => {
  vi.stubGlobal('navigator', { locks });
  vi.stubGlobal('fetch', send);
});
afterEach(() => {
  vi.unstubAllGlobals();
  send.mockClear();
  localStorage.clear();
});

async function answer(store: Store, correct = true) {
  const active = store.state.active!;
  const side = active.order[active.rounds.length].robotSide;
  await store.apply({
    chosenSide: correct ? side : side === 'A' ? 'B' : 'A',
    recognised: true,
    note: 'PRIVATE',
    confidence: 75,
  });
}

test.each([0, 8, 12])('shares %i on commit before results, once across tabs and reloads', async (hits) => {
  const game = await Store.open(pack);
  await game.apply('start', true);
  for (let i = 0; i < 11; i++) {
    await answer(game, i < hits);
    await game.apply('next');
  }
  expect(send).toHaveBeenCalledTimes(11);
  const resumed = await Store.open(pack);
  send.mockRejectedValueOnce(Error()).mockRejectedValueOnce(Error());
  await answer(resumed, hits === 12);
  await answer(game);
  expect(game.stale).toBe(true);
  expect(resumed.state.active?.reveal).toBe(true);
  expect(download(pack, resumed.state.active!).scores.game.hits).toBe(hits);
  const reload = await Store.open(pack);
  await reload.apply('resume');
  await reload.apply('next');
  await reload.apply('practice');
  await answer(reload);
  expect(send).toHaveBeenCalledTimes(13);
  expect(send).toHaveBeenCalledWith(
    '/api/labs/writer-detector/score?edition=1',
    expect.objectContaining({
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: String(hits),
    }),
  );
  expect(JSON.stringify(send.mock.calls)).not.toContain('PRIVATE');
});

test('default saves stay private and stopping sharing revokes it across tabs', async () => {
  const game = await Store.open(pack);
  await game.apply('start');
  await answer(await Store.open(pack));
  expect(send).not.toHaveBeenCalled();
  const fresh = await Store.open(pack);
  await fresh.apply('erase');
  await fresh.apply('start', true);
  const stale = await Store.open(pack);
  await fresh.apply('stop');
  await answer(stale);
  await answer(await Store.open(pack));
  expect(send).not.toHaveBeenCalled();
});

test('one repeat excludes that guess and the final score', async () => {
  const game = await Store.open(pack);
  await game.apply('start');
  await game.apply('clear');
  await game.apply('start', true);
  for (let i = 0; i < 12; i++) {
    await answer(game);
    await game.apply('next');
  }
  expect(send).toHaveBeenCalledTimes(11);
  expect(send.mock.calls.every(([url]) => url.startsWith('/api/guesses?'))).toBe(true);
});

test.each(['dnt', 'gpc', 'site', 'storage'])('checks %s at commit', async (signal) => {
  const game = await Store.open(pack);
  await game.apply('start', true);
  if (signal === 'site') localStorage.setItem('count-views', 'no');
  if (signal === 'dnt') vi.stubGlobal('navigator', { locks, doNotTrack: '1' });
  if (signal === 'gpc') vi.stubGlobal('navigator', { locks, globalPrivacyControl: true });
  if (signal === 'storage') vi.stubGlobal('navigator', {});
  await answer(game);
  expect(send).not.toHaveBeenCalled();
});

test('only Start consumes the checkbox, and stopping preserves the current draft', async () => {
  document.body.innerHTML = `
    <p id="notice"></p><section id="intro">
      <p id="sharing"><input type="checkbox" id="share-game" checked></p>
      <button id="begin"></button></section>
    <template id="choices"><form><fieldset id="choose"><input id="confidence"><output></output>
      <textarea></textarea></fieldset></form></template>
    <section id="play"><div id="stage"></div><button id="stop-sharing"></button></section>
    <details id="privacy"><button id="clear"></button><button id="erase"></button></details>`;
  vi.stubGlobal('fetch', async () => Response.json(pack));
  vi.stubGlobal('confirm', () => true);
  const { start } = await import('../src/lib/reverse/game');
  await start();
  const checkbox = document.querySelector<HTMLInputElement>('#share-game')!;
  expect(checkbox.checked).toBe(false);
  checkbox.click();
  location.hash = 'play';
  await vi.waitFor(() => expect(document.querySelector('textarea')).toBeTruthy());
  expect((await Store.open(pack)).sharing).toBe(false);
  document.querySelector<HTMLButtonElement>('#erase')!.click();
  await vi.waitFor(() => expect(location.hash).toBe('#intro'));
  checkbox.click();
  document.querySelector<HTMLButtonElement>('#begin')!.click();
  const stop = document.querySelector<HTMLButtonElement>('#stop-sharing')!;
  await vi.waitFor(() => expect(stop.hidden).toBe(false));
  expect((await Store.open(pack)).sharing).toBe(true);
  document.querySelector('textarea')!.value = 'draft';
  stop.click();
  await vi.waitFor(() => expect(stop.hidden).toBe(true));
  expect(document.querySelector('textarea')!.value).toBe('draft');
  expect((await Store.open(pack)).sharing).toBe(false);
});
