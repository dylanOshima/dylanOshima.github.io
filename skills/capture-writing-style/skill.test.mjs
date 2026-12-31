import test from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { capture, words, sentences, overlap, write } from './capture.mjs';
import { prepare, Private, audit } from './prepare.mjs';
import { score } from './public.mjs';
import { prefer, Preference, report, compare } from './study.mjs';
import { publish, publishMixed } from './prepare.mjs';
import { createHash } from 'node:crypto';
import {
  readFileSync,
  writeFileSync,
  mkdtempSync,
  rmSync,
  existsSync,
  mkdirSync,
} from 'node:fs';

const read = (path) => JSON.parse(readFileSync(path));
const save = (path, data) => writeFileSync(path, JSON.stringify(data));
const sample = read(new URL('./manifest.json', import.meta.url));
test('quotes, abbreviations, contractions and breaks', () => {
  assert.deepEqual(words('“I can’t.”'), ['I', 'can’t']);
  assert.equal(
    sentences('“A. B. kept it...” She went.\n\nIt ended!').length,
    3,
  );
  assert(overlap('a b c d e f g h more', 'A b c d, e F G H! new'));
});
test('capture and independent writing with one document', () => {
  const c = capture(sample, import.meta.dirname);
  assert.equal(c.profiles[0].rules[0].label, 'tentative');
  assert(!JSON.stringify(c.profiles).includes('Synthetic'));
  assert.equal(
    write(c, 'ada', 'Birds return', 'Fresh prose.').provenance.authorId,
    'ada',
  );
  assert.throws(() => capture({ ...sample, extra: true }, import.meta.dirname));
  assert.throws(() =>
    capture(
      {
        ...sample,
        documents: [
          ...sample.documents,
          {
            ...sample.documents[0],
            documentId: 'x',
            workId: 'y',
            split: 'test',
          },
        ],
      },
      import.meta.dirname,
    ),
  );
});
function corpus(t, negative = false) {
  const dir = mkdtempSync(join(tmpdir(), 'style-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const documents = [];
  for (const authorId of ['ada', 'bea', 'cla']) {
    for (const [i, split] of [
      'train',
      'train',
      'reference',
      'test',
      'test',
      'test',
      'test',
      'reserve',
    ].entries()) {
      const key = authorId + i,
        path = key + '.txt';
      writeFileSync(
        join(dir, path),
        Array.from(
          { length: 2 },
          (_, p) =>
            Array.from({ length: 50 }, (_, j) => key + 'w' + p + j).join(' ') +
            '.',
        ).join('\n\n') + (i === 3 ? ' SENTINEL' : ''),
      );
      documents.push({
        ...sample.documents[0],
        authorId,
        authorName: 'Example ' + authorId,
        workId: key,
        documentId: key,
        path,
        split,
        permission: 'approved',
        rights: 'Synthetic',
        url: 'https://example.org/',
        locator: key,
        attribution: 'Fixture',
      });
    }
  }
  const rule = {
    authorId: 'ada',
    register: 'essay',
    trigger: 'At an ending',
    action: 'Use a short summary',
    support: ['ada0:1'],
    exceptions: ['ada1:1'],
    paraphrase: 'They left.',
  };
  if (negative)
    rule.action = 'Use imperative recipe steps and temperature scales.';
  const c = capture({ ...sample, documents }, dir, [rule]);
  assert.equal(c.profiles[0].rules[0].eligible, 2);
  assert.throws(() =>
    capture({ ...sample, documents }, dir, [{ ...rule, support: ['ada3:1'] }]),
  );
  return { dir, c };
}
function answer(dir, name, change = {}) {
  const job = read(join(dir, 'jobs', name + '.json'));
  const [, role] = name.split('.');
  const output =
    role === 'reader'
      ? {
          scene: 'Evening',
          facts: ['They leave'],
          viewpoint: 'third',
          tense: 'past',
          audience: 'adult',
          era: 'early',
          register: 'essay',
        }
      : role === 'selector'
        ? { examples: [0, 1], rules: [0], reason: 'register' }
        : Array.from(
            { length: 2 },
            (_, p) =>
              Array.from({ length: 50 }, (_, i) => role + p + i).join(' ') +
              '.',
          ).join('\n\n');
  const result = {
    jobId: name,
    job,
    output,
    model: 'scripted',
    settings: 'offline',
    capabilities: [],
    fresh: true,
    runner: 'scripted',
    ...change,
  };
  save(join(dir, 'results', name + '.json'), result);
  save(join(dir, 'reviews', name + '.json'), {
    failures: name.startsWith('ada4.brief') ? ['facts'] : [],
  });
  return result;
}
function pilot(t, negative = false, shared = false, perAuthor = 4) {
  const { dir, c } = corpus(t, negative);
  c.manifest.limits.perAuthor = perAuthor;
  if (shared) c.manifest.documents.find(d => d.documentId === 'ada5').workId = 'ada3';
  for (let i = 0; i < 12; i++) {
    const { pack, quality } = prepare(c, dir);
    if (quality.complete) return { pack, quality, dir, c };
    assert(quality.pending.length);
    for (const name of quality.pending) answer(dir, name);
  }
  assert.fail('Incomplete');
}
test('isolation applies to selection, writing and every retry', (t) => {
  const { pack, quality, dir, c } = pilot(t);
  assert.equal(pack.items.length, 12);
  assert(pack.items[0].original.join(' ').includes('SENTINEL'));
  assert.equal(
    pack.items[0].original.join('\n\n'),
    readFileSync(join(dir, 'ada3.txt'), 'utf8'),
  );
  assert(
    !JSON.stringify([
      c.index,
      c.profiles,
      quality,
      pack.attempts.filter((a) => !a.jobId.includes('.reader.')),
    ]).includes('SENTINEL'),
  );
  assert.deepEqual(quality.discarded, ['ada4']);
  assert.equal(quality.summary.examples.dropped, 1);
  assert.equal(quality.summary.brief.retries, 2);
  assert.equal(quality.summary.brief.terminal.facts, 1);
  assert.deepEqual(
    pack.attempts.find((a) => a.jobId === 'ada3.examples.1').job.input.examples,
    pack.attempts.find((a) => a.jobId === 'ada3.profile.1').job.input.examples,
  );
  assert(!existsSync(join(dir, 'jobs', 'ada3.profile.2.json')));
  for (const [name, change] of [
    ['ada4.brief.3', { capabilities: ['network'] }],
    ['ada3.selector.1', { fresh: false }],
    ['ada3.profile.1', { settings: 'unequal' }],
  ]) {
    answer(dir, name, change);
    assert.throws(() => prepare(c, dir));
    answer(dir, name);
  }
  assert.throws(() =>
    Private.parse({ ...pack, items: [...pack.items, pack.items[0]] }),
  );
  assert.deepEqual(
    audit(pack.items.map((i) => ({ ...i, original: ['“Original”'] }))),
    ['curly'],
  );
});
test('private negative control and exclusions remain separate', async (t) => {
  const { c, pack } = pilot(t, true);
  assert(
    pack.attempts
      .find((a) => a.jobId === 'ada3.profile.1')
      .job.input.rules[0].includes('temperature scales'),
  );
  const rows = await prefer(c, pack, 'negative', 'blind', async (view) => {
    assert(!JSON.stringify(view).includes('profileVersion'));
    return { choice: 'A', reason: 'abrupt ending', editingEffort: 'shorten' };
  });
  const scripted = rows.map((row) => ({ ...row, choice: row.examplesSide }));
  const summary = report(scripted, pack);
  assert.equal(summary.ada.losses, 4);
  assert.equal(summary.ada.wins, 0);
  assert.throws(() => Preference.parse({ ...scripted[0], choice: 'C' }));
  assert.throws(() => report([...rows, rows[0]], pack));
});
test('revision approval and exact session validation', (t) => {
  const { pack, dir } = pilot(t);
  const approval = {
    revision: pack.revision,
    editorialReview: true,
    approved: true,
  };
  assert.throws(() => publish(pack, { ...approval, revision: 'wrong' }));
  const p = publish(pack, approval);
  assert.doesNotMatch(p.methodNotes, /share a work/);
  assert(!('examples' in p.items[0].variants));
  assert.throws(() => publish({ ...pack, complete: false }, approval));
  const rounds = p.items.map((i, n) => {
    const arm = n % 2 ? 'profile' : 'brief';
    const { runId, profileVersion } = i.variants[arm];
    return {
      itemId: i.itemId,
      excerptId: i.excerptId,
      authorId: i.authorId,
      arm,
      runId,
      ...(profileVersion ? { profileVersion } : {}),
      robotSide: 'B',
      chosenSide: 'A',
      recognised: false,
      exposure: 'first',
      displayedAt: p.generatedAt,
      committedAt: p.generatedAt,
      note: 'rhythm',
    };
  });
  const session = {
    schemaVersion: 1,
    sessionId: 'one',
    mode: 'practice',
    model: p.model,
    packId: p.packId,
    revision: p.revision,
    startedAt: p.generatedAt,
    completedAt: p.generatedAt,
    rounds,
    scores: score(rounds, 'practice'),
  };
  const cli = (...args) =>
    execFileSync(process.execPath, [
      join(import.meta.dirname, 'cli.mjs'),
      ...args,
    ]);
  save(join(dir, 'private.json'), pack);
  save(join(dir, 'approved.json'), approval);
  cli(
    'publish',
    join(dir, 'private.json'),
    join(dir, 'public.json'),
    join(dir, 'approved.json'),
  );
  save(join(dir, 'session.json'), session);
  cli(
    'compare',
    join(dir, 'public.json'),
    join(dir, 'comparison.json'),
    join(dir, 'session.json'),
  );
  assert.equal(read(join(dir, 'comparison.json'))[0].tells[0].count, 12);
  assert.equal(compare(p, [session])[0].scores.game.total, 12);
  assert.throws(() => compare(p, [session, session]));
  assert.throws(() => compare(p, [{ ...session, revision: 'changed' }]));
});

for (const runner of ['mlx', 'isolated-text', 'editorial'])
test('independent digest and effective input checks for ' + runner, (t) => {
  const { dir, c } = corpus(t);
  c.manifest.synthetic = false;
  prepare(c, dir);
  const name = 'ada3.reader.1';
  const result = answer(dir, name, { runner });
  const digest = (value) =>
    createHash('sha256').update(JSON.stringify(value)).digest('hex');
  assert.throws(() => prepare(c, dir), /Unverified/);
  assert(prepare(c, dir, { [name]: digest(result) }).quality.pending.length);
  for (const change of [
    { fresh: false },
    { capabilities: ['retrieval'] },
    { model: 'other' },
    { settings: 'other' },
    { runner: 'scripted' },
  ]) {
    const bad = answer(dir, name, { runner, ...change });
    assert.throws(() => prepare(c, dir, { [name]: digest(bad) }));
  }
  const altered = answer(dir, name, {
    runner,
    job: { ...result.job, input: { target: 'Other text' } },
  });
  assert.throws(
    () => prepare(c, dir, { [name]: digest(altered) }),
    /Runner input/,
  );
});
test('human source approval and private content stay bound to revision', (t) => {
  const { pack } = pilot(t);
  const approval = {
    revision: pack.revision,
    approved: true,
    editorialReview: true,
  };
  const changed = structuredClone(pack);
  changed.manifest.documents.find((d) => d.split === 'test').permission =
    'private';
  assert.throws(() => publish(changed, approval));
  assert.throws(() => publish({ ...pack, unknown: true }, approval));
});

test('public method discloses shared works among accepted targets', (t) => {
  const { pack } = pilot(t, false, true);
  const published = publish(pack, {
    revision: pack.revision,
    approved: true,
    editorialReview: true,
  });
  assert.match(published.methodNotes, /share a work/);
});

test('editorial receipts are confined to offline readers and selectors', (t) => {
  const { dir, c } = corpus(t);
  c.manifest.synthetic = false;
  const trusted = {};
  function receipt(name, runner) {
    const result = answer(dir, name, { runner });
    trusted[name] = createHash('sha256').update(JSON.stringify(result)).digest('hex');
  }
  for (const role of ['reader', 'selector']) {
    const name = 'ada4.' + role + '.1';
    assert(prepare(c, dir, trusted).quality.pending.includes(name));
    receipt(name, 'editorial');
  }
  for (const arm of ['profile', 'examples', 'brief']) {
    const name = 'ada4.' + arm + '.1';
    assert(prepare(c, dir, trusted).quality.pending.includes(name));
    receipt(name, 'editorial');
    assert.throws(() => prepare(c, dir, trusted), /Unverified/);
    receipt(name, 'mlx');
  }
  for (const retry of [2, 3]) {
    const name = 'ada4.brief.' + retry;
    assert(prepare(c, dir, trusted).quality.pending.includes(name));
    receipt(name, 'editorial');
    assert.throws(() => prepare(c, dir, trusted), /Unverified/);
    receipt(name, 'isolated-text');
  }
});

test('mixed publication requires reviewed compatible runs and keeps fiction exposure IDs', (t) => {
  const approval = ({ revision }) => ({ revision, editorialReview: true, approved: true });
  const legacy = pilot(t).pack;
  const fiction = publish(legacy, approval(legacy));
  fiction.packId = 'fiction';
  for (const item of fiction.items) {
    item.authorId = 'fiction-' + item.authorId;
    item.authorName = 'Fiction ' + item.authorName;
    item.excerptId = 'fiction-' + item.excerptId;
    for (const v of Object.values(item.variants)) v.runId = 'fiction-' + v.runId;
  }
  const { pack } = pilot(t, false, false, 2);
  const ok = approval(pack);
  const mixed = publishMixed(pack, ok, fiction);
  assert.equal(mixed.packId, pack.manifest.packId);
  assert.notEqual(mixed.revision, pack.revision);
  assert.notEqual(mixed.revision, publishMixed(pack, ok, { ...fiction, revision: 'another' }).revision);
  assert.equal(mixed.items.length, 12);
  for (const group of Object.values(Object.groupBy(fiction.items, i => i.authorId))) {
    const selected = mixed.items.filter(i => i.authorId === group[0].authorId);
    assert.deepEqual(selected.map(i => i.excerptId), group.slice(0, 2).map(i => i.excerptId));
    assert.deepEqual(selected.map(i => i.variants), group.slice(0, 2).map(i => i.variants));
    assert(selected.every(i => !group.some(old => old.itemId === i.itemId)));
  }
  assert.throws(() => publish(pack, ok));
  assert.throws(() => publishMixed(legacy, approval(legacy), fiction));
  assert.throws(() => publishMixed(pack, { ...ok, editorialReview: false }, fiction));
  assert.throws(() => publishMixed(pack, { ...ok, revision: 'wrong' }, fiction));
  assert.throws(() => publishMixed(pack, ok, { ...fiction, synthetic: false }));
  assert.throws(() => publishMixed(pack, ok, { ...fiction, model: 'other' }));
  assert.throws(() => publishMixed(pack, ok, mixed));
  const reused = structuredClone(fiction);
  reused.items[3].excerptId = mixed.items[0].excerptId;
  assert.throws(() => publishMixed(pack, ok, reused));
  fiction.items[0].approved = false;
  assert.throws(() => publishMixed(pack, ok, fiction));
});
