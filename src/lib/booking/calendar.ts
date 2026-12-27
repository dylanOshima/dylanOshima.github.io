export type Slots = { start: string; label: string; summary: string }[];

// Treat local dates as calendar coordinates. Stepping the original instants by
// 24 hours would skip or repeat dates in zones where the clocks change.
export function calendarMonths(days: Map<string, Slots>, timeZone: string, today = Date.now()) {
  const local = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' });
  function coordinates(ms: number) {
    const parts = Object.fromEntries(local.formatToParts(ms).map(({ type, value }) => [type, value]));
    return { month: Date.UTC(+parts.year, +parts.month - 1), day: +parts.day };
  }
  const now = coordinates(today);
  const months = new Map<number, Map<number, Slots>>();
  for (const slots of days.values()) {
    const { month, day } = coordinates(Date.parse(slots[0].start));
    if (!months.has(month)) months.set(month, new Map());
    months.get(month)!.set(day, slots);
  }
  const title = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' });
  const full = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', dateStyle: 'full' });
  const short = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });
  return Array.from(months, ([month, available]) => {
    const first = new Date(month);
    const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    return {
      title: title.format(first),
      padding: (first.getUTCDay() + 6) % 7,
      days: Array.from({ length: count }, (_, i) => {
        const date = new Date(month);
        const day = i + 1;
        date.setUTCDate(day);
        return {
          day, slots: available.get(day), label: full.format(date), heading: short.format(date),
          today: now.month === month && now.day === day,
        };
      }),
    };
  });
}
