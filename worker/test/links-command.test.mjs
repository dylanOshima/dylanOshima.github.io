import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { checkFits, literal, readSettings } from '../scripts/links.mjs';

const root = path.join(import.meta.dirname, '..');
const folders = [];

function node(args, { input = '', env = {} } = {}) {
  return new Promise((resolve) => {
    const child = execFile(
      process.execPath,
      args,
      { cwd: root, env: { ...process.env, ...env } },
      (error, stdout, stderr) => resolve({ code: error?.code ?? 0, stdout, stderr }),
    );
    child.stdin.end(input);
  });
}

/** The commands, against an empty database of their own. */
function setUp() {
  const db = mkdtempSync(path.join(tmpdir(), 'links-'));
  folders.push(db);
  return {
    links: (args, input) =>
      node(['--disable-warning=ExperimentalWarning', 'scripts/links.mjs', ...args, '--local'], { input, env: { LINKS_TEST_DB: db } }),
    wrangler: (...args) =>
      node(['node_modules/wrangler/bin/wrangler.js', 'd1', ...args, '--local', '-c', 'wrangler.dev.jsonc', '--persist-to', db], { env: { CI: '1' } }),
  };
}
const idOf = ({ stdout }) => stdout.slice(0, 6);

afterAll(() => folders.forEach((folder) => rmSync(folder, { recursive: true, force: true })));

describe('options', () => {
  const today = '2027-01-04';
  it.each([
    [{ minutes: 'choice' }, { flexible: 1, minutes: 30 }],
    [{ minutes: '15' }, { flexible: 0, minutes: 15 }],
    [{ minutes: '180' }, { flexible: 0, minutes: 180 }],
    [{ days: 'Wed, mon,wed' }, { weekdays: '1,3' }],
    [{ hours: '09:00-12:30' }, { day_start: '09:00', day_end: '12:30' }],
    [{ bookings: '1' }, { max_bookings: 1 }],
    [{ bookings: 'none', until: 'none' }, { max_bookings: null, last_day: null }],
    [{ until: today }, { last_day: today }],
    [{ name: ` ${'😀'.repeat(80)} ` }, { title: '😀'.repeat(80) }],
  ])('%j is accepted', (options, settings) => {
    expect(readSettings(options, today)).toEqual(settings);
  });

  it.each([
    { minutes: '10' }, { minutes: '185' }, { minutes: '47' }, { minutes: '45.0' }, { minutes: '' }, { minutes: '-30' },
    { days: '' }, { days: 'mon,' }, { days: 'monday' },
    { hours: '9:00-12:00' }, { hours: '09:00' }, { hours: '09:00-24:00' }, { hours: '09:60-12:00' },
    { bookings: '0' }, { bookings: '-1' }, { bookings: '1.5' }, { bookings: '1; DROP TABLE links' },
    { until: '2027-02-30' }, { until: '31-03-2027' }, { until: '2027-01-03' }, { until: '' },
    { name: '' }, { name: '   ' }, { name: 'a'.repeat(81) }, { name: 'a\nb' }, { name: 'a\u202Eb' },
  ])('%j is refused', (options) => {
    expect(() => readSettings(options, today)).toThrow(/^(The name|--)/);
  });

  it('hours must hold one meeting, on the same day', () => {
    const hours = { day_start: '09:00', day_end: '10:00' };
    expect(() => checkFits({ ...hours, minutes: 60 })).not.toThrow();
    expect(() => checkFits({ ...hours, minutes: 65 })).toThrow('too short');
    expect(() => checkFits({ day_start: '22:00', day_end: '01:00', minutes: 30 })).toThrow('too short');
  });

  it('text reaches the SQL only as hex digits', () => {
    expect(literal("'); DROP TABLE links; --")).toMatch(/^CAST\(X'[0-9a-f]+' AS TEXT\)$/);
    expect(literal(null)).toBe('NULL');
    expect(() => literal(1.5)).toThrow();
    expect(() => literal(undefined)).toThrow();
  });
});

describe.concurrent('with a local database', () => {
  it.each(['edit', 'on', 'off', 'remove'])('%s refuses a blank or malformed id before it reaches the database', async (command) => {
    const { links } = setUp();
    for (const id of ['', ' ', 'abc', "a' OR 1=1"]) {
      const answer = await links([command, id, ...(command === 'edit' ? ['--minutes', '45'] : [])], 'yes\n');
      expect(answer.code).toBe(1);
      expect(answer.stderr).toContain('is not a link id');
    }
  });

  // Each command starts Wrangler and a local D1 process. The full sequence can exceed 30s on CI.
  it('makes, lists, changes, switches and removes links', { timeout: 120_000 }, async () => {
    const { links, wrangler } = setUp();
    const early = await links(['list']);
    expect(early.code).toBe(1);
    expect(early.stderr).toContain('Create the tables first');
    expect((await wrangler('migrations', 'apply', 'DB')).code).toBe(0);

    const plain = await links(['new', 'Coffee']);
    expect(plain.stderr).toBe('');
    expect(plain.stdout).toMatch(/^[0-9a-f]{6}  Coffee\n  15\/30\/60 minutes, mon,tue,wed,thu,fri 17:00-20:00\n  Bookings: no limit\. Last day: none\.\n  0 waiting, 0 used\n  Works\n  http:\/\/localhost:4321\/book\/#[\w-]{22}\n$/);

    const name = `Sam's "talk"; DROP TABLE links; -- $(id) \`x\` 😀`;
    const made = await links(['new', name, '--minutes', '45', '--days', 'mon,wed', '--hours', '09:00-12:00', '--bookings', '5', '--until', '2099-03-31']);
    expect(made.stdout).toContain(`  ${name}\n  45 minutes, mon,wed 09:00-12:00\n  Bookings: 5. Last day: 2099-03-31.`);
    const id = idOf(made);

    // Only what is given changes.
    const edited = await links(['edit', id, '--bookings', 'none', '--minutes', '60']);
    expect(edited.stdout).toBe(made.stdout.replace('45 minutes', '60 minutes').replace('Bookings: 5', 'Bookings: no limit'));
    const renamed = `O'Neil; ''`;
    expect((await links(['edit', id, '--name', renamed, '--until', 'none'])).stdout).toContain(`${renamed}\n  60 minutes, mon,wed 09:00-12:00\n  Bookings: no limit. Last day: none.`);

    expect((await links(['edit', id, '--minutes', 'choice'])).stdout).toContain('15/30/60 minutes');
    expect((await links(['edit', id, '--minutes', '60'])).stdout).toContain('  60 minutes');
    expect((await links(['off', id])).stdout).toContain('Does not work: switched off');

    // Everything that must be refused, and then: nothing changed.
    const before = (await links(['list'])).stdout;
    expect(before).toContain(renamed);
    expect(before.startsWith(plain.stdout)).toBe(true);
    const refused = await Promise.all([
      links(['edit', id, '--hours', '09:00-09:30']),
      links(['edit', id]),
      links(['edit', "x' OR '1'='1", '--minutes', '15']),
      links(['off', 'nope']),
      links(['new', 'A', '--minutes', '7']),
      links(['new', 'A', '--colour', 'red']),
      links(['new', 'A', 'B']),
      links(['new']),
      links(['list', '--minutes', '15']),
      links(['delete', id]),
    ]);
    for (const { code, stdout, stderr } of refused) {
      expect(code).toBe(1);
      expect(stdout).toBe('');
      expect(stderr).not.toMatch(/\n {4}at /);
    }
    expect((await links(['remove', id], 'no\n')).stdout).toContain('Nothing changed');
    expect((await links(['list'])).stdout).toBe(before);

    expect((await links(['on', id])).stdout).toContain('  Works\n');
    expect((await links(['remove', id], 'yes\n')).stdout).toContain('Removed.');
    expect((await links(['list'])).stdout).toBe(plain.stdout);
  });

  it('counts requests, and says why a link does not work', async () => {
    const { links, wrangler } = setUp();
    await wrangler('migrations', 'apply', 'DB');
    const id = idOf(await links(['new', 'Counted', '--bookings', '9']));
    const later = Date.now() + 86_400_000;
    const row = (n, status) => `('${id}${n}', '${status}', 0, 0, 'n', 'e', '', 'i', '${id}${n}', 0, ${later}, '${id}')`;
    const rows = ['pending', 'pending', 'pending', 'pending', 'pending', 'approved', 'released', 'declined'].map((status, n) => row(n, status));
    await wrangler('execute', 'DB', '--command',
      `INSERT INTO requests (id, status, start_at, end_at, name, email, note, ip_hash, token_hash, created_at, expires_at, link_id) VALUES ${rows.join()}; UPDATE links SET past_bookings = 1 WHERE id = '${id}'`);
    const full = (await links(['list'])).stdout;
    expect(full).toContain('5 waiting, 3 used\n  Takes no more requests until you decide the waiting ones');
    expect((await links(['edit', id, '--bookings', '8'])).stdout).toContain('Does not work: all its bookings are used');
  });
});
