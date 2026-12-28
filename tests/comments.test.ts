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
  document.body.innerHTML = '<section data-term="content/posts/hello-world.md"><button hidden></button><p role="status"></p><div class="giscus"></div></section>';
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

it('accepts an empty discussion only from the expected frame and origin', () => {
  setupComments(section);
  button.click();
  const frame = document.createElement('iframe');
  Object.defineProperty(frame, 'contentWindow', { value: {} });
  vi.spyOn(section.querySelector('.giscus')!, 'querySelector').mockReturnValue(frame);
  const send = (origin: string, source: Window | null) => window.dispatchEvent(new MessageEvent('message', {
    origin, source, data: { giscus: { error: 'Discussion not found' } },
  }));
  send('https://example.org', frame.contentWindow);
  send('https://giscus.app', window);
  expect(status()).toContain('Loading');
  send('https://giscus.app', frame.contentWindow);
  vi.advanceTimersByTime(15000);
  expect(status()).toContain('No comments yet');
});
