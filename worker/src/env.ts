export interface Env {
  DB: D1Database;
  EMAIL: {
    send(message: { to: string; from: string; subject: string; text: string; html: string }): Promise<unknown>;
  };
  RATE_LIMIT: { limit(options: { key: string }): Promise<{ success: boolean }> };
  SITE_ORIGIN: string;
  OWNER_EMAIL: string;
  /** The owner's main calendar. Only its free/busy times can be read. */
  GOOGLE_CALENDAR_ID: string;
  /** Made by scripts/google-setup.mjs. Events go here. */
  GOOGLE_BOOKINGS_CALENDAR_ID: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  GOOGLE_REFRESH_TOKEN: string;
  TURNSTILE_SECRET: string;
  HASH_KEY: string;
}

/** What tests and local development replace. */
export interface Deps {
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  now: () => number;
}

/**
 * Everything that can appear in a log. Codes and names from other services may hold anything, so they are
 * only compared with these lists, never copied.
 */
const EMAIL_CODES = [
  'E_VALIDATION_ERROR',
  'E_FIELD_MISSING',
  'E_TOO_MANY_RECIPIENTS',
  'E_TOO_MANY_ATTACHMENTS',
  'E_SENDER_NOT_VERIFIED',
  'E_SENDER_DOMAIN_NOT_AVAILABLE',
  'E_SENDER_DOMAIN_NOT_CONFIGURED',
  'E_EMAIL_SENDING_NOT_READY',
  'E_RECIPIENT_NOT_ALLOWED',
  'E_RECIPIENT_PLAN_RESTRICTED',
  'E_RECIPIENT_SUPPRESSED',
  'E_ACCOUNT_SUSPENDED',
  'E_CONTENT_TOO_LARGE',
  'E_DELIVERY_FAILED',
  'E_RATE_LIMIT_EXCEEDED',
  'E_DAILY_LIMIT_EXCEEDED',
  'E_INTERNAL_SERVER_ERROR',
  'E_HEADER_NOT_ALLOWED',
  'E_HEADER_USE_API_FIELD',
  'E_HEADER_VALUE_INVALID',
  'E_HEADER_VALUE_TOO_LONG',
  'E_HEADER_NAME_INVALID',
  'E_HEADERS_TOO_LARGE',
  'E_HEADERS_TOO_MANY',
] as const;
const ERROR_NAMES = ['Error', 'TypeError', 'RangeError', 'SyntaxError', 'TimeoutError', 'AbortError'] as const;

type Code =
  | `email_${(typeof EMAIL_CODES)[number]}`
  | 'email_timeout'
  | 'email_other'
  | `turnstile_${'unreachable' | 'bad_answer' | TurnstileFault}`
  | 'turnstile_status'
  | `google_${'token' | 'freebusy' | 'event_get' | 'event_insert'}_${number | 'bad_answer'}`
  | 'google_unreachable'
  | 'google_freebusy_calendar_error'
  | 'claim_lost';

export const TURNSTILE_FAULTS = ['missing-input-secret', 'invalid-input-secret', 'bad-request', 'internal-error'] as const;
type TurnstileFault = (typeof TURNSTILE_FAULTS)[number];

/** A service we need is down, misconfigured, or gave an answer we cannot trust. */
export class Unavailable extends Error {
  constructor(readonly code: Code) {
    super(code);
    this.name = 'Unavailable';
  }
}

export function emailFailure(error: unknown): Unavailable {
  if (error instanceof Unavailable) return error;
  const code = (error as { code?: unknown } | null)?.code;
  const known = EMAIL_CODES.find((one) => one === code);
  return new Unavailable(known ? `email_${known}` : 'email_other');
}

type Where = 'slots' | 'requests' | 'review' | 'cleanup' | 'slots_cache' | 'delete_unsent' | 'other';

export function logFailure(where: Where, error: unknown): void {
  let code: string = 'other';
  if (error instanceof Unavailable) code = error.code;
  else if (error instanceof Error && error.message.startsWith('D1_')) code = 'd1';
  else if (error instanceof Error) code = ERROR_NAMES.find((name) => name === error.name) ?? 'other';
  console.error(JSON.stringify({ event: 'failure', where, code }));
}
