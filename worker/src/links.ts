// Shared by the Worker and scripts/links.mjs, so both agree on whether a link works.
import { type Config, config } from './config.ts';
import { localDay } from './slots.ts';

export interface Link {
  id: string;
  code: string;
  title: string;
  minutes: number;
  flexible: number;
  weekdays: string;
  day_start: string;
  day_end: string;
  max_bookings: number | null;
  last_day: string | null;
  enabled: number;
  created_at: number;
  /** Requests the owner has not decided. */
  waiting: number;
  /** What counts towards `max_bookings`. */
  used: number;
}

// In all of these, ?1 is the time now.
const WAITING = `(SELECT COUNT(*) FROM requests WHERE link_id = links.id
  AND status IN ('pending', 'approving') AND expires_at > ?1)`;
// An approval that never got a clear answer may have made an event, so it counts even after it expires.
const USED = `(links.past_bookings + (SELECT COUNT(*) FROM requests WHERE link_id = links.id
  AND (status IN ('approving', 'approved', 'released') OR (status = 'pending' AND expires_at > ?1))))`;

export const SELECT_LINKS = `SELECT links.*, ${WAITING} AS waiting, ${USED} AS used FROM links`;

/** True only if link ?2 can take one more request. ?4 is the cap on waiting ones, ?6 the last day we checked. */
export const LINK_HAS_ROOM = `EXISTS (SELECT 1 FROM links WHERE id = ?2 AND enabled = 1 AND last_day IS ?6
  AND (max_bookings IS NULL OR ${USED} < max_bookings) AND ${WAITING} < ?4)`;

/** Why a link does not work, for the owner only, or null if it does. */
export function closedBecause(link: Link, now: number): string | null {
  if (!link.enabled) return 'switched off';
  if (link.last_day !== null && link.last_day < localDay(now, config.timeZone)) return 'past its last day';
  if (link.max_bookings !== null && link.used >= link.max_bookings) return 'all its bookings are used';
  return null;
}

/** The public settings, with the link's own in their place. */
export function linkConfig(link: Link): Config {
  return {
    ...config,
    durationMinutes: link.minutes,
    weekdays: link.weekdays.split(',').map(Number),
    dayStart: link.day_start,
    dayEnd: link.day_end,
    lastDay: link.last_day,
  };
}

// The first option is also the default for older clients that omit the duration.
export function meetingOptions(link: Link | null): Config[] {
  const base = link ? linkConfig(link) : config;
  if (link && !link.flexible) return [base];
  return [
    base,
    { ...base, durationMinutes: 15, startEveryMinutes: 15 },
    { ...base, durationMinutes: 60 },
  ];
}

/** For the owner's own requests, so it also finds a closed link. */
export async function findLink(db: D1Database, id: string, now: number): Promise<Link | null> {
  return db.prepare(`${SELECT_LINKS} WHERE id = ?2`).bind(now, id).first<Link>();
}

/** The link with this code, unless it is closed for any reason. */
export async function findOpenLink(db: D1Database, code: string, now: number): Promise<Link | null> {
  if (!/^[A-Za-z0-9_-]{22}$/.test(code)) return null;
  const link = await db.prepare(`${SELECT_LINKS} WHERE code = ?2`).bind(now, code).first<Link>();
  return link && closedBecause(link, now) === null ? link : null;
}
