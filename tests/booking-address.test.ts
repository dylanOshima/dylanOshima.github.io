// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { groupSlots } from '../src/lib/booking/model';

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
  document.body.innerHTML = source.slice(source.indexOf('</Fragment>') + '</Fragment>'.length, source.indexOf('</Base>'));
  const calendar = {
    timeZone: 'Europe/London', title: 'Mentoring', durationMinutes: 45,
    slots: ['2026-12-28T17:00:00Z', '2027-01-05T17:00:00Z', '2027-01-06T17:00:00Z'],
  };
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json(calendar))
    .mockResolvedValueOnce(Response.json({ error: 'slot_taken' }, { status: 409 }))
    .mockResolvedValueOnce(Response.json(calendar))
    .mockResolvedValueOnce(Response.json({ error: 'too_many' }, { status: 429 }))
    .mockResolvedValueOnce(Response.json({ status: 'pending' }, { status: 202 }));
  const element = (selector: string) => document.querySelector<HTMLElement>(selector)!;
  const button = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!;
  vi.stubGlobal('fetch', fetch);
  try {
    await import('../src/lib/booking/page');
    await vi.waitFor(() => expect(document.title).toBe('Mentoring'));
    expect(location.href).toBe(original);
    expect(button('#prev').disabled).toBe(true);
    expect(element('#duration').textContent).toBe('45 min');
    expect(element('#lengths').hidden).toBe(true);
    button('#times button').click();
    expect(element('#details').hidden).toBe(true);
    button('#next').click();
    expect(button('#next').disabled).toBe(true);
    expect(element('#month').textContent).toBe('January 2027');
    expect(document.querySelector('.next-time')).toBeNull();
    button('#times button').click();
    button('.next-time').click();
    expect(document.activeElement?.id).toBe('details-title');
    const name = document.querySelector<HTMLInputElement>('#name')!;
    name.value = 'Taylor';
    button('#back').click();
    expect(document.activeElement).toBe(button('#times [aria-pressed=true]'));
    expect(element('#summary').hidden).toBe(true);
    button('#days [aria-pressed=false]').click();
    expect(document.querySelector('.next-time')).toBeNull();
    button('#times button').click();
    button('.next-time').click();
    expect(name.value).toBe('Taylor');
    expect(fetch).toHaveBeenCalledTimes(1);
    document.querySelector<HTMLInputElement>('#email')!.value = 'guest@example.com';
    const send = button('#send');
    send.click();
    // Even a cached calendar must not offer the rejected instant again.
    await vi.waitFor(() => expect(element('#month').textContent).toBe('December 2026'));
    expect(element('#failure').textContent).toContain('no longer available');
    expect(JSON.parse(fetch.mock.calls[1][1].body).start).toBe('2027-01-06T17:00:00Z');
    button('#next').click();
    expect(document.querySelectorAll('#days button[aria-pressed]')).toHaveLength(1);
    button('#times button').click();
    button('.next-time').click();
    expect(name.value).toBe('Taylor');
    send.click();
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('failure'));
    expect(location.href).toBe(original);
    expect(JSON.parse(fetch.mock.calls[3][1].body).start).toBe('2027-01-05T17:00:00Z');
    send.click();
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('success'));
    expect(location.href).toBe(original);
    expect(document.body.textContent).not.toContain(location.hash.slice(1));

    // A public request may choose a shorter length even if the same start was
    // refused for an hour. Switching duration must not require a calendar fetch.
    const flexible = {
      timeZone: 'Europe/London', durationMinutes: 30, slots: [],
      alternatives: [
        { durationMinutes: 15, slots: calendar.slots },
        { durationMinutes: 60, slots: calendar.slots },
      ],
    };
    fetch.mockResolvedValueOnce(Response.json(flexible))
      .mockResolvedValueOnce(Response.json({ error: 'slot_taken' }, { status: 409 }))
      .mockResolvedValueOnce(Response.json(flexible))
      .mockResolvedValueOnce(Response.json({ status: 'pending' }, { status: 202 }));
    location.hash = '';
    await vi.waitFor(() => expect(element('#lengths').hidden).toBe(false));
    expect(element('#lengths [aria-pressed=true]').textContent).toBe('30 min');
    expect(element('form').hidden).toBe(true);
    const choose = (minutes: number) => button('#lengths button[value="' + minutes + '"]').click();
    choose(15);
    button('#next').click();
    button('#times button').click();
    choose(60);
    expect(element('#month').textContent).toBe('January 2027');
    expect(document.querySelector('.next-time')).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(6);
    button('#times button').click();
    button('.next-time').click();
    const summary = (minutes: number) =>
      [...groupSlots([calendar.slots[1]], minutes, Intl.DateTimeFormat().resolvedOptions().timeZone).values()][0][0].summary;
    expect(element('#summary').textContent).toBe(summary(60));
    expect(element('#lengths').hidden).toBe(true);
    name.value = 'Taylor';
    document.querySelector<HTMLInputElement>('#email')!.value = 'guest@example.com';
    send.click();
    await vi.waitFor(() => expect(element('#failure').textContent).toContain('no longer available'));
    expect(JSON.parse(fetch.mock.calls[6][1].body).durationMinutes).toBe(60);
    expect(element('#lengths [aria-pressed=true]').textContent).toBe('1 hr');
    choose(15);
    button('#next').click();
    button('#times button').click();
    button('.next-time').click();
    expect(name.value).toBe('Taylor');
    send.click();
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('success'));
    expect(JSON.parse(fetch.mock.calls[8][1].body)).toMatchObject({ durationMinutes: 15, start: calendar.slots[1] });
    expect(element('#chosen').textContent).toBe(summary(15));
  } finally {
    vi.unstubAllGlobals();
  }
});
