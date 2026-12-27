import { applyD1Migrations, createExecutionContext, type D1Migration, waitOnExecutionContext } from 'cloudflare:test';
import { env as testEnv } from 'cloudflare:workers';
import { Fakes } from '../dev/fakes.ts';
import { createWorker } from '../src/app.ts';
import type { Env } from '../src/env.ts';
import type { Link } from '../src/links.ts';
import type { BookingRequest } from '../src/store.ts';

export const { DB, TEST_MIGRATIONS } = testEnv as unknown as { DB: D1Database; TEST_MIGRATIONS: D1Migration[] };

export const ORIGIN = 'https://www.dro.place';
export const MAIN = 'owner@example.com';
export const BOOKINGS = 'bookings@group.calendar.example.com';
/** A Monday at noon. The first bookable time is the next day at 17:00. */
export const NOW = Date.parse('2027-01-04T12:00:00Z');
export const SLOT = '2027-01-05T17:00:00Z';

export const valid = { start: SLOT, name: 'Ada Example', email: 'ada@example.com', note: 'Hello', turnstileToken: 'ok' };

let links = 0;
/** Stores a private link and gives its code. */
async function addLink(changes: Partial<Link>): Promise<string> {
  links += 1;
  const link = {
    id: `link${links}`,
    code: `code${links}`.padEnd(22, '-'),
    title: 'Mentoring with Sam',
    minutes: 30,
    weekdays: '1,2,3,4,5',
    day_start: '17:00',
    day_end: '20:00',
    max_bookings: null,
    last_day: null,
    enabled: 1,
    created_at: NOW,
    ...changes,
  };
  const columns = Object.keys(link);
  await DB.prepare(`INSERT INTO links (${columns.join()}) VALUES (${columns.map(() => '?').join()})`)
    .bind(...Object.values(link))
    .run();
  return link.code;
}

/** A Worker with fake services, an empty database and a clock the test controls. */
export async function setUp() {
  await applyD1Migrations(DB, TEST_MIGRATIONS);
  await DB.batch([DB.prepare('DELETE FROM requests'), DB.prepare('DELETE FROM links')]);
  await caches.default.delete(`${ORIGIN}/api/booking/slots`);

  const fakes = new Fakes('www.dro.place');
  const clock = { now: NOW };
  const limits: string[] = [];
  const rate = { success: true };
  const env: Env = {
    DB,
    EMAIL: { send: fakes.send },
    RATE_LIMIT: {
      limit: async ({ key }) => {
        limits.push(key);
        return rate;
      },
    },
    SITE_ORIGIN: ORIGIN,
    OWNER_EMAIL: MAIN,
    GOOGLE_CALENDAR_ID: MAIN,
    GOOGLE_BOOKINGS_CALENDAR_ID: BOOKINGS,
    GOOGLE_CLIENT_ID: 'id',
    GOOGLE_CLIENT_SECRET: 'secret',
    GOOGLE_REFRESH_TOKEN: 'refresh',
    TURNSTILE_SECRET: 'secret',
    HASH_KEY: 'key',
  };
  const worker = createWorker({ fetch: fakes.fetch, now: () => clock.now });

  async function call(path: string, init?: RequestInit): Promise<Response> {
    const ctx = createExecutionContext();
    const response = await worker.fetch(new Request(`${ORIGIN}/api/booking/${path}`, init), env, ctx);
    await waitOnExecutionContext(ctx);
    return response;
  }

  return {
    env,
    fakes,
    clock,
    limits,
    rate,
    call,
    slots: (query = '', code?: string) => call(`slots${query}`, code === undefined ? {} : { headers: { 'x-booking-link': code } }),
    link: (changes: Partial<Link> = {}) => addLink(changes),
    book: (changes: Record<string, unknown> = {}, ip = '192.0.2.1', code?: string) =>
      call('requests', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'cf-connecting-ip': ip,
          ...(code === undefined ? {} : { 'x-booking-link': code }),
        },
        body: JSON.stringify({ ...valid, ...changes }),
      }),
    open: (token: string) => call(`review?token=${token}`),
    decide: (token: string, action: string) =>
      call('review', { method: 'POST', body: new URLSearchParams({ token, action }) }),
    cron: () => worker.scheduled({} as ScheduledController, env),
    rows: async () => (await DB.prepare('SELECT * FROM requests ORDER BY created_at').all<BookingRequest>()).results,
  };
}

export type Setup = Awaited<ReturnType<typeof setUp>>;

/** A database that fails on every call. */
export const brokenDb = {
  prepare() {
    throw new Error('D1_ERROR: down');
  },
} as unknown as D1Database;

export const refuse = (status: number) => () => Response.json({ error: 'x' }, { status });
export const drop = () => {
  throw new TypeError('network');
};
