// Makes and manages private booking links. See "Private links" in worker/README.md.
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { config } from '../src/config.ts';
import { closedBecause, SELECT_LINKS } from '../src/links.ts';
import { localDay, minutesOf } from '../src/slots.ts';
import { isPlainLine } from '../src/text.ts';

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const USAGE = `Usage:
  npm run links -- new "Mentoring with Sam" [options]
  npm run links -- list
  npm run links -- edit <id> [--name "New name"] [options]
  npm run links -- off <id>
  npm run links -- on <id>
  npm run links -- remove <id>

Options:
  --minutes choice      guest picks 15, 30 or 60 (default), or give a fixed 15 to 180 in steps of 5
  --days mon,wed        in ${config.timeZone} time
  --hours 09:00-12:00
  --bookings 5          or none
  --until 2027-03-31    the last day a meeting can be on, or none
  --local               use the database of "npm run dev"`;

/** Something the owner can put right, shown without a stack trace. */
class Refused extends Error {}

/** Checks each option that was given, and names it as its column. */
export function readSettings(options, today) {
  const settings = {};
  const { name, minutes, days, hours, bookings, until } = options;
  if (name !== undefined) {
    settings.title = name.trim();
    if (!isPlainLine(settings.title, 80)) throw new Refused('The name must be one line of 1 to 80 characters.');
  }
  if (minutes === 'choice') {
    settings.flexible = 1;
    settings.minutes = config.durationMinutes;
  } else if (minutes !== undefined) {
    settings.flexible = 0;
    settings.minutes = /^\d{1,3}$/.test(minutes) ? Number(minutes) : 0;
    if (settings.minutes < 15 || settings.minutes > 180 || settings.minutes % 5) {
      throw new Refused('--minutes must be 15 to 180, in steps of 5.');
    }
  }
  if (days !== undefined) {
    const numbers = days.toLowerCase().split(',').map((day) => DAYS.indexOf(day.trim()));
    if (numbers.includes(-1)) throw new Refused(`--days must be a list such as mon,wed. Days are ${DAYS.join(', ')}.`);
    settings.weekdays = [...new Set(numbers)].sort().join(',');
  }
  if (hours !== undefined) {
    const match = /^((?:[01]\d|2[0-3]):[0-5]\d)-((?:[01]\d|2[0-3]):[0-5]\d)$/.exec(hours);
    if (!match) throw new Refused('--hours must look like 09:00-12:00.');
    [, settings.day_start, settings.day_end] = match;
  }
  if (bookings !== undefined) {
    if (!/^(none|[1-9]\d{0,5})$/.test(bookings)) throw new Refused('--bookings must be 1 to 999999, or none.');
    settings.max_bookings = bookings === 'none' ? null : Number(bookings);
  }
  if (until !== undefined) {
    const time = /^\d{4}-\d\d-\d\d$/.test(until) ? Date.parse(until) : NaN;
    const real = !Number.isNaN(time) && new Date(time).toISOString().startsWith(until);
    if (until !== 'none' && !real) throw new Refused('--until must be a real date such as 2027-03-31, or none.');
    if (real && until < today) throw new Refused('--until is in the past.');
    settings.last_day = real ? until : null;
  }
  return settings;
}

/** Checks the settings against each other, once an edit is put together with what was there. */
export function checkFits({ day_start, day_end, minutes }) {
  if (minutesOf(day_end) - minutesOf(day_start) < minutes) {
    throw new Refused(`The hours ${day_start}-${day_end} are too short for one meeting of ${minutes} minutes.`);
  }
}

/** Wrangler takes no bound values here. As hex digits, text cannot end the string or add a statement. */
export function literal(value) {
  if (value === null) return 'NULL';
  if (Number.isSafeInteger(value)) return String(value);
  if (typeof value === 'string') return `CAST(X'${Buffer.from(value).toString('hex')}' AS TEXT)`;
  throw new TypeError('unexpected value');
}

function database(local) {
  const where = local ? ['--local', '-c', 'wrangler.dev.jsonc'] : ['--remote'];
  // For the tests, so they do not use the database of `npm run dev`.
  if (local && process.env.LINKS_TEST_DB) where.push('--persist-to', process.env.LINKS_TEST_DB);

  return (sql) =>
    new Promise((resolve, reject) => {
      const args = ['node_modules/wrangler/bin/wrangler.js', 'd1', 'execute', 'DB', ...where, '--json', '--command', sql];
      const cwd = fileURLToPath(new URL('..', import.meta.url));
      execFile(process.execPath, args, { cwd }, (error, stdout, stderr) => {
        let answer;
        try {
          answer = JSON.parse(stdout);
        } catch {
          // Reported below.
        }
        if (!error && Array.isArray(answer)) return resolve(answer[0].results);
        const reason = answer?.error?.text ?? (stderr.trim() || stdout.trim() || 'Wrangler did not answer.');
        const hint = reason.includes('no such table') ? '\nCreate the tables first: see "Private links" in worker/README.md.' : '';
        reject(new Refused(`The database refused, so check with "list" whether anything changed.\n${reason}${hint}`));
      });
    });
}

function describe(link, local, now) {
  const origin = local ? 'http://localhost:4321' : 'https://www.dro.place';
  const days = link.weekdays.split(',').map((day) => DAYS[day]).join(',');
  const closed = closedBecause(link, now);
  const full = link.waiting >= config.maxPendingPerLink;
  return [
    `${link.id}  ${link.title}`,
    `  ${link.flexible ? '15/30/60' : link.minutes} minutes, ${days} ${link.day_start}-${link.day_end}`,
    `  Bookings: ${link.max_bookings ?? 'no limit'}. Last day: ${link.last_day ?? 'none'}.`,
    `  ${link.waiting} waiting, ${link.used - link.waiting} used`,
    `  ${closed ? `Does not work: ${closed}` : full ? 'Takes no more requests until you decide the waiting ones' : 'Works'}`,
    `  ${origin}/book/#${link.code}`,
  ].join('\n');
}

async function confirmed(question) {
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return /^y(es)?$/i.test((await prompt.question(question)).trim());
  } finally {
    prompt.close();
  }
}

function readCommand(argv) {
  const text = { type: 'string' };
  try {
    return parseArgs({
      args: argv,
      allowPositionals: true,
      options: { name: text, minutes: text, days: text, hours: text, bookings: text, until: text, local: { type: 'boolean' } },
    });
  } catch (error) {
    throw new Refused(`${error.message}\n\n${USAGE}`);
  }
}

async function main(argv) {
  const { values, positionals } = readCommand(argv);
  const { local = false, ...options } = values;
  const [command, subject, ...rest] = positionals;
  const takesOptions = command === 'new' || command === 'edit';
  if (
    !['new', 'list', 'edit', 'on', 'off', 'remove'].includes(command) ||
    rest.length ||
    (subject === undefined) !== (command === 'list') ||
    (!takesOptions && Object.keys(options).length)
  ) {
    throw new Refused(USAGE);
  }

  // A blank id, such as an unset shell variable, must never mean another link.
  if (!['new', 'list'].includes(command) && !/^[0-9a-f]{6}$/.test(subject)) {
    throw new Refused(`${JSON.stringify(subject)} is not a link id. See "list".`);
  }

  const now = Date.now();
  const run = database(local);
  const load = (id) => run(`${SELECT_LINKS.replaceAll('?1', literal(now))}${id ? ` WHERE id = ${literal(id)}` : ''} ORDER BY created_at`);
  const show = async (id) => console.log(describe((await load(id))[0], local, now));

  if (command === 'new') {
    if (options.name !== undefined) throw new Refused('Give the name once: npm run links -- new "Name"');
    const link = {
      id: randomBytes(3).toString('hex'),
      code: randomBytes(16).toString('base64url'),
      minutes: config.durationMinutes,
      flexible: 1,
      weekdays: config.weekdays.join(','),
      day_start: config.dayStart,
      day_end: config.dayEnd,
      created_at: now,
      ...readSettings({ ...options, name: subject }, localDay(now, config.timeZone)),
    };
    checkFits(link);
    await run(`INSERT INTO links (${Object.keys(link).join(', ')}) VALUES (${Object.values(link).map(literal).join(', ')})`);
    return show(link.id);
  }

  if (command === 'list') {
    const links = await load();
    console.log(links.map((link) => describe(link, local, now)).join('\n\n') || 'No links yet.');
    return;
  }

  let settings = command === 'on' || command === 'off' ? { enabled: Number(command === 'on') } : {};
  if (command === 'edit') {
    settings = readSettings(options, localDay(now, config.timeZone));
    if (!Object.keys(settings).length) throw new Refused('Nothing to change. Give at least one option.');
  }
  const [link] = await load(subject);
  if (!link) throw new Refused(`There is no link with the id ${JSON.stringify(subject)}. See "list".`);

  if (command === 'remove') {
    console.log(describe(link, local, now));
    if (!(await confirmed('Remove this link for good? Requests already made stay. (yes/no) '))) {
      console.log('Nothing changed.');
      return;
    }
    await run(`DELETE FROM links WHERE id = ${literal(link.id)}`);
    console.log('Removed.');
    return;
  }

  checkFits({ ...link, ...settings });
  const changes = Object.entries(settings).map(([column, value]) => `${column} = ${literal(value)}`);
  await run(`UPDATE links SET ${changes.join(', ')} WHERE id = ${literal(link.id)}`);
  return show(link.id);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error instanceof Refused ? error.message : error);
    process.exitCode = 1;
  });
}
