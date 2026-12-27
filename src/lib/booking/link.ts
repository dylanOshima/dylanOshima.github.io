// An empty fragment is public. Invalid fragments must never use public slots.
export function readCode(hash: string) {
  if (!hash) return '';
  return /^#[A-Za-z0-9_-]{22}$/.test(hash) ? hash.slice(1) : null;
}

export function currentCode() {
  // Turnstile can read the current URL. Replace the fragment before loading
  // it, keeping refresh and back/forward working via this history entry.
  const saved = history.state?.bookingCode;
  if (location.hash === '#private' && typeof saved === 'string') return readCode('#' + saved);
  const code = readCode(location.hash);
  if (code) history.replaceState({ ...history.state, bookingCode: code }, '', '#private');
  return code;
}

export async function bookingApi(code: string, body?: string) {
  const headers = new Headers();
  if (code) headers.set('X-Booking-Link', code);
  if (body) headers.set('Content-Type', 'application/json');
  const response = await fetch(body ? '/api/booking/requests' : '/api/booking/slots', {
    method: body ? 'POST' : 'GET',
    headers, body,
    ...(code && { cache: 'no-store', redirect: 'error' }),
    signal: AbortSignal.timeout(body ? 30000 : 15000),
  });
  const data: unknown = await response.json();
  return {
    status: response.status, data,
    closed: !!code && response.status === 404 && typeof data === 'object' && data !== null
      && 'error' in data && data.error === 'link_closed',
  };
}

// Two consecutive private entries have the same masked URL, so back/forward
// can emit popstate alone. A normal fragment change can fire both events.
export function watchMeeting(change: (code: string | null) => void) {
  let previous: string | null | undefined;
  function update() {
    const code = currentCode();
    if (code === previous) return;
    previous = code;
    change(code);
  }
  window.addEventListener('popstate', update);
  window.addEventListener('hashchange', update);
  update();
  return () => {
    window.removeEventListener('popstate', update);
    window.removeEventListener('hashchange', update);
  };
}
