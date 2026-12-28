// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setupComments } from '../src/components/comments';

let section: HTMLElement;
let button: HTMLButtonElement;
let script: HTMLScriptElement | undefined;
const status = () => section.querySelector('[role=status]')!.textContent;

beforeEach(() => {
  vi.useFakeTimers();
  history.replaceState(null, '', '/blog/hello-world/');
  document.body.innerHTML = '<section data-term="content/posts/hello-world.md"><h2 id="comments-title" tabindex="-1">Comments</h2><button hidden></button><p role="status"></p><div class="giscus"></div><a href="/fallback">GitHub</a></section>';
  section = document.querySelector('section')!;
  button = section.querySelector('button')!;
  script = undefined;
  vi.spyOn(section, 'append').mockImplementation(node => { script = node as HTMLScriptElement; });
});
afterEach(() => {
  vi.runOnlyPendingTimers();
  vi.restoreAllMocks();
  vi.useRealTimers();
  localStorage.clear();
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

it('reopens the post on return, scrubbing the address even if the iframe is blocked', () => {
  history.replaceState(null, '', '?giscus=fake-session&extra=private#comments');
  setupComments(section);
  expect(location.pathname + location.search + location.hash).toBe('/blog/hello-world/#comments');
  expect(localStorage.getItem('giscus-session')).toBe('"fake-session"');
  expect(script!.outerHTML).not.toMatch(/fake-session|private/);
  vi.advanceTimersByTime(15000);
  expect(status()).toContain('try GitHub');
});

it('leaves a cancelled sign-in readable without starting the client', () => {
  history.replaceState(null, '', '?error=access_denied');
  setupComments(section);
  expect(status()).toContain('cancelled');
  expect(script).toBeUndefined();
  expect(location.search).toBe('');
  expect(button.hidden).toBe(false);
});

function loadFrame() {
  setupComments(section);
  button.click();
  const frame = document.createElement('iframe');
  Object.defineProperty(frame, 'contentWindow', { value: {} });
  vi.spyOn(section.querySelector('.giscus')!, 'querySelector').mockReturnValue(frame);
  return (giscus: object, origin = 'https://giscus.app', source = frame.contentWindow) =>
    window.dispatchEvent(new MessageEvent('message', { origin, source, data: { giscus } }));
}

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
