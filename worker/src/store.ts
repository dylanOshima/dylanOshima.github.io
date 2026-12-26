import { type Config, DAY, MINUTE } from './config.ts';

/**
 * - `sending`: stored, but the owner's email has not been accepted yet, so nobody can review it
 * - `approving`: an approval has claimed the time, and Google may or may not have made the event.
 *   Past `expires_at` this stays, because only the calendar can say how it ended
 * - `released`: approved, but the owner has since deleted or moved the event, so it holds no time
 */
export type Status = 'sending' | 'pending' | 'approving' | 'approved' | 'declined' | 'expired' | 'released';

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
}

export type NewRequest = Omit<BookingRequest, 'status' | 'claimed_at'>;

/**
 * How long a request may stay `sending`. Longer than the email timeout. Until then it counts towards the
 * caps, so requests at the same moment cannot pass together. After that it was left by a failure.
 */
const SENDING_MS = 30_000;

const COUNTS = `(status <> 'sending' OR created_at > ?8)`;
const WAITING = `status IN ('sending', 'pending', 'approving') AND ${COUNTS} AND expires_at > ?1`;
const UNDER_CAPS = `
  (SELECT COUNT(*) FROM requests WHERE ${WAITING}) < ?2
  AND (SELECT COUNT(*) FROM requests WHERE ${WAITING} AND lower(email) = lower(?3)) < ?4
  AND (SELECT COUNT(*) FROM requests WHERE ip_hash = ?5 AND created_at > ?6 AND ${COUNTS}) < ?7`;

function capValues({ email, ip_hash }: Pick<NewRequest, 'email' | 'ip_hash'>, now: number, config: Config) {
  return [now, config.maxPending, email, config.maxPendingPerEmail, ip_hash, now - DAY, config.maxPerIpPerDay, now - SENDING_MS];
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

/** Stores the request unless a cap is reached. One statement, so requests at the same moment cannot pass together. */
export async function insertRequest(db: D1Database, request: NewRequest, now: number, config: Config): Promise<boolean> {
  const { meta } = await db
    .prepare(
      `INSERT INTO requests (email, ip_hash, id, status, start_at, end_at, name, note, token_hash, created_at, expires_at)
       SELECT ?3, ?5, ?9, 'sending', ?10, ?11, ?12, ?13, ?14, ?15, ?16 WHERE ${UNDER_CAPS}`,
    )
    .bind(
      ...capValues(request, now, config),
      request.id,
      request.start_at,
      request.end_at,
      request.name,
      request.note,
      request.token_hash,
      request.created_at,
      request.expires_at,
    )
    .run();
  return meta.changes === 1;
}

/** Lets the owner review the request, once their email has been accepted. */
export async function markSent(db: D1Database, id: string): Promise<boolean> {
  const { meta } = await db.prepare(`UPDATE requests SET status = 'pending' WHERE id = ? AND status = 'sending'`).bind(id).run();
  return meta.changes === 1;
}

export async function deleteRequest(db: D1Database, id: string): Promise<void> {
  await db.prepare('DELETE FROM requests WHERE id = ?').bind(id).run();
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

/** Changes the status only if nobody else changed the request since `seen`. */
export async function changeStatus(
  db: D1Database,
  seen: Pick<BookingRequest, 'id' | 'status' | 'claimed_at'>,
  status: Status,
): Promise<boolean> {
  const { meta } = await db
    .prepare('UPDATE requests SET status = ? WHERE id = ? AND status = ? AND claimed_at IS ?')
    .bind(status, seen.id, seen.status, seen.claimed_at)
    .run();
  return meta.changes === 1;
}

export async function cleanUp(db: D1Database, now: number, config: Config): Promise<void> {
  const cutoff = now - config.keepDays * DAY;
  await db.batch([
    db.prepare(`UPDATE requests SET status = 'expired' WHERE status = 'pending' AND expires_at <= ?`).bind(now),
    db.prepare(`DELETE FROM requests WHERE status = 'sending' AND created_at <= ?`).bind(now - SENDING_MS),
    db.prepare(`DELETE FROM requests WHERE status IN ('approved', 'released') AND end_at <= ?`).bind(cutoff),
    db.prepare(`DELETE FROM requests WHERE status IN ('declined', 'expired', 'approving') AND created_at <= ?`).bind(cutoff),
  ]);
}

