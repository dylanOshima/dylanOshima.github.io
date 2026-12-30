# Writer Detector guesses

The site requests counts on each reveal. A reader can explicitly include that round’s guess with an initially unchecked box. The client sends a one-byte body (`1` for correct or `0` for incorrect) only after saving an eligible first answer. Refresh, stale submissions, practice, repeats, unknown history, Do Not Track, Global Privacy Control and site counting opt-outs never add a guess. Synthetic previews make no requests.

The public variant key identifies a pair, independent of its random A/B order. The Worker keeps only correct and total counts per published variant. It returns counts before the current vote so the reader can compare with previous guesses. A read-only request returns current totals. Counts describe submissions, not distinct people. There are no cookies, user IDs, session IDs or retry queues. Cloudflare uses the connecting address only for rate limiting. Keep request logs off.

## Local preview and tests

The Worker preview uses disposable in-memory SQLite and never connects to D1. From the repository root, run `node --test votes/*.test.mjs` for Worker tests. The preview is deliberately memory-only: its counts reset when it stops and never reach the production database.

## Production setup and deployment

The Worker and D1 database are both named `dro-labs`. The D1 database is in Western Europe (WEUR), bound as `DB` in `wrangler.jsonc`. The Worker is deployed manually with Wrangler; its configured route serves `www.dro.place/api/guesses*`. Keep request logs disabled. Static Pages deployment does not deploy this Worker.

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
npx wrangler@4.177.0 d1 execute dro-labs --remote --command "SELECT variant, SUM(correct) AS hits, COUNT(*) AS total FROM votes GROUP BY variant ORDER BY variant"
```

Counts are bounded to published variants and describe submitted guesses only. They cannot identify distinct readers or recover omitted votes. Each lab should register its own accepted operations, public dimensions, and bounded values in code; a new data shape with different retention or constraints gets its own migration.
