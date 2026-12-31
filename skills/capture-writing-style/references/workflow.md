# Offline procedure

Run from this directory. Node 22.12 or later and npm are the only prerequisites. Copy the whole skill including public.mjs. No Astro project, credentials, hosted API or browser required for offline validation. The optional GPT-6.3 Astra writer sends approved anonymous briefs, examples, rules and retry codes through a ChatGPT subscription. All remaining scripts operate locally.

```sh
npm ci
npm test
D=$(mktemp -d)
node cli.mjs capture manifest.json "$D"
printf 'Two paragraphs about birds returning at dusk.' > "$D/brief.md"
node cli.mjs write manifest.json "$D" ada "$D/brief.md"
printf 'Did they return? We watched the hedge.\n\nAt dusk we heard wings.' > "$D/answer.md"
node cli.mjs write manifest.json "$D" ada "$D/brief.md" "$D/answer.md"
node cli.mjs prepare manifest.json "$D"
```

This synthetic walkthrough leaves profile.json, profile.md, capture.json, index.json, request.json, draft.md, provenance.json, private.json and quality.json. The sample lacks independent test material and reports incomplete. For real Write, let the host read request.json, produce answer.md in a fresh context and run the second Write command. Use a fresh output directory per draft, copying reviewed rules.json. Set model and settings to the actual values or explicitly record unknowns. Never change released profiles. Increment versions and use new directories.

## Capture

Copy manifest.json beside local UTF-8 sources. Replace the fictional IDs, set synthetic accurately, and use one record per excerpt. Use letters, numbers, dash or underscore for IDs. Resolve paths relative to the manifest. Keep a single workId for translations, editions and reposts. Use unique documentIds. Optional start and end are UTF-16 code unit offsets in decoded text, zero based, end exclusive. For shared targets use the same source and disjoint offsets. Declare train, test, reserve, reference or holdback before indexing. Keep at least two independent same-language, same-register training works for testing. Order reserves in advance. Unknown permission is private. Record excluded material and reasons in the optional exclusions string array.

Check editorial conventions across editions. Exclude famous quotations, verse, heavy dialogue, named characters and navigation. Supply revealing names in each document's aliases array. Avoid whole books as training pool entries. Select self-contained passages. The cleaner normalises CR line endings, removes leading YAML, comments, nav blocks, simple navigation links, labelled editor notes and footnote definitions, then trims outer whitespace. Check transformations by document and before/after hash. Pre-clean nonstandard formatting separately, recording changes in citation and exclusions. Ensure test paragraphs survive verbatim. Blank lines separate paragraphs.

Words are Unicode letter or number runs joined across internal straight or curly apostrophes. Case folds for statistics. Apostrophe endings including possessive ’s are a contraction proxy. Sentence breaks follow terminal punctuation, ellipses or their closing quotes before whitespace, except initials and common English titles. Paragraphs reset the splitter. Review abbreviations by hand. Lengths are in words. Changes are absolute adjacent differences. Quartiles use the lower sorted observation at fraction × (count − 1). Inspect raw punctuation, contractions and common function words alongside rates per thousand, openings and per-document variation.

Read only the training index for qualitative work. Rewrite a training paragraph neutrally, then contrast diction, syntax, rhythm, rhetoric, organisation, audience and uncertainty. Check other works, exceptions and same-register peers. Separate period conventions and topic words. Default measurement rules are provisional aids. To finish qualitative Capture, place an array like the following in a fresh output directory as rules.json before running Capture. Use * for general rules and the register name for overrides. Span IDs use one-based paragraph numbers. Check supporting and eligible counts. Avoid imposing every statistic.

```json
[{"authorId":"ada","register":"essay","trigger":"When describing a search","action":"Open with a concrete question.","support":["train1:1"],"exceptions":["train1:2"],"paraphrase":"The observers could no longer locate the birds."}]
```

## Prepare

Run the synthetic tests first. The suite constructs a three-author manifest, simulates isolated jobs including a failed arm, validates a local synthetic export and compares a practice session. Set M to the absolute manifest path and D to a private directory. Default limits are {"minWords":90,"maxWords":180,"minParagraphs":2,"maxParagraphs":3,"perAuthor":4} under limits. The `publish` command requires three authors and four items each. For six authors with two items each, see Mixed publication below. Include url (HTTPS), locator, attribution, rights evidence and explicit permission approved for each publishable source.

```sh
node cli.mjs prepare "$M" "$D"
node cli.mjs prepare "$M" "$D" "$D/trusted.json"
node cli.mjs publish "$D/private.json" "$D/export.json" "$D/approval.json"
```

1. First Prepare emits frozen jobs and pending IDs. Repeat with the evaluator's trusted ledger after each batch. Check quality.json, including thresholds, exclusions, shared works, lengths, retries, discarded targets and surviving counts. Inspect the private record for each attempt. Keep rejected records. Never modify earlier inputs to rescue a failed job.
2. An independent operator must inspect the actual runner configuration and model call boundary. Use a fresh stateless local MLX generation or independently verified tool-free hosted text job with exactly one serialized job and fixed model, planning, revision and token budgets. No history, memory, retrieval, other drafts, tools, network or filesystem access for the model. For hosted text, verify that no system or project context is inherited, tools are disabled, the effective model and settings match the manifest and the job is the sole payload. Confirm processing permission before sending any data. Only the evaluator handles paths, private mappings, source checks and logging. The runner must capture the effective payload and capabilities outside the model. Never include credentials. A digest alone cannot establish isolation. If the operator cannot verify the runner, stop with the independent job files.
3. Each jobs/ID.json contains instructions and input. Send only this object, never its filename. Write results/ID.json with keys jobId (ID without extension), job (exact parsed effective payload), model, settings (manifest strings), capabilities (empty array), fresh (true), runner ("mlx", "isolated-text" for hosted jobs, "editorial" for offline reader or selector only, or synthetic "scripted"), and output (parsed reader or selector object per instructions, or plain writer prose). The independent evaluator maintains trusted.json mapping each verified job ID to lowercase SHA-256 of exact result bytes. Protect this ledger from writers. Synthetic results require no ledger.
   - For offline editorial work, use separate fresh reader and selector contexts with only their respective frozen input. An evaluator verifies each receipt against that input and records its hash. Set runner to "editorial", capabilities to [], fresh to true and model and settings to the edition writer configuration. These fields identify the planned writer configuration, not a claim that a model performed the editorial work. Never use this label for drafts or retries.
   - For model jobs, attach concrete evidence outside the repository and outside the strict receipt, for example evidence/ID.json keyed by job ID and result digest. Include the effective input digest, runner and model versions, actual settings, context reset record, tool and access configuration, and independent verification details. Exclude credentials. Keep evidence private, alongside the evaluator ledger. A label or an unverified assertion of isolation is insufficient.
4. Inspect each brief before releasing the selector job. Preserve facts, causal sequence, viewpoint and tense. Reject identifying details, stylistic hints and recognisable phrasing. Check anonymous pool and rule projections. Log any rejected target in exclusions and advance the reserve in a new version if a reader or selector is invalid. Selector indices refer to filtered training documents and rules in manifest and profile order. Verify register and rhetorical relevance before releasing writer jobs.
5. For each draft, the evaluator checks facts, viewpoint, omissions, inventions, commentary, formatting, attribution clues and memorisation. Write reviews/ID.json with {"failures":[]} only after passing, or include codes facts, viewpoint, omission, invention, meta, format, citation or copy. Automatic gates reject count mismatch, length beyond 15%, shared eight-word runs and at least 70% containment of unique word trigrams. No exceptions by default. Pass only failure codes into retries. Keep the first passing revision. Exhaustion discards all arms together.
6. Review spelling, quotes, spacing, dashes, transcription, invisible characters and length distributions across arms. Fix systematic clues in a new common pipeline and revalidate all affected items. Unresolved warnings block export. Only with authorisation supply approval.json containing {"revision":"EXACT_PRIVATE_REVISION","approved":true,"editorialReview":true}. Publish discloses shared works among accepted targets in methodNotes. Publish writes a local file and archives approval. Carry registry.json forward between editions. Excerpt identity uses a hash of lowercased words and persists across repacks. Review near duplicates separately. Never deploy automatically.

## Mixed publication

Prepare the philosophy set separately with three authors, `limits.perAuthor` set to 2 and both paragraph limits set to 1. Follow the same review and approval steps above. The published study used a private wrapper around the isolated `generate()` function in `scripts/astra_writer.py`, replacing the fiction prompt with philosophy instructions. The stock command below still handles fiction writers only.

Import `publishMixed(input, approval, fiction)` from `prepare.mjs` and pass the parsed private philosophy record, its exact revision approval and the approved public fiction pack. Use distinct pack IDs and matching model and synthetic settings. Excerpt and run IDs must be unique across both inputs, including fiction omitted from the final set.

The function returns a validated pack with all six philosophy items and the first two items per fiction author in pack order. It derives a new revision and new item IDs while preserving excerpt IDs for repeat detection and run IDs for shared vote totals. Save the result locally and archive the approval separately. Keep examples-only drafts and job evidence private.

## Compare and private study

```sh
node cli.mjs compare "$D/export.json" "$D/comparison.json" "$D/session1.json" "$D/session2.json"
node cli.mjs prefer "$D/private.json" "$D/preferences.json" study1 reader1
```

Compare validates exact sessions and recomputes all denominators and deltas. Review per-author results, repeated notes and suggested checks separately by session. Different passages, familiarity, memorisation and chance can dominate small samples.

Prefer is an offline terminal exercise. Use a separate reader or disjoint material, with consent and a same-register reference work excluded from generation. Never show public variants to a future player. Report profile wins, losses, ties, exclusions and recurring edits only after completion. Repeat on separate synthetic fixtures with an intentionally irrelevant rule. If readers do not distinguish it, sensitivity remains unresolved. Scripted preferences verify direction only. Unpublished studies remain pending without independent inputs and consent.

## Optional GPT-6.3 Astra writer

[The Python adapter](../scripts/astra_writer.py) handles pending writer jobs only. Its prompt supports one or two paragraphs of nineteenth-century British fiction. For the single-paragraph game, select one complete paragraph per target. Set both `limits.minParagraphs` and `limits.maxParagraphs` to 1 in the manifest before Capture, with `minWords` 40 and `maxWords` 100. Prepare derives the paragraph count and the ±15% word range from each original. Regenerate all variants from a new brief for that paragraph in a fresh output directory. Use Python 3.10+ and a Codex CLI supporting the listed flags. Confirm permission for hosted processing of every supplied input, including anonymous training examples. Verify that the account uses the ChatGPT subscription with no paid extras. Login status cannot establish the remaining allowance or billing settings. Stop if unsure. Never use an API key or enable metered usage.

Set synthetic to false and use these exact manifest fields before Capture.

```json
{
  "model": "GPT-6.3 Astra",
  "settings": "gpt-6.3-astra · medium reasoning · ephemeral text sessions · one silent plan, draft and revision · sampling defaults unavailable"
}
```

Run the fake-provider tests first. Verify the reader and selector separately and rerun Prepare until writer jobs appear. Keep D private outside the repository.

```sh
python3 -B scripts/test_astra_writer.py
codex login status
python3 scripts/astra_writer.py "$D" --confirmed-subscription-only
```

Each job starts a new ephemeral CLI invocation in a fresh empty directory with a single user message. The adapter strips API credentials from the environment, requires ChatGPT login, pins Astra with medium effort, disables tools and rejects unexpected events. It requests one silent planning, drafting and revision pass. Only a third attempt carrying the copy failure code adds a reminder to recast every clause while preserving chronology. No matching text goes back to the writer. Internal reasoning cannot be verified. Do not loosen checks or switch providers if the CLI rejects an option.

Verify the local CLI version and effective permissions independently. Inspect the command, exact input and event stream in evidence/JOB_ID.json. Check that the rendered request contains only fixed instructions and the approved anonymous job payload. Recompute each digest with `shasum -a 256 "$D/results/JOB_ID.json"` and compare with resultDigest. Reject missing evidence. The event stream alone cannot prove isolation. Add verified digests only to the evaluator ledger, rerun Prepare, complete independent reviews, and repeat for retries. The adapter skips existing outputs and never writes approvals, reviews or trusted hashes.
