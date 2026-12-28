// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setupComments } from '../src/components/comments';

let section: HTMLElement;
let button: HTMLButtonElement;
let script: HTMLScriptElement | undefined;
const status = () => section.querySelector('[role=status]')!.textContent;

function visit(path = '/blog/hello-world/') {
  history.replaceState(null, '', path);
  document.body.innerHTML = '<section data-term="content/posts/hello-world.md"><h2 id="comments-title" tabindex="-1">Comments</h2><button hidden></button><p role="status"></p><div class="giscus"></div><a href="/fallback">GitHub</a></section>';
  section = document.querySelector('section')!;
  button = section.querySelector('button')!;
  script = undefined;
  vi.spyOn(section, 'append').mockImplementation(node => { script = node as HTMLScriptElement; });
}
beforeEach(() => {
  vi.useFakeTimers();
  visit();
});
afterEach(() => {
  vi.runOnlyPendingTimers();
  vi.restoreAllMocks();
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear();
  document.body.replaceChildren();
});

it('waits for the reader and requests one strict thread while signed out', () => {
  setupComments(section);
  expect(script).toBeUndefined();
  expect(button.hidden).toBe(false);
  button.click();
  button.click();
  expect(section.append).toHaveBeenCalledTimes(1);
  expect(script!.src).toBe('https://giscus.app/client.js');
  expect(script!.dataset).toMatchObject({
    mapping: 'specific', term: 'content/posts/hello-world.md', strict: '1',
    category: 'Announcements', categoryId: 'DIC_kwDOFtgwXs4DOiUO',
  });
  script!.dispatchEvent(new Event('error'));
  expect(status()).toContain('try GitHub');
});

function openComments() {
  setupComments(section);
  button.click();
  expect(script).toBeDefined();
}

it('reopens the post on return, scrubbing the address even if the iframe is blocked', () => {
  openComments();
  visit('?giscus=fake-session&extra=private#comments');
  setupComments(section);
  expect(location.pathname + location.search + location.hash).toBe('/blog/hello-world/#comments');
  expect(localStorage.getItem('giscus-session')).toBe('"fake-session"');
  expect(script!.outerHTML).not.toMatch(/fake-session|private/);
  vi.advanceTimersByTime(15000);
  expect(status()).toContain('try GitHub');
});

it('leaves a cancelled sign-in readable without starting the client', () => {
  openComments();
  visit('?error=access_denied');
  setupComments(section);
  expect(status()).toContain('cancelled');
  expect(script).toBeUndefined();
  expect(location.search).toBe('');
  expect(button.hidden).toBe(false);
});

it.each(['unsolicited', 'replayed', 'cancelled', 'wrong post'])(
  'discards a %s return even after another click', scenario => {
    if (scenario !== 'unsolicited') openComments();
    if (scenario === 'replayed') {
      visit('?giscus=first');
      setupComments(section);
      expect(script).toBeDefined();
    }
    if (scenario === 'cancelled') {
      visit('?giscus=ignored&error=access_denied');
      setupComments(section);
      expect(script).toBeUndefined();
    }
    localStorage.setItem('giscus-session', '"existing"');
    const path = scenario === 'wrong post' ? '/blog/harmonographs/' : '/blog/hello-world/';
    visit(path + '?giscus=discard');
    if (scenario === 'wrong post') section.dataset.term = 'content/posts/harmonographs.md';
    setupComments(section);
    expect(location.search).toBe('');
    expect(script).toBeUndefined();
    expect(sessionStorage.length).toBe(0);
    expect(localStorage.getItem('giscus-session')).toBe('"existing"');
    button.click();
    expect(script!.outerHTML).not.toContain('discard');
    expect(localStorage.getItem('giscus-session')).toBe('"existing"');
  },
);

it('allows reading when tab storage is unavailable and rejects the return', () => {
  vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => { throw new Error('blocked'); });
  openComments();
  visit('?giscus=discard');
  setupComments(section);
  expect(script).toBeUndefined();
  expect(location.search).toBe('');
  expect(localStorage.getItem('giscus-session')).toBeNull();
  expect(status()).toContain('storage');
  button.click();
  expect(script).toBeDefined();
});

it('consumes the return even when saving the session fails', () => {
  openComments();
  visit('?giscus=discard');
  vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new Error('blocked'); });
  setupComments(section);
  expect(location.search).toBe('');
  expect(sessionStorage.length).toBe(0);
  expect(script).toBeUndefined();
  expect(button.hidden).toBe(false);
  expect(status()).toContain('storage');
});

function loadFrame() {
  setupComments(section);
  if (!button.hidden) button.click();
  const frame = document.createElement('iframe');
  Object.defineProperty(frame, 'contentWindow', { value: {} });
  vi.spyOn(section.querySelector('.giscus')!, 'querySelector').mockReturnValue(frame);
  return (giscus: object, origin = 'https://giscus.app', source = frame.contentWindow) =>
    window.dispatchEvent(new MessageEvent('message', { origin, source, data: { giscus } }));
}

function signedInFrame() {
  openComments();
  visit('?giscus=first');
  const send = loadFrame();
  expect(script).toBeDefined();
  expect(sessionStorage.length).toBe(0);
  return send;
}

it.each([{ signOut: true }, { error: 'Bad credentials' }])(
  'accepts exactly one more return after %j', event => {
    const send = signedInFrame();
    vi.advanceTimersByTime(16 * 60_000);
    send(event);
    localStorage.removeItem('giscus-session'); // giscus clears it after the message
    visit('?giscus=second');
    setupComments(section);
    expect(script).toBeDefined();
    expect(localStorage.getItem('giscus-session')).toBe('"second"');
    visit('?giscus=replay');
    setupComments(section);
    expect(script).toBeUndefined();
    expect(localStorage.getItem('giscus-session')).toBe('"second"');
  },
);

it('does not renew on resize, unrelated messages or expiry without a saved session', () => {
  const send = signedInFrame();
  send({ resizeHeight: 300 });
  for (const event of [{ signOut: true }, { error: 'State has expired' }]) {
    send(event, 'https://example.org');
    send(event, 'https://giscus.app', window);
  }
  expect(sessionStorage.length).toBe(0);
  localStorage.removeItem('giscus-session');
  send({ error: 'State has expired' });
  expect(sessionStorage.length).toBe(0);
  expect(status()).toContain('try GitHub');
});

it('discards a stale return and lets the reader start again', () => {
  localStorage.setItem('giscus-session', '"existing"');
  openComments();
  vi.advanceTimersByTime(15 * 60_000);
  visit('?giscus=stale');
  setupComments(section);
  expect(location.search).toBe('');
  expect(sessionStorage.length).toBe(0);
  expect(script).toBeUndefined();
  expect(status()).toContain('Load comments and sign in again');
  expect(localStorage.getItem('giscus-session')).toBe('"existing"');
  button.click();
  visit('?giscus=fresh');
  setupComments(section);
  expect(localStorage.getItem('giscus-session')).toBe('"fresh"');
});

it('moves focus to the heading when the load button disappears', () => {
  setupComments(section);
  button.focus();
  button.click();
  expect(button.hidden).toBe(true);
  expect(document.activeElement).toBe(section.querySelector('#comments-title'));
});

it('clears a timeout only for a late trusted frame without taking focus back', () => {
  const send = loadFrame();
  vi.advanceTimersByTime(18000);
  const link = section.querySelector('a')!;
  link.focus();
  send({ resizeHeight: 400 }, 'https://example.org');
  send({ resizeHeight: 400 }, 'https://giscus.app', window);
  expect(status()).toContain('taking longer');
  send({ resizeHeight: 400 });
  expect(status()).toBe('');
  expect(document.activeElement).toBe(link);
});

it('keeps a script failure visible even after a late resize', () => {
  const send = loadFrame();
  vi.advanceTimersByTime(18000);
  script!.dispatchEvent(new Event('error'));
  send({ resizeHeight: 400 });
  expect(status()).toContain('couldn’t load');
});

it('defers the empty count to the expected frame and origin only', () => {
  const send = loadFrame();
  const empty = { error: 'Discussion not found' };
  send(empty, 'https://example.org');
  send(empty, 'https://giscus.app', window);
  expect(status()).toContain('Loading');
  send(empty);
  expect(status()).toBe('');
  send({ resizeHeight: 450 });
  vi.advanceTimersByTime(15000);
  expect(status()).toBe('');
});

it.each(['Bad credentials', 'Invalid state value', 'State has expired'])(
  'allows a signed-out retry after %s', error => {
    localStorage.setItem('giscus-session', '"expired"');
    const send = loadFrame();
    send({ resizeHeight: 300 });
    send({ error });
    expect(status()).toContain('Reloading');
    localStorage.removeItem('giscus-session');
    send({ resizeHeight: 400 });
    vi.advanceTimersByTime(15000);
    expect(status()).toBe('');
  },
);

it('times out if the signed-out frame is blocked', () => {
  localStorage.setItem('giscus-session', '"expired"');
  const send = loadFrame();
  send({ resizeHeight: 300 });
  send({ error: 'Bad credentials' });
  vi.advanceTimersByTime(15000);
  expect(status()).toContain('try GitHub');
});

it.each(['API rate limit exceeded', 'Bad credentials'])('reports unrecoverable %s', error => {
  const send = loadFrame();
  send({ error });
  send({ resizeHeight: 300 });
  expect(status()).toContain('try GitHub');
});
