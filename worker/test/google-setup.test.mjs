import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { expect, it } from 'vitest';

const script = 'scripts/google-setup.mjs';

it('refuses invalid callback ports before asking for credentials', () => {
  for (const port of ['0', '80', '65536', '4321.5', 'localhost:4321']) {
    const result = spawnSync(process.execPath, [script, '--port', port], { encoding: 'utf8' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Use --port');
    expect(result.stdout).toBe('');
  }
});

it.each([false, true])('uses a loopback callback with a forwarded port set to %s', async forwarded => {
  const args = [script];
  if (forwarded) {
    const server = createServer().listen(0, '127.0.0.1');
    await once(server, 'listening');
    args.push('--port', String(server.address().port));
    await new Promise(resolve => server.close(resolve));
  }
  const child = spawn(process.execPath, args);
  const exit = once(child, 'exit');
  let output = '';
  let error = '';
  child.stdout.on('data', data => { output += data; });
  child.stderr.on('data', data => { error += data; });
  try {
    await expect.poll(() => output).toContain('client id:');
    child.stdin.write('test-client\n');
    await expect.poll(() => output).toContain('client secret:');
    child.stdin.write('test-secret\n');
    await expect.poll(() => output).toContain('https://accounts.google.com/');
    const login = new URL(output.match(/https:\/\/accounts\.google\.com\/\S+/)[0]);
    const callback = new URL(login.searchParams.get('redirect_uri'));
    expect(callback.hostname).toBe('127.0.0.1');
    expect(callback.port).toBeTruthy();
    if (forwarded) expect(callback.port).toBe(args[2]);
    const ready = await fetch(new URL('/ready', callback));
    expect(await ready.text()).toContain('Connected to the booking helper');
    expect(ready.headers.get('cache-control')).toBe('no-store');
    // Simulate a denial so the helper never contacts Google.
    callback.searchParams.set('error', 'access_denied');
    expect((await fetch(callback)).status).toBe(404);
    callback.searchParams.set('state', login.searchParams.get('state'));
    expect((await fetch(callback)).status).toBe(200);
    expect((await exit)[0]).toBe(1);
    expect(error).toContain('Google refused: access_denied');
  } finally {
    child.kill();
  }
});

it.each([
  ['new', true], ['reuse', true], ['wrong owner', false], ['missing sharing', false], ['temporary', false],
])('checks dedicated calendar setup with %s', async (scenario, success) => {
  // Run the real loopback flow while replacing all calls to Google in the child.
  const stub = `
    const scenario = ${JSON.stringify(scenario)};
    const id = 'website@group.calendar.google.com';
    globalThis.fetch = async (url, opts) => {
      if (url === 'https://oauth2.googleapis.com/token') return Response.json({
        access_token: 'fake', refresh_token: 'test-refresh',
        refresh_token_expires_in: scenario === 'temporary' ? 60 : undefined,
        scope: 'https://www.googleapis.com/auth/calendar.events.freebusy https://www.googleapis.com/auth/calendar.app.created',
      });
      if (url.endsWith('/freeBusy')) {
        const [item] = JSON.parse(opts.body).items;
        if (item.id !== 'personal@example.com') throw new Error('unexpected calendar');
        const result = scenario === 'missing sharing' ? {busy: [], errors: [{reason:'notFound'}]} : {busy: []};
        return Response.json({calendars: {[item.id]:result}});
      }
      if (url.endsWith('/calendars')) {
        console.log('created ' + JSON.parse(opts.body).summary);
        return Response.json({id});
      }
      if (url.endsWith('/calendars/' + encodeURIComponent(id) + '?fields=id,dataOwner')) {
        return Response.json({id, dataOwner: scenario === 'wrong owner' ? 'personal@example.com' : 'booking@dro.place'});
      }
      throw new Error('unexpected request');
    };
  `;
  const reuse = scenario === 'reuse' || scenario === 'wrong owner';
  const args = ['--import', 'data:text/javascript,' + encodeURIComponent(stub), script, '--booking-account'];
  if (reuse) args.push('--calendar', 'website@group.calendar.google.com');
  const child = spawn(process.execPath, args);
  const exit = once(child, 'exit');
  let output = '';
  child.stdout.on('data', data => { output += data; });
  child.stderr.on('data', data => { output += data; });
  try {
    for (const [question, answer] of [['free/busy:', 'personal@example.com'], ['client id:', 'test'], ['client secret:', 'fake']]) {
      await expect.poll(() => output).toContain(question);
      child.stdin.write(answer + '\n');
    }
    await expect.poll(() => output).toContain('https://accounts.google.com/');
    const login = new URL(output.match(/https:\/\/accounts\.google\.com\/\S+/)[0]);
    expect(login.searchParams.get('login_hint')).toBe('booking@dro.place');
    expect(login.searchParams.get('scope').split(' ')).toEqual([
      'https://www.googleapis.com/auth/calendar.events.freebusy',
      'https://www.googleapis.com/auth/calendar.app.created',
    ]);
    const callback = new URL(login.searchParams.get('redirect_uri'));
    callback.searchParams.set('state', login.searchParams.get('state'));
    callback.searchParams.set('code', 'fake-code');
    await fetch(callback);
    expect((await exit)[0]).toBe(success ? 0 : 1);
    expect(output.includes('created Website bookings')).toBe(scenario === 'new');
    expect(output.includes('test-refresh')).toBe(success);
    expect(output.includes('GOOGLE_BOOKINGS_CALENDAR_ID:')).toBe(success);
    if (scenario === 'wrong owner') expect(output).toContain('Could not confirm');
    if (scenario === 'missing sharing') expect(output).toContain('Share your personal calendar');
    if (scenario === 'temporary') expect(output).toContain('Temporary Google grant');
  } finally {
    child.kill();
  }
});
