import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { env as testEnv } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import config from '../wrangler.jsonc?raw';
import * as entry from '../src/index.ts';
import { createWorker, DAILY_CAP, type Env } from '../src/app.ts';

const { DB, TEST_MIGRATIONS } = testEnv as unknown as { DB: D1Database; TEST_MIGRATIONS: D1Migration[] };
const ORIGIN = 'https://www.dro.place';
const clock = { now: 0 };
let rate: boolean;
let keys: string[];
let asked: string[];
let env: Env;

const worker = createWorker({
  now: () => clock.now,
  fetch: (async (url: string, init: RequestInit) => {
    asked.push(`${init.method} ${url}`);
    return new Response(null, { status: /\/blog\/(hello-world|harmonographs|caf%C3%A9|v1\.2%20Tom's%20idea)\/$/.test(url) ? 200 : 404 });
  }) as unknown as typeof fetch,
});

const post = (body: unknown, headers: Record<string, string> = {}) =>
  worker.fetch(
    new Request(`${ORIGIN}/api/views`, {
      method: 'POST',
      headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': '192.0.2.7', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    env,
  );
const get = (query: string, key: string | null = 'right') =>
  worker.fetch(new Request(`${ORIGIN}/api/views${query}`, { headers: key === null ? {} : { authorization: `Bearer ${key}` } }), env);
const rows = async () => (await DB.prepare('SELECT * FROM views ORDER BY day, article').all()).results;
const add = (day: string, article: string, views: number) =>
  DB.prepare('INSERT INTO views VALUES (?, ?, ?)').bind(day, article, views).run();

beforeEach(async () => {
  await applyD1Migrations(DB, TEST_MIGRATIONS);
  await DB.exec('DELETE FROM views');
  clock.now = Date.parse('2026-12-28T23:59:59Z');
  rate = true;
  keys = [];
  asked = [];
  env = {
    DB,
    SITE_ORIGIN: ORIGIN,
    READ_KEY: 'right',
    RATE_LIMIT: { limit: async ({ key }) => (keys.push(key), { success: rate }) },
  };
});

it('has an entry file Cloudflare can start', () => {
  expect(Object.keys(entry)).toEqual(['default']);
});

it('has a route that also matches the address used for reading', () => {
  expect(config).toContain('"pattern": "www.dro.place/api/views*"');
});

describe('counting', () => {
  it('keeps one total per article and UTC day, and nothing else', async () => {
    for (let i = 0; i < 3; i += 1) expect((await post({ article: 'hello-world' })).status).toBe(204);
    await post({ article: 'harmonographs', referrer: 'https://x.test/?a=b', ip: '1.2.3.4' }, { 'user-agent': 'Agent', referer: `${ORIGIN}/blog/harmonographs/?utm=1` });
    clock.now += 1000;
    await post({ article: 'hello-world' });
    expect(await rows()).toEqual([
      { day: '2026-12-28', article: 'harmonographs', views: 1 },
      { day: '2026-12-28', article: 'hello-world', views: 3 },
      { day: '2026-12-29', article: 'hello-world', views: 1 },
    ]);
  });

  it('loses no view when many arrive together', async () => {
    await Promise.all(Array.from({ length: 40 }, () => post({ article: 'hello-world' })));
    expect(await rows()).toEqual([{ day: '2026-12-28', article: 'hello-world', views: 40 }]);
  });

  it('asks the site about an article once', async () => {
    await post({ article: 'hello-world' });
    await post({ article: 'hello-world' });
    await post({ article: 'café' });
    await post({ article: "v1.2 Tom's idea" });
    expect(asked).toEqual([`HEAD ${ORIGIN}/blog/hello-world/`, `HEAD ${ORIGIN}/blog/caf%C3%A9/`, `HEAD ${ORIGIN}/blog/v1.2%20Tom's%20idea/`]);
  });

  it.each([
    [{ article: 'not-published' }, 404],
    [{ article: '../book' }, 400],
    [{ article: '..' }, 400],
    [{ article: 'a/../book' }, 400],
    [{ article: '/book/#' + 'a'.repeat(22) }, 400],
    [{ article: 'hello-world?code=1' }, 400],
    [{ article: 'a'.repeat(121) }, 400],
    [{ article: '' }, 400],
    [{ article: 7 }, 400],
    ['null', 400],
    ['not json', 400],
    ['', 400],
    [{ article: 'hello-world', more: 'x'.repeat(600) }, 400],
  ])('refuses %j', async (body, status) => {
    expect((await post(body)).status).toBe(status);
    expect(await rows()).toEqual([]);
  });

  it.each(['https://dro.place', 'https://example.com', 'null', ''])('refuses the origin %j', async (origin) => {
    expect((await post({ article: 'hello-world' }, { origin })).status).toBe(403);
    expect(await rows()).toEqual([]);
  });

  it.each(['sec-gpc', 'dnt'])('does not count a browser that sends %s', async (header) => {
    expect((await post({ article: 'hello-world' }, { [header]: '1' })).status).toBe(204);
    expect(await rows()).toEqual([]);
    expect(keys).toEqual([]);
  });

  it('stops at the rate limit', async () => {
    rate = false;
    expect((await post({ article: 'hello-world' })).status).toBe(429);
    expect(keys).toEqual(['192.0.2.7']);
    expect(asked).toEqual([]);
    expect(await rows()).toEqual([]);
  });

  it('limits a whole IPv6 connection as one visitor', async () => {
    await post({ article: 'hello-world' }, { 'cf-connecting-ip': '2001:db8:1:2::1' });
    await post({ article: 'hello-world' }, { 'cf-connecting-ip': '2001:db8:1:2:aaaa::9' });
    expect(new Set(keys).size).toBe(1);
  });

  it('does not read the whole table for an unknown article', async () => {
    await DB.batch(Array.from({ length: 300 }, (_, i) => DB.prepare('INSERT INTO views VALUES (?, ?, 1)').bind(`d${i}`, 'harmonographs')));
    const lookup = await DB.prepare('SELECT 1 FROM views WHERE article = ? LIMIT 1').bind('unknown').all();
    expect(lookup.meta.rows_read).toBeLessThan(5);
  });

  it('stops at the daily cap, for new and known articles, until the next day', async () => {
    await add('2026-12-28', 'hello-world', DAILY_CAP - 1);
    await post({ article: 'hello-world' });
    await post({ article: 'hello-world' });
    await post({ article: 'harmonographs' });
    expect(await rows()).toEqual([{ day: '2026-12-28', article: 'hello-world', views: DAILY_CAP }]);
    clock.now += 1000;
    await post({ article: 'hello-world' });
    expect(await rows()).toHaveLength(2);
  });

  it('answers 503 when the database is down', async () => {
    env.DB = { prepare() { throw new Error('down'); } } as unknown as D1Database;
    expect((await post({ article: 'hello-world' })).status).toBe(503);
  });
});

describe('reading', () => {
  beforeEach(async () => {
    await add('2026-12-20', 'hello-world', 100);
    await add('2026-12-21', 'hello-world', 2);
    await add('2026-12-27', 'hello-world', 3);
    await add('2026-12-27', 'harmonographs', 9);
    await add('2026-12-28', 'harmonographs', 50);
  });

  it('gives exact totals for a week, both days included', async () => {
    const response = await get('?from=2026-12-21&to=2026-12-27');
    expect(await response.json()).toEqual({
      from: '2026-12-21',
      to: '2026-12-27',
      countingSince: '2026-12-20',
      articles: [{ article: 'harmonographs', views: 9 }, { article: 'hello-world', views: 5 }],
    });
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it.each([null, 'wrong', 'rightx'])('refuses the key %j', async (key) => {
    expect((await get('?from=2026-12-21&to=2026-12-27', key)).status).toBe(401);
  });

  it('refuses everybody when no key is set', async () => {
    env.READ_KEY = '';
    expect((await get('?from=2026-12-21&to=2026-12-27', 'undefined')).status).toBe(401);
  });

  it.each(['', '?from=2026-12-21', '?from=2026-12-28&to=2026-12-21', '?from=2026-02-30&to=2026-03-02', '?from=2025-01-01&to=2026-12-31', "?from=2026-12-21&to=2026-12-27'--"])(
    'refuses the dates %j',
    async (query) => expect((await get(query)).status).toBe(400),
  );

  it('changes nothing', async () => {
    const before = await rows();
    await get('?from=2026-12-21&to=2026-12-27');
    for (const method of ['PUT', 'DELETE', 'PATCH']) {
      expect((await worker.fetch(new Request(`${ORIGIN}/api/views`, { method, headers: { authorization: 'Bearer right' } }), env)).status).toBe(405);
    }
    expect(await rows()).toEqual(before);
  });
});
