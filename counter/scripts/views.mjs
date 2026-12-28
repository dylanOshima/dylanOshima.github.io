#!/usr/bin/env node
// Prints the views of each article between two days (UTC, both included).
//   npm run --silent views -- 2026-12-21 2026-12-27
// It can only read. The key stays in the macOS Keychain; see ../README.md.
import { execFileSync } from 'node:child_process';

const ADDRESS = 'https://www.dro.place/api/views';
const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const [from, to, ...rest] = process.argv.slice(2);
const day = /^\d{4}-\d{2}-\d{2}$/;
if (!day.test(from ?? '') || !day.test(to ?? '') || rest.length) fail('Use: npm run --silent views -- <first day> <last day>, such as 2026-12-21 2026-12-27');

let key;
try {
  key = execFileSync('/usr/bin/security', ['find-generic-password', '-s', 'dro-place-views', '-w'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
} catch {
  fail('No reading key in the Keychain. See counter/README.md.');
}

let response;
try {
  response = await fetch(`${ADDRESS}?from=${from}&to=${to}`, {
    headers: { authorization: `Bearer ${key}` },
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  });
} catch {
  fail('dro.place did not answer.');
}
if (response.status === 401) fail('dro.place refused the reading key.');
if (response.status === 400) fail('Those dates do not work. Use real days, at most 400, first day first.');
if (!response.ok) fail(`The counter could not answer (${response.status}).`);
console.log(JSON.stringify(await response.json(), null, 2));
