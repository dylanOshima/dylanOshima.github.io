export function groupSlots(starts: string[], minutes: number, timeZone: string) {
  const calendar = new Intl.DateTimeFormat('en-GB', { timeZone, dateStyle: 'full' });
  const date = (ms: number) => calendar.format(ms).replace(',', '');
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const zoneName = new Intl.DateTimeFormat('en-GB', { timeZone, timeZoneName: 'shortOffset' });
  const offset = (ms: number) => zoneName.formatToParts(ms).find(part => part.type === 'timeZoneName')!.value.replace(/^GMT\+0$/, 'GMT');
  const days = new Map<string, { start: string; label: string; summary: string }[]>();
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const start of starts) {
    const key = date(Date.parse(start)) + clock.format(Date.parse(start));
    if (seen.has(key)) repeated.add(key);
    seen.add(key);
  }
  for (const start of starts) {
    const from = Date.parse(start);
    const to = from + minutes * 60000;
    const day = date(from);
    const endDay = date(to);
    const showOffset = repeated.has(day + clock.format(from)) || offset(from) !== offset(to);
    const time = (ms: number) => clock.format(ms) + (showOffset
      ? ' ' + offset(ms) : '');
    const label = time(from);
    const summary = day + ', ' + label + '–' + (endDay === day ? '' : endDay + ', ') + time(to) + ' (' + timeZone + ')';
    if (!days.has(day)) days.set(day, []);
    days.get(day)!.push({ start, label, summary });
  }
  return days;
}

export const errors = {
  name: 'Enter your name using 1 to 80 characters.',
  email: 'Enter a valid email address using up to 254 characters.',
  note: 'Keep your note to 500 characters or fewer.',
  start: 'Choose an available time.',
  turnstileToken: 'Please complete the bot check again.',
};
export type Field = keyof typeof errors;

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function instant(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 19) === value.slice(0, 19);
}

export type LengthOption = { minutes: number; starts: string[] };

function lengthOption(data: unknown): LengthOption | null {
  if (!record(data) || typeof data.durationMinutes !== 'number' || !Number.isSafeInteger(data.durationMinutes)
      || data.durationMinutes <= 0 || !Array.isArray(data.slots) || !data.slots.every(instant)) return null;
  return { minutes: data.durationMinutes, starts: data.slots };
}

export function availability(status: number, data: unknown) {
  if (status !== 200 || !record(data) || typeof data.timeZone !== 'string' || !data.timeZone) return null;
  const primary = lengthOption(data);
  if (!primary) return null;
  const result = { ...primary, title: data.title };
  if (data.alternatives === undefined) return { ...result, alternatives: undefined };
  if (!Array.isArray(data.alternatives) || data.alternatives.length !== 2 || primary.minutes !== 30) return null;
  const alternatives: LengthOption[] = [];
  for (const entry of data.alternatives) {
    const option = lengthOption(entry);
    if (!option || ![15, 60].includes(option.minutes) || alternatives.some(o => o.minutes === option.minutes)) return null;
    alternatives.push(option);
  }
  return { ...result, alternatives };
}

export function outcome(status: number, data: unknown) {
  if (record(data)) {
    if (status === 202 && data.status === 'pending' && !('error' in data)) return 'pending';
    if (status === 400 && data.error === 'invalid' && Array.isArray(data.fields) && data.fields.length &&
        data.fields.every((key): key is Field => typeof key === 'string' && Object.hasOwn(errors, key))) return data.fields;
    if (status === 403 && data.error === 'bot_check') return 'bot_check';
    if (status === 409 && data.error === 'slot_taken') return 'slot_taken';
    if (status === 429 && data.error === 'too_many') return 'too_many';
  }
  return 'unavailable';
}
