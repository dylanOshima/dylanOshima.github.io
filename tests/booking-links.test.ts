// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { bookingApi, readCode, watchMeeting } from '../src/lib/booking/link';

const first = 'a'.repeat(20) + '_-';
const second = 'b'.repeat(22);

afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/book/');
});

it('distinguishes public, private and malformed fragments', () => {
  expect(readCode('')).toBe('');
  expect(readCode('#' + first)).toBe(first);
  for (const hash of ['#short', '#' + first + 'x', '#' + second.slice(1), '#' + 'a'.repeat(21) + '/']) {
    expect(readCode(hash)).toBeNull();
  }
});

it.each([undefined, '{"name":"Taylor"}'])('uses only a header and recognizes closure with body %s', async body => {
  const fetch = vi.fn(async (_url: string, _options: RequestInit) =>
    Response.json({ error: 'link_closed' }, { status: 404 }));
  vi.stubGlobal('fetch', fetch);
  expect((await bookingApi(first, body)).closed).toBe(true);
  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe(body ? '/api/booking/requests' : '/api/booking/slots');
  expect(options.body).toBe(body);
  expect(new Headers(options.headers).get('X-Booking-Link')).toBe(first);
  expect(options.redirect).toBe('error');
  expect(options.cache).toBe('no-store');
  expect((await bookingApi('', body)).closed).toBe(false);
  expect(new Headers(fetch.mock.calls[1][1].headers).has('X-Booking-Link')).toBe(false);
});

it('changes meetings once per fragment and handles history traversal', () => {
  history.replaceState(null, '', '/book/#' + first);
  const change = vi.fn();
  const stop = watchMeeting(change);
  try {
    expect(location.hash).toBe('#private');
    const entry = history.state;
    history.pushState(null, '', '#' + second);
    window.dispatchEvent(new Event('hashchange'));
    window.dispatchEvent(new Event('popstate'));
    history.replaceState(entry, '', '#private');
    window.dispatchEvent(new Event('popstate'));
    history.replaceState(null, '', '/book/');
    window.dispatchEvent(new Event('hashchange'));
    expect(change.mock.calls).toEqual([[first], [second], [first], ['']]);
  } finally { stop(); }
});
