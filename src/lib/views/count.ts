/** Counts one view of an article. Sends its short name and nothing else. See counter/README.md. */
import { asksNotToTrack, choice } from './choice';

/** The article in an address such as /blog/hello-world/, or null for every other page. */
export function articleIn(pathname: string): string | null {
  const name = /^\/blog\/([^/]+)\/?$/.exec(pathname)?.[1];
  try {
    return name ? decodeURIComponent(name) : null;
  } catch {
    return null;
  }
}

function send(): void {
  const article = articleIn(location.pathname);
  if (article === null || asksNotToTrack() || navigator.webdriver || choice() !== 'yes') return;
  // The full address, with anything after "?" or "#", must not travel as the referrer.
  fetch('/api/views', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ article }),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    keepalive: true,
  }).catch(() => {});
}

/** Waits until the page is really on screen: browsers can load pages ahead of time or in the background. */
export function countView(): void {
  if (document.visibilityState === 'visible') return send();
  const seen = () => {
    if (document.visibilityState !== 'visible') return;
    document.removeEventListener('visibilitychange', seen);
    send();
  };
  document.addEventListener('visibilitychange', seen);
}
