import { histogramsFor } from './registry.mjs';

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const empty = (status) => new Response(null, { status, headers });

export function createVotes(...editions) {
  return createLabStorage({ editions, histograms: histogramsFor(editions) });
}

function histogramRoutes(histograms) {
  const routes = new Map();
  for (const { lab, metric, edition, min = 0, max = 99 } of histograms) {
    const valid = (s) => typeof s === 'string' && /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(s);
    if (![lab, metric, edition].every(valid)) throw new Error('Invalid histogram dimension');
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 0 || max > 99 || min > max)
      throw new Error('Invalid histogram bounds');
    const key = `/api/labs/${lab}/${metric}?edition=${edition}`;
    if (routes.has(key)) throw new Error('Duplicate histogram registration');
    routes.set(key, { lab, metric, edition, min, max });
  }
  return routes;
}

async function postInteger(request, env, { min, max }, write) {
  const h = request.headers;
  if (!env.SITE_ORIGIN || h.get('origin') !== env.SITE_ORIGIN) return empty(403);
  if (h.get('sec-gpc') === '1' || h.get('dnt') === '1') return empty(403);
  const length = h.get('content-length');
  if (
    h.get('content-type') !== 'text/plain;charset=UTF-8' ||
    !(length === '1' || (length === '2' && max >= 10))
  )
    return empty(400);
  // Check actual bytes before decoding so even a UTF-8 BOM is rejected.
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length !== Number(length)) return empty(400);
  const body = String.fromCharCode(...bytes);
  if (!/^(0|[1-9][0-9]?)$/.test(body)) return empty(400);
  const value = Number(body);
  if (value < min || value > max) return empty(400);
  const limit = await env.RATE_LIMIT.limit({ key: h.get('cf-connecting-ip') ?? 'local' });
  if (limit.success !== true) return empty(429);
  return write(value);
}

async function increment(db, { lab, metric, edition }, value) {
  const result = await db
    .prepare(
      'INSERT INTO histograms (lab,metric,edition,value,total) VALUES (?1,?2,?3,?4,1) ' +
        'ON CONFLICT(lab,metric,edition,value) DO UPDATE SET total=total+1',
    )
    .bind(lab, metric, edition, value)
    .run();
  return empty(result.success === true ? 204 : 503);
}

async function guess(db, variant, vote) {
  // Return the counts immediately before this guess, even for concurrent answers.
  const previous = await db
    .prepare(
      'INSERT INTO guesses (variant,hits,total) VALUES (?1,?2,1) ' +
        'ON CONFLICT(variant) DO UPDATE SET hits=hits+excluded.hits,total=total+1 ' +
        'RETURNING hits-?2 AS hits,total-1 AS total',
    )
    .bind(variant, vote)
    .first();
  return previous ? Response.json(previous, { headers }) : empty(503);
}

// Both the Worker and preview use createVotes; tests can inject an isolated registry here.
export function createLabStorage({ editions = [], histograms = [] } = {}) {
  const routes = histogramRoutes(histograms);
  // The key is the published generation run, never a user or browser ID.
  const allowed = new Set(
    editions.flatMap((edition) =>
      !edition || edition.synthetic
        ? []
        : edition.items.flatMap((item) => Object.values(item.variants).map((v) => v.runId)),
    ),
  );
  return {
    async fetch(request, env) {
      try {
        const url = new URL(request.url);
        if (url.pathname !== '/api/guesses') {
          const route = routes.get(url.pathname + url.search);
          if (!route) return empty(404);
          if (request.method !== 'POST') return empty(405);
          return await postInteger(request, env, route, (value) => increment(env.DB, route, value));
        }
        const variant = url.searchParams.get('variant');
        if (!variant || url.searchParams.size !== 1 || !allowed.has(variant)) return empty(404);
        if (request.method === 'GET') {
          const totals = await env.DB.prepare('SELECT hits, total FROM guesses WHERE variant = ?1')
            .bind(variant)
            .first();
          return Response.json(totals ?? { hits: 0, total: 0 }, { headers });
        }
        if (request.method !== 'POST') return empty(405);
        return await postInteger(request, env, { min: 0, max: 1 }, (vote) => guess(env.DB, variant, vote));
      } catch {
        return empty(503);
      }
    },
  };
}
