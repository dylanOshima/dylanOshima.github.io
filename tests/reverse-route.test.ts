// @vitest-environment happy-dom
import { afterEach, expect, test, vi } from 'vitest';
import { fixture } from '../src/lib/reverse/fixture';
import { Store } from '../src/lib/reverse/storage';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

test('a saved reveal is private to #play and resuming leaves the next passage unseen', async () => {
  vi.stubGlobal('navigator', { locks: { request: async (_: string, run: () => void) => run() } });
  vi.stubGlobal('fetch', async () => ({ json: async () => fixture }));
  const store = await Store.open(fixture);
  await store.apply('start');
  await store.apply({ chosenSide: 'A', recognised: false });
  const round = store.state.active!.rounds[0];
  const item = fixture.items.find((i) => i.itemId === round.itemId)!;
  document.body.innerHTML = `
    <div id="notice"></div><section id="intro"><button id="begin"></button></section>
    <section id="play" hidden><div id="stage"></div></section>
    <details id="privacy"><button id="clear"></button><button id="erase"></button></details>`;
  const { start } = await import('../src/lib/reverse/game');
  await start();
  expect(document.querySelector('#begin')?.textContent).toBe('Resume');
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
});
