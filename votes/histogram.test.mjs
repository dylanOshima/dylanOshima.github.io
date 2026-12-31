import test from 'node:test';
import assert from 'node:assert/strict';
import { createLabStorage, createVotes } from './app.mjs';
import { localDatabase } from './sqlite.mjs';

const origin = 'https://example.org';
const path = '/api/labs/demo/score?edition=v1';
const score = { lab: 'demo', metric: 'score', edition: 'v1', min: 2, max: 10 };
const pack = { items: [{ variants: { brief: { runId: 'one' } } }] };

function setup(t) {
  const { sqlite, DB } = localDatabase();
  t.after(() => sqlite.close());
  const api = createLabStorage({
    editions: [pack, pack],
    histograms: [
      score,
      { ...score, edition: 'v2' },
      { ...score, lab: 'other' },
      { lab: 'demo', metric: 'age', edition: 'v1' },
    ],
  });
  const env = { SITE_ORIGIN: origin, DB, RATE_LIMIT: { limit: () => ({ success: true }) } };
  async function send(body = '2', url = path, headers = {}, handler = api) {
    const response = await handler.fetch(
      new Request(origin + url, {
        method: 'POST',
        body,
        headers: { origin, 'content-length': String(Buffer.byteLength(body)), ...headers },
      }),
      env,
    );
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(await response.text(), '');
    return response.status;
  }
  const rows = () =>
    sqlite.prepare('SELECT * FROM histograms ORDER BY lab,metric,edition,value').all().map(Object.values);
  return { api, env, send, rows, sqlite };
}

test('atomic increments separate every registered dimension and bucket', async (t) => {
  const { send, rows } = setup(t);
  const results = await Promise.all(Array.from({ length: 30 }, () => send()));
  assert.ok(results.every((status) => status === 204));
  assert.equal(await send('10'), 204);
  assert.equal(await send('2', path.replace('demo', 'other')), 204);
  assert.equal(await send('2', path.replace('v1', 'v2')), 204);
  for (const value of ['0', '2', '99']) assert.equal(await send(value, path.replace('score', 'age')), 204);
  assert.deepEqual(rows(), [
    ['demo', 'age', 'v1', 0, 1],
    ['demo', 'age', 'v1', 2, 1],
    ['demo', 'age', 'v1', 99, 1],
    ['demo', 'score', 'v1', 2, 30],
    ['demo', 'score', 'v1', 10, 1],
    ['demo', 'score', 'v2', 2, 1],
    ['other', 'score', 'v1', 2, 1],
  ]);
});

test('only registered POSTs with one edition and exact ASCII decimal bytes qualify', async (t) => {
  const { api, env, send, rows } = setup(t);
  assert.equal(await send('2', path, {}, createVotes()), 404);
  for (const url of [
    path + '&edition=v1',
    path + '&id=a',
    path.split('?')[0],
    path + 'x',
    path.replace('demo', 'unknown'),
    path.replace('score', 'unknown'),
    path.replace('score', 'age').replace('v1', 'v2'),
  ])
    assert.equal(await send('2', url), 404);
  for (const method of ['GET', 'HEAD', 'PUT']) {
    const reply = await api.fetch(new Request(origin + path, { method }), env);
    assert.equal(reply.status, 405);
    assert.equal(reply.body, null);
  }
  for (const body of ['', '1', '11', '100', '02', ' 2', '+2', '-2', '2\n', '2.', '٢', '{}'])
    assert.equal(await send(body), 400);
  assert.equal(await send('\uFEFF2', path, { 'content-length': '1' }), 400);
  assert.equal(await send('10', path, { 'content-length': '1' }), 400);
  assert.equal(await send('2', path, { 'content-type': 'application/json' }), 400);
  assert.deepEqual(rows(), []);
});

test('privacy, rate and storage failures leave no rows', async (t) => {
  const { env, send, rows } = setup(t);
  for (const headers of [{ origin: origin + '/' }, { dnt: '1' }, { 'sec-gpc': '1' }])
    assert.equal(await send('2', path, headers), 403);
  let key;
  env.RATE_LIMIT.limit = (input) => {
    key = input.key;
    return { success: false };
  };
  assert.equal(await send('2', path, { 'cf-connecting-ip': '192.0.2.1' }), 429);
  assert.equal(key, '192.0.2.1');
  env.RATE_LIMIT.limit = () => Promise.reject(new Error('offline'));
  assert.equal(await send(), 503);
  env.RATE_LIMIT.limit = () => ({ success: true });
  env.DB = undefined;
  assert.equal(await send(), 503);
  assert.deepEqual(rows(), []);
});

test('published variants still share counts and only explicit binary posts count', async (t) => {
  const { api, env, rows } = setup(t);
  const url = origin + '/api/guesses?variant=one';
  const read = async () => (await api.fetch(new Request(url), env)).json();
  const post = (body) =>
    api.fetch(
      new Request(url, {
        method: 'POST',
        body,
        headers: { origin, 'content-length': String(body.length) },
      }),
      env,
    );
  assert.equal((await post('10')).status, 400);
  assert.deepEqual(await read(), { hits: 0, total: 0 });
  assert.deepEqual(await (await post('1')).json(), { hits: 0, total: 0 });
  assert.deepEqual(await read(), { hits: 1, total: 1 });
  assert.deepEqual(rows(), []);
});

test('reject invalid registrations and enforce SQLite bucket and count constraints', (t) => {
  const { sqlite } = setup(t);
  for (const invalid of [
    { min: -1 },
    { max: 100 },
    { max: 1 },
    { min: 0.5 },
    { lab: 'a/b' },
    { edition: '' },
  ])
    assert.throws(() => createLabStorage({ histograms: [{ ...score, ...invalid }] }));
  assert.throws(() => createLabStorage({ histograms: [score, score] }));
  const insert = sqlite.prepare("INSERT INTO histograms VALUES ('demo','score','v1',?,?)");
  for (const [value, total] of [
    [-1, 1],
    [100, 1],
    [2.5, 1],
    [null, 1],
    [2, 0],
    [2, 1.5],
  ])
    assert.throws(() => insert.run(value, total));
  insert.run(2, 1);
  assert.throws(() => insert.run(2, 1));
});
