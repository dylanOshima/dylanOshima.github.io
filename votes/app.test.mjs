import test from 'node:test';
import assert from 'node:assert/strict';
import { createVotes } from './app.mjs';
import { localDatabase } from './sqlite.mjs';

const origin = 'https://example.org';
const route = origin + '/api/guesses?variant=one';
function setup(t) {
  const { sqlite, DB } = localDatabase();
  t.after(() => sqlite.close());
  const api = createVotes({ items: [{ variants: { brief: { runId: 'one' }, profile: { runId: 'two' } } }] });
  const env = { DB, SITE_ORIGIN: origin, RATE_LIMIT: { limit: () => ({ success: true }) } };
  const get = (url = route) => api.fetch(new Request(url), env);
  const post = (body = '1', headers = {}) =>
    api.fetch(
      new Request(route, {
        method: 'POST',
        body,
        headers: { origin, 'content-length': String(body.length), ...headers },
      }),
      env,
    );
  return { sqlite, env, get, post };
}
test('counts only totals, excludes current guess, and separates variants', async (t) => {
  const { get, post, sqlite } = setup(t);
  assert.deepEqual(await (await get()).json(), { hits: 0, total: 0 });
  const replies = await Promise.all(Array.from({ length: 20 }, (_, i) => post(String(i % 2))));
  const counts = await Promise.all(replies.map((r) => r.json()));
  assert.deepEqual(
    counts.map((c) => c.total).sort((a, b) => a - b),
    Array.from({ length: 20 }, (_, i) => i),
  );
  assert.deepEqual(await (await get()).json(), { hits: 10, total: 20 });
  assert.deepEqual(await (await get(route.replace('one', 'two'))).json(), { hits: 0, total: 0 });
  assert.deepEqual(
    sqlite
      .prepare('pragma table_info(guesses)')
      .all()
      .map((r) => r.name),
    ['variant', 'hits', 'total'],
  );
});
test('refuses undisclosed data, unknown variant, opt-outs, incorrect origin and excess requests', async (t) => {
  const { get, post, env } = setup(t);
  for (const headers of [{ origin: 'https://other.invalid' }, { dnt: '1' }, { 'sec-gpc': '1' }])
    assert.equal((await post('1', headers)).status, 403);
  for (const body of ['', '2', 'note', '{"vote":0}']) assert.equal((await post(body)).status, 400);
  assert.equal((await post('1', { 'content-type': 'application/json' })).status, 400);
  assert.equal((await get(route + 'x')).status, 404);
  assert.equal((await get(route + '&note=mine')).status, 404);
  env.RATE_LIMIT.limit = () => ({ success: false });
  assert.equal((await post('1')).status, 429);
  assert.deepEqual(await (await get()).json(), { hits: 0, total: 0 });
  env.DB = undefined;
  assert.equal((await get()).status, 503);
});

test('counts both published editions and ignores synthetic variants', async (t) => {
  const { env } = setup(t);
  const pack = (runId) => ({ items: [{ variants: { brief: { runId } } }] });
  const api = createVotes(pack('one'), pack('two'), null, { ...pack('three'), synthetic: true });
  for (const id of ['one', 'two', 'three']) {
    const response = await api.fetch(new Request(route.replace('one', id)), env);
    assert.equal(response.status, id === 'three' ? 404 : 200);
  }
});
