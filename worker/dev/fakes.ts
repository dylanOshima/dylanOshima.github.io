import type { Env } from '../src/env.ts';

type Email = Parameters<Env['EMAIL']['send']>[0];

export interface FakeEvent {
  id: string;
  status: string;
  summary: string;
  description: string;
  start: { dateTime: string };
  end: { dateTime: string };
  attendees: { email: string }[];
  hangoutLink?: string;
  conferenceData?: { createRequest: { requestId: string; status?: { statusCode: string } } };
}

/** Stands in for Google, Turnstile and email. Used by the tests and by `npm run dev`. */
export class Fakes {
  /** Busy times by calendar id. */
  busy: Record<string, { start: string; end: string }[]> = {};
  events = new Map<string, FakeEvent>();
  emails: Email[] = [];
  /** Every call, in order: `turnstile`, `token`, `freebusy`, `event_get`, `event_insert`, `email`. */
  calls: string[] = [];
  bodies: Record<string, unknown> = {};
  /** Replaces the answer of one kind of call. Return undefined to carry on as normal. */
  override: Record<string, () => Response | Promise<Response> | undefined> = {};
  /** How making a Meet link goes. `refused` rejects the whole insert. */
  meet: 'success' | 'pending' | 'failure' | 'refused' = 'success';

  constructor(private readonly hostname: string) {}

  fetch = async (url: string, init?: RequestInit): Promise<Response> => {
    const { host, pathname, searchParams } = new URL(url);
    const kind =
      host === 'challenges.cloudflare.com'
        ? 'turnstile'
        : host === 'oauth2.googleapis.com'
          ? 'token'
          : pathname.endsWith('/freeBusy')
            ? 'freebusy'
            : init?.method === 'POST'
              ? 'event_insert'
              : 'event_get';
    this.calls.push(kind);
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    this.bodies[kind] = body;
    return (await this.override[kind]?.()) ?? this.#answer(kind, pathname, body, searchParams);
  };

  send = async (email: Email): Promise<void> => {
    this.calls.push('email');
    await this.override.email?.();
    this.emails.push(email);
  };

  /** The review token in the latest email. */
  get token(): string {
    return /token=(\w+)/.exec(this.emails.at(-1)?.text ?? '')?.[1] ?? '';
  }

  #answer(kind: string, pathname: string, body: any, query: URLSearchParams): Response {
    switch (kind) {
      case 'turnstile':
        return body.response === 'fail'
          ? Response.json({ success: false, 'error-codes': ['invalid-input-response'] })
          : Response.json({ success: true, hostname: this.hostname, action: 'booking' });
      case 'token':
        return Response.json({ access_token: 'fake-access', expires_in: 3600 });
      case 'freebusy': {
        const calendars = Object.fromEntries(
          body.items.map(({ id }: { id: string }, index: number) => {
            const booked = [...this.events.values()]
              .filter((event) => event.status !== 'cancelled')
              .map(({ start, end }) => ({ start: start.dateTime, end: end.dateTime }));
            return [id, { busy: [...(this.busy[id] ?? []), ...(index === 1 ? booked : [])] }];
          }),
        );
        return Response.json({ calendars });
      }
      case 'event_get': {
        const event = this.events.get(pathname.split('/').at(-1)!);
        return event ? Response.json(event) : Response.json({}, { status: 404 });
      }
      default: {
        if (this.events.has(body.id)) return Response.json({}, { status: 409 });
        const { conferenceData, ...event } = body;
        // Like Google, ignore the conference unless the query asks for it.
        if (conferenceData && query.get('conferenceDataVersion') === '1') {
          if (this.meet === 'refused') return Response.json({}, { status: 400 });
          event.conferenceData = { createRequest: { ...conferenceData.createRequest, status: { statusCode: this.meet } } };
          if (this.meet === 'success') event.hangoutLink = 'https://meet.google.com/fake-link';
        }
        event.status = 'confirmed';
        this.events.set(body.id, event);
        return Response.json(event);
      }
    }
  }
}
