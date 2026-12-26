import { config } from './config.ts';
import { type Deps, type Env, logFailure } from './env.ts';
import { Google } from './google.ts';
import { message } from './html.ts';
import { json } from './http.ts';
import { createRequest } from './requests.ts';
import { decide, showReview } from './review.ts';
import { candidateSlots, isFree, toIso, withBuffer } from './slots.ts';
import { cleanUp } from './store.ts';

const BASE = '/api/booking';

export function createWorker(deps: Deps) {
  const google = new Google(deps);

  /** Open to anyone. Shows bookable times only, never what is in the calendar. */
  async function slots(env: Env, ctx: ExecutionContext): Promise<Response> {
    const key = slotsCacheKey(env);
    const cached = await caches.default.match(key);
    if (cached) return json(200, await cached.json());

    const candidates = candidateSlots(deps.now(), config);
    const first = candidates[0];
    const last = candidates.at(-1);
    const busy =
      first === undefined || last === undefined
        ? []
        : await google.busy(env, { start: withBuffer(first, config).start, end: withBuffer(last, config).end });
    const body = {
      timeZone: config.timeZone,
      durationMinutes: config.durationMinutes,
      slots: candidates.filter((start) => isFree(withBuffer(start, config), busy)).map(toIso),
    };
    // Only this cache keeps the answer. Browsers must not, so a reload after a 409 is fresh.
    const copy = Response.json(body, { headers: { 'cache-control': `public, max-age=${config.slotsCacheSeconds}` } });
    ctx.waitUntil(caches.default.put(key, copy));
    return json(200, body);
  }

  async function route(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const clearSlotsCache = async () => {
      await caches.default.delete(slotsCacheKey(env)).catch((error: unknown) => logFailure('slots_cache', error));
    };
    switch (`${request.method} ${url.pathname}`) {
      case `GET ${BASE}/slots`:
        return slots(env, ctx);
      case `POST ${BASE}/requests`:
        return createRequest(request, env, ctx, deps, google, clearSlotsCache);
      case `GET ${BASE}/review`:
        return showReview(url, env, deps);
      case `POST ${BASE}/review`:
        return decide(request, env, ctx, deps, google, clearSlotsCache);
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

function slotsCacheKey(env: Env): string {
  return `${env.SITE_ORIGIN}${BASE}/slots`;
}
