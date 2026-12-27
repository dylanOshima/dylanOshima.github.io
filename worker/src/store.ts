import { type Config, DAY, MINUTE } from './config.ts';
import { type Link, LINK_HAS_ROOM } from './links.ts';

/**
 * - `approving`: an approval has claimed the time, and Google may or may not have made the event.
 *   Past `expires_at` this stays, because only the calendar can say how it ended
 * - `released`: approved, but the owner has since deleted or moved the event, so it holds no time
 */
export type Status = 'pending' | 'approving' | 'approved' | 'declined' | 'expired' | 'released';

export interface BookingRequest {
  id: string;
  status: Status;
  start_at: number;
  end_at: number;
  name: string;
  email: string;
  note: string;
  ip_hash: string;
  token_hash: string;
  created_at: number;
  expires_at: number;
  claimed_at: number | null;
  /** The link ID survives for counting. Its title is cleared with the guest details. */
  link_id: string | null;
  title: string | null;
}

export type NewRequest = Omit<BookingRequest, 'status' | 'claimed_at'>;

const WAITING = `status IN ('pending', 'approving') AND expires_at > ?1`;
// Public requests only. Private links have a cap of their own.
const UNDER_CAPS = `
  (SELECT COUNT(*) FROM requests WHERE link_id IS NULL AND ${WAITING}) < ?2
  AND (SELECT COUNT(*) FROM requests WHERE link_id IS NULL AND ${WAITING} AND lower(email) = lower(?3)) < ?4
  AND (SELECT COUNT(*) FROM requests WHERE link_id IS NULL AND ip_hash = ?5 AND created_at > ?6) < ?7`;

function capValues({ email, ip_hash }: Pick<NewRequest, 'email' | 'ip_hash'>, now: number, config: Config) {
  return [now, config.maxPending, email, config.maxPendingPerEmail, ip_hash, now - DAY, config.maxPerIpPerDay];
}

/** An early answer, to save a calendar call. `insertRequest` is what enforces the caps. */
export async function underCaps(
  db: D1Database,
  request: Pick<NewRequest, 'email' | 'ip_hash'>,
  now: number,
  config: Config,
): Promise<boolean> {
  return (await db.prepare(`SELECT ${UNDER_CAPS} AS ok`).bind(...capValues(request, now, config)).first('ok')) === 1;
}

/**
 * Stores the request, unless a cap is reached or its link was closed since. One statement, so requests at
 * the same moment cannot pass together.
 */
export async function insertRequest(
  db: D1Database,
  request: NewRequest,
  link: Link | null,
  now: number,
  config: Config,
): Promise<boolean> {
  // Only the public cap needs a stored IP hash (?5). A link does not use ?7.
  const [condition, values] = link
    ? [LINK_HAS_ROOM, [now, link.id, request.email, config.maxPendingPerLink, '', link.last_day, null]]
    : [UNDER_CAPS, capValues(request, now, config)];
  const { meta } = await db
    .prepare(
      `INSERT INTO requests (email, ip_hash, id, status, start_at, end_at, name, note, token_hash, created_at, expires_at, link_id, title)
       SELECT ?3, ?5, ?8, 'pending', ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17 WHERE ${condition}`,
    )
    .bind(
      ...values,
      request.id,
      request.start_at,
      request.end_at,
      request.name,
      request.note,
      request.token_hash,
      request.created_at,
      request.expires_at,
      request.link_id,
      request.title,
    )
    .run();
  return meta.changes === 1;
}

/** Takes back a request whose email failed, unless the email did arrive and the owner has already acted on it. */
export async function deleteRequest(db: D1Database, id: string): Promise<void> {
  await db.prepare(`DELETE FROM requests WHERE id = ? AND status = 'pending'`).bind(id).run();
}

export async function findByToken(db: D1Database, tokenHash: string): Promise<BookingRequest | null> {
  return db.prepare('SELECT * FROM requests WHERE token_hash = ?').bind(tokenHash).first<BookingRequest>();
}

const OVERLAPS = `other.id <> requests.id AND other.status IN ('approving', 'approved')
  AND other.start_at < requests.end_at + ?2 AND other.end_at + ?2 > requests.start_at`;

/**
 * Takes the request's time for an approval. Fails if the request changed since it was read, or if another
 * request that overlaps, buffer included, is being approved or is approved.
 */
export async function claim(db: D1Database, request: BookingRequest, now: number, config: Config): Promise<boolean> {
  const { meta } = await db
    .prepare(
      `UPDATE requests SET status = 'approving', claimed_at = ?3
       WHERE id = ?1 AND status = ?4 AND claimed_at IS ?5 AND expires_at > ?3
         AND NOT EXISTS (SELECT 1 FROM requests AS other WHERE ${OVERLAPS})`,
    )
    .bind(request.id, config.bufferMinutes * MINUTE, now, request.status, request.claimed_at)
    .run();
  return meta.changes === 1;
}

export async function overlapping(db: D1Database, id: string, config: Config): Promise<BookingRequest[]> {
  const { results } = await db
    .prepare(`SELECT other.* FROM requests JOIN requests AS other ON ${OVERLAPS} WHERE requests.id = ?1`)
    .bind(id, config.bufferMinutes * MINUTE)
    .all<BookingRequest>();
  return results;
}

const CLEAR_DETAILS = `name = '', email = '', note = '', title = NULL`;

/** Only a successful final decision can erase the details. Failed approvals can return to pending. */
export async function changeStatus(
  db: D1Database,
  seen: Pick<BookingRequest, 'id' | 'status' | 'claimed_at'>,
  status: Status,
): Promise<boolean> {
  const clear = status === 'pending' || status === 'approving' ? '' : `, ${CLEAR_DETAILS}`;
  const { meta } = await db
    .prepare(`UPDATE requests SET status = ?${clear} WHERE id = ? AND status = ? AND claimed_at IS ?`)
    .bind(status, seen.id, seen.status, seen.claimed_at)
    .run();
  return meta.changes === 1;
}

export async function cleanUp(db: D1Database, now: number, config: Config): Promise<void> {
  const cutoff = now - config.keepDays * DAY;
  // A batch is one transaction, so a booking is never counted twice or lost.
  await db.batch([
    db.prepare(`UPDATE requests SET status = 'expired' WHERE status = 'pending' AND expires_at <= ?`).bind(now),
    // Expired approvals still hold their slot but can no longer be retried. Include older decisions too.
    db.prepare(`UPDATE requests SET ${CLEAR_DETAILS} WHERE email <> ''
      AND (status NOT IN ('pending', 'approving') OR expires_at <= ?)`).bind(now),
    db.prepare(`UPDATE requests SET ip_hash = '' WHERE ip_hash <> '' AND (link_id IS NOT NULL OR created_at <= ?)`).bind(now - DAY),
    db.prepare(`UPDATE links SET past_bookings = past_bookings + (SELECT COUNT(*) FROM requests WHERE link_id = links.id
      AND status IN ('approved', 'released') AND end_at <= ?)`).bind(cutoff),
    db.prepare(`DELETE FROM requests WHERE status IN ('approved', 'released') AND end_at <= ?`).bind(cutoff),
    db.prepare(`DELETE FROM requests WHERE status IN ('declined', 'expired', 'approving') AND created_at <= ?`).bind(cutoff),
  ]);
}

