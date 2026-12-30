# Implementation prompt · DRO Reverse-Turing Test

Build the **Reverse-Turing Test** in DRO Lab. The player’s objective is to spot the robot. Read [DRO-Reverse-Turing-Test-Spec.md](./DRO-Reverse-Turing-Test-Spec.md) v2 first. It is the mandatory acceptance contract. If missing, obtain it before implementing. Deliver the portable skill, a playable edition, the separate private evaluation and a verified local preview. Keep Dylan’s first play blind throughout. Never show real passages, source titles, answers or revealing screenshots in chat or handoff.

## Start from the current site

Use a fresh git worktree from updated `origin/main` in `dylanOshima/dylanOshima.github.io`. Preserve existing work. Inspect applicable AGENTS.md, README, .nvmrc, design.md, docs/DESIGN.md, brand/design-system.md, src/layouts/Base.astro and src/pages/lab/index.astro. Confirm the heading slot and design files exist. Follow current paths if moved. Work locally. Pushing main deploys. Do not push, publish, change Workers, add model calls to builds or browsers, or incur unapproved costs.

## 1 · Prove isolation before preparing real material

Run a synthetic end-to-end case first. Split by work before profiling or indexing. Plant a held-out sentinel. Only the isolated reader and evaluator may inspect the target during preparation. The reader produces a neutral brief preserving facts, viewpoint, tense, audience, era, register, paragraph count and length constraints. Remove author, title, phrasing and unnecessary structure. Select examples from that brief, training data and training-derived profile only. Record selection criteria before drafting.

Use fresh, capability-restricted jobs for every writer attempt. Exclude inherited conversation, memory, unrestricted files, retrieval tools, other drafts and target access. Record exact allowed inputs and actual capabilities privately. Reject a selector or writer with forbidden access even if its output contains no sentinel. Verify the original survives verbatim. If isolation cannot be enforced, export independent jobs for clean execution, mark preparation incomplete and continue with labelled synthetic fixtures.

## 2 · Make the skill portable

Implement `capture-writing-style` with SKILL.md, references, templates, scripts, example manifest, pinned dependencies, tests and runnable instructions. Define versioned Zod schemas for private records, public packs and session exports before UI work. Share the public contract across export and import. Keep private material outside the public repository. Support host-agent writing and deterministic offline validation.

- **Capture** Markdown or text into versioned JSON and readable profiles with indexed training examples. Track provenance, permissions, editions, stable IDs and spans. Reject cross-split overlap and near-duplicates. Mark single-source profiles tentative.
- **Write** from a fresh factual brief. Ground conditional rules in measured variation, training spans, eligible counts, exceptions and neutral paraphrases. Preserve provenance separately.
- **Prepare** a blind edition from a manifest with aggregate reporting only.
- **Compare** exported sessions by method and author. Surface tells, failures and candidate improvements. Never update profiles automatically.

Copy the skill outside the repository, install its own dependencies and run its suite there. Confirm discovery with a temporary failing test, remove it and rerun cleanly. Exercise Capture and Write without Astro.

## 3 · Prepare the edition and private fidelity test

Source comparable English prose with documented reuse rights. Use three authors, several training works each, four held-out excerpts each and reserves. Prefer independent works, 90–180 words and two or three paragraphs. Avoid famous lines and identifying names. Record exclusions, attribution and rights. Never present synthetic material as human.

Generate three independent variants per target under matched model settings, planning and revision budgets.

1. Brief alone.
2. Same brief with two or three anonymised training examples.
3. Same brief and identical examples plus the anonymised profile.

Plan, draft, check and revise once. Enforce factual fidelity, viewpoint, matching paragraph count, length within 15%, editorial consistency and overlap checks. Review eight-word matches and near-duplicates. Keep the first pass that meets the gates, with at most two retries per arm using failure codes only. Replace the whole item if any arm exhausts retries. Report first-pass rates, retries and rejection reasons by arm including discarded items. Audit systematic typography clues across the pack while preserving originals.

The accepted edition has **12 originals and 36 generations**. Export only approved originals and the 24 brief-only and profile-assisted variants. Keep examples-only outputs private.

Implement a separate offline blind comparison using an independent authentic reference and the two example-bearing variants. Randomise sides and ask which sounds closer to the reference. Use disjoint material or separate readers to avoid prior exposure. Test with a deliberately irrelevant profile and report whether readers detect degradation. Keep preferences and editing feedback separate from detection scores. Use unpublished writing only with consent. If real readers or consented inputs are unavailable, verify the workflow on fixtures and flag the missing evidence.

## 4 · Build the public game

Add `src/pages/lab/reverse-turing-test.astro` at `/lab/reverse-turing-test/`. Use Base, the heading slot, Fine Line tokens, reading column and native TypeScript. Export Lab metadata for a playable approved edition. Without one, production must serve a static unavailable notice, omit the Lab listing and ship no pack data. Fail the build if a selected production pack is invalid or unapproved. A draft flag alone is insufficient.

Title the page **Reverse-Turing Test**. Lead with “Spot the robot.” Explain that one passage is human and one is generated. Ask **“Which passage did the robot write?”** Start or resume 12 shuffled rounds, two of each public condition per author. Independently randomise the robot side and persist assignments. Show each original once. Display identical plain-text A/B layouts, a fine rule, mobile jumps, progress, unselected radios, optional confidence, “What gave it away?”, recognition and “Lock in and continue”. Hide clues from visible and accessible UI. Commit once, advance focus and reveal only after completion.

Record exposure at first display using stable excerpt identities across revisions. Preserve the current round’s original status on refresh. Distinguish clearing answers from erasing history. Handle blocked storage, concurrent tabs and revision changes. Mark practice clearly.

Score a hit when the selected side is the robot. Lead with robots spotted and review the tells. Show 50% chance, author and condition counts, and brief-only minus profile-assisted detection in percentage points when both denominators exist. Primary analysis includes all known first exposures, even recognised ones. Show recognition exclusions by arm, filtered results and all attempts separately. Exclude unknown exposure from primary analysis. Explain the small sample, possible memorisation and inspectable static data. Avoid claims about profile fidelity from detection alone. Provide pair review, sources, attribution, methods, notes and local versioned JSON download. No response uploads.

## 5 · Verify and hand off

Run every v2 acceptance gate. In particular, verify 5/6 versus 2/6 gives +50 points. At 3/6 in both arms with two correct profile-assisted rounds recognised, primary stays zero and filtered becomes +25 points. Test empty groups, reset before answering, changed item IDs, stale tabs and export round-trip.

Run the standalone skill suite plus `npm run check`, `npm test` and `npm run build` using the repository’s Node version. Test production with and without an approved pack, including private canaries. Inspect listing, route, sitemap and bundles. Complete desktop and mobile browser sessions with synthetic data in isolated storage. Check keyboard, focus, refresh, pre-reveal DOM and replay. Leave Dylan’s real session untouched.

Return the preview URL, changed files, runnable skill commands, actual counts, exclusions, verification results and remaining gaps. State separately whether independent generations, publication approval and real private evaluations were completed. If blocked, finish all independent tooling and fixture checks, label the preview accurately and report the precise blocker.
