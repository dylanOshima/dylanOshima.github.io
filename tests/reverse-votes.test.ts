// @vitest-environment happy-dom
import { test, expect, vi, afterEach } from 'vitest';
import { showGuesses, totals } from '../src/lib/reverse/community';
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});
test('A/B totals depend on this reader’s random side', () => {
  expect(totals(3, 4, 'B', true)).toContain('A 1 (25%) · B 3 (75%)');
  expect(totals(3, 4, 'A', true)).toContain('A 3 (75%) · B 1 (25%)');
  expect(totals(0, 0, 'B', false)).toContain('No shared guesses');
  expect(() => totals(5, 1, 'A', false)).toThrow();
});
test('count only explicit consent, never include notes, session IDs or credentials', async () => {
  const node = document.createElement('p');
  const guess = {
    runId: 'item',
    chosenSide: 'B' as const,
    robotSide: 'A' as const,
    note: 'PRIVATE',
    sessionId: 'PRIVATE',
  };
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ hits: 0, total: 0 }));
  vi.stubGlobal('fetch', fetch);
  await showGuesses(node, guess, false);
  await showGuesses(node, guess, true);
  localStorage.setItem('count-views', 'no');
  await showGuesses(node, guess, true);
  localStorage.clear();
  vi.stubGlobal('navigator', { globalPrivacyControl: true });
  await showGuesses(node, guess, true);
  expect(fetch.mock.calls.map((c) => c[1].body)).toEqual([undefined, '0', undefined, undefined]);
  expect(JSON.stringify(fetch.mock.calls)).not.toContain('PRIVATE');
  expect(fetch.mock.calls[1][1]).toMatchObject({
    method: 'POST',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  fetch.mockRejectedValueOnce(Error());
  await showGuesses(node, guess, false);
  expect(node.textContent).toContain('unavailable');
});
