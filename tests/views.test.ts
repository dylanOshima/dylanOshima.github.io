// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { articleIn, countView } from '../src/lib/views/count';

const fetch = vi.fn();
let visibility: string;
const set = (target: object, key: string, value: unknown) => Object.defineProperty(target, key, { value, configurable: true });

beforeEach(() => {
  fetch.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetch);
  localStorage.clear();
  visibility = 'visible';
  Object.defineProperty(document, 'visibilityState', { get: () => visibility, configurable: true });
  set(navigator, 'webdriver', false);
  set(navigator, 'doNotTrack', null);
  set(navigator, 'globalPrivacyControl', undefined);
  history.replaceState(null, '', '/blog/hello-world/');
});
afterEach(() => vi.unstubAllGlobals());

it('sends the article name once, and nothing else from the address', () => {
  history.replaceState(null, '', '/blog/hello-world/?utm_source=x&code=secret#part');
  countView();
  document.dispatchEvent(new Event('visibilitychange'));
  expect(fetch).toHaveBeenCalledTimes(1);
  const [url, init] = fetch.mock.calls[0]!;
  expect(url).toBe('/api/views');
  expect(init.body).toBe('{"article":"hello-world"}');
  expect(init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' });
  expect(JSON.stringify(fetch.mock.calls)).not.toMatch(/secret|utm|part/);
});

it('never sends from any other page', () => {
  for (const path of ['/', '/blog/', '/blog', '/privacy/', '/lab/x/', '/blog/a/b/', '/blog/%E0%A4%A/', '/book/#' + 'a'.repeat(22)]) {
    history.replaceState(null, '', path);
    countView();
  }
  expect(fetch).not.toHaveBeenCalled();
  expect(articleIn('/blog/caf%C3%A9/')).toBe('café');
});

it('waits until the page is on screen, then counts once', () => {
  visibility = 'hidden';
  countView();
  document.dispatchEvent(new Event('visibilitychange'));
  expect(fetch).not.toHaveBeenCalled();
  visibility = 'visible';
  document.dispatchEvent(new Event('visibilitychange'));
  document.dispatchEvent(new Event('visibilitychange'));
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('does not count a visitor who said no or whose browser asks not to be tracked', () => {
  localStorage.setItem('count-views', 'no');
  countView();
  localStorage.clear();
  set(navigator, 'doNotTrack', '1');
  countView();
  set(navigator, 'doNotTrack', null);
  set(navigator, 'globalPrivacyControl', true);
  countView();
  set(navigator, 'globalPrivacyControl', false);
  set(navigator, 'webdriver', true);
  countView();
  set(navigator, 'webdriver', false);
  vi.stubGlobal('localStorage', { getItem() { throw new Error('blocked'); } });
  countView();
  expect(fetch).not.toHaveBeenCalled();
});

it('stays quiet when the counter cannot be reached', async () => {
  const unhandled = vi.fn();
  process.on('unhandledRejection', unhandled);
  fetch.mockRejectedValue(new TypeError('network'));
  countView();
  await new Promise((resolve) => setTimeout(resolve, 10));
  process.off('unhandledRejection', unhandled);
  expect(unhandled).not.toHaveBeenCalled();
});

it('is loaded by the article layout only', () => {
  expect(readFileSync('src/pages/book.astro', 'utf8')).not.toMatch(/views/i);
});
