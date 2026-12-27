import { beforeEach, describe, expect, it } from 'vitest';
import { config } from '../src/config.ts';
import { candidateSlots, toIso } from '../src/slots.ts';
import { BOOKINGS, MAIN, refuse, type Setup, setUp } from './setup.ts';

const on = (now: string, day: string, changes = {}) =>
  candidateSlots(Date.parse(now), { ...config, ...changes })
    .map(toIso)
    .filter((slot) => slot.startsWith(day));

describe('offered times', () => {
  it('starts every 30 minutes and ends by the end of the day', () => {
    expect(on('2027-01-04T12:00:00Z', '2027-01-06')).toEqual(
      ['17:00', '17:30', '18:00', '18:30', '19:00', '19:30'].map((time) => `2027-01-06T${time}:00Z`),
    );
    expect(on('2027-01-04T12:00:00Z', '2027-01-06', { durationMinutes: 45 }).at(-1)).toBe('2027-01-06T19:00:00Z');
  });

  it('keeps the notice period, weekdays and last day', () => {
    const slots = candidateSlots(Date.parse('2027-01-04T17:30:00Z'), config).map(toIso);
    expect(slots[0]).toBe('2027-01-05T17:30:00Z');
    expect(slots.at(-1)).toBe('2027-01-25T19:30:00Z');
    expect(slots.some((slot) => [0, 6].includes(new Date(slot).getUTCDay()))).toBe(false);
    expect(slots).toEqual([...slots].sort());
  });

  it('keeps local hours when the clocks go forward', () => {
    expect(on('2027-03-20T12:00:00Z', '2027-03-26')[0]).toBe('2027-03-26T17:00:00Z');
    expect(on('2027-03-20T12:00:00Z', '2027-03-29')[0]).toBe('2027-03-29T16:00:00Z');
    expect(on('2027-03-20T12:00:00Z', '2027-03-29')).toHaveLength(6);
  });

  it('keeps local hours when the clocks go back', () => {
    expect(on('2027-10-23T12:00:00Z', '2027-10-29')[0]).toBe('2027-10-29T16:00:00Z');
    expect(on('2027-10-23T12:00:00Z', '2027-11-01')[0]).toBe('2027-11-01T17:00:00Z');
  });

  it('offers no time that the clocks skip, and a repeated time once', () => {
    const night = { weekdays: [0], dayStart: '00:30', dayEnd: '02:30' };
    expect(on('2027-03-20T12:00:00Z', '2027-03-28', night)).toEqual(['2027-03-28T00:30:00Z', '2027-03-28T01:00:00Z']);
    expect(on('2027-10-23T12:00:00Z', '2027-10-31', night)).toEqual([
      '2027-10-31T00:00:00Z',
      '2027-10-31T00:30:00Z',
      '2027-10-31T02:00:00Z',
    ]);
  });

  it('offers no meeting that ends too late because the clocks change during it', () => {
    const night = { weekdays: [0], dayStart: '00:30', dayEnd: '02:30', durationMinutes: 60 };
    // From 00:30 to 02:30 on the clock is one hour that night.
    expect(on('2027-03-20T12:00:00Z', '2027-03-28', night)).toEqual(['2027-03-28T00:30:00Z']);
    expect(on('2027-03-20T12:00:00Z', '2027-03-28', { ...night, durationMinutes: 120 })).toEqual([]);
  });
});

describe('GET slots', () => {
  let t: Setup;
  beforeEach(async () => {
    t = await setUp();
  });
  const list = async (response: Response) => ((await response.json()) as { slots: string[] }).slots;

  it('answers in the shape of the contract', async () => {
    const response = await t.slots();
    expect(response.status).toBe(200);
    const body = (await response.json()) as { slots: string[] };
    expect(body).toMatchObject({ timeZone: 'Europe/London', durationMinutes: 30 });
    expect(body.slots[0]).toBe('2027-01-05T17:00:00Z');
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('checks all lengths with one read and handles a gap only a short meeting fits', async () => {
    t.fakes.busy[MAIN] = [{ start: '2027-01-05T17:30:00Z', end: '2027-01-05T18:30:00Z' }];
    const result = await (await t.slots()).json<{ slots: string[]; alternatives: { durationMinutes: number; slots: string[] }[] }>();
    expect(result.slots).not.toContain('2027-01-05T17:00:00Z');
    const [short, long] = result.alternatives;
    expect(short!.durationMinutes).toBe(15);
    expect(short!.slots).toContain('2027-01-05T17:00:00Z');
    expect(short!.slots).toContain('2027-01-05T19:45:00Z');
    expect(long!.durationMinutes).toBe(60);
    expect(long!.slots).not.toContain('2027-01-05T19:30:00Z');
    expect(t.fakes.calls).toEqual(['token', 'freebusy']);
  });

  it('keeps the buffer before and after busy times in either calendar', async () => {
    t.fakes.busy[MAIN] = [{ start: '2027-01-05T18:00:00Z', end: '2027-01-05T18:30:00Z' }];
    t.fakes.busy[BOOKINGS] = [{ start: '2027-01-06T20:14:00+00:00', end: '2027-01-06T21:00:00Z' }];
    const slots = await list(await t.slots());
    expect(slots.filter((slot) => slot.startsWith('2027-01-05'))).toEqual([
      '2027-01-05T17:00:00Z',
      '2027-01-05T19:00:00Z',
      '2027-01-05T19:30:00Z',
    ]);
    expect(slots.filter((slot) => slot.startsWith('2027-01-06')).at(-1)).toBe('2027-01-06T19:00:00Z');
  });

  it('offers a time that ends exactly one buffer before something busy', async () => {
    t.fakes.busy[MAIN] = [{ start: '2027-01-05T17:45:00Z', end: '2027-01-05T18:15:00Z' }];
    const slots = await list(await t.slots());
    expect(slots.slice(0, 2)).toEqual(['2027-01-05T17:00:00Z', '2027-01-05T18:30:00Z']);
  });

  it('gives an empty list when nothing is free', async () => {
    t.fakes.busy[MAIN] = [{ start: '2027-01-01T00:00:00Z', end: '2027-03-01T00:00:00Z' }];
    expect(await list(await t.slots())).toEqual([]);
  });

  it('caches for a minute, ignoring query strings', async () => {
    await t.slots();
    await t.slots('?a=1');
    await t.slots('?b=2');
    expect(t.fakes.calls.filter((call) => call === 'freebusy')).toHaveLength(1);
  });

  it.each([
    ['Google fails', { freebusy: refuse(500) }],
    ['the refresh token is dead', { token: refuse(400) }],
    ['one calendar has an error', {
      freebusy: () => Response.json({ calendars: { [MAIN]: { busy: [] }, [BOOKINGS]: { errors: [{ reason: 'notFound' }], busy: [] } } }),
    }],
    ['one calendar is missing', { freebusy: () => Response.json({ calendars: { [MAIN]: { busy: [] } } }) }],
    ['the answer is null', { freebusy: () => Response.json(null) }],
    ...[
      { start: 'x', end: 'y' },
      { start: '5', end: '6' },
      { start: '2027-02-31T18:00:00Z', end: '2027-03-31T18:00:00Z' },
      { start: '2027-01-05T18:00:00', end: '2027-01-05T19:00:00' },
      { start: '2027-01-05T18:00:00Z' },
      { start: '2027-01-05T18:00:00Z', end: '2027-01-05T16:00:00Z' },
      { start: '2027-01-05T18:00:00Z', end: '2027-01-05T18:00:00Z' },
      null,
    ].map((busy): [string, Setup['fakes']['override']] => [
      `a busy time is ${JSON.stringify(busy)}`,
      { freebusy: () => Response.json({ calendars: { [MAIN]: { busy: [busy] }, [BOOKINGS]: { busy: [] } } }) },
    ]),
  ] as [string, Setup['fakes']['override']][])('is unavailable, and not cached, when %s', async (_name, override) => {
    t.fakes.override = override;
    const response = await t.slots();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'unavailable' });
    t.fakes.override = {};
    expect((await t.slots()).status).toBe(200);
  });

  it('gets a new access token when Google rejects the old one', async () => {
    let first = true;
    t.fakes.override.freebusy = () => {
      if (!first) return undefined;
      first = false;
      return refuse(401)();
    };
    expect((await t.slots()).status).toBe(200);
    expect(t.fakes.calls).toEqual(['token', 'freebusy', 'token', 'freebusy']);
  });

  it('asks about both calendars for the whole range', async () => {
    await t.slots();
    expect(t.fakes.bodies.freebusy).toEqual({
      timeMin: '2027-01-05T16:45:00Z',
      timeMax: '2027-01-25T20:15:00Z',
      items: [{ id: MAIN }, { id: BOOKINGS }],
    });
  });

  it('answers 404 for anything else', async () => {
    expect((await t.call('nothing')).status).toBe(404);
    expect((await t.call('slots', { method: 'POST' })).status).toBe(404);
    for (const [path, method] of [['requests', 'GET'], ['requests', 'OPTIONS'], ['review', 'OPTIONS'], ['review', 'PUT']] as const) {
      const response = await t.call(path, { method });
      expect(response.status).toBe(404);
      expect(response.headers.has('access-control-allow-origin')).toBe(false);
    }
  });
});
