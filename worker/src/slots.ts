import { type Config, DAY, HOUR, MINUTE } from './config.ts';

export interface Interval {
  start: number;
  end: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

/** Local time minus UTC, in milliseconds. */
function offsetAt(time: number, timeZone: string): number {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formatters.set(timeZone, formatter);
  }
  const part: Record<string, number> = {};
  for (const { type, value } of formatter.formatToParts(time)) part[type] = Number(value);
  const local = Date.UTC(part.year!, part.month! - 1, part.day!, part.hour!, part.minute!, part.second!);
  return local - Math.floor(time / 1000) * 1000;
}

export function minutesOf(clock: string): number {
  const [hours, minutes] = clock.split(':').map(Number);
  return hours! * 60 + minutes!;
}

/** The date in a time zone, such as 2027-01-05. */
export function localDay(time: number, timeZone: string): string {
  return new Date(time + offsetAt(time, timeZone)).toISOString().slice(0, 10);
}

/** Every time the settings allow, in order, before looking at the calendar. */
export function candidateSlots(now: number, config: Config): number[] {
  const { timeZone } = config;
  const today = Date.parse(localDay(now, timeZone));
  const lastStart = minutesOf(config.dayEnd) - config.durationMinutes;
  const slots: number[] = [];

  for (let i = 0; i <= config.daysAhead; i++) {
    const day = today + i * DAY; // local midnight, written as if it were UTC
    if (config.lastDay !== null && new Date(day).toISOString().slice(0, 10) > config.lastDay) break;
    if (!config.weekdays.includes(new Date(day).getUTCDay())) continue;
    // Looking up an offset is slow, so check single times only when the clocks change nearby.
    const offsets = [...new Set([offsetAt(day - DAY, timeZone), offsetAt(day + 2 * DAY, timeZone)])];

    for (let minutes = minutesOf(config.dayStart); minutes <= lastStart; minutes += config.startEveryMinutes) {
      const local = day + minutes * MINUTE;
      const times = offsets.map((offset) => local - offset);
      const start =
        offsets.length === 1
          ? times[0]
          : times.filter((time) => time + offsetAt(time, timeZone) === local).sort((a, b) => a - b)[0];
      // A time skipped when the clocks go forward has no start.
      if (start === undefined || start < now + config.noticeHours * HOUR) continue;
      // A meeting during that change ends an hour later on the clock.
      const end = endOf(start, config);
      const closes = day + minutesOf(config.dayEnd) * MINUTE;
      if (offsets.length > 1 && end + offsetAt(end, timeZone) > closes) continue;
      slots.push(start);
    }
  }
  return slots;
}

export function endOf(start: number, config: Config): number {
  return start + config.durationMinutes * MINUTE;
}

export function withBuffer(start: number, end: number, config: Config): Interval {
  const buffer = config.bufferMinutes * MINUTE;
  return { start: start - buffer, end: end + buffer };
}

export function isFree(wanted: Interval, busy: Interval[]): boolean {
  return !busy.some(({ start, end }) => start < wanted.end && end > wanted.start);
}

export function toIso(time: number): string {
  return new Date(time).toISOString().replace('.000Z', 'Z');
}

export function describeTime(start: number, end: number, timeZone: string): string {
  const day = new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return `${day.format(start)}, ${clock.format(start)} to ${clock.format(end)} (${timeZone})`;
}
