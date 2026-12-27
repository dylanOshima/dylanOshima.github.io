import { config, DAY } from './config.ts';
import { ipGroup, keyedHash, randomToken, sha256 } from './crypto.ts';
import { type Deps, emailFailure, type Env, logFailure, Unavailable } from './env.ts';
import type { Google } from './google.ts';
import { escapeHtml } from './html.ts';
import { hasType, json, readText } from './http.ts';
import { findOpenLink, type Link, meetingOptions } from './links.ts';
import { candidateSlots, describeTime, endOf, isFree, toIso, withBuffer } from './slots.ts';
import { deleteRequest, insertRequest, type NewRequest, underCaps } from './store.ts';
import { isPlainLine } from './text.ts';
import { passesBotCheck } from './turnstile.ts';

/** Without this header a request is public. With it, even empty, it never is. */
export const LINK_HEADER = 'x-booking-link';
const MAX_BODY_BYTES = 16_384;
const EMAIL_TIMEOUT_MS = 15_000;
// One plain address: no display name, list, quotes or control characters.
const EMAIL = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.000)?Z$/;
// Control characters, and marks that reverse the text around them.
const UNSAFE_IN_NOTE = /(?!\n)[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu;

interface Input {
  durationMinutes?: number;
  start: number;
  name: string;
  email: string;
  note: string;
  turnstileToken: string;
}

/** The checked input, or the names of the fields that are wrong. */
export function parseInput(text: string | null): Input | { fields: string[] } {
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(text ?? '');
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return { fields: [] };
    body = parsed as Record<string, unknown>;
  } catch {
    return { fields: [] };
  }

  const fields: string[] = [];
  const read = (field: string, optional = false): string => {
    const value = body[field];
    if (typeof value === 'string') return value.toWellFormed();
    if (!(optional && value == null)) fields.push(field);
    return '';
  };
  const check = (field: string, ok: boolean) => {
    if (!ok && !fields.includes(field)) fields.push(field);
  };

  const durationMinutes = typeof body.durationMinutes === 'number' ? body.durationMinutes : undefined;
  if (body.durationMinutes !== undefined && (durationMinutes === undefined || !Number.isSafeInteger(durationMinutes)
      || durationMinutes < 15 || durationMinutes > 180 || durationMinutes % 5 !== 0)) fields.push('durationMinutes');
  const startText = read('start');
  const start = TIME.test(startText) ? Date.parse(startText) : NaN;
  // Date.parse turns 31 February into March on some engines.
  check('start', !Number.isNaN(start) && toIso(start) === startText.replace('.000Z', 'Z'));
  const name = read('name').trim();
  check('name', isPlainLine(name, 80));
  const email = read('email').trim();
  check('email', email.length <= 254 && EMAIL.test(email));
  const note = read('note', true).replace(/\r\n?/g, '\n').replace(UNSAFE_IN_NOTE, '').trim();
  check('note', [...note].length <= 500);
  // A missing token is a bot check the visitor has not passed yet, not bad input.
  const turnstileToken = read('turnstileToken', true);
  check('turnstileToken', turnstileToken.length <= 2048);

  return fields.length ? { fields } : { start, name, email, note, turnstileToken, durationMinutes };
}

/** Open to anyone. The order of checks is part of the contract in docs/booking.md. */
export async function createRequest(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  deps: Deps,
  google: Google,
  clearSlots: (link: Link | null) => Promise<void>,
): Promise<Response> {
  // Asking for JSON also stops other sites from posting here, because browsers check with us first.
  if (!hasType(request, 'application/json')) return json(400, { error: 'invalid', fields: [] });
  const input = parseInput(await readText(request, MAX_BODY_BYTES));
  if ('fields' in input) return json(400, { error: 'invalid', fields: input.fields });

  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  const ip_hash = await keyedHash(env.HASH_KEY, ipGroup(ip));
  if (!(await env.RATE_LIMIT.limit({ key: ip_hash })).success) return json(429, { error: 'too_many' });

  if (!(await passesBotCheck(deps, env, input.turnstileToken, ip))) return json(403, { error: 'bot_check' });

  const now = deps.now();
  const code = request.headers.get(LINK_HEADER);
  const link = code === null ? null : await findOpenLink(env.DB, code, now);
  if (code !== null && !link) return json(404, { error: 'link_closed' });
  const underCap = link
    ? link.waiting < config.maxPendingPerLink
    : await underCaps(env.DB, { email: input.email, ip_hash }, now, config);
  if (!underCap) return json(429, { error: 'too_many' });

  const settings = meetingOptions(link).find(option =>
    input.durationMinutes === undefined || input.durationMinutes === option.durationMinutes);
  if (!settings) return json(409, { error: 'slot_taken' });
  const end = endOf(input.start, settings);
  const wanted = withBuffer(input.start, end, settings);
  const offered = candidateSlots(now, settings).includes(input.start);
  if (!offered || !isFree(wanted, await google.busy(env, wanted))) {
    await clearSlots(link);
    return json(409, { error: 'slot_taken' });
  }

  const token = randomToken();
  const storedAt = deps.now(); // the checks above can take seconds
  const row: NewRequest = {
    id: crypto.randomUUID(),
    start_at: input.start,
    end_at: end,
    name: input.name,
    email: input.email,
    note: input.note,
    ip_hash,
    token_hash: await sha256(token),
    created_at: storedAt,
    expires_at: Math.min(storedAt + config.pendingDays * DAY, input.start),
    link_id: link?.id ?? null,
    title: link?.title ?? null,
  };
  // Finish even if the visitor leaves, so a stored request always has an email.
  const stored = storeAndTell(env, row, link, token);
  ctx.waitUntil(stored.catch(() => {}));
  if (await stored) return json(202, { status: 'pending' });
  const closed = link && !(await findOpenLink(env.DB, link.code, deps.now()));
  return closed ? json(404, { error: 'link_closed' }) : json(429, { error: 'too_many' });
}

/** Nothing is written after the email is accepted, so a stored request the owner heard about always stays. */
async function storeAndTell(env: Env, row: NewRequest, link: Link | null, token: string): Promise<boolean> {
  try {
    // Inside the try, because the insert can succeed and only its reply be lost.
    if (!(await insertRequest(env.DB, row, link, row.created_at, config))) return false;
    await sendWithin(EMAIL_TIMEOUT_MS, env.EMAIL.send(ownerEmail(env, row, token))).catch((error: unknown) => {
      throw emailFailure(error);
    });
  } catch (error) {
    await deleteRequest(env.DB, row.id).catch((failure: unknown) => logFailure('delete_unsent', failure));
    throw error;
  }
  return true;
}

async function sendWithin(ms: number, sending: Promise<unknown>): Promise<void> {
  let timer: number | null = null;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Unavailable('email_timeout')), ms);
  });
  try {
    await Promise.race([sending, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** The subject is the same for every visitor, so nothing typed can reach a header. */
export function ownerEmail(env: Env, row: NewRequest, token: string) {
  const link = `${env.SITE_ORIGIN}/api/booking/review?token=${token}`;
  const time = describeTime(row.start_at, row.end_at, config.timeZone);
  const until = describeTime(row.expires_at, row.expires_at, config.timeZone).replace(/ to \S+/, '');
  const note = row.note || '(none)';
  const through = row.title === null ? 'the public page' : `your private link “${row.title}”`;
  return {
    to: env.OWNER_EMAIL,
    from: config.senderEmail,
    subject: 'New booking request',
    text: `Someone asked for ${time}, through ${through}.

Approve or decline: ${link}
The link works until ${until}.

The rest was typed by the visitor and is not verified.

Name: ${row.name}
Email: ${row.email}
Note:
${note}
`,
    html: `<p>Someone asked for <strong>${escapeHtml(time)}</strong>, through ${escapeHtml(through)}.</p>
<p><a href="${escapeHtml(link)}">Approve or decline</a></p>
<p>The link works until ${escapeHtml(until)}.</p>
<hr>
<p>The rest was typed by the visitor and is not verified.</p>
<p>Name: ${escapeHtml(row.name)}<br>Email: ${escapeHtml(row.email)}</p>
<p>Note:<br>${escapeHtml(note).replaceAll('\n', '<br>')}</p>`,
  };
}
