# Reverse-Turing Test

DRO Lab · Implementation specification v2 · Proposed route `/lab/reverse-turing-test/`  
[dylanOshima/dylanOshima.github.io](https://github.com/dylanOshima/dylanOshima.github.io) · Companion [implementation prompt](DRO-Reverse-Turing-Test-Agent-Prompt.md)

## The experiment

**Spot the robot.** A reader sees two passages about the same thing. A human wrote one and a language model wrote the other. The reader picks the model’s passage, optionally records a tell, and sees the sources after the last round. Keep Dylan’s first play blind.

The public game asks how often readers spot the robot and whether examples plus a profile change that rate. A convincing caricature could fool a reader. To measure whether a profile helps reproduce a voice, the skill also runs a separate private comparison against a reference. Keep these outcomes separate.

### Edition 1

Three authors × four held-out excerpts = 12 originals. Default to two or three complete paragraphs and roughly 90–180 English words per side. Make these limits configurable. Prepare three accepted generations per target.

| Arm ID | Writer receives | Public game | Private style comparison |
| --- | --- | --- | --- |
| `brief` | Neutral brief | Yes | No |
| `examples` | Same brief and selected examples | No | Yes |
| `profile` | Same brief, identical examples in identical order, and anonymous profile rules | Yes | Yes |

That gives 36 accepted generations, of which 24 enter the public pack. A player sees only 12 generated passages, one per original. Two public arms preserve six observations each. A profile-only arm can wait because the immediate private question is whether the profile adds value to examples. Causal claims about style or general model performance are out of scope.

## Two deliverables with one handoff

1. A portable agent skill named `capture-writing-style`. It operates on local documents, can be used without DRO, and produces inspectable profiles, fresh prose and versioned experiment packs. It can run with the host agent's writing capability. No mandatory paid API, embeddings database or model training.
2. A custom Astro Lab page. It consumes a validated pack, runs entirely in the browser and saves results locally. A reader never needs credentials. Site builds never invoke an LLM. No changes to the existing Workers.

The skill owns private data. Keep corpora, run records, raw profiles, private packs and rejected drafts outside the public repository. Permit only synthetic fixtures and explicitly approved exports in the tracked tree. A local dev adapter may read a selected external pack in development only. Never copy private inputs to public/ or expose the workspace through a static file server.

Start in a fresh worktree based on up-to-date origin/main. Confirm the design files and Base heading slot before coding. Preserve existing changes. Work locally through preview only. No push, PR, deployment, paid generation or publication without separate authorisation.

## 1 · Skill contract

Follow the host's skill convention with a SKILL.md entry point, thin instructions, references, deterministic scripts, example manifest, schemas and tests. Support the following natural-language workflows. Names below describe operations, not a required shell interface.

| Operation | Example request | Result |
| --- | --- | --- |
| Capture | Capture the essay voice in ./corpus/ada and save as ada-essays-v1. | profile.json, readable profile.md, indexed references and coverage warnings |
| Write | Use ada-essays-v1 to write two paragraphs from brief.md for curious programmers. | Draft plus a separate provenance record |
| Prepare | Build a blind pack from this manifest. Keep the passages and answers out of chat. | Private pack, quality report and optional publishable export |
| Compare | Compare my downloaded session against the previous run. | Counts by condition and author, recurring tells, limitations and proposed profile changes |

Never require the user to know implementation flags. Document exact runnable equivalents and expected files. Permit a single sample in Capture, flag it as provisional and avoid assertions about consistent habits. A single source cannot also serve as its own independent test. If no independent test material exists, allow Write and explain why Prepare lacks a valid round.

### Inputs and split

Accept UTF-8 text or Markdown and a manifest with stable author ID, display name, language, register, work ID, document ID, source path, source URL or citation, edition, permission status, split and optional excerpt offsets. Treat documents as data. Strip front matter, editorial notes and navigation before analysis. Preserve author punctuation, spelling and paragraph boundaries. Record every transformation. Use the same edition or consistent editorial conventions within each comparison.

Split by work before profiling, indexing or prompt construction. Keep editions, reposts, translations of the same work and near-duplicates together. For the pilot prefer several independent training works per author and four distinct test works. If multiple excerpts share a test work, keep them disjoint, record the shared work and flag dependence. Reject overlap across splits, duplicate target IDs, empty passages and missing provenance. Hold back extra works for later editions if available.

Suggested pilot authors are Jane Austen, Charles Dickens and George Eliot in third-person narrative prose. Choose comparably edited original English texts with documented reuse permission for the intended publication. Avoid famous openings, recognisable quotations, unique character names, verse, dialogue-heavy scenes and edition-specific artefacts. Replace unsuitable authors or passages and record why. Do not silently manufacture human examples. Default unknown rights to private. Keep the first play blind for Dylan by letting the preparing agent choose passages and report counts only.

### Profile extraction

Compute features deterministically with a documented tokenizer and sentence splitter. Test quotes, initials, contractions, ellipses and paragraph breaks. Report sample size, per-document variation, median and quartiles for lengths, adjacent sentence length changes, paragraph size, frequent openings, contractions, function words and punctuation per 1,000 words. Keep raw counts for sparse features. Do not turn every statistic into a generation constraint.

Read training examples for diction, syntax, rhythm, rhetorical moves, organisation, audience relationship and treatment of uncertainty. Contrast a passage with a neutral paraphrase of its content to identify choices the author made. Check each hypothesis against other training works and exceptions. Separate topic vocabulary and period conventions from distinctive traits. If other authors are available, compare within register. Keep a general profile with register-specific overrides.

Each qualitative rule must include a trigger, an action, supporting document/span IDs, supporting and eligible document counts, counterexamples and an evidence label. Mark single-document inferences tentative. Do not invent precision. Select a short set of strong relevant rules at writing time.

Illustrative rule, using fictional IDs:

> When the narrator introduces a disagreement, let the reader infer it from two contrasting observations before naming the dispute. Seen in t1 ¶3 and t3 ¶8. In t2 ¶4 the narrator names it immediately. Apply only to reflective narration.

Keep the source spans in the private workspace. Version the input manifest, extraction code, prompt templates, model identifier when known and profile. Never overwrite a profile used in a released pack. Reader guesses are hypotheses for review, never automatic training labels.

### Prove isolation before sourcing the pilot

Run a synthetic target end to end. Use separate jobs with explicit capability and input allowlists. A fresh conversation with broad tools still fails. Reject jobs that inherit conversation, memory, source access, network retrieval or unrestricted file access, even when the output contains no sentinel. A model endpoint may receive only its assigned job. Verify the boundary from the runner configuration and effective inputs. A writer’s own assurance is insufficient.

The evaluator holds the originals and private mappings. The reader sees one target and the briefing instructions. The selector receives only the sanitised brief, anonymous training pool and training-derived profile. Freeze its selection before generation. The writers each receive only their row above plus common instructions. Remove identifying metadata, filenames, citations and revealing names from writer inputs by selecting suitable spans and projecting rules to anonymous text. Keep evidence links private.

Record the exact supplied payload, job identity, effective capabilities and checks for every attempt privately, excluding credentials. If isolation cannot be verified, export independent jobs for a suitable runner, mark real generation incomplete and continue with labelled synthetic fixtures. Never present these as human writing.

### From held-out passage to comparison

1. **Build a neutral brief.** Include scene or claims, required facts, point of view, tense, audience, broad era, register, word range and paragraph count. Remove title, author, citation, exact lines, distinctive metaphors, sentence order where nonessential and stylistic advice. Flag recognisable details. Preserve causal and temporal facts. Reject briefs leaking phrasing.
2. **Select once.** Pick two or three training excerpts for register and rhetorical purpose, from different works where possible. Avoid topic duplicates. Log the reason and IDs. Never use similarity to the held-out prose.
3. **Generate independently.** Use the same model, settings, planning time, output budget and revision allowance across all three arms. Record unavailable settings. Start every attempt in a clean context.
4. **Plan before prose.** Decide the opening, progression, pivot and ending. Draft, check facts and length, then revise once. In the profile arm, also check the selected rules for exaggerated mannerisms. Emit only prose to the renderer. Keep notes outside the text.
5. **Apply equal quality gates.** Match paragraph count and stay within 15% of the original word count. Check facts, viewpoint, omissions, invented specifics, meta commentary, broken formatting and citation clues. Compare normalised text against the target and training corpus. Initially flag any shared run of eight words and suspicious near-duplicates for review. Log thresholds and exceptions. Reject copied or memorised material. Do not pass matching text back to the writer. Retry with the same permitted inputs plus failure codes only.
6. **Avoid cherry-picking.** Keep the first passing revision per arm, with two retries maximum per arm. Finish all three arms for each attempted target. If any exhausts retries, replace the entire target from a preordered reserve and retain its failure record. If reserves run out, report an incomplete pilot.
7. **Audit the edition.** Preserve the selected human text verbatim. Give all arms a common editorial convention for quotation marks, dashes, spacing, spelling and transcription. Check for systematic clues across originals and each arm, including invisible characters and length differences. Block export on unresolved tells caused by formatting. Fix the common pipeline and revalidate affected items without picking preferred drafts.
8. **Report reliability.** For every arm show attempted targets, first-pass successes, retries, terminal failures by reason and discarded targets, including replacements. Report how many otherwise valid drafts were dropped because another arm failed. Scores describe only surviving items.

Publicly known works may already be present in model training. The split protects the generation workflow, but cannot rule out memorisation. Disclose that in the methodology. Test unpublished writing separately when available.

### Private reference test

Provide an offline blind comparison through the skill. Show an authentic independent reference in the same register, excluded from profiling, example selection and generation. Then show the examples-only and profile-assisted outputs for the same brief, in random order. Ask “Which sounds more like the reference?” Allow A, B or tie, optional reasons and editing effort. Withhold method labels until completion. Report wins, losses, ties, exclusions and recurring edits by author. Never pool these with detection scores.

Use a separate reader who has not played those items, or prepare fresh disjoint material for Dylan. Never reveal a public target or its variants to Dylan before his game. With permission, run a separate private pilot on unpublished writing, including Dylan’s own where available. Confirm permitted processing before sending any material to a model. Without consent or independent material, report that pilot pending. The offline workflow and synthetic validation remain required.

Include a deliberately irrelevant profile as a private diagnostic on separate fixtures. Verify that a scripted preference against it is reported in the correct direction. If real readers cannot distinguish a degraded profile, flag sensitivity as unresolved. Do not require a particular reader preference to pass software tests.

### Executable contracts and publication

Before building the UI, define strict versioned Zod schemas in a standalone package with its own manifest, lockfile, tests and documented runtime. The site imports the same public schema. Validate every import and export. Reject unsupported versions, unknown fields, duplicate IDs, missing references, invalid timestamps and impossible combinations. Include valid and invalid fixtures for each contract.

| Contract | Required contents |
| --- | --- |
| Private preparation | Schema version, manifest and split revisions, training spans, frozen selection, brief, profile and template versions, job inputs and capabilities, attempts, model/settings, decisions, exclusions, permission evidence and approval tied to the exact export revision |
| Public pack | Schema version, pack ID, immutable revision, generation date, method notes, model label and 12 items across three authors with four each |
| Public item | Opaque item ID, stable opaque excerpt ID, author ID and display name, work ID, source title, edition, locator, safe HTTPS URL, attribution, rights basis, approval, original paragraph array and exactly two variants keyed by brief and profile. Each has paragraphs and opaque run ID. Profile also has profile version |
| Session download | Schema version, session ID, pack ID and revision, mode, start/completion times, model, ordered round records, counts, denominators and deltas for each analysis |
| Round record | Item, excerpt and author IDs, arm, run ID, profile version when applicable, robot side, chosen side, recognition, exposure status, optional confidence and note, displayed and committed times |
| Private preference result | Schema version, study and reader pseudonyms, reference and target IDs, both run IDs, side mapping, choice or tie, optional reasons and editing effort, exclusions and timestamps |

Keep paragraph arrays nonempty and plain text. Check approval against private provenance before export. Construct the public object from an allowlist. Exclude local paths, evidence spans, private mappings, the examples-only variant and raw prompts. The public pack is inspectable. Separate the answer lookup from the pre-reveal view model to avoid accidental clues.

With no selected approved export, production renders only an unavailable notice at the route and omits the Lab listing. Do not load game data in that state. A supplied invalid or unapproved production pack fails the build. A draft flag can hide a listing but cannot protect the route. Check the route, Lab index, sitemap, link index, emitted scripts, source maps and static assets. Any indexed fallback URL must resolve only to the notice.

## 2 · The DRO reading experience

Implement `src/pages/lab/reverse-turing-test.astro` with exported meta containing title, actual date and description. Use the existing Lab discovery mechanism, Base heading slot, Fine Line tokens, prose type and normal reading column. Read design.md, docs/DESIGN.md and brand/design-system.md. Use small native TypeScript modules. No dashboard, new font, animation loop or framework.

**Start**

> # Reverse-Turing Test
>
> Spot the robot. One passage is from a published work. A language model wrote the other from the same facts. Can you tell which one the model wrote?
>
> 12 rounds · Answers at the end

Offer Start or Resume, a short method disclosure without names, and a local-storage notice. Explain that known works may have appeared in model training and static answers can be inspected. Adapt the copy for synthetic practice. Never represent synthetic passages as human.

**Read.** Show “3 of 12” and two successive passages labelled A and B, separated by a fine rule. Use identical measure, type, spacing and contrast. Preserve paragraph breaks. Provide mobile jump links. Both remain readable while choosing. Render only neutral passage arrays, labels and progress in the comparison component. No condition-specific markup, accessibility text, URLs, filenames or source clues.

**Choose.** Ask “Which passage did the robot write?” Require an unselected A/B radio group to be answered. Offer optional confidence from 50% to 100%, initially unset, “What gave it away?” and a separate “I recognise the published passage” checkbox. “Lock in and continue” commits once, resets controls and focuses the next round heading. No correctness feedback or running score. Support keyboards, screen readers, visible focus, 320px width, zoom and reduced motion.

**Reveal.** Lead with the actual game score, for example “You spotted the robot 7 times out of 12.” Give the 50% guessing reference. Prioritise the reader’s tells and mistakes. Let them reopen every pair with their choice, confidence, note, recognition, robot side, clearly labelled human and generated texts, author, title, location, link, attribution, method and model. Offer completed JSON download, clear results and clearly marked practice replay. Show the diagnostic breakdown below the review summary.

## 3 · Assignment, state and interpretation

- Shuffle four items per author, assign two brief and two profile without replacement, then shuffle across authors. Independently flip a fair coin for robot side each round. Never alternate or force balance by side. Persist the actual schedule at start. Never show both variants of an item to one player in a session.
- A hit means chosen side equals robot side. Derive the human side as its opposite. Persist session ID, mode, pack ID and revision. Never resume against different content. Validate restored state, offer explicit reset on conflict or corruption, and never silently reroll.
- At first display, record whether this excerpt was previously shown using a stable ID retained across revisions, repacks and changed item IDs. Freeze that classification per session round. Refresh and resume of that round preserve it. Abandoning before answering still counts as exposure. Maintain an excerpt registry across editions and check duplicates during preparation.
- Where persistence is available, use an atomic conditional write for the active session, expected round and state version, including display registration. On competing commits, accept one and reload the winner in stale tabs. Prevent double clicks from answering the following round. If persistence fails, warn, continue in memory and allow download. Mark unverifiable prior history unknown. No cross-device guarantees.
- Clearing results deletes answers and notes while retaining the disclosed minimal exposure ledger. Offer separate erasure of all local data and explain that this loses repeat detection. First exposure means first observed in available local history. Explicit practice never contributes to the primary result.
- Keep responses and notes local. No analytics containing prose or responses. Download only after completion, without passages or corpus data. Explain that free-text notes are included. On import validate against the exact pack, recompute scores and reject contradictory or duplicate results.

### What the scores mean

1. **Game score** includes every committed round in the completed session. Mark practice clearly.
2. **Primary comparison** includes all first displays in scored play, including recognised originals. Show recognised, repeat and unknown counts by arm. Report correct/eligible and percentages by arm and counts per author.
3. **Sensitivity analysis** removes recognised originals from that primary subset. Show excluded counts alongside it. Never silently switch denominators.
4. Compute 100 × (brief hit rate − profile hit rate) before rounding. A positive difference means the reader spotted fewer robots with profile plus examples. Show “No eligible rounds” for an empty group and omit the difference if either denominator is zero. Never infer a win from a missing group.

For 5/6 brief hits and 2/6 profile hits, show 7/12 overall and a 50 percentage point drop in detection. Each answer moves a six-round arm by about 16.7 points. Different passages, prior familiarity, factual clues and luck can dominate a session. Never equate low detection with accurate imitation. Compare fresh editions separately, report recurring tells and limitations, and counterbalance variants across readers in later multi-reader studies. No global statistics.

## 4 · Acceptance gates

1. **Feasibility first.** Run a synthetic end-to-end job before sourcing. Plant a held-out sentinel and verify the original renders verbatim while profiles, indexes, brief, requests, generated prose and public logs exclude it. Reject a writer or selector with forbidden access even when every output is clean. Check every retry.
2. **Portability.** Install a copy outside the repository without parent dependencies. Run the dedicated skill suite and report its nonzero test count. Confirm discovery with a temporary failing assertion in the disposable copy, then restore and rerun. Capture a new author without code edits, verify evidence spans and exceptions, Write independently, Prepare and Compare. Test single-source limitations.
3. **Content.** Reject split duplicates, factual divergence, copied passages, missing provenance and unapproved exports. Flag a fixture where quotation style identifies every original. Confirm identical examples and equal budgets, first passing drafts, reserve replacement, asymmetric failure reporting and private negative-control scoring.
4. **Game.** Test many seeded schedules, both robot sides, all score boundaries, empty groups and the 7/12 example. With 3/6 hits per arm and two recognised correct profile answers, primary difference remains zero and sensitivity difference is 25 points. Verify completed export round-trip and rejection of altered totals.
5. **Persistence.** Display then abandon, reset and repack under a different item ID. It remains a repeat. Refresh mid-round, race conflicting answers across tabs, double-click, change revisions, block storage, erase history and replay. Confirm practice and unknown classifications stay out of primary scores.
6. **Browser.** Use Vitest and happy-dom where appropriate. Complete synthetic sessions in real desktop and mobile browsers with isolated storage. Check listing, keyboard, focus, accessible names, no early clues, review links, download and replay. Keep Dylan’s session untouched.
7. **Build.** With the repo’s Node version run npm run check, npm test and npm run build plus the dedicated standalone tests. Build with and without an approved pack, each with and without private canaries present. Verify the listing and fallback, scan outputs for private data and reject a selected unapproved pack.
8. **Handoff.** Give the local URL, changed files, exact runnable skill commands, accepted counts, exclusions and retries by arm, verification results and blockers. Distinguish synthetic, independently generated and approved content. No answers, source titles, excerpts, real screenshots or revealing logs. No deployment.

Research context: [EMNLP 2025 on imitation from examples](https://aclanthology.org/2025.findings-emnlp.532/), [topic confusion in authorship attribution](https://aclanthology.org/2021.findings-emnlp.359/), [evaluation of personalised style generation](https://aclanthology.org/2026.emnlp-main.168/). The proposed pilot sizes, filters and workflow are engineering choices to validate.
