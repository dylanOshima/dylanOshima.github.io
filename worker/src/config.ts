export const config = {
  timeZone: 'Europe/London',
  /** 0 is Sunday. */
  weekdays: [1, 2, 3, 4, 5],
  dayStart: '17:00',
  dayEnd: '20:00',
  startEveryMinutes: 30,
  durationMinutes: 30,
  /** Kept free before and after everything busy. */
  bufferMinutes: 15,
  noticeHours: 24,
  /** The last day offered is this many calendar days after today. */
  daysAhead: 21,
  /** Private links can have one, such as 2027-03-31. */
  lastDay: null as string | null,

  maxPendingPerEmail: 1,
  maxPerIpPerDay: 3,
  maxPending: 20,
  /** In place of the three caps above, for each private link. */
  maxPendingPerLink: 5,
  /** A request also expires when its meeting would start. */
  pendingDays: 7,
  keepDays: 30,

  slotsCacheSeconds: 60,
  /** The page must give the Turnstile widget this action. */
  turnstileAction: 'booking',
  /** Must match allowed_sender_addresses in wrangler.jsonc. */
  senderEmail: 'booking@book.dro.place',
  /** Guests see these in the invite. Never add anything a visitor typed. */
  eventTitle: 'Meeting with Dylan',
  eventDescription: 'Booked at https://www.dro.place/book/. If you cannot make it, please decline this invite.',
  /** For private links, whose guests did not use the public page. */
  linkEventDescription: 'If you cannot make it, please decline this invite.',
};

export type Config = typeof config;

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
