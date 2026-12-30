// Serve the built static site through Astro on a second port and keep local votes in memory.
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { localDatabase } from './sqlite.mjs';
import { readFileSync } from 'node:fs';
import { createVotes } from './app.mjs';
const load = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const api = createVotes(
  JSON.parse(load('../dist/lab/writer-detector/edition.json')),
  JSON.parse(load('../dist/lab/writer-detector/fiction.json')),
);
const { DB } = localDatabase();
const port = Number(process.env.PORT ?? 4534);
createServer(async (req, res) => {
  try {
    const host = req.headers.host;
    if (!['127.0.0.1:' + port, 'localhost:' + port].includes(host)) {
      res.writeHead(403).end();
      return;
    }
    const origin = 'http://' + host;
    const url = new URL(req.url, origin);
    let reply;
    if (url.pathname === '/api/guesses' || url.pathname.startsWith('/api/labs/')) {
      const request = new Request(url, {
        method: req.method,
        headers: req.headers,
        ...(req.method === 'POST' ? { body: Readable.toWeb(req), duplex: 'half' } : {}),
      });
      reply = await api.fetch(request, {
        SITE_ORIGIN: origin,
        DB,
        RATE_LIMIT: { limit: () => ({ success: true }) },
      });
    } else {
      reply = await fetch('http://127.0.0.1:4535' + url.pathname + url.search, { redirect: 'manual' });
    }
    const headers = new Headers(reply.headers);
    for (const name of ['content-encoding', 'content-length', 'transfer-encoding', 'connection'])
      headers.delete(name);
    res.writeHead(reply.status, Object.fromEntries(headers));
    res.end(Buffer.from(await reply.arrayBuffer()));
  } catch {
    res.writeHead(503).end();
  }
}).listen(port, '127.0.0.1');
