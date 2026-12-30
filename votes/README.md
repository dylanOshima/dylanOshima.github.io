# Writer Detector guesses

The site requests counts on each reveal. A reader can explicitly include that round’s guess with an initially unchecked box. The client sends a one-byte body (`1` for correct or `0` for incorrect) only after saving an eligible first answer. Refresh, stale submissions, practice, repeats, unknown history, Do Not Track, Global Privacy Control and site counting opt-outs never add a guess. Synthetic previews make no requests.

The public variant key identifies a pair, independent of its random A/B order. The Worker keeps only correct and total counts per published variant. It returns counts before the current vote so the reader can compare with previous guesses. A read-only request returns current totals. Counts describe submissions, not distinct people. There are no cookies, user IDs, session IDs or retry queues. Cloudflare uses the connecting address only for rate limiting. Keep request logs off.

## Local check

From the repository root with Node 22.23.4 or later, run the following.

```sh
npm test -- tests/reverse-votes.test.ts
node --test votes/app.test.mjs
npm run build
npm run preview -- --host 127.0.0.1 --port 4535
node votes/preview.mjs
```

Open http://localhost:4534/lab/writer-detector/. The last command proxies Astro and runs the Worker logic using an in-memory SQLite database without the edge rate limiter. Restart it after changing editions. Counts disappear on restart.

## Production prerequisites

The separate Worker needs its own D1 database named dro-guesses. Configure the DB binding in wrangler.jsonc with its ID and apply migrations/0001_votes.sql before enabling the route. Rebuild the Worker whenever the approved edition changes because its variant allowlist is bundled at build time. Keep the site and Worker on the same origin. Static Pages deployment alone does not activate this endpoint. With no endpoint the game still works and shows an unavailable message.

Run `npm run build` at the repository root before bundling the Worker. It uses the default and fiction JSON endpoints from that build. To check bundling without uploading, run this from votes/.

```sh
npx wrangler@4.177.0 deploy --dry-run --outdir "$(mktemp -d)"
```
