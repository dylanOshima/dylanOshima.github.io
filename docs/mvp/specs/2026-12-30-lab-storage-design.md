# Shared Lab storage

Cloudflare Worker and D1 database `dro-labs` serve the Labs on the existing www.dro.place origin. The booking service and article counter keep separate databases. Each Lab declares its accepted operations, allowed public dimensions and bounded response values in code. Use separate migrations when a new data shape needs a different retention policy or constraints.

Keep the existing `/api/guesses` contract and correct/total counts per published variant. Reusing the same variant in two editions shares the same pair counts. Only approved, nonsynthetic variants qualify. Keep request logs disabled. Use the existing Origin, privacy signals and IP rate limit binding. No raw event stream, player identifiers, notes, confidence, timestamps or open key/value writes. Use bound SQL and atomic increments. Keep owner analysis behind Wrangler authentication.

Use the same handler and ordered migrations in the local preview with disposable SQLite. Test simultaneous updates, invalid dimensions and values, opt-in boundaries, stale tabs, privacy signals, unavailable storage and network errors. Dry-run the bundle, apply remote migrations before code changes and check the deployed service with read-only requests. No synthetic submissions on production.

## Writer Detector consent and score distribution

Dylan chose one explicit opt-in per game for guesses and the overall score and authorised publishing Writer Detector to GitHub Pages. Show a single unchecked checkbox before Start. Explain that the site will count eligible first guesses and the final score anonymously. A game that starts without consent stays private. Preserve consent only on that local saved game. Resumed older games default to private. Allow stopping further sharing. Never infer consent on a deep link, from earlier per-round opt-ins or from a previous game. Never send notes, recognition, confidence, player/session IDs or credentials. Honour site counting preferences, DNT, GPC, disabled storage, stale tabs and practice.

Send a guess only on a successful first-exposure reveal. On the final successful answer commit, count the score once if all 12 exposures are first, using the same Web Lock, fresh-state and consent checks. Use the total only (0 through 12), keyed by the public edition revision. No retry queue or resubmission on refresh, review, history or replay. A failed request must not interfere with play. A local reset can allow another submission. We count submissions, not unique people.

Register only built, nonsynthetic releases. Use POST /api/labs/writer-detector/score?edition=<revision> with canonical decimal text, a 204 response and no public read endpoint. Store one total per lab, metric, edition and value. Document how the owner can read the distribution and add a future lab. Verify browser consent and score bounds locally, then deploy the service and site and verify live read paths.
