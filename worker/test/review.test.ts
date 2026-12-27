import { beforeEach, describe, expect, it } from 'vitest';
import { config, DAY, MINUTE } from '../src/config.ts';
import { BOOKINGS, brokenDb, drop, MAIN, refuse, type Setup, setUp, SLOT } from './setup.ts';

let t: Setup;
beforeEach(async () => {
  t = await setUp();
});

/** Books as someone new, and gives the review token from the email. */
let people = 0;
async function booked(start = SLOT): Promise<string> {
  people += 1;
  expect((await t.book({ start, email: `guest${people}@example.com` }, `198.51.100.${people}`)).status).toBe(202);
  return t.fakes.token;
}
/** Google has not caught up with new events, so only the claim in D1 can stop a double booking. */
function calendarLooksFree() {
  t.fakes.override.freebusy = async () => {
    await scheduler.wait(10);
    return Response.json({ calendars: { [MAIN]: { busy: [] }, [BOOKINGS]: { busy: [] } } });
  };
}
const statuses = async () => (await t.rows()).map(({ status }) => status);

describe('the review page', () => {
  it('shows the request, and says the address is not verified', async () => {
    const response = await t.open(await booked());
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain(`guest${people}@example.com`);
    expect(html).toContain('not verified');
    expect(html).toContain('17:00 to 17:30');
  });

  it('changes nothing, however often it is opened', async () => {
    const token = await booked();
    const before = await t.rows();
    t.fakes.calls.length = 0;
    for (let i = 0; i < 3; i++) await t.open(token);
    await t.call(`review?token=${token}&action=approve`);
    expect(await t.rows()).toEqual(before);
    expect(t.fakes.calls).toEqual([]);
  });

  it('sends strict headers on every answer', async () => {
    const token = await booked();
    for (const response of [await t.open(token), await t.open('x'), await t.decide(token, 'decline')]) {
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(response.headers.get('referrer-policy')).toBe('no-referrer');
      expect(response.headers.get('x-frame-options')).toBe('DENY');
      expect(response.headers.get('content-security-policy')).toMatch(/^default-src 'none'.*form-action 'self'.*frame-ancestors 'none'/);
      expect(await response.text()).not.toMatch(/https?:/);
    }
  });

  it('refuses anyone without a good token', async () => {
    await booked();
    for (const token of ['', 'x', 'a'.repeat(64), "' OR 1=1 --"]) {
      expect((await t.open(token)).status).toBe(404);
      expect((await t.decide(token, 'approve')).status).toBe(404);
    }
    expect(await statuses()).toEqual(['pending']);
  });

  it('refuses an unknown action', async () => {
    expect((await t.decide(await booked(), 'delete')).status).toBe(400);
  });

  it('answers 503 when storage is down', async () => {
    t.env.DB = brokenDb;
    expect((await t.open('a'.repeat(64))).status).toBe(503);
  });
});

describe('approve', () => {
  it('creates one event with fixed wording and invites the owner and guest', async () => {
    const token = await booked();
    const [{ id } = { id: '' }] = await t.rows();
    expect((await t.decide(token, 'approve')).status).toBe(200);
    expect(await statuses()).toEqual(['approved']);
    expect([...t.fakes.events.values()]).toEqual([
      {
        id: id.replaceAll('-', ''),
        status: 'confirmed',
        summary: config.eventTitle,
        description: config.eventDescription,
        start: { dateTime: SLOT, timeZone: 'Europe/London' },
        end: { dateTime: '2027-01-05T17:30:00Z', timeZone: 'Europe/London' },
        attendees: [{ email: MAIN }, { email: `guest${people}@example.com` }],
        guestsCanModify: false,
        guestsCanSeeOtherGuests: false,
        guestsCanInviteOthers: false,
        hangoutLink: 'https://meet.google.com/fake-link',
        conferenceData: {
          createRequest: {
            requestId: id.replaceAll('-', ''),
            conferenceSolutionKey: { type: 'hangoutsMeet' },
            status: { statusCode: 'success' },
          },
        },
      },
    ]);
    expect(id.replaceAll('-', '')).toMatch(/^[0-9a-v]{5,1024}$/);
  });

  it('invites the approval inbox just once when the owner books with a different case', async () => {
    t.env.OWNER_EMAIL = 'Inbox@example.com';
    expect((await t.book({ start: SLOT, email: 'inbox@example.com' })).status).toBe(202);
    expect((await t.decide(t.fakes.token, 'approve')).status).toBe(200);
    expect([...t.fakes.events.values()][0]!.attendees).toEqual([{ email: 'Inbox@example.com' }]);
  });

  it('works once', async () => {
    const token = await booked();
    await t.decide(token, 'approve');
    const again = await t.decide(token, 'approve');
    expect(again.status).toBe(410);
    expect(await again.text()).toContain('Already approved');
    expect((await t.decide(token, 'decline')).status).toBe(410);
    const page = await t.open(token);
    expect(page.status).toBe(410);
    expect(await page.text()).not.toContain('example.com');
    expect(t.fakes.events.size).toBe(1);
    expect(await statuses()).toEqual(['approved']);
  });

  it('makes one event when pressed twice at once', async () => {
    const token = await booked();
    calendarLooksFree();
    const answers = await Promise.all([t.decide(token, 'approve'), t.decide(token, 'approve')]);
    expect(answers.filter(({ status }) => status === 200)).toHaveLength(1);
    expect(t.fakes.calls.filter((call) => call === 'event_insert')).toHaveLength(1);
    expect(await statuses()).toEqual(['approved']);
  });

  it('makes one event when two requests that overlap are approved at once', async () => {
    const first = await booked('2027-01-05T17:00:00Z');
    const second = await booked('2027-01-05T17:30:00Z'); // touches the first, so the buffer overlaps
    calendarLooksFree();
    const answers = await Promise.all([t.decide(first, 'approve'), t.decide(second, 'approve')]);
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(t.fakes.events.size).toBe(1);
    expect((await statuses()).sort()).toEqual(['approved', 'pending']);
  });

  it('allows a request that is a whole buffer away', async () => {
    const first = await booked('2027-01-05T17:00:00Z');
    const second = await booked('2027-01-05T18:00:00Z');
    await t.decide(first, 'approve');
    expect((await t.decide(second, 'approve')).status).toBe(200);
  });

  it('refuses a time that was taken since, and keeps the request waiting', async () => {
    const token = await booked();
    t.fakes.busy[MAIN] = [{ start: SLOT, end: '2027-01-05T17:30:00Z' }];
    expect((await t.decide(token, 'approve')).status).toBe(409);
    expect(t.fakes.events.size).toBe(0);
    expect(await statuses()).toEqual(['pending']);
    t.fakes.busy = {};
    expect((await t.decide(token, 'approve')).status).toBe(200);
  });

  it.each(['cancelled', 'moved'])('frees the time of an approved event that was %s in the calendar', async (change) => {
    const first = await booked();
    const second = await booked();
    await t.decide(first, 'approve');
    expect((await t.decide(second, 'approve')).status).toBe(409);
    const [event] = t.fakes.events.values();
    if (change === 'cancelled') event!.status = 'cancelled';
    else Object.assign(event!, { start: { dateTime: '2027-01-07T09:00:00Z' }, end: { dateTime: '2027-01-07T09:30:00Z' } });
    expect((await t.decide(second, 'approve')).status).toBe(200);
    expect((await statuses()).sort()).toEqual(['approved', 'released']);
  });
});

describe('the Meet link', () => {
  const NO_LINK = 'no Google Meet link yet';

  it('is made in the same call as the event', async () => {
    const response = await t.decide(await booked(), 'approve');
    const text = await response.text();
    expect(text).toContain('has a Google Meet link');
    expect(text).not.toContain(NO_LINK);
    expect(t.fakes.calls.filter((call) => call === 'event_insert')).toHaveLength(1);
  });

  it.each(['pending', 'failure', 'refused'] as const)('%s: still one approved event, and the owner is told', async (meet) => {
    t.fakes.meet = meet;
    const token = await booked();
    const response = await t.decide(token, 'approve');
    expect(response.status).toBe(200);
    expect(await response.text()).toContain(NO_LINK);
    expect((await t.decide(token, 'approve')).status).toBe(410);
    expect(t.fakes.events.size).toBe(1);
    expect([...t.fakes.events.values()][0]!.attendees).toEqual([{ email: MAIN }, { email: `guest${people}@example.com` }]);
    expect(await statuses()).toEqual(['approved']);
  });

  it('is unknown, and the approval stands, when the answer cannot be read', async () => {
    const token = await booked();
    t.fakes.override.event_insert = () => new Response('<html>');
    const response = await t.decide(token, 'approve');
    expect(response.status).toBe(200);
    expect(await response.text()).toContain(NO_LINK);
    expect(await statuses()).toEqual(['approved']);
  });

  it.each([['success', false], ['pending', true]] as const)('%s: is checked again when a retry finds the event', async (meet, missing) => {
    t.fakes.meet = meet;
    const token = await booked();
    // The event is made, but the answer is lost.
    const { fetch } = t.fakes;
    t.fakes.override.event_insert = () => {
      t.fakes.override = {};
      const body = JSON.stringify(t.fakes.bodies.event_insert);
      return fetch('https://www.googleapis.com/events?conferenceDataVersion=1', { method: 'POST', body }).then(drop);
    };
    expect((await t.decide(token, 'approve')).status).toBe(503);
    t.clock.now += 5 * MINUTE;
    expect((await (await t.decide(token, 'approve')).text()).includes(NO_LINK)).toBe(missing);
    expect(t.fakes.events.size).toBe(1);
  });

  it('keeps the claim if the second try, without a link, gets no answer', async () => {
    const token = await booked();
    let first = true;
    t.fakes.override.event_insert = () => {
      if (!first) return drop();
      first = false;
      return refuse(400)();
    };
    expect((await t.decide(token, 'approve')).status).toBe(503);
    expect(await statuses()).toEqual(['approving']);
  });
});

describe('when Google fails during an approval', () => {
  it.each([
    ['the calendar cannot be read', { freebusy: refuse(503) }],
    ['the refresh token is dead', { token: refuse(400) }],
    ['the event is refused', { event_insert: refuse(403) }],
  ])('goes back to pending when %s', async (_name, override) => {
    const token = await booked();
    const [before] = await t.rows();
    t.clock.now += 2 * 60 * MINUTE; // past the life of the cached access token
    t.fakes.override = override;
    expect((await t.decide(token, 'approve')).status).toBe(503);
    expect(await t.rows()).toMatchObject([{ status: 'pending', name: before!.name, email: before!.email, note: before!.note }]);
    t.fakes.override = {};
    expect((await t.decide(token, 'approve')).status).toBe(200);
    expect(t.fakes.events.size).toBe(1);
  });

  /** An insert whose answer is lost, whether or not Google made the event. */
  async function lostAnswer(made: boolean, failure: () => Response = drop): Promise<string> {
    const token = await booked();
    t.fakes.override.event_insert = () => {
      if (made) {
        const body = t.fakes.bodies.event_insert as { id: string };
        t.fakes.events.set(body.id, { ...body, status: 'confirmed' } as never);
      }
      return failure();
    };
    expect((await t.decide(token, 'approve')).status).toBe(503);
    expect(await statuses()).toEqual(['approving']);
    t.fakes.override = {};
    return token;
  }

  it.each([['a timeout', drop], ['a server error', refuse(500)]])('keeps the claim after %s', async (_name, failure) => {
    const token = await lostAnswer(false, failure);
    const other = await booked();
    expect((await t.decide(other, 'approve')).status).toBe(409);
    expect((await t.decide(token, 'approve')).status).toBe(409);
    expect((await t.decide(token, 'decline')).status).toBe(409);
    expect((await t.open(token)).status).toBe(200);
    expect(await statuses()).toEqual(['approving', 'pending']);
  });

  it('finds its own event on a retry, without asking whether the time is free', async () => {
    const token = await lostAnswer(true);
    t.clock.now += 5 * MINUTE;
    t.fakes.calls.length = 0;
    expect((await t.decide(token, 'approve')).status).toBe(200);
    expect(t.fakes.calls).toEqual(['event_get']);
    expect(await statuses()).toEqual(['approved']);
    expect(t.fakes.events.size).toBe(1);
  });

  it('makes the event on a retry if there was none', async () => {
    const token = await lostAnswer(false);
    t.clock.now += 5 * MINUTE;
    expect((await t.decide(token, 'approve')).status).toBe(200);
    expect(t.fakes.events.size).toBe(1);
  });

  it('refuses to decline once the event is found', async () => {
    const token = await lostAnswer(true);
    t.clock.now += 5 * MINUTE;
    expect(await (await t.decide(token, 'decline')).text()).toContain('Not declined');
    expect(await statuses()).toEqual(['approved']);
  });

  it('declines once Google says there is no event', async () => {
    const token = await lostAnswer(false);
    t.clock.now += 5 * MINUTE - 1;
    expect((await t.decide(token, 'decline')).status).toBe(409);
    t.clock.now += 1;
    const response = await t.decide(token, 'decline');
    expect(response.status).toBe(200);
    expect(await statuses()).toEqual(['declined']);
    // Not found is not proof, so neither page may promise that nothing was added.
    for (const text of [await response.text(), await (await t.open(token)).text()]) {
      expect(text).toContain('Google shows no event');
      expect(text).toContain('Check your Bookings calendar');
      expect(text).not.toContain('Nothing was added');
    }
  });

  it('makes no promise when a request expires after an approval was tried', async () => {
    const token = await lostAnswer(false);
    t.clock.now += 5 * MINUTE;
    t.fakes.busy[MAIN] = [{ start: SLOT, end: '2027-01-05T17:30:00Z' }];
    expect((await t.decide(token, 'approve')).status).toBe(409);
    expect(await statuses()).toEqual(['pending']);
    t.clock.now = Date.parse(SLOT);
    expect(await (await t.open(token)).text()).not.toContain('Nothing was added');
  });

  it('keeps the claim if the lookup fails too', async () => {
    const token = await lostAnswer(true);
    t.clock.now += 5 * MINUTE;
    t.fakes.override.event_get = refuse(500);
    expect((await t.decide(token, 'decline')).status).toBe(503);
    expect(await statuses()).toEqual(['approving']);
  });

  it('does not count a cancelled event as success', async () => {
    const token = await lostAnswer(true);
    for (const event of t.fakes.events.values()) event.status = 'cancelled';
    t.clock.now += 5 * MINUTE;
    expect((await t.decide(token, 'approve')).status).toBe(410);
    expect(await t.rows()).toMatchObject([{ status: 'released', name: '', email: '', note: '' }]);
  });

  it.each([['confirmed', 200, 'approved'], ['cancelled', 410, 'released']])(
    'treats "already exists" with a %s event as %i',
    async (status, code, result) => {
      const token = await booked();
      const [row] = await t.rows();
      // Not seen as busy, so the insert is what finds it.
      t.fakes.override.freebusy = () => {
        const id = row!.id.replaceAll('-', '');
        t.fakes.events.set(id, { id, status, start: { dateTime: SLOT }, end: { dateTime: SLOT } } as never);
        t.fakes.override = {};
        return Response.json({ calendars: { [MAIN]: { busy: [] }, [BOOKINGS]: { busy: [] } } });
      };
      expect((await t.decide(token, 'approve')).status).toBe(code);
      expect(await statuses()).toEqual([result]);
    },
  );
});

describe('answers from Google that settle nothing', () => {
  const unclear: [string, () => Response][] = [
    ['refused', refuse(403)],
    ['not found', refuse(404)],
    ['a server error', refuse(500)],
    ['no answer', drop],
    ['empty', () => Response.json({})],
    ['null', () => Response.json(null)],
  ];

  it.each(unclear)('an insert conflict, then a lookup that is %s, keeps the claim', async (_name, event_get) => {
    const token = await booked();
    t.fakes.override = { event_insert: refuse(409), event_get };
    expect((await t.decide(token, 'approve')).status).toBe(503);
    expect((await t.decide(token, 'decline')).status).toBe(409);
    expect(await statuses()).toEqual(['approving']);
  });

  it('an insert conflict, then a refused token refresh, keeps the claim', async () => {
    const token = await booked();
    t.fakes.override = {
      event_insert: () => {
        t.fakes.override.token = refuse(400);
        return refuse(409)();
      },
      event_get: refuse(401),
    };
    expect((await t.decide(token, 'approve')).status).toBe(503);
    expect(t.fakes.calls.at(-1)).toBe('token');
    expect(await statuses()).toEqual(['approving']);
  });

  it('keeps the claim when a retry sees no event, then a conflict, then a refused lookup', async () => {
    const token = await booked();
    t.fakes.override.event_insert = drop;
    await t.decide(token, 'approve');
    t.clock.now += 5 * MINUTE;
    let lookups = 0;
    t.fakes.override = { event_insert: refuse(409), event_get: () => refuse(++lookups === 1 ? 404 : 403)() };
    expect((await t.decide(token, 'approve')).status).toBe(503);
    expect(lookups).toBe(2);
    expect((await t.decide(token, 'decline')).status).toBe(409);
    expect(await statuses()).toEqual(['approving']);
  });

  const incomplete = [
    { status: 'confirmed' },
    { status: 'confirmed', start: {} },
    { status: 'confirmed', start: { dateTime: 'soon' } },
    { status: 'confirmed', start: { dateTime: '2027-02-31T17:00:00Z' } },
    { status: 'confirmed', start: { dateTime: '2027-01-07T09:00:00' } },
    { status: 'confirmed', start: { dateTime: '2027-01-07' } },
    { status: 'confirmed', start: { date: '2027-02-31' } },
    { status: 'confirmed', start: { date: '2027-01-07T09:00:00Z' } },
    { start: { dateTime: '2027-01-07T09:00:00Z' } },
    { status: 'unheard of', start: { dateTime: '2027-01-07T09:00:00Z' } },
    { id: 'another', status: 'cancelled' },
  ];

  it.each(incomplete)('%j never frees the time of an approved event', async (answer) => {
    const first = await booked();
    const second = await booked();
    await t.decide(first, 'approve');
    const [id] = t.fakes.events.keys();
    t.fakes.override.event_get = () => Response.json({ id, ...answer });
    expect((await t.decide(second, 'approve')).status).toBe(409);
    expect((await statuses()).sort()).toEqual(['approved', 'pending']);
  });

  it.each(incomplete)('%j does not settle an interrupted approval', async (answer) => {
    const token = await booked();
    const [row] = await t.rows();
    t.fakes.override.event_insert = drop;
    await t.decide(token, 'approve');
    t.clock.now += 5 * MINUTE;
    t.fakes.override = { event_get: () => Response.json({ id: row!.id.replaceAll('-', ''), ...answer }) };
    for (const action of ['approve', 'decline']) {
      expect((await t.decide(token, action)).status).toBe(503);
      expect(await statuses()).toEqual(['approving']);
      t.clock.now += 5 * MINUTE;
    }
  });

  it('a missing event keeps its time held', async () => {
    const first = await booked();
    const second = await booked();
    await t.decide(first, 'approve');
    t.fakes.events.clear();
    t.clock.now += 5 * MINUTE;
    expect((await t.decide(second, 'approve')).status).toBe(409);
    expect((await statuses()).sort()).toEqual(['approved', 'pending']);
  });

  it('an event moved to a whole day frees its time', async () => {
    const first = await booked();
    const second = await booked();
    await t.decide(first, 'approve');
    const [event] = t.fakes.events.values();
    Object.assign(event!, { start: { date: '2027-01-08' }, end: { date: '2027-01-09' } });
    t.fakes.override.freebusy = () => Response.json({ calendars: { [MAIN]: { busy: [] }, [BOOKINGS]: { busy: [] } } });
    expect((await t.decide(second, 'approve')).status).toBe(200);
  });
});

describe('an approval still unclear when the request expires', () => {
  const start = '2027-01-15T17:00:00Z';

  async function expired(): Promise<string> {
    const token = await booked(start);
    t.fakes.override.event_insert = () => {
      const body = t.fakes.bodies.event_insert as { id: string };
      t.fakes.events.set(body.id, { ...body, status: 'confirmed' } as never);
      return drop();
    };
    await t.decide(token, 'approve');
    t.fakes.override = {};
    t.clock.now += 7 * DAY;
    return token;
  }

  it.each(['before', 'after'])('sends the owner to the calendar, %s the daily clean-up', async (when) => {
    const token = await expired();
    if (when === 'after') await t.cron();
    for (const response of [await t.open(token), await t.decide(token, 'approve'), await t.decide(token, 'decline')]) {
      expect(response.status).toBe(410);
      const text = await response.text();
      expect(text).toContain('Check your calendar');
      expect(text).not.toContain('Nothing was added');
    }
    expect(await statuses()).toEqual(['approving']);
  });

  it('holds its time until the event is clearly gone', async () => {
    await expired();
    calendarLooksFree(); // so the claim alone decides
    const other = await booked(start);
    expect((await t.decide(other, 'approve')).status).toBe(409);
    for (const event of t.fakes.events.values()) event.status = 'cancelled';
    expect((await t.decide(other, 'approve')).status).toBe(200);
    expect((await statuses()).sort()).toEqual(['approved', 'released']);
  });

  it('is deleted 30 days after the request', async () => {
    await expired();
    t.clock.now += 23 * DAY - 1;
    await t.cron();
    expect(await t.rows()).toHaveLength(1);
    t.clock.now += 1;
    await t.cron();
    expect(await t.rows()).toEqual([]);
  });
});

describe('decline', () => {
  it('tells nobody and works once', async () => {
    const token = await booked();
    t.fakes.calls.length = 0;
    expect((await t.decide(token, 'decline')).status).toBe(200);
    expect(t.fakes.calls).toEqual([]);
    expect(await statuses()).toEqual(['declined']);
    expect((await t.decide(token, 'approve')).status).toBe(410);
    expect(t.fakes.events.size).toBe(0);
  });

  it('and approve at once give one result', async () => {
    const token = await booked();
    await Promise.all([t.decide(token, 'approve'), t.decide(token, 'decline')]);
    expect(await statuses()).toEqual([t.fakes.events.size === 1 ? 'approved' : 'declined']);
  });
});

describe('guest data retention', () => {
  it.each(['approve', 'decline'])('clears contact details when deciding to %s, keeping the daily IP cap', async (action) => {
    const token = await booked();
    const [before] = await t.rows();
    expect(before!.ip_hash).not.toBe('');
    expect((await t.decide(token, action)).status).toBe(200);
    expect(await t.rows()).toMatchObject([{ name: '', email: '', note: '', ip_hash: before!.ip_hash }]);
    t.clock.now += DAY - 1;
    await t.cron();
    expect((await t.rows())[0]!.ip_hash).toBe(before!.ip_hash);
    t.clock.now += 1;
    await t.cron();
    expect((await t.rows())[0]!.ip_hash).toBe('');
  });

  it('retains review details until expiry, even after the IP cap ends', async () => {
    const token = await booked();
    const [before] = await t.rows();
    t.clock.now += DAY;
    await t.cron();
    expect(await t.rows()).toEqual([{ ...before, ip_hash: '' }]);
    expect((await t.open(token)).status).toBe(200);
    t.clock.now = before!.expires_at;
    await t.cron();
    expect(await t.rows()).toMatchObject([{ status: 'expired', name: '', email: '', note: '' }]);
  });
});

describe('expiry and clean-up', () => {
  it.each([
    ["at the meeting's start", SLOT, Date.parse(SLOT)],
    ['after 7 days', '2027-01-20T17:00:00Z', Date.parse('2027-01-11T12:00:00Z')],
  ])('the link stops working %s', async (_name, start, end) => {
    const token = await booked(start);
    t.clock.now = end - 1;
    expect((await t.open(token)).status).toBe(200);
    t.clock.now = end;
    expect((await t.open(token)).status).toBe(410);
    expect((await t.decide(token, 'approve')).status).toBe(410);
    expect((await t.decide(token, 'decline')).status).toBe(410);
    expect(t.fakes.events.size).toBe(0);
  });

  it('deletes remaining scheduling records after 30 days', async () => {
    const late = '2027-01-22T17:00:00Z';
    const approved = await booked(late);
    await t.decide(approved, 'approve');
    const declined = await booked();
    await t.decide(declined, 'decline');
    await booked(); // left to expire
    const created = t.clock.now;

    t.clock.now = created + 8 * DAY;
    await t.cron();
    expect((await statuses()).sort()).toEqual(['approved', 'declined', 'expired']);

    t.clock.now = created + 30 * DAY - 1;
    await t.cron();
    expect(await t.rows()).toHaveLength(3);
    t.clock.now += 1;
    await t.cron();
    expect(await statuses()).toEqual(['approved']);

    const end = Date.parse(late) + 30 * MINUTE;
    t.clock.now = end + 30 * DAY - 1;
    await t.cron();
    expect(await t.rows()).toHaveLength(1);
    t.clock.now += 1;
    await t.cron();
    expect(await t.rows()).toEqual([]);
  });

  it('reports a failed clean-up', async () => {
    t.env.DB = brokenDb;
    await expect(t.cron()).rejects.toThrow('cleanup failed');
  });
});
