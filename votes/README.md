# Lab storage and Writer Detector results

The site requests counts on reveal. An unchecked box before starting a game offers anonymous sharing of eligible first guesses and the final score. Sharing can be stopped during the game. Scores from 0 to 12 are counted by published edition revision only when all exposures are first. Practice, synthetic editions, stale tabs, privacy signals and counting opt-outs do not submit. Counts describe submissions, not distinct people. No notes, player IDs or session IDs are sent. Cloudflare uses the connecting address only for rate limiting; request logs remain off.

## Local preview and tests

The Worker preview uses disposable in-memory SQLite and never connects to D1. From the repository root, run `node --test votes/*.test.mjs` for Worker tests. The preview is deliberately memory-only: its counts reset when it stops and never reach the production database.

Build with `npm run build`, then run `npm run preview -- --host 127.0.0.1 --port 4535` and `node votes/preview.mjs` from the repository root. Open [the local game](http://localhost:4534/lab/writer-detector/). Restart the preview proxy after changing editions.

## Production setup and deployment

The Worker and D1 database are both named `dro-labs`. The D1 database is in Western Europe (WEUR), bound as `DB` in `wrangler.jsonc`. The Worker is deployed manually with Wrangler; its configured route serves `www.dro.place/api/guesses*` and `www.dro.place/api/labs/writer-detector/score*`. Keep request logs disabled. Static Pages deployment does not deploy this Worker.

From the repository root, build the site first so the Worker bundles the current published variant allowlist. From `votes/`, inspect the account and database configuration, then dry-run the Worker bundle:

```sh
npx wrangler@4.177.0 whoami
npx wrangler@4.177.0 d1 list
npx wrangler@4.177.0 deploy --dry-run --outdir "$(mktemp -d)"
```

Apply pending remote migrations before deploying Worker code, then deploy the Worker manually:

```sh
npx wrangler@4.177.0 d1 migrations list dro-labs --remote
npx wrangler@4.177.0 d1 migrations apply dro-labs --remote
npx wrangler@4.177.0 deploy
```

Verify the live endpoint with read-only requests after deployment. Do not submit synthetic guesses to production. To roll back code, redeploy the prior known-good Worker revision from its source checkout. D1 migrations are forward-only here; do not delete or recreate the database to roll back schema changes. Add a new migration for a correction.

For owner analysis, use Wrangler-authenticated, read-only SQL. This reports submissions by variant, not people:

```sh
npx wrangler@4.177.0 d1 execute dro-labs --remote --command "SELECT variant, hits, total FROM guesses ORDER BY variant"
```

Counts are bounded to published variants and describe submitted guesses only. They cannot identify distinct readers or recover omitted votes. Each lab should register its own accepted operations, public dimensions, and bounded values in code; a new data shape with different retention or constraints gets its own migration.

For score distributions, games and mean by edition, use authenticated Wrangler:

```sh
npx wrangler@4.177.0 d1 execute dro-labs --remote --command "SELECT edition, value, total FROM histograms WHERE lab='writer-detector' AND metric='score' ORDER BY edition, value"
npx wrangler@4.177.0 d1 execute dro-labs --remote --command "SELECT edition, SUM(total) AS games, 1.0 * SUM(value * total) / SUM(total) AS mean FROM histograms WHERE lab='writer-detector' AND metric='score' GROUP BY edition"
```

To add an approved metric, register its lab, metric, built edition and inclusive bounds in `registry.mjs`, add its Worker route in `wrangler.jsonc`, and test the registration and handler. Use a separate migration for a data shape with different constraints or retention.
