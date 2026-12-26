import { config } from './config.ts';
import { type Deps, type Env, Unavailable } from './env.ts';
import { type Interval, toIso } from './slots.ts';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const CALENDAR_URL = 'https://www.googleapis.com/calendar/v3';

export interface CalendarEvent {
  cancelled: boolean;
  start: number;
  /** Google makes the Meet link in the background, so a new event may not have one yet, or ever. */
  hasMeetLink: boolean;
}

interface EventBody {
  status?: string;
  start?: { dateTime?: string };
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
      calendars?: Record<string, { errors?: unknown[]; busy?: { start: string; end: string }[] }>;
    }>('freebusy', response);
    return ids.flatMap((id) => {
      // Google reports a calendar it cannot read inside a successful answer.
      const calendar = body.calendars?.[id];
      if (!calendar || calendar.errors?.length || !Array.isArray(calendar.busy)) {
        throw new Unavailable('google_freebusy_calendar_error');
      }
      return calendar.busy.map(({ start, end }) => {
        const interval = { start: Date.parse(start), end: Date.parse(end) };
        if (Number.isNaN(interval.start) || Number.isNaN(interval.end)) throw new Unavailable('google_freebusy_bad_time');
        return interval;
      });
    });
  }

  async event(env: Env, requestId: string): Promise<CalendarEvent | null> {
    const response = await this.#call(env, `${eventsPath(env)}/${eventId(requestId)}`);
    if (response.status === 404 || response.status === 410) {
      await response.body?.cancel();
      return null;
    }
    if (!response.ok) throw await failed('event_get', response);
    return toEvent(await readJson<EventBody>('event_get', response));
  }

  /**
   * Safe to repeat: the id comes from the request, so Google refuses a second copy. If this throws an
   * Unavailable that is not `refused`, the event may or may not exist.
   */
  async createEvent(
    env: Env,
    request: { id: string; start_at: number; end_at: number; email: string },
  ): Promise<CalendarEvent> {
    const event = {
      id: eventId(request.id),
      summary: config.eventTitle,
      description: config.eventDescription,
      start: { dateTime: toIso(request.start_at), timeZone: config.timeZone },
      end: { dateTime: toIso(request.end_at), timeZone: config.timeZone },
      attendees: [{ email: request.email }],
      guestsCanInviteOthers: false,
    };
    const path = `${eventsPath(env)}?sendUpdates=all&conferenceDataVersion=1`;
    let response = await this.#call(env, path, {
      ...event,
      conferenceData: { createRequest: { requestId: event.id, conferenceSolutionKey: { type: 'hangoutsMeet' } } },
    });
    if (response.status === 400) {
      // Nothing was made. The calendar may not allow Meet, and a meeting without a link beats none.
      await response.body?.cancel();
      response = await this.#call(env, path, event);
    }
    if (!response.ok && response.status !== 409) throw await failed('event_insert', response);
    if (response.ok) {
      // The event exists now, so an answer we cannot read only means we do not know about the link.
      return toEvent(await readJson<EventBody>('event_insert', response).catch(() => ({})));
    }
    await response.body?.cancel();
    // 409: the id exists already. A deleted event keeps its id, so check which it is.
    const existing = await this.event(env, request.id);
    if (!existing) throw new Unavailable('google_event_insert_409');
    return existing;
  }

  async #call(env: Env, path: string, body?: unknown): Promise<Response> {
    for (let attempt = 1; ; attempt++) {
      const token = await this.#accessToken(env).catch((error: unknown) => {
        throw new Unavailable(error instanceof Unavailable ? error.code : 'google_token', true); // nothing was sent
      });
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
    if (!body.access_token) throw new Unavailable('google_token_missing');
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

function toEvent(body: EventBody): CalendarEvent {
  const video = body.conferenceData?.entryPoints?.some(({ entryPointType, uri }) => entryPointType === 'video' && uri);
  return {
    cancelled: body.status === 'cancelled',
    start: Date.parse(body.start?.dateTime ?? ''),
    hasMeetLink: Boolean(body.hangoutLink || video),
  };
}

function eventsPath(env: Env): string {
  return `/calendars/${encodeURIComponent(env.GOOGLE_BOOKINGS_CALENDAR_ID)}/events`;
}

async function failed(what: string, response: Response): Promise<Unavailable> {
  await response.body?.cancel();
  const refused = response.status >= 400 && response.status < 500 && ![408, 409].includes(response.status);
  return new Unavailable(`google_${what}_${response.status}`, refused);
}

async function readJson<T>(what: string, response: Response): Promise<T> {
  try {
    return (await response.json()) as T;
  } catch {
    throw new Unavailable(`google_${what}_bad_json`);
  }
}
