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

/** A service we need is down or misconfigured. `code` is logged, so it must never hold personal data. */
export class Unavailable extends Error {
  /** `refused`: the service answered, and it certainly did nothing. */
  constructor(
    readonly code: string,
    readonly refused = false,
  ) {
    super(code);
    this.name = 'Unavailable';
  }
}

export function logFailure(where: string, error: unknown): void {
  // Other errors may quote what a visitor typed, so keep only a leading code such as D1_ERROR.
  const code =
    error instanceof Unavailable
      ? error.code
      : error instanceof Error
        ? `${error.name} ${/^[A-Z][A-Z0-9_]+(?=:)/.exec(error.message)?.[0] ?? ''}`.trim()
        : 'unknown';
  console.error(JSON.stringify({ event: 'failure', where, code }));
}
