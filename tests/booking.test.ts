import { expect, it } from 'vitest';
import { availability, groupSlots, outcome } from '../src/lib/booking/model';

it('keeps the UTC values, gaps and Saturday in the guest zone', () => {
  const starts = ['2027-01-08T17:00:00Z', '2027-01-08T19:30:00Z'];
  const days = groupSlots(starts, 30, 'Asia/Tokyo');
  expect([...days.keys()]).toEqual(['Saturday 9 January 2027']);
  const slots = [...days.values()][0];
  expect(slots.map(slot => slot.start)).toEqual(starts);
  expect(slots.map(slot => slot.label)).toEqual(['02:00', '04:30']);
  expect(slots[0].summary).toBe('Saturday 9 January 2027, 02:00–02:30 (Asia/Tokyo)');
});

it('shows both dates across a year boundary', () => {
  const days = groupSlots(['2026-12-31T23:30:00Z'], 45, 'UTC');
  expect([...days.values()][0][0].summary).toBe('Thursday 31 December 2026, 23:30–Friday 1 January 2027, 00:15 (UTC)');
});

it('distinguishes repeated wall times by offset', () => {
  const days = groupSlots(['2026-10-25T00:30:00Z', '2026-10-25T01:30:00Z'], 30, 'Europe/London');
  expect([...days.values()][0].map(slot => slot.label)).toEqual(['01:30 GMT+1', '01:30 GMT']);
});

it('distinguishes unavailable slots from an empty list', () => {
  const data = { timeZone: 'Europe/London', durationMinutes: 30, slots: [] };
  expect(availability(200, data)).toEqual({ starts: [], minutes: 30 });
  expect(availability(503, data)).toBeNull();
  for (const slots of [null, [null], ['2027-02-30T17:30:00Z'], ['17:30']]) {
    expect(availability(200, { ...data, slots })).toBeNull();
  }
});

it('requires a complete set of valid length options when offered', () => {
  const data = { timeZone: 'Europe/London', durationMinutes: 30, slots: [] };
  const short = { durationMinutes: 15, slots: ['2027-01-05T19:45:00Z'] };
  const long = { durationMinutes: 60, slots: [] };
  expect(availability(200, { ...data, alternatives: [short, long] })?.alternatives).toEqual([
    { minutes: 15, starts: short.slots }, { minutes: 60, starts: [] },
  ]);
  for (const alternatives of [null, [short], [short, short], [short, data], [short, { ...long, slots: ['bad'] }]]) {
    expect(availability(200, { ...data, alternatives })).toBeNull();
  }
});

it('accepts only documented response combinations', () => {
  expect(outcome(202, { status: 'pending' })).toBe('pending');
  expect(outcome(400, { error: 'invalid', fields: ['email'] })).toEqual(['email']);
  expect(outcome(403, { error: 'bot_check' })).toBe('bot_check');
  expect(outcome(409, { error: 'slot_taken' })).toBe('slot_taken');
  expect(outcome(429, { error: 'too_many' })).toBe('too_many');
  expect(outcome(400, { error: 'invalid', fields: ['unknown'] })).toBe('unavailable');
  expect(outcome(202, null)).toBe('unavailable');
  expect(outcome(200, { status: 'pending' })).toBe('unavailable');
  expect(outcome(503, { error: 'slot_taken' })).toBe('unavailable');
  expect(outcome(429, '<html>')).toBe('unavailable');
});
