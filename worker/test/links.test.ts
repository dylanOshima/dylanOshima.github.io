import { applyD1Migrations } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { config, DAY, MINUTE } from '../src/config.ts';
import { DB, drop, MAIN, type Setup, setUp, SLOT, TEST_MIGRATIONS } from './setup.ts';

let t: Setup;
beforeEach(async () => {
  t = await setUp();
});

const CLOSED = [404, { error: 'link_closed' }];
const answer = async (response: Response) => [response.status, await response.json()];
const slotsOf = async (code?: string) =>
  (await (await t.slots('', code)).json()) as { title?: string; durationMinutes: number; slots: string[] };
const statuses = async () => (await t.rows()).map(({ status }) => status);
const change = (set: string) => DB.prepare(`UPDATE links SET ${set}`).run();

let people = 0;
/** Books as someone new. */
function book(code?: string, start = SLOT): Promise<Response> {
  people += 1;
  return t.book({ start, email: `guest${people}@example.com` }, `198.51.100.${people % 250}`, code);
}

describe('slots of a link', () => {
  it('restricts choices to flexible links and keeps the requested length through later edits', async () => {
    const code = await t.link();
    expect(await slotsOf(code)).not.toHaveProperty('alternatives');
    expect((await t.book({ durationMinutes: 60 }, undefined, code)).status).toBe(409);
    await DB.prepare('UPDATE links SET flexible = 1 WHERE code = ?').bind(code).run();
    expect(await slotsOf(code)).toMatchObject({ alternatives: [{ durationMinutes: 15 }, { durationMinutes: 60 }] });
    expect((await t.book({ durationMinutes: 60 }, undefined, code)).status).toBe(202);
    await DB.prepare('UPDATE links SET flexible = 0 WHERE code = ?').bind(code).run();
    expect((await t.decide(t.fakes.token, 'approve')).status).toBe(200);
    expect([...t.fakes.events.values()][0]).toMatchObject({
      summary: 'Mentoring with Sam', end: { dateTime: '2027-01-05T18:00:00Z' },
    });
  });

  it('use its name, length, days and hours', async () => {
    const code = await t.link({ minutes: 90, weekdays: '3', day_start: '09:00', day_end: '12:00' });
    const body = await slotsOf(code);
    expect(body).toMatchObject({ title: 'Mentoring with Sam', durationMinutes: 90, timeZone: 'Europe/London' });
    expect(body.slots.slice(0, 5)).toEqual([
      '2027-01-06T09:00:00Z',
      '2027-01-06T09:30:00Z',
      '2027-01-06T10:00:00Z',
      '2027-01-06T10:30:00Z',
      '2027-01-13T09:00:00Z',
    ]);
  });

  it('keep the notice, buffer and days ahead of the public page', async () => {
    const code = await t.link({ weekdays: '0,1,2,3,4,5,6', day_start: '11:00', day_end: '13:00', minutes: 60 });
    t.fakes.busy[MAIN] = [{ start: '2027-01-06T13:10:00Z', end: '2027-01-06T14:00:00Z' }];
    const { slots } = await slotsOf(code);
    expect(slots[0]).toBe('2027-01-05T12:00:00Z');
    expect(slots.filter((slot) => slot.startsWith('2027-01-06'))).toEqual(['2027-01-06T11:00:00Z', '2027-01-06T11:30:00Z']);
    expect(slots.at(-1)).toBe('2027-01-25T12:00:00Z');
  });

  it('stop after its last day', async () => {
    const code = await t.link({ last_day: '2027-01-07' });
    const { slots } = await slotsOf(code);
    expect(slots.at(-1)).toBe('2027-01-07T19:30:00Z');
    expect((await book(code, '2027-01-07T19:30:00Z')).status).toBe(202);
    expect((await book(code, '2027-01-08T17:00:00Z')).status).toBe(409);
  });

  it('keep local hours when the clocks change', async () => {
    // One link for each season, because the cache does not follow the test clock.
    const link = () => t.link({ weekdays: '0,1,5', day_start: '09:00', day_end: '10:00' });
    t.clock.now = Date.parse('2027-03-20T12:00:00Z');
    const spring = (await slotsOf(await link())).slots;
    expect(spring).toContain('2027-03-26T09:00:00Z');
    expect(spring).toContain('2027-03-28T08:00:00Z');
    expect(spring).toContain('2027-03-29T08:00:00Z');
    t.clock.now = Date.parse('2027-10-23T12:00:00Z');
    const autumn = (await slotsOf(await link())).slots;
    expect(autumn).toContain('2027-10-29T08:00:00Z');
    expect(autumn).toContain('2027-10-31T09:00:00Z');
  });

  it('never mix with the public cache, in either order', async () => {
    const code = await t.link({ day_start: '09:00', day_end: '10:00', title: 'Private name' });
    for (let round = 0; round < 2; round++) {
      const open = await slotsOf();
      expect(open).not.toHaveProperty('title');
      expect(open.slots[0]).toBe('2027-01-05T17:00:00Z');
      const mine = await slotsOf(code);
      expect(mine.title).toBe('Private name');
      expect(mine.slots[0]).toBe('2027-01-06T09:00:00Z');
    }
    t = await setUp();
    const again = await t.link({ title: 'Private name' });
    await slotsOf(again);
    expect(await slotsOf()).not.toHaveProperty('title');
    expect((await t.slots('', again)).headers.get('cache-control')).toBe('no-store');
  });
});

describe('the slots cache of a link', () => {
  const googleReads = () => t.fakes.calls.filter((call) => call === 'freebusy').length;
  const busyAtSlot = () => (t.fakes.busy[MAIN] = [{ start: SLOT, end: '2027-01-05T17:30:00Z' }]);

  it('asks Google once for many reads', async () => {
    const code = await t.link();
    const first = await slotsOf(code);
    for (let n = 0; n < 20; n++) expect(await slotsOf(code)).toEqual(first);
    expect(googleReads()).toBe(1);
  });

  it('is not shared with another link or the public page, even with the same settings', async () => {
    const codes = [await t.link({ title: 'One' }), undefined, await t.link({ title: 'Two' })];
    for (let round = 0; round < 2; round++) {
      const titles = [];
      for (const code of codes) titles.push((await slotsOf(code)).title);
      expect(titles).toEqual(['One', undefined, 'Two']);
    }
    expect(googleReads()).toBe(3);
  });

  it.each([
    ['switched off', 'enabled = 0'],
    ['past its last day', "last_day = '2027-01-03'"],
    ['used up', 'max_bookings = 1, past_bookings = 1'],
  ])('does not keep a link open that is %s', async (_name, set) => {
    const code = await t.link();
    await slotsOf(code);
    await change(set);
    expect(await answer(await t.slots('', code))).toEqual(CLOSED);
  });

  it.each([
    ['minutes', 'minutes = 60', (body) => expect(body.slots).not.toContain('2027-01-05T19:30:00Z')],
    ['days', "weekdays = '3'", (body) => expect(body.slots[0]).toBe('2027-01-06T17:00:00Z')],
    ['start', "day_start = '18:00'", (body) => expect(body.slots[0]).toBe('2027-01-05T18:00:00Z')],
    ['end', "day_end = '18:00'", (body) => expect(body.slots[2]).toBe('2027-01-06T17:00:00Z')],
    ['last day', "last_day = '2027-01-05'", (body) => expect(body.slots.at(-1)).toBe('2027-01-05T19:30:00Z')],
    ['name', "title = 'New name'", (body) => expect(body.title).toBe('New name')],
  ] as [string, string, (body: Awaited<ReturnType<typeof slotsOf>>) => void][])('shows a new %s at once', async (_name, set, check) => {
    const code = await t.link();
    await slotsOf(code);
    await change(set);
    check(await slotsOf(code));
  });

  it('is cleared by a 409, for that link only', async () => {
    const code = await t.link();
    const other = await t.link();
    for (const each of [code, other, undefined]) await slotsOf(each);
    busyAtSlot();
    expect((await book(code)).status).toBe(409);
    expect((await slotsOf(code)).slots).not.toContain(SLOT);
    expect((await slotsOf(other)).slots).toContain(SLOT);
    expect((await slotsOf()).slots).toContain(SLOT);
  });

  it('is cleared by an approval, with the public one', async () => {
    const code = await t.link();
    await book(code);
    for (const each of [code, undefined]) expect((await slotsOf(each)).slots).toContain(SLOT);
    expect((await t.decide(t.fakes.token, 'approve')).status).toBe(200);
    for (const each of [code, undefined]) expect((await slotsOf(each)).slots).not.toContain(SLOT);
  });

  it('does not keep a failure', async () => {
    const code = await t.link();
    t.fakes.override.freebusy = drop;
    expect((await t.slots('', code)).status).toBe(503);
    t.fakes.override = {};
    expect((await t.slots('', code)).status).toBe(200);
  });
});

describe('a request through a link', () => {
  it('has the length and name of the link, in the row, email, review page and event', async () => {
    const code = await t.link({ minutes: 45, title: 'Tea & <b>"talk"</b> 😀' });
    expect(await answer(await book(code))).toEqual([202, { status: 'pending' }]);
    const [row] = await t.rows();
    expect(row!.end_at - row!.start_at).toBe(45 * MINUTE);
    expect(row!.ip_hash).toBe('');
    expect(t.limits[0]).toBeTruthy();
    const email = t.fakes.emails[0]!;
    expect(email.subject).toBe('New booking request');
    expect(email.text).toContain('your private link “Tea & <b>"talk"</b> 😀”');
    expect(email.html).toContain('Tea &amp; &lt;b&gt;');
    const page = await (await t.open(t.fakes.token)).text();
    expect(page).toContain('Tea &amp; &lt;b&gt;');
    expect(page).not.toContain('<b>');
    for (const text of [email.text, email.html, page]) expect(text).not.toContain(code);

    expect((await t.decide(t.fakes.token, 'approve')).status).toBe(200);
    const [event] = t.fakes.events.values();
    expect(event).toMatchObject({
      summary: 'Tea & <b>"talk"</b> 😀',
      description: 'If you cannot make it, please decline this invite.',
      attendees: [{ email: MAIN }, { email: `guest${people}@example.com` }],
      guestsCanModify: false,
      guestsCanInviteOthers: false,
      guestsCanSeeOtherGuests: false,
      end: { dateTime: '2027-01-05T17:45:00Z' },
    });
    expect(JSON.stringify(event)).not.toContain('Ada');
    expect(await t.rows()).toMatchObject([{ link_id: row!.link_id, title: null, name: '', email: '', note: '' }]);
  });

  it('says so when a request came from the public page', async () => {
    await book();
    expect(t.fakes.emails[0]!.text).toContain('through the public page');
    expect(await (await t.open(t.fakes.token)).text()).toContain('The public page');
    await t.decide(t.fakes.token, 'approve');
    expect([...t.fakes.events.values()][0]!.summary).toBe(config.eventTitle);
  });

  it.each([
    ['edited', "title = 'Other', minutes = 15, last_day = '2027-01-04'"],
    ['switched off', 'enabled = 0'],
    ['removed', null],
  ])('keeps what it was when the link is %s', async (_name, set) => {
    await book(await t.link({ minutes: 60 }));
    if (set) await change(set);
    else await DB.prepare('DELETE FROM links').run();
    expect((await t.decide(t.fakes.token, 'approve')).status).toBe(200);
    expect([...t.fakes.events.values()][0]).toMatchObject({
      summary: 'Mentoring with Sam',
      start: { dateTime: SLOT },
      end: { dateTime: '2027-01-05T18:00:00Z' },
    });
  });

  it('is only for the times of the link', async () => {
    const code = await t.link({ day_start: '09:00', day_end: '10:00' });
    expect((await book(code, SLOT)).status).toBe(409);
    expect((await book(undefined, '2027-01-06T09:00:00Z')).status).toBe(409);
    expect((await book(code, '2027-01-06T09:00:00Z')).status).toBe(202);
  });
});

describe('overlaps between a 90 minute link and the public page', () => {
  // 17:00 to 18:30, so with the buffer the next free start is 19:00.
  it.each([
    ['2027-01-05T18:00:00Z', 409],
    ['2027-01-05T18:30:00Z', 409],
    ['2027-01-05T19:00:00Z', 200],
  ])('a public meeting at %s gives %i, whichever is approved first', async (start, status) => {
    for (const longFirst of [true, false]) {
      t = await setUp();
      // Google shows nothing busy, so only the claims in D1 decide.
      t.fakes.override.freebusy = () =>
        Response.json({ calendars: { [t.env.GOOGLE_CALENDAR_ID]: { busy: [] }, [t.env.GOOGLE_BOOKINGS_CALENDAR_ID]: { busy: [] } } });
      await book(await t.link({ minutes: 90 }));
      const long = t.fakes.token;
      await book(undefined, start);
      const short = t.fakes.token;
      const [first, second] = longFirst ? [long, short] : [short, long];
      expect((await t.decide(first, 'approve')).status).toBe(200);
      expect((await t.decide(second, 'approve')).status).toBe(status);
    }
  });

  it('checks the calendar for the whole meeting at approval', async () => {
    await book(await t.link({ minutes: 90 }));
    t.fakes.busy[MAIN] = [{ start: '2027-01-05T18:40:00Z', end: '2027-01-05T19:00:00Z' }];
    expect((await t.decide(t.fakes.token, 'approve')).status).toBe(409);
  });
});

describe('a closed link', () => {
  it('gives the same answer for every reason, and never the public times', async () => {
    const used = await t.link({ max_bookings: 1 });
    await book(used);
    const codes = {
      unknown: 'x'.repeat(22),
      empty: '',
      short: 'abc',
      long: 'x'.repeat(5000),
      sql: "' OR 1=1 --",
      off: await t.link({ enabled: 0 }),
      past: await t.link({ last_day: '2027-01-03' }),
      used,
    };
    const seen = new Set<string>();
    for (const code of Object.values(codes)) {
      for (const response of [await t.slots('', code), await book(code)]) {
        const headers = JSON.stringify([...response.headers]);
        seen.add(`${response.status} ${headers} ${await response.text()}`);
      }
    }
    expect([...seen]).toHaveLength(1);
    expect([...seen][0]).toMatch(/^404 .*\{"error":"link_closed"\}$/);
    expect(await t.rows()).toHaveLength(1);
  });

  it('works through its whole last day in the owner’s time zone', async () => {
    const code = await t.link({ last_day: '2027-07-01' });
    t.clock.now = Date.parse('2027-07-01T22:59:59Z');
    expect((await t.slots('', code)).status).toBe(200);
    t.clock.now += 1000;
    expect((await t.slots('', code)).status).toBe(404);
  });

  it('switched off after the slots were shown', async () => {
    const code = await t.link();
    expect((await slotsOf(code)).slots).toContain(SLOT);
    await change('enabled = 0');
    expect(await answer(await book(code))).toEqual(CLOSED);
    expect(await t.rows()).toEqual([]);
  });

  it.each([
    ['switched off', 'UPDATE links SET enabled = 0'],
    ['removed', 'DELETE FROM links'],
    ['given an earlier last day', "UPDATE links SET last_day = '2027-01-03'"],
  ])('%s while the calendar was being read', async (_name, sql) => {
    const code = await t.link();
    t.fakes.override.freebusy = async () => {
      await DB.prepare(sql).run();
      return undefined as never;
    };
    expect(await answer(await book(code))).toEqual(CLOSED);
    expect(await t.rows()).toEqual([]);
    expect(t.fakes.emails).toEqual([]);
  });

  it('is looked up only after the bot check', async () => {
    const response = await t.book({ turnstileToken: 'fail' }, '192.0.2.1', 'abc');
    expect(await answer(response)).toEqual([403, { error: 'bot_check' }]);
  });
});

describe('the number of bookings', () => {
  it('counts waiting and approved requests, but not declined or expired ones', async () => {
    const code = await t.link({ max_bookings: 2 });
    await book(code);
    await t.decide(t.fakes.token, 'approve');
    await book(code, '2027-01-06T17:00:00Z');
    expect(await answer(await book(code, '2027-01-07T17:00:00Z'))).toEqual(CLOSED);
    await t.decide(t.fakes.token, 'decline');
    expect((await book(code, '2027-01-07T17:00:00Z')).status).toBe(202);
    expect((await t.slots('', code)).status).toBe(404);
    t.clock.now = Date.parse('2027-01-07T17:00:00Z');
    expect((await t.slots('', code)).status).toBe(200);
  });

  it('lets one of two requests take the last one', async () => {
    const code = await t.link({ max_bookings: 1 });
    const answers = await Promise.all([book(code), book(code, '2027-01-06T17:00:00Z')]);
    expect(answers.map(({ status }) => status).sort()).toEqual([202, 404]);
    expect(await t.rows()).toHaveLength(1);
    expect(t.fakes.emails).toHaveLength(1);
  });

  it('counts an unclear approval after it expires', async () => {
    const code = await t.link({ max_bookings: 1 });
    await book(code);
    t.fakes.override.event_insert = drop;
    await t.decide(t.fakes.token, 'approve');
    const [row] = await t.rows();
    t.clock.now = row!.expires_at - 1;
    await t.cron();
    expect(await t.rows()).toEqual([row]);
    expect(row).toMatchObject({ name: 'Ada Example', title: 'Mentoring with Sam', note: 'Hello' });
    t.clock.now += 1;
    await t.cron();
    expect(await t.rows()).toMatchObject([{ status: 'approving', title: null, name: '', email: '', note: '' }]);
    expect((await t.slots('', code)).status).toBe(404);
  });

  it('still counts a meeting that was cancelled in Google', async () => {
    const code = await t.link({ max_bookings: 1 });
    await book(code);
    await t.decide(t.fakes.token, 'approve');
    for (const event of t.fakes.events.values()) event.status = 'cancelled';
    await book();
    expect((await t.decide(t.fakes.token, 'approve')).status).toBe(200);
    expect((await statuses()).sort()).toEqual(['approved', 'released']);
    expect((await t.slots('', code)).status).toBe(404);
    await change('max_bookings = 2');
    expect((await t.slots('', code)).status).toBe(200);
  });

  it('does not refill when old requests are deleted', async () => {
    const code = await t.link({ max_bookings: 2 });
    const other = await t.link({ max_bookings: 2 });
    await book(code);
    await t.decide(t.fakes.token, 'approve');
    await book(code, '2027-01-06T17:00:00Z');
    await t.decide(t.fakes.token, 'decline');
    t.clock.now += 40 * DAY;
    await t.cron();
    await t.cron();
    expect(await t.rows()).toEqual([]);
    const counts = await DB.prepare('SELECT code, past_bookings FROM links ORDER BY code').all();
    expect(counts.results).toEqual([{ code, past_bookings: 1 }, { code: other, past_bookings: 0 }]);
    await change('max_bookings = 1');
    expect((await t.slots('', code)).status).toBe(404);
  });
});

describe('caps', () => {
  it('a link takes 5 waiting requests, also at the same moment', async () => {
    const code = await t.link();
    const answers = await Promise.all(Array.from({ length: 8 }, () => book(code)));
    expect(answers.filter(({ status }) => status === 202)).toHaveLength(5);
    expect(answers.filter(({ status }) => status === 429)).toHaveLength(3);
    expect((await t.slots('', code)).status).toBe(200);
    expect((await book(await t.link())).status).toBe(202);
  });

  it('a full link does not touch the public caps', async () => {
    const code = await t.link();
    for (let n = 0; n < 5; n++) expect((await t.book({}, '192.0.2.1', code)).status).toBe(202);
    expect((await t.book({}, '192.0.2.1', code)).status).toBe(429);
    expect((await t.book()).status).toBe(202);
  });

  it('a full public page does not touch a link', async () => {
    for (let n = 0; n < config.maxPending; n++) expect((await book()).status).toBe(202);
    expect((await book()).status).toBe(429);
    const code = await t.link();
    for (let n = 0; n < 5; n++) expect((await book(code)).status).toBe(202);
  });

  it('the first rate limit still applies', async () => {
    t.rate.success = false;
    expect((await book(await t.link())).status).toBe(429);
    expect(t.fakes.calls).toEqual([]);
  });
});

it('keeps old links fixed when the duration choice is added', async () => {
  await DB.batch(['requests', 'links', 'd1_migrations'].map(table => DB.prepare(`DROP TABLE ${table}`)));
  await applyD1Migrations(DB, TEST_MIGRATIONS.slice(0, 2));
  const code = await t.link({ minutes: 45 });
  await applyD1Migrations(DB, TEST_MIGRATIONS);
  expect(await slotsOf(code)).toMatchObject({ durationMinutes: 45 });
  expect(await slotsOf(code)).not.toHaveProperty('alternatives');
  expect((await t.book({ durationMinutes: 15 }, undefined, code)).status).toBe(409);
  expect((await t.book({ durationMinutes: 45 }, undefined, code)).status).toBe(202);
});

it('the migration keeps old requests working, and the version before it too', async () => {
  await book();
  const [row] = await t.rows();
  await DB.batch(['requests', 'links', 'd1_migrations'].map((table) => DB.prepare(`DROP TABLE ${table}`)));
  await applyD1Migrations(DB, TEST_MIGRATIONS.slice(0, 1));
  const { link_id: _link, title: _title, ...old } = row!;
  const columns = Object.keys(old);
  const insert = DB.prepare(`INSERT INTO requests (${columns.join()}) VALUES (${columns.map(() => '?').join()})`);
  await insert.bind(...Object.values(old)).run();
  await applyD1Migrations(DB, TEST_MIGRATIONS);

  expect((await book()).status).toBe(202);
  expect((await t.rows()).map(({ link_id, title }) => [link_id, title])).toEqual([[null, null], [null, null]]);
  // The old code names only the old columns.
  await insert.bind(...Object.values({ ...old, id: 'later', token_hash: 'later', email: 'c@example.com' })).run();

  const [first] = t.fakes.emails;
  const token = /token=(\w+)/.exec(first!.text)![1]!;
  expect((await t.decide(token, 'approve')).status).toBe(200);
  expect([...t.fakes.events.values()][0]!.summary).toBe(config.eventTitle);
});
