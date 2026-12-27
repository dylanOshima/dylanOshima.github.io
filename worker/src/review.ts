import { config, MINUTE } from './config.ts';
import { sha256 } from './crypto.ts';
import { type Deps, type Env, logFailure, Unavailable } from './env.ts';
import { type CalendarEvent, type Google, NotWritten } from './google.ts';
import { escapeHtml, message, page } from './html.ts';
import { hasType, readText } from './http.ts';
import { describeTime, isFree, withBuffer } from './slots.ts';
import { type BookingRequest, changeStatus, claim, findByToken, overlapping } from './store.ts';

const TOKEN = /^[0-9a-f]{64}$/;
/** Longer than every Google call in one approval, so an older claim is no longer running. */
const CLAIM_MS = 5 * MINUTE;

async function find(env: Env, token: string): Promise<BookingRequest | null> {
  return TOKEN.test(token) ? findByToken(env.DB, await sha256(token)) : null;
}

const pages = {
  unknown: () => message(404, 'Link not found', 'This link is not valid, or the request has been deleted.'),
  unresolved: () =>
    message(410, 'Check your calendar', 'This request expired before Google confirmed whether the event was made. Look in your Bookings calendar. If the event is there, the guest was probably invited; delete it to cancel.'),
  approved: () => message(410, 'Already approved', 'The event is in your Bookings calendar. To cancel, delete it there.'),
  released: () => message(410, 'Event deleted or moved', 'This request was approved, but its event has since been deleted or moved.'),
  busy: () => message(409, 'Being approved', 'An approval of this request has started. Wait five minutes, then open the link again.'),
  taken: () => message(409, 'Time no longer free', 'Your calendar now has something at or close to this time. The request is still waiting.'),
  claimed: () =>
    message(409, 'Time no longer free', 'You approved, or are approving, another request at or close to this time. This request is still waiting.'),
  failed: () => message(503, 'Could not finish', 'Google or our storage did not answer. The link still works, so try again.'),
  unclear: () =>
    message(503, 'Could not confirm', 'Google did not say whether the event was made. Wait five minutes, then press Approve or Decline again. It cannot be made twice.'),
};

/** For a request that ended without an event. After an approval was tried, we cannot promise there is none. */
function noEvent(request: BookingRequest, status: number, title: string): Response {
  return message(
    status,
    title,
    request.claimed_at === null
      ? 'Nothing was added to your calendar, and the guest was not told.'
      : 'Google shows no event for this request, but an approval was tried before. Check your Bookings calendar, and delete the event if it is there.',
  );
}

/** The page for a request that can no longer be decided, or null if it can. */
function closedPage(request: BookingRequest | null, now: number): Response | null {
  if (!request) return pages.unknown();
  if (request.status === 'declined') return noEvent(request, 410, 'Already declined');
  if (request.status === 'expired' || (request.status === 'pending' && request.expires_at <= now)) {
    return noEvent(request, 410, 'Request expired');
  }
  if (request.status === 'pending') return null;
  if (request.status === 'approving') return request.expires_at <= now ? pages.unresolved() : null;
  return pages[request.status]();
}

/** For whoever holds the link from the owner's email. Changes nothing, because mail scanners open links. */
export async function showReview(url: URL, env: Env, deps: Deps): Promise<Response> {
  const token = url.searchParams.get('token') ?? '';
  const request = await find(env, token);
  const closed = closedPage(request, deps.now());
  if (closed || !request) return closed ?? pages.unknown();

  const interrupted =
    request.status === 'approving'
      ? '<p>An earlier approval did not finish. Either button first checks whether the event was made.</p>'
      : '';
  return page(
    200,
    'Booking request',
    `<dl>
<dt>Time</dt><dd>${escapeHtml(describeTime(request.start_at, request.end_at, config.timeZone))}</dd>
<dt>Asked through</dt><dd>${request.title === null ? 'The public page' : `Your private link “${escapeHtml(request.title)}”`}</dd>
<dt>Name</dt><dd>${escapeHtml(request.name)}</dd>
<dt>Email (not verified)</dt><dd>${escapeHtml(request.email)}</dd>
<dt>Note</dt><dd>${escapeHtml(request.note || '(none)')}</dd>
</dl>
<p>Anyone could have typed this address. Approving sends a calendar invite to it.</p>
${interrupted}
<form method="post" action="/api/booking/review">
<input type="hidden" name="token" value="${escapeHtml(token)}">
<button name="action" value="approve">Approve</button>
<button name="action" value="decline">Decline</button>
</form>`,
  );
}

/** For whoever holds the link from the owner's email. */
export async function decide(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  deps: Deps,
  google: Google,
  clearSlots: (linkId: string | null) => Promise<void>,
): Promise<Response> {
  const text = hasType(request, 'application/x-www-form-urlencoded') ? await readText(request, 1024) : null;
  const form = new URLSearchParams(text ?? '');
  const action = form.get('action');
  if (action !== 'approve' && action !== 'decline') {
    return message(400, 'Not understood', 'Open the link in the email and use the buttons there.');
  }
  const row = await find(env, form.get('token') ?? '');
  const closed = closedPage(row, deps.now());
  if (closed || !row) return closed ?? pages.unknown();
  if (row.status === 'approving' && deps.now() - row.claimed_at! < CLAIM_MS) return pages.busy();

  if (action === 'decline' && row.status === 'pending') {
    return (await changeStatus(env.DB, row, 'declined')) ? noEvent(row, 200, 'Declined') : current(env, row, deps);
  }
  // Finish even if the owner closes the page.
  const work = resolve(action, row, env, deps, google);
  ctx.waitUntil(work.then(() => clearSlots(row.link_id), () => {}));
  return work;
}

/** Approves a request, or settles one whose earlier approval was interrupted. */
async function resolve(
  action: 'approve' | 'decline',
  row: BookingRequest,
  env: Env,
  deps: Deps,
  google: Google,
): Promise<Response> {
  let now = deps.now();
  let claimed = await claim(env.DB, row, now, config);
  if (!claimed && (await releaseDeletedEvents(row, env, google, now))) {
    now = deps.now();
    claimed = await claim(env.DB, row, now, config);
  }
  if (!claimed) return current(env, row, deps);

  const mine = { id: row.id, status: 'approving' as const, claimed_at: now };
  // While true, Google may hold an event for this request, so the claim must stay.
  let eventPossible = row.status === 'approving';
  try {
    if (eventPossible) {
      const event = await google.event(env, row.id);
      if (event) return await settleWithEvent(env, mine, event, action);
      eventPossible = false;
    }
    if (action === 'decline') {
      await settle(env, mine, 'declined');
      return noEvent(row, 200, 'Declined');
    }

    const wanted = withBuffer(row.start_at, row.end_at, config);
    if (!isFree(wanted, await google.busy(env, wanted))) {
      await changeStatus(env.DB, mine, 'pending');
      return pages.taken();
    }
    eventPossible = true;
    const event = await google.createEvent(env, row).catch((error: unknown) => {
      if (!(error instanceof NotWritten)) throw error;
      eventPossible = false;
      throw error.cause;
    });
    return await settleWithEvent(env, mine, event, action);
  } catch (error) {
    logFailure('review', error);
    if (eventPossible) return pages.unclear();
    await changeStatus(env.DB, mine, 'pending');
    return pages.failed();
  }
}

async function settle(
  env: Env,
  mine: Pick<BookingRequest, 'id' | 'status' | 'claimed_at'>,
  status: 'approved' | 'declined' | 'released',
): Promise<void> {
  if (!(await changeStatus(env.DB, mine, status))) throw new Unavailable('claim_lost');
}

async function settleWithEvent(
  env: Env,
  mine: Pick<BookingRequest, 'id' | 'status' | 'claimed_at'>,
  event: CalendarEvent,
  action: 'approve' | 'decline',
): Promise<Response> {
  await settle(env, mine, event.cancelled ? 'released' : 'approved');
  if (event.cancelled) return pages.released();
  if (action === 'decline') {
    return message(200, 'Not declined', 'The earlier approval had already made the event and invited the guest, so this request is approved. To cancel, delete the event in your Bookings calendar.');
  }
  const link = event.hasMeetLink
    ? 'It has a Google Meet link.'
    : 'It has no Google Meet link yet. Look at the event in a minute, and add a link if there is still none.';
  return message(200, 'Approved', `The event is in your Bookings calendar, and Google is sending the guest an invite. ${link}`);
}

/** Why a request could not be claimed or changed. */
async function current(env: Env, row: BookingRequest, deps: Deps): Promise<Response> {
  const fresh = await findByToken(env.DB, row.token_hash);
  const closed = closedPage(fresh, deps.now());
  if (closed || !fresh) return closed ?? pages.unknown();
  return fresh.status === 'approving' && fresh.claimed_at !== row.claimed_at ? pages.busy() : pages.claimed();
}

/**
 * An approved request keeps its time in D1 even after the owner deletes or moves the event in Google
 * Calendar. Frees such times, and says whether nothing else overlaps.
 */
async function releaseDeletedEvents(row: BookingRequest, env: Env, google: Google, now: number): Promise<boolean> {
  const others = await overlapping(env.DB, row.id, config);
  for (const other of others) {
    // An approval that can still be retried from its own link is left to that link.
    if (other.status === 'approving' && other.expires_at > now) return false;
    try {
      const event = await google.event(env, other.id);
      // Not found is not proof, and an incomplete answer throws, so only a clear one frees the time.
      if (!event || (!event.cancelled && event.start === other.start_at)) return false;
    } catch (error) {
      logFailure('review', error);
      return false;
    }
    await changeStatus(env.DB, other, 'released');
  }
  return others.length > 0;
}
