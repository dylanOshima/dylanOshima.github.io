# Shared Lab storage

Cloudflare Worker and D1 database `dro-labs` serve the Labs on the existing www.dro.place origin. The booking service and article counter keep separate databases. Each Lab declares its accepted operations, allowed public dimensions and bounded response values in code. Use separate migrations when a new data shape needs a different retention policy or constraints.

Keep the existing `/api/guesses` contract and correct/total counts per published variant. Reusing the same variant in two editions shares the same pair counts. Only approved, nonsynthetic variants qualify. Keep request logs disabled. Use the existing Origin, privacy signals and IP rate limit binding. No raw event stream, player identifiers, notes, confidence, timestamps or open key/value writes. Use bound SQL and atomic increments. Keep owner analysis behind Wrangler authentication.

Use the same handler and ordered migrations in the local preview with disposable SQLite. Test simultaneous updates, invalid dimensions and values, opt-in boundaries, stale tabs, privacy signals, unavailable storage and network errors. Dry-run the bundle, apply remote migrations before code changes and check the deployed service with read-only requests. No synthetic submissions on production.
