// @vitest-environment happy-dom
import { afterEach, expect, test, vi } from 'vitest';
import { fixture } from '../src/lib/reverse/fixture';
import { Store } from '../src/lib/reverse/storage';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

test('a saved reveal is private to #play and resuming leaves the next passage unseen', async () => {
  vi.stubGlobal('navigator', {
    locks: { request: async (_: string, run: () => void) => run() },
  });
  const primary = { ...fixture, packId: 'new' };
  vi.stubGlobal('fetch', async (url: string) => ({
    json: async () => (url.endsWith('/fiction.json') ? fixture : primary),
  }));
  const store = await Store.open(fixture);
  await store.apply('start');
  await store.apply({ chosenSide: 'A', recognised: false });
  const round = store.state.active!.rounds[0];
  const item = fixture.items.find((i) => i.itemId === round.itemId)!;
  document.body.innerHTML = `
    <div id="notice"></div><section id="intro"><p id="sharing"><input id="share-game" type="checkbox"></p><button id="begin"></button>
      <button id="switch-edition" hidden></button></section>
    <template id="choices"><form><fieldset id="choose"><input id="confidence"><output></output>
      </fieldset></form></template>
    <section id="play" hidden><div id="stage"></div><button id="stop-sharing"></button></section>
    <details id="privacy"><button id="clear"></button><button id="erase"></button></details>`;
  const { start } = await import('../src/lib/reverse/game');
  await start();
  expect(document.querySelector('#begin')?.textContent).toBe('Resume fiction game');
  expect(document.querySelector('.sheet')).toBeNull();
  document.querySelector('button')!.click();
  await vi.waitFor(() => expect(document.querySelector('.sheet footer a')).toBeTruthy());
  const reference = document.querySelector('.sheet footer')!;
  expect(reference.parentElement?.textContent).toContain(item.original.join(' '));
  expect(reference.querySelector('a')?.href).toBe(item.url);
  for (const text of ['Synthetic reference', item.title, item.authorName, item.locator])
    expect(reference.textContent).toContain(text);
  location.hash = 'intro';
  await vi.waitFor(() => expect(document.querySelector('.sheet')).toBeNull());
  expect((await Store.open(fixture)).state.seen).toHaveLength(1);
  const change = document.querySelector<HTMLButtonElement>('#switch-edition')!;
  expect(change.hidden).toBe(false);
  const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
  vi.stubGlobal('confirm', confirm);
  change.click();
  expect((await Store.open(fixture)).state).toEqual(store.state);
  change.click();
  await vi.waitFor(() => expect(location.hash).toBe('#play'));
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(change.hidden).toBe(true);
  const switched = await Store.open(primary);
  expect(switched.state.active?.packId).toBe(primary.packId);
  expect(switched.state.seen).toContain(round.excerptId);
});
