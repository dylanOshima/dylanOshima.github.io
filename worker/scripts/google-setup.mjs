// Gets a Google refresh token and creates the Bookings calendar. Run it on your own computer:
//   npm run google:setup
//   npm run google:setup:mbp   (browser on another computer, see README)
//   npm run google:setup:mbp -- --booking-account   (dedicated calendar owner)
//   npm run google:setup -- --calendar <id>   (new token, keep the calendar from an earlier run)
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: { calendar: { type: 'string' }, port: { type: 'string' }, 'booking-account': { type: 'boolean' } },
});
const dedicated = values['booking-account'];
const bookingEmail = 'booking@dro.place';
const SCOPES = [
  dedicated ? 'https://www.googleapis.com/auth/calendar.events.freebusy' : 'https://www.googleapis.com/auth/calendar.freebusy',
  'https://www.googleapis.com/auth/calendar.app.created',
];
// Prefer an OS-assigned port unless the browser needs an SSH forward.
const port = values.port === undefined ? 0 : Number(values.port);
if (values.port !== undefined && (!/^\d+$/.test(values.port) || port < 1024 || port > 65535)) {
  throw new Error('Use --port with a number from 1024 to 65535.');
}

const prompt = createInterface({ input: process.stdin, output: process.stdout });
const personal = dedicated ? (await prompt.question('Personal calendar ID shared as free/busy: ')).trim() : '';
if (dedicated && (!/^[^\s@]+@[^\s@]+$/.test(personal) || personal.toLowerCase() === bookingEmail || personal === values.calendar)) {
  throw new Error('Use the personal calendar ID, distinct from the booking account and booking calendar.');
}
const clientId = (await prompt.question('Google client id: ')).trim();
const clientSecret = (await prompt.question('Google client secret: ')).trim();
prompt.close();

const verifier = randomBytes(48).toString('base64url');
const state = randomBytes(24).toString('base64url');

const { code, redirectUri } = await new Promise((resolve, reject) => {
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    response.setHeader('content-type', 'text/plain');
    response.setHeader('cache-control', 'no-store');
    response.setHeader('referrer-policy', 'no-referrer');
    if (url.pathname === '/ready') {
      response.end('Connected to the booking helper. Open the Google link from your terminal now.');
      return;
    }
    if (url.pathname !== '/' || url.searchParams.get('state') !== state) {
      response.writeHead(404).end();
      return;
    }
    response.end('Google returned to the booking helper. Check your terminal for the result. Keep this URL private.');
    const redirectUri = `http://127.0.0.1:${server.address().port}`;
    server.close();
    server.closeAllConnections();
    const code = url.searchParams.get('code');
    if (code) resolve({ code, redirectUri });
    else reject(new Error(`Google refused: ${url.searchParams.get('error')}`));
  });
  server.once('error', reject);
  server.listen(port, '127.0.0.1', () => {
    const query = new URLSearchParams({
      client_id: clientId,
      ...(dedicated ? { login_hint: bookingEmail } : {}),
      redirect_uri: `http://127.0.0.1:${server.address().port}`,
      response_type: 'code',
      scope: SCOPES.join(' '),
      access_type: 'offline',
      prompt: 'consent',
      state,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
    });
    if (port) {
      console.log(`Check the tunnel first in your browser: http://127.0.0.1:${port}/ready`);
      console.log('Continue only if it says “Connected to the booking helper”. Keep the callback URL private.');
    }
    if (dedicated) console.log(`Only continue as ${bookingEmail}. Allow availability checks and app-created calendars.`);
    console.log(`\nOpen this link, choose the account whose calendar takes the bookings, and tick every box:\n`);
    console.log(`https://accounts.google.com/o/oauth2/v2/auth?${query}\n`);
  });
});

const token = await post('https://oauth2.googleapis.com/token', {
  body: new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    code_verifier: verifier,
  }),
});
const missing = SCOPES.filter((scope) => !token.scope?.split(' ').includes(scope));
if (missing.length) throw new Error(`Not granted: ${missing.join(', ')}. Run this again and tick every box.`);
if (!token.refresh_token) throw new Error('Google sent no refresh token. Run this again.');

const api = 'https://www.googleapis.com/calendar/v3';
const headers = { authorization: `Bearer ${token.access_token}`, 'content-type': 'application/json' };
if (dedicated) {
  if (token.refresh_token_expires_in) throw new Error('Temporary Google grant. Check the app audience before creating a calendar.');
  // A successful HTTP status can still contain a permission error for one calendar.
  const now = Date.now();
  const result = await post(`${api}/freeBusy`, {
    headers,
    body: JSON.stringify({
      timeMin: new Date(now).toISOString(), timeMax: new Date(now + 60000).toISOString(), items: [{ id: personal }],
    }),
  });
  const entry = result.calendars?.[personal];
  if (!Array.isArray(entry?.busy) || (entry.errors !== undefined && (!Array.isArray(entry.errors) || entry.errors.length))) {
    throw new Error('Share your personal calendar with the booking account as free/busy only, then retry.');
  }
}

let calendarId = values.calendar;
if (calendarId === undefined) {
  const calendar = await post(`${api}/calendars`, {
    headers,
    body: JSON.stringify({ summary: dedicated ? 'Website bookings' : 'Bookings', timeZone: 'Europe/London' }),
  });
  calendarId = calendar.id;
}
if (!calendarId) throw new Error('Google did not return a calendar ID.');
if (dedicated) {
  // login_hint does not force an account. Check the owner for both new and reused calendars.
  const response = await fetch(`${api}/calendars/${encodeURIComponent(calendarId)}?fields=id,dataOwner`, { headers });
  if (!response.ok) throw new Error('Cannot read this calendar using the booking account and OAuth client.');
  const calendar = await response.json();
  if (calendar.id !== calendarId || calendar.dataOwner?.toLowerCase() !== bookingEmail) {
    throw new Error(`Could not confirm ${bookingEmail} as calendar owner. Check Google Calendar before retrying.`);
  }
}

console.log(`GOOGLE_REFRESH_TOKEN (treat it like a password):\n${token.refresh_token}\n`);
console.log(`GOOGLE_BOOKINGS_CALENDAR_ID:\n${calendarId}\n`);
if (token.refresh_token_expires_in) {
  console.log('Warning: this token expires soon, so the app is still in Testing. See worker/README.md, step 2.');
}

async function post(url, init) {
  const response = await fetch(url, { method: 'POST', ...init });
  const body = await response.json();
  if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
  return body;
}
