/** Counts views of articles, as one total per article and UTC day. See ../README.md. */

export interface Env {
  DB: D1Database;
  RATE_LIMIT: { limit(options: { key: string }): Promise<{ success: boolean }> };
  SITE_ORIGIN: string;
  READ_KEY: string;
}

/** Most views counted in one day, for all articles together. Keeps a flood inside the free plan. */
export const DAILY_CAP = 20_000;
const MAX_BODY = 512;
const MAX_DAYS = 400;
const DAY_MS = 86_400_000;
const ARTICLE = /^[\p{L}\p{N}][\p{L}\p{N}\p{M} ._'’-]{0,119}$/u;

const ADD = `INSERT INTO views (day, article, views)
  SELECT ?1, ?2, 1 WHERE (SELECT coalesce(sum(views), 0) FROM views WHERE day = ?1) < ?3
  ON CONFLICT (day, article) DO UPDATE SET views = views + 1`;

const headers = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
const empty = (status: number) => new Response(null, { status, headers });
const json = (status: number, body: unknown) => Response.json(body, { status, headers });

export function createWorker(deps: { fetch: typeof fetch; now: () => number }) {
  /** True if the site has published this article. Asks the site only the first time. */
  async function isArticle(article: string, env: Env): Promise<boolean> {
    if (await env.DB.prepare('SELECT 1 FROM views WHERE article = ? LIMIT 1').bind(article).first()) return true;
    const page = await deps.fetch(`${env.SITE_ORIGIN}/blog/${encodeURIComponent(article)}/`, {
      method: 'HEAD',
      redirect: 'manual',
    });
    return page.status === 200;
  }

  async function count(request: Request, env: Env): Promise<Response> {
    if (request.headers.get('origin') !== env.SITE_ORIGIN) return empty(403);
    // The page already stays quiet for these visitors. This is the second check.
    if (request.headers.get('sec-gpc') === '1' || request.headers.get('dnt') === '1') return empty(204);

    const { success } = await env.RATE_LIMIT.limit({ key: ipGroup(request.headers.get('cf-connecting-ip') ?? 'unknown') });
    if (!success) return empty(429);

    const article = await readArticle(request);
    if (article === null) return empty(400);
    if (!(await isArticle(article, env))) return empty(404);

    const day = new Date(deps.now()).toISOString().slice(0, 10);
    await env.DB.prepare(ADD).bind(day, article, DAILY_CAP).run();
    return empty(204);
  }

  async function read(request: Request, url: URL, env: Env): Promise<Response> {
    if (!(await hasKey(request, env.READ_KEY))) return empty(401);
    const from = url.searchParams.get('from') ?? '';
    const to = url.searchParams.get('to') ?? '';
    if (!isDay(from) || !isDay(to) || from > to) return json(400, { error: 'bad_dates' });
    if ((Date.parse(to) - Date.parse(from)) / DAY_MS >= MAX_DAYS) return json(400, { error: 'too_long' });

    const [first, totals] = await env.DB.batch([
      env.DB.prepare('SELECT min(day) AS day FROM views'),
      env.DB.prepare(
        'SELECT article, sum(views) AS views FROM views WHERE day BETWEEN ? AND ? GROUP BY article ORDER BY views DESC, article',
      ).bind(from, to),
    ]);
    return json(200, {
      from,
      to,
      // Days before this one were not measured. They are unknown, not zero.
      countingSince: (first!.results[0] as { day: string | null }).day,
      articles: totals!.results,
    });
  }

  return {
    async fetch(request: Request, env: Env): Promise<Response> {
      const url = new URL(request.url);
      if (url.pathname !== '/api/views') return empty(404);
      try {
        if (request.method === 'POST') return await count(request, env);
        if (request.method === 'GET') return await read(request, url, env);
        return new Response(null, { status: 405, headers: { ...headers, allow: 'GET, POST' } });
      } catch {
        return empty(503);
      }
    },
  };
}

/** Same as in worker/src/crypto.ts. One visitor can use a whole IPv6 /64, so those count as one address. */
export function ipGroup(ip: string): string {
  if (!ip.includes(':')) return ip;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return mapped[1]!;
  const [head = '', tail] = ip.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return `${groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

/** The article named in a small JSON body, or null. */
async function readArticle(request: Request): Promise<string | null> {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY || !request.body) return null;
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for await (const chunk of request.body as ReadableStream<Uint8Array>) {
    size += chunk.byteLength;
    if (size > MAX_BODY) return null;
    text += decoder.decode(chunk, { stream: true });
  }
  try {
    const article: unknown = JSON.parse(text + decoder.decode())?.article;
    return typeof article === 'string' && ARTICLE.test(article) ? article : null;
  } catch {
    return null;
  }
}

function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
}

/** Compares hashes, so the time taken says nothing about the key. An unset key refuses everybody. */
async function hasKey(request: Request, key: string | undefined): Promise<boolean> {
  const given = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!key || !given) return false;
  const hash = (text: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const [a, b] = await Promise.all([hash(given), hash(key)]);
  return crypto.subtle.timingSafeEqual(a, b);
}
