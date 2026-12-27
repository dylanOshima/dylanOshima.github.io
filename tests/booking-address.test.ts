// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';

vi.mock('../src/lib/booking/challenge', () => ({
  challenge: (_host: HTMLElement, update: (state: string, token: string) => void) => ({
    clear() {},
    load() { update('ready', 'first'); },
    reset() { update('ready', 'second'); },
  }),
}));

it('keeps a reusable address through loading, a failed request and success', async () => {
  const address = '/book/#' + 'a'.repeat(22);
  history.replaceState(null, '', address);
  const original = location.href;
  // Mount the page's static controls without the Astro layout or external scripts.
  const source = readFileSync('src/pages/book.astro', 'utf8');
  document.body.innerHTML = source.slice(source.indexOf('<h1'), source.indexOf('</Base>'));
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({
      timeZone: 'Europe/London', title: 'Mentoring', durationMinutes: 45,
      slots: ['2027-01-05T17:00:00Z'],
    }))
    .mockResolvedValueOnce(Response.json({ error: 'too_many' }, { status: 429 }))
    .mockResolvedValueOnce(Response.json({ status: 'pending' }, { status: 202 }));
  // happy-dom doesn't implement the browser's Option(text, value) constructor.
  vi.stubGlobal('Option', function (text: string, value: string) {
    return Object.assign(document.createElement('option'), { text, value, selected: true });
  });
  vi.stubGlobal('fetch', fetch);
  try {
    await import('../src/lib/booking/page');
    await vi.waitFor(() => expect(document.title).toBe('Mentoring'));
    expect(location.href).toBe(original);
    document.querySelector<HTMLInputElement>('#times input')!.click();
    document.querySelector<HTMLInputElement>('#name')!.value = 'Taylor';
    document.querySelector<HTMLInputElement>('#email')!.value = 'guest@example.com';
    const send = document.querySelector<HTMLButtonElement>('#send')!;
    send.click();
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('failure'));
    expect(location.href).toBe(original);
    send.click();
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('success'));
    expect(location.href).toBe(original);
    expect(document.body.textContent).not.toContain(location.hash.slice(1));
  } finally {
    vi.unstubAllGlobals();
  }
});
