// An empty fragment is public. Invalid fragments must never use public slots.
export function readCode(hash: string) {
  if (!hash) return '';
  return /^#[A-Za-z0-9_-]{22}$/.test(hash) ? hash.slice(1) : null;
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

export function watchMeeting(change: (code: string | null) => void) {
  const update = () => change(readCode(location.hash));
  window.addEventListener('hashchange', update);
  update();
  return () => window.removeEventListener('hashchange', update);
}
