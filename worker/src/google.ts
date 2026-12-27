import { config } from './config.ts';
import { type Deps, type Env, Unavailable } from './env.ts';
import { type Interval, toIso } from './slots.ts';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const CALENDAR_URL = 'https://www.googleapis.com/calendar/v3';

type Call = 'token' | 'freebusy' | 'event_get' | 'event_insert';

/** Google certainly did not write the event, because it refused that write or was never asked. */
export class NotWritten extends Error {
  constructor(override readonly cause: unknown) {
    super('not written');
  }
}

export interface CalendarEvent {
  cancelled: boolean;
  /** Null only if cancelled. */
  start: number | null;
  /** Google makes the Meet link in the background, so a new event may not have one yet, or ever. */
  hasMeetLink: boolean;
}

interface EventBody {
  id?: string;
  status?: string;
  start?: { dateTime?: string; date?: string };
  hangoutLink?: string;
  conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] };
}

export class Google {
  #token = { value: '', expiresAt: 0 };

  constructor(private readonly deps: Deps) {}

  async busy(env: Env, range: Interval): Promise<Interval[]> {
    const ids = [env.GOOGLE_CALENDAR_ID, env.GOOGLE_BOOKINGS_CALENDAR_ID];
    const response = await this.#call(env, '/freeBusy', {
      timeMin: toIso(range.start),
      timeMax: toIso(range.end),
      items: ids.map((id) => ({ id })),
    });
    if (!response.ok) throw await failed('freebusy', response);
    const body = await readJson<{
      calendars?: Record<string, { errors?: unknown; busy?: { start?: string; end?: string }[] }>;
    }>('freebusy', response);
    return ids.flatMap((id) => {
      // Google reports a calendar it cannot read inside a successful answer.
      const calendar = body.calendars?.[id];
      const noErrors = calendar?.errors === undefined || (Array.isArray(calendar.errors) && !calendar.errors.length);
      if (!noErrors || !Array.isArray(calendar?.busy)) {
        throw new Unavailable('google_freebusy_calendar_error');
      }
      return calendar.busy.map((entry) => {
        const start = parseTime(entry?.start);
        const end = parseTime(entry?.end);
        if (start === null || end === null || end <= start) throw new Unavailable('google_freebusy_bad_answer');
        return { start, end };
      });
    });
  }

  /** Null if Google does not know the id. Throws unless the answer is complete, so a guess is never acted on. */
  async event(env: Env, requestId: string): Promise<CalendarEvent | null> {
    const response = await this.#call(env, `${eventsPath(env)}/${eventId(requestId)}`);
    if (response.status === 404 || response.status === 410) {
      await response.body?.cancel();
      return null;
    }
    if (!response.ok) throw await failed('event_get', response);
    const body = await readJson<EventBody>('event_get', response);
    const start = parseTime(body.start?.dateTime) ?? parseTime(body.start?.date, DATE);
    const cancelled = body.status === 'cancelled';
    const active = (body.status === 'confirmed' || body.status === 'tentative') && start !== null;
    if (body.id !== eventId(requestId) || !(cancelled || active)) throw new Unavailable('google_event_get_bad_answer');
    return { cancelled, start, hasMeetLink: hasMeetLink(body) };
  }

  /**
   * Safe to repeat: the id comes from the request, so Google refuses a second copy. Throws NotWritten if
   * there is certainly no event from this call. After any other error the event may or may not exist.
   */
  async createEvent(
    env: Env,
    request: { id: string; start_at: number; end_at: number; email: string; title: string | null },
  ): Promise<CalendarEvent> {
    const owner = env.OWNER_EMAIL.trim();
    const attendees = [{ email: owner }];
    if (request.email.toLowerCase() !== owner.toLowerCase()) attendees.push({ email: request.email });

    const event = {
      id: eventId(request.id),
      summary: request.title ?? config.eventTitle,
      description: request.title === null ? config.eventDescription : config.linkEventDescription,
      start: { dateTime: toIso(request.start_at), timeZone: config.timeZone },
      end: { dateTime: toIso(request.end_at), timeZone: config.timeZone },
      attendees,
      // The owner edits via calendar sharing. Guest permissions apply to everyone.
      guestsCanModify: false,
      guestsCanSeeOtherGuests: false,
      guestsCanInviteOthers: false,
    };
    const path = `${eventsPath(env)}?sendUpdates=all&conferenceDataVersion=1`;
    let response = await this.#write(env, path, {
      ...event,
      conferenceData: { createRequest: { requestId: event.id, conferenceSolutionKey: { type: 'hangoutsMeet' } } },
    });
    if (response.status === 400) {
      // Nothing was made. The calendar may not allow Meet, and a meeting without a link beats none.
      await response.body?.cancel();
      response = await this.#write(env, path, event);
    }
    if (response.ok) {
      // The event exists now, so an answer we cannot read only means we do not know about the link.
      const made = await readJson<EventBody>('event_insert', response).catch(() => ({}));
      return { cancelled: false, start: request.start_at, hasMeetLink: hasMeetLink(made) };
    }
    const failure = await failed('event_insert', response);
    if (response.status !== 409) {
      const refused = response.status >= 400 && response.status < 500 && response.status !== 408;
      throw refused ? new NotWritten(failure) : failure;
    }
    // The id exists already. A deleted event keeps its id, so check which it is. If this lookup fails, for
    // any reason, the event may well exist.
    const existing = await this.event(env, request.id);
    if (!existing) throw failure;
    return existing;
  }

  async #write(env: Env, path: string, body: unknown): Promise<Response> {
    try {
      await this.#accessToken(env);
    } catch (error) {
      throw new NotWritten(error);
    }
    return this.#call(env, path, body);
  }

  async #call(env: Env, path: string, body?: unknown): Promise<Response> {
    for (let attempt = 1; ; attempt++) {
      const token = await this.#accessToken(env);
      const response = await this.#fetch(CALENDAR_URL + path, {
        method: body ? 'POST' : 'GET',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (response.status !== 401 || attempt === 2) return response;
      await response.body?.cancel();
      this.#token.expiresAt = 0;
    }
  }

  async #accessToken(env: Env): Promise<string> {
    const now = this.deps.now();
    if (this.#token.expiresAt > now) return this.#token.value;
    const response = await this.#fetch(TOKEN_URL, {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        refresh_token: env.GOOGLE_REFRESH_TOKEN,
      }),
    });
    // 400 here usually means the refresh token expired or was revoked.
    if (!response.ok) throw await failed('token', response);
    const body = await readJson<{ access_token?: string; expires_in?: number }>('token', response);
    if (!body.access_token) throw new Unavailable('google_token_bad_answer');
    this.#token = { value: body.access_token, expiresAt: now + ((body.expires_in ?? 0) - 60) * 1000 };
    return body.access_token;
  }

  async #fetch(url: string, init: RequestInit): Promise<Response> {
    try {
      return await this.deps.fetch(url, { ...init, signal: AbortSignal.timeout(8000) });
    } catch {
      throw new Unavailable('google_unreachable');
    }
  }
}

/** Google allows 0-9 and a-v in an event id, which covers a UUID without its dashes. */
function eventId(requestId: string): string {
  return requestId.replaceAll('-', '');
}

function hasMeetLink(body: EventBody): boolean {
  const entries = body.conferenceData?.entryPoints;
  const video = Array.isArray(entries) && entries.some((entry) => entry?.entryPointType === 'video' && entry.uri);
  return Boolean(body.hangoutLink || video);
}

const DATE = /^\d{4}-\d\d-\d\d$/;
const DATE_TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)$/;

/** Null unless the time is real and complete. Date.parse alone turns 31 February into March. */
function parseTime(text: unknown, format = DATE_TIME): number | null {
  if (typeof text !== 'string' || !format.test(text)) return null;
  const day = text.slice(0, 10);
  const time = Date.parse(text);
  return !Number.isNaN(time) && new Date(day).toISOString().startsWith(day) ? time : null;
}

function eventsPath(env: Env): string {
  return `/calendars/${encodeURIComponent(env.GOOGLE_BOOKINGS_CALENDAR_ID)}/events`;
}

async function failed(what: Call, response: Response): Promise<Unavailable> {
  await response.body?.cancel();
  return new Unavailable(`google_${what}_${response.status}`);
}

async function readJson<T extends object>(what: Call, response: Response): Promise<T> {
  const body: unknown = await response.json().catch(() => null);
  if (typeof body !== 'object' || body === null) throw new Unavailable(`google_${what}_bad_answer`);
  return body as T;
}
