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
