import { config } from './config.ts';
import { type Deps, type Env, logFailure } from './env.ts';
import { Google } from './google.ts';
import { message } from './html.ts';
import { json } from './http.ts';
import { findLink, findOpenLink, type Link, meetingOptions } from './links.ts';
import { createRequest, LINK_HEADER } from './requests.ts';
import { decide, showReview } from './review.ts';
import { candidateSlots, endOf, isFree, toIso, withBuffer } from './slots.ts';
import { cleanUp } from './store.ts';

const BASE = '/api/booking';

export function createWorker(deps: Deps) {
  const google = new Google(deps);

  /** Bookable times only, never what is in the calendar. */
  async function freeSlots(env: Env, link: Link | null) {
    const now = deps.now();
    const groups = meetingOptions(link).map(settings => ({
      durationMinutes: settings.durationMinutes,
      candidates: candidateSlots(now, settings).map(start => ({
        start,
        wanted: withBuffer(start, endOf(start, settings), settings),
      })),
    }));
    // Read both calendars once, including the edges of every option's buffer.
    const windows = groups.flatMap(group => group.candidates.map(slot => slot.wanted));
    const busy = windows.length ? await google.busy(env, {
      start: Math.min(...windows.map(w => w.start)),
      end: Math.max(...windows.map(w => w.end)),
    }) : [];
    const [primary, ...alternatives] = groups.map(({ durationMinutes, candidates }) => ({
      durationMinutes,
      slots: candidates.filter(({ wanted }) => isFree(wanted, busy)).map(({ start }) => toIso(start)),
    }));
    return { timeZone: config.timeZone, ...primary, ...(alternatives.length ? { alternatives } : {}) };
  }

  /** The slots of a private link, or of the public page. */
  async function cachedSlots(env: Env, ctx: ExecutionContext, link: Link | null): Promise<object> {
    const key = slotsCacheKey(env, link);
    const cached = await caches.default.match(key);
    if (cached) return cached.json();

    const body = await freeSlots(env, link);
    // Only this cache keeps the answer. Browsers must not, so a reload after a 409 is fresh.
    const copy = Response.json(body, { headers: { 'cache-control': `public, max-age=${config.slotsCacheSeconds}` } });
    ctx.waitUntil(caches.default.put(key, copy));
    return body;
  }

  /** For whoever holds a private link. Reads the link before the cache, so switching it off works at once. */
  async function linkSlots(env: Env, ctx: ExecutionContext, code: string): Promise<Response> {
    const link = await findOpenLink(env.DB, code, deps.now());
    if (!link) return json(404, { error: 'link_closed' });
    return json(200, { ...(await cachedSlots(env, ctx, link)), title: link.title });
  }

  async function route(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const clearSlots = async (link: Link | null) => {
      await caches.default.delete(slotsCacheKey(env, link)).catch((error: unknown) => logFailure('slots_cache', error));
    };
    // Other links may show the time for up to a minute more. A request for it gets a 409.
    const clearAfterReview = async (linkId: string | null) => {
      await clearSlots(null);
      if (linkId === null) return;
      const link = await findLink(env.DB, linkId, deps.now()).catch((error: unknown) => logFailure('slots_cache', error));
      if (link) await clearSlots(link);
    };
    switch (`${request.method} ${url.pathname}`) {
      case `GET ${BASE}/slots`: {
        const code = request.headers.get(LINK_HEADER);
        return code === null ? json(200, await cachedSlots(env, ctx, null)) : linkSlots(env, ctx, code);
      }
      case `POST ${BASE}/requests`:
        return createRequest(request, env, ctx, deps, google, clearSlots);
      case `GET ${BASE}/review`:
        return showReview(url, env, deps);
      case `POST ${BASE}/review`:
        return decide(request, env, ctx, deps, google, clearAfterReview);
      default:
        return json(404, { error: 'not_found' });
    }
  }

  return {
    async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
      try {
        return await route(request, env, ctx);
      } catch (error) {
        const { pathname } = new URL(request.url);
        const where = (['slots', 'requests', 'review'] as const).find((name) => pathname === `${BASE}/${name}`);
        logFailure(where ?? 'other', error);
        return pathname === `${BASE}/review`
          ? message(503, 'Not available', 'Something we need did not answer. The link still works, so try again.')
          : json(503, { error: 'unavailable' });
      }
    },
    async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
      try {
        await cleanUp(env.DB, deps.now(), config);
      } catch (error) {
        logFailure('cleanup', error);
        throw new Error('cleanup failed'); // marks the run as failed in the dashboard
      }
    },
  };
}

/** Covers every setting that `linkConfig` takes from a link, so an edit never finds the old slots. */
function slotsCacheKey(env: Env, link: Link | null): string {
  const key = `${env.SITE_ORIGIN}${BASE}/slots`;
  if (!link) return key;
  const { id, minutes, weekdays, day_start, day_end, last_day } = link;
  return `${key}?link=${encodeURIComponent(JSON.stringify([id, link.flexible, minutes, weekdays, day_start, day_end, last_day]))}`;
}
