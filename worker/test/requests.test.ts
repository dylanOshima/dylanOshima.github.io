import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DAY } from '../src/config.ts';
import { ipGroup } from '../src/crypto.ts';
import { brokenDb, drop, MAIN, NOW, refuse, type Setup, setUp, SLOT, valid } from './setup.ts';

let t: Setup;
beforeEach(async () => {
  t = await setUp();
});

const answer = async (response: Response) => [response.status, await response.json()];

describe('a good request', () => {
  it('is stored, and only the owner is told', async () => {
    expect(await answer(await t.book())).toEqual([202, { status: 'pending' }]);
    const [row] = await t.rows();
    expect(row).toMatchObject({
      status: 'pending',
      start_at: Date.parse(SLOT),
      end_at: Date.parse('2027-01-05T17:30:00Z'),
      name: 'Ada Example',
      expires_at: Date.parse(SLOT),
    });
    expect(t.fakes.emails).toHaveLength(1);
    expect(t.fakes.emails[0]!.to).toBe(MAIN);
    expect(t.fakes.emails[0]!.text).toContain('Tue, 5 January 2027, 17:00 to 17:30 (Europe/London)');
    expect(t.fakes.events.size).toBe(0);
  });

  it('keeps no IP address or token in the clear', async () => {
    await t.book();
    const stored = JSON.stringify(await t.rows());
    expect(t.fakes.token).toMatch(/^[0-9a-f]{64}$/);
    expect(stored).not.toContain(t.fakes.token);
    expect(stored).not.toContain('192.0.2.1');
  });

  it('expires after 7 days when the meeting is later than that', async () => {
    await t.book({ start: '2027-01-20T17:00:00Z' });
    expect((await t.rows())[0]!.expires_at).toBe(NOW + 7 * DAY);
  });

  it('does not hold its time', async () => {
    await t.book();
    expect((await t.book({ email: 'bob@example.com' }, '192.0.2.2')).status).toBe(202);
  });

  it('accepts a missing note, and counts characters rather than bytes', async () => {
    expect((await t.book({ note: undefined, name: '名'.repeat(80) })).status).toBe(202);
    expect((await t.book({ note: '😀'.repeat(500), email: 'b@example.com' })).status).toBe(202);
  });
});

describe('meeting lengths', () => {
  it.each([15, 30, 60])('uses %i minutes in the review and both invitations', async durationMinutes => {
    const end = new Date(Date.parse(SLOT) + durationMinutes * 60000).toISOString().replace('.000Z', 'Z');
    expect((await t.book({ durationMinutes })).status).toBe(202);
    expect((await t.rows())[0]!.end_at).toBe(Date.parse(end));
    expect(t.fakes.emails[0]!.text).toContain('17:00 to ' + end.slice(11, 16));
    expect((await t.decide(t.fakes.token, 'approve')).status).toBe(200);
    expect([...t.fakes.events.values()][0]).toMatchObject({
      end: { dateTime: end }, attendees: [{ email: MAIN }, { email: valid.email }],
    });
  });

  it('checks the full range and buffer, closing time, allowed lengths and start interval', async () => {
    t.fakes.busy[MAIN] = [{ start: '2027-01-05T17:45:00Z', end: '2027-01-05T18:30:00Z' }];
    expect((await t.book({ durationMinutes: 60 })).status).toBe(409);
    expect((await t.book({ durationMinutes: 45 })).status).toBe(409);
    expect((await t.book({ durationMinutes: 60, start: '2027-01-05T19:30:00Z' })).status).toBe(409);
    expect((await t.book({ durationMinutes: 30, start: '2027-01-05T19:15:00Z' })).status).toBe(409);
    expect(await t.rows()).toEqual([]);
    expect((await t.book({ durationMinutes: 15, start: '2027-01-05T19:45:00Z' })).status).toBe(202);
  });
});

describe('bad input is 400', () => {
  it.each([
    ['durationMinutes', { durationMinutes: '15' }],
    ['durationMinutes', { durationMinutes: null }],
    ['durationMinutes', { durationMinutes: 0 }],
    ['durationMinutes', { durationMinutes: 15.5 }],
    ['start', { start: 'tomorrow' }],
    ['start', { start: '2027-02-31T17:00:00Z' }],
    ['start', { start: '2027-01-05T17:00:00+00:00' }],
    ['name', { name: '   ' }],
    ['name', { name: 'a'.repeat(81) }],
    ['name', { name: 'Ada\r\nBcc: x@example.com' }],
    ['name', { name: { $ne: 1 } }],
    ['email', { email: 'ada' }],
    ['email', { email: 'a@example.com, b@example.com' }],
    ['email', { email: 'Ada <a@example.com>' }],
    ['email', { email: 'a@example.com\nBcc: b@example.com' }],
    ['email', { email: `${'a'.repeat(60)}@${'b.'.repeat(100)}example.com` }],
    ['note', { note: 'a'.repeat(501) }],
    ['turnstileToken', { turnstileToken: 'a'.repeat(2049) }],
  ])('%s: %j', async (field, changes) => {
    expect(await answer(await t.book(changes))).toEqual([400, { error: 'invalid', fields: [field] }]);
    expect(t.fakes.calls).toEqual([]);
  });

  it('names every wrong field', async () => {
    const [, body] = await answer(await t.book({ name: '', email: '' }));
    expect(body).toEqual({ error: 'invalid', fields: ['name', 'email'] });
  });

  it.each([
    ['not JSON', { body: '{', headers: { 'content-type': 'application/json' } }],
    ['a list', { body: '[]', headers: { 'content-type': 'application/json' } }],
    ['too large', { body: JSON.stringify({ ...valid, extra: 'a'.repeat(20_000) }), headers: { 'content-type': 'application/json' } }],
    ['a form another site could post', { body: JSON.stringify(valid), headers: { 'content-type': 'text/plain' } }],
  ])('%s', async (_name, init) => {
    expect(await answer(await t.call('requests', { method: 'POST', ...init }))).toEqual([400, { error: 'invalid', fields: [] }]);
    expect(t.limits).toEqual([]);
  });

  it('stops reading a large body that does not give its size', async () => {
    const body = new ReadableStream({
      pull: (controller) => controller.enqueue(new Uint8Array(10_000)),
    });
    const response = await t.call('requests', { method: 'POST', body, headers: { 'content-type': 'application/json' } });
    expect(response.status).toBe(400);
  });
});

describe('order of checks', () => {
  it('stops at the first failure, before any later service is used', async () => {
    t.env.DB = brokenDb;
    t.rate.success = false;
    expect((await t.book({ email: 'x' })).status).toBe(400);
    expect(t.limits).toHaveLength(0);

    expect(await answer(await t.book({ turnstileToken: 'fail' }))).toEqual([429, { error: 'too_many' }]);
    expect(t.fakes.calls).toEqual([]);

    t.rate.success = true;
    expect(await answer(await t.book({ turnstileToken: 'fail' }))).toEqual([403, { error: 'bot_check' }]);
    expect(t.fakes.calls).toEqual(['turnstile']);

    // The database is touched only now, and the calendar still is not.
    expect((await t.book()).status).toBe(503);
    expect(t.fakes.calls).toEqual(['turnstile', 'turnstile']);
  });

  it('checks caps before the calendar, and the calendar before storing', async () => {
    t.fakes.override.freebusy = refuse(500);
    expect((await t.book()).status).toBe(503);
    expect(await t.rows()).toEqual([]);
    t.fakes.override = {};
    await t.book();
    expect(t.fakes.calls.slice(-3)).toEqual(['turnstile', 'freebusy', 'email']);
    t.fakes.calls.length = 0;
    expect((await t.book()).status).toBe(429);
    expect(t.fakes.calls).toEqual(['turnstile']);
  });
});

describe('Turnstile', () => {
  it.each([
    ['another hostname', { success: true, hostname: 'example.com', action: 'booking' }],
    ['another action', { success: true, hostname: 'www.dro.place', action: 'login' }],
    ['no action', { success: true, hostname: 'www.dro.place' }],
    ['a used or old token', { success: false, 'error-codes': ['timeout-or-duplicate'] }],
  ])('refuses %s', async (_name, result) => {
    t.fakes.override.turnstile = () => Response.json(result);
    expect(await answer(await t.book())).toEqual([403, { error: 'bot_check' }]);
    expect(await t.rows()).toEqual([]);
  });

  it('refuses a missing token without asking Cloudflare', async () => {
    expect((await t.book({ turnstileToken: undefined })).status).toBe(403);
    expect(t.fakes.calls).toEqual([]);
  });

  it.each([
    ['cannot be reached', drop],
    ['answers with an error page', () => new Response('<html>', { status: 502 })],
    ['answers "success" with an error status', () =>
      Response.json({ success: true, hostname: 'www.dro.place', action: 'booking' }, { status: 503 })],
    ['answers null', () => Response.json(null)],
    ['has a wrong secret', () => Response.json({ success: false, 'error-codes': ['invalid-input-secret'] })],
  ])('refuses the request when it %s', async (_name, turnstile) => {
    t.fakes.override.turnstile = turnstile;
    expect(await answer(await t.book())).toEqual([503, { error: 'unavailable' }]);
    expect(await t.rows()).toEqual([]);
    expect(t.fakes.emails).toEqual([]);
  });
});

describe('caps', () => {
  const at = (n: number) => `192.0.2.${n}`;

  it('allows one waiting request per email address, whatever its case', async () => {
    await t.book();
    expect(await answer(await t.book({ email: 'ADA@example.com' }, at(2)))).toEqual([429, { error: 'too_many' }]);
    await t.decide(t.fakes.token, 'decline');
    expect((await t.book({}, at(2))).status).toBe(202);
  });

  it('stops counting a request once it expires', async () => {
    await t.book({ start: '2027-01-20T17:00:00Z' });
    t.clock.now += 7 * DAY - 1;
    expect((await t.book({ start: '2027-01-20T17:00:00Z' })).status).toBe(429);
    t.clock.now += 1;
    expect((await t.book({ start: '2027-01-20T17:00:00Z' })).status).toBe(202);
  });

  it('allows three requests a day per IP address, declined ones included', async () => {
    for (const n of [1, 2, 3]) {
      expect((await t.book({ email: `a${n}@example.com` })).status).toBe(202);
      await t.decide(t.fakes.token, 'decline');
    }
    expect((await t.book()).status).toBe(429);
    t.clock.now += DAY;
    expect((await t.book({ start: '2027-01-08T17:00:00Z' })).status).toBe(202);
  });

  it('counts an IPv6 /64 as one address', async () => {
    for (const n of [1, 2, 3]) await t.book({ email: `a${n}@example.com` }, `2001:db8:0:1::${n}`);
    expect((await t.book({}, '2001:0db8:0000:0001:ffff::9')).status).toBe(429);
    expect((await t.book({}, '2001:db8:0:2::1')).status).toBe(202);
    expect(ipGroup('::1')).toBe('0:0:0:0::/64');
    expect(ipGroup('::ffff:192.0.2.1')).toBe('192.0.2.1');
  });

  it('allows 20 waiting requests in total', async () => {
    for (let n = 1; n <= 20; n++) {
      expect((await t.book({ email: `a${n}@example.com` }, at(n))).status).toBe(202);
    }
    expect((await t.book({}, at(21))).status).toBe(429);
  });

  it('holds when requests arrive together', async () => {
    const answers = await Promise.all([1, 2, 3, 4].map((n) => t.book({}, at(n))));
    expect(answers.map(({ status }) => status).sort()).toEqual([202, 429, 429, 429]);
    expect(await t.rows()).toHaveLength(1);
    expect(t.fakes.emails).toHaveLength(1);
  });
});

describe('times that cannot be had are 409', () => {
  it.each([
    ['off the grid', '2027-01-05T17:10:00Z'],
    ['too soon', '2027-01-04T17:00:00Z'],
    ['too far ahead', '2027-01-26T17:00:00Z'],
    ['at the weekend', '2027-01-09T17:00:00Z'],
    ['too late to end in time', '2027-01-05T20:00:00Z'],
  ])('%s', async (_name, start) => {
    expect(await answer(await t.book({ start }))).toEqual([409, { error: 'slot_taken' }]);
    expect(await t.rows()).toEqual([]);
  });

  it('checks the calendar itself, not the cached list, and then clears that list', async () => {
    await t.slots();
    t.fakes.busy[MAIN] = [{ start: SLOT, end: '2027-01-05T17:30:00Z' }];
    expect((await t.book()).status).toBe(409);
    const { slots } = (await (await t.slots()).json()) as { slots: string[] };
    expect(slots).not.toContain(SLOT);
  });
});

describe('failures keep nothing', () => {
  it('calendar down', async () => {
    t.fakes.override.freebusy = drop;
    expect(await answer(await t.book())).toEqual([503, { error: 'unavailable' }]);
    expect(await t.rows()).toEqual([]);
    expect(t.fakes.emails).toEqual([]);
  });

  it('email down', async () => {
    t.fakes.override.email = drop;
    expect(await answer(await t.book())).toEqual([503, { error: 'unavailable' }]);
    expect(await t.rows()).toEqual([]);
    t.fakes.override = {};
    expect((await t.book()).status).toBe(202);
  });

  /** Lets everything through except the statements that match. */
  function failing(pattern: RegExp) {
    const db = t.env.DB;
    t.env.DB = {
      prepare(sql: string) {
        if (pattern.test(sql)) throw new Error('D1_ERROR: down');
        return db.prepare(sql);
      },
    } as D1Database;
    return () => {
      t.env.DB = db;
    };
  }

  it('a stored request whose insert reply is lost is taken back, so a retry works', async () => {
    const db = t.env.DB;
    t.env.DB = {
      prepare(sql: string) {
        const statement = db.prepare(sql);
        if (!sql.startsWith('INSERT')) return statement;
        return {
          bind: (...values: unknown[]) => ({
            run: async () => {
              await statement.bind(...values).run();
              throw new Error('D1_ERROR: reply lost');
            },
          }),
        };
      },
    } as unknown as D1Database;
    expect(await answer(await t.book())).toEqual([503, { error: 'unavailable' }]);
    expect(await t.rows()).toEqual([]);
    expect(t.fakes.emails).toEqual([]);
    t.env.DB = db;
    expect((await t.book()).status).toBe(202);
  });

  it('writes nothing after the email is accepted', async () => {
    failing(/^(DELETE|UPDATE)/);
    expect((await t.book()).status).toBe(202);
    expect((await t.open(t.fakes.token)).status).toBe(200);
  });

  it('a request whose email and delete both fail waits until it expires, like any other', async () => {
    const recover = failing(/^DELETE/);
    t.fakes.override.email = drop;
    expect(await answer(await t.book())).toEqual([503, { error: 'unavailable' }]);
    recover();
    t.fakes.override = {};
    expect((await t.rows()).map(({ status }) => status)).toEqual(['pending']);
    expect((await t.book()).status).toBe(429);
    t.clock.now = Date.parse(SLOT);
    await t.cron();
    expect((await t.rows()).map(({ status }) => status)).toEqual(['expired']);
  });

  it.each([['approve', 'approved'], ['decline', 'declined']])(
    'keeps the record if the owner could %s before the email seemed to fail',
    async (action, status) => {
      const { send } = t.fakes;
      t.env.EMAIL.send = async (email) => {
        await send(email);
        expect((await t.decide(t.fakes.token, action)).status).toBe(200);
        drop();
      };
      expect((await t.book()).status).toBe(503);
      expect((await t.rows()).map((row) => row.status)).toEqual([status]);
      expect(t.fakes.events.size).toBe(action === 'approve' ? 1 : 0);
    },
  );

  it('mail that never answers', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      t.fakes.override.email = () => {
        void vi.advanceTimersByTimeAsync(15_000);
        return new Promise<never>(() => {});
      };
      expect((await t.book()).status).toBe(503);
    } finally {
      vi.useRealTimers();
    }
    expect(await t.rows()).toEqual([]);
  });

  it('rate limit down', async () => {
    t.env.RATE_LIMIT.limit = drop;
    expect((await t.book()).status).toBe(503);
    expect(t.fakes.calls).toEqual([]);
    expect(await t.rows()).toEqual([]);
  });

  it('storage down', async () => {
    t.env.DB = brokenDb;
    expect(await answer(await t.book())).toEqual([503, { error: 'unavailable' }]);
    expect(t.fakes.emails).toEqual([]);
  });
});

describe('what a visitor typed', () => {
  const nasty = { name: '<img src=x onerror=alert(1)>', note: '"><script>alert(1)</script>\r\nBcc: x@example.com' };

  it('is escaped in the email and kept out of its headers', async () => {
    await t.book(nasty);
    const email = t.fakes.emails[0]!;
    expect(email.html).not.toMatch(/<img|<script/);
    expect(email.html).toContain('&lt;img src=x');
    expect({ to: email.to, from: email.from, subject: email.subject }).toEqual({
      to: MAIN,
      from: 'booking@book.dro.place',
      subject: 'New booking request',
    });
    expect(Object.keys(email).sort()).toEqual(['from', 'html', 'subject', 'text', 'to']);
  });

  it('is escaped on the review page', async () => {
    await t.book(nasty);
    const html = await (await t.open(t.fakes.token)).text();
    expect(html).not.toMatch(/<img|<script/);
    expect(html).toContain('&lt;script&gt;');
  });

  it('never reaches the logs, even when things fail', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    t.fakes.override.email = () => {
      throw Object.assign(new Error('could not send ada@example.com Ada Example Hello'), { code: 'ada@example.com' });
    };
    await t.book();
    t.fakes.override = { event_insert: drop };
    await t.book();
    await t.decide(t.fakes.token, 'approve');
    const logged = JSON.stringify(log.mock.calls);
    log.mockRestore();
    expect(logged).toContain('email_other');
    expect(logged).toContain('google_unreachable');
    for (const secret of ['ada', 'Ada', 'Hello', t.fakes.token]) expect(logged).not.toContain(secret);
  });
});
