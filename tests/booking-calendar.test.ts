import { expect, it } from 'vitest';
import { calendarMonths } from '../src/lib/booking/calendar';
import { groupSlots } from '../src/lib/booking/model';

it('uses guest dates, including the next year, and pads weeks from Monday', () => {
  const starts = ['2026-12-30T17:00:00Z', '2026-12-31T17:00:00Z', '2026-12-31T17:30:00Z'];
  const zone = 'Asia/Tokyo';
  const [dec, jan] = calendarMonths(groupSlots(starts, 30, zone), zone, Date.parse(starts[0]));
  expect(dec.title).toBe('December 2026');
  expect(dec.days[30]).toMatchObject({ day: 31, today: true });
  expect(jan.title).toBe('January 2027');
  expect(jan.padding).toBe(4);
  expect(jan.days[0].slots?.map(slot => slot.start)).toEqual(starts.slice(1));
  expect(jan.days[1].slots).toBeUndefined();
});

it('keeps leap day and local dates west of UTC', () => {
  const zone = 'America/New_York';
  const starts = ['2028-03-01T01:30:00Z'];
  const [feb] = calendarMonths(groupSlots(starts, 45, zone), zone);
  expect(feb.days).toHaveLength(29);
  expect(feb.days[28].slots?.[0].label).toBe('20:30');
});
