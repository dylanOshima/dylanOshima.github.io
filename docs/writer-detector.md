# Writer Detector

The Lab page reads a static edition at build time. Readers need no account. The answer key is inspectable, so avoid opening the JSON before playing.

## One-paragraph edition

The mixed edition pairs six philosophy paragraphs with six returning fiction paragraphs. Each of the six authors appears twice, once against a brief-only draft and once against a profile-assisted draft. Saved fiction games resume in their original edition.

The six philosophy paragraphs come from four works by three writers. The original English texts are in the public domain in the UK and US. The selected works were published by 1907 and the training works by 1909. The last of these authors died in 1910.

The original fiction edition’s 12 excerpts come from 11 nineteenth-century English novels by three authors. Two selections from the same novel come from different chapters. The final review includes a link pinned to the exact Standard Ebooks revision, a chapter and paragraph locator, and attribution.

- **UK.** The latest fiction author death was in 1928. The works are beyond the [usual UK term for literary works](https://www.gov.uk/copyright/how-long-copyright-lasts). The game uses text, with its own typesetting.
- **US.** The selected novels were published before 1900. See [Duke’s public domain reference](https://cspd.law.duke.edu/publicdomainday/2026).
- **Edition.** Each edition’s src/epub/content.opf records the public domain basis for the underlying text and the contributors’ [CC0 dedication](https://creativecommons.org/publicdomain/zero/1.0/). See [Standard Ebooks](https://standardebooks.org/about). The reader extracts paragraph text, removes markup and normalises typographic whitespace. No artwork, edition layout or editorial apparatus is included.

Approval applies only to this selection. Recheck rights for every new edition, translation or territory. Do not assume a digitisation is freely reusable solely because the original author died long ago.

## Method

GPT-6.3 Astra wrote three variants per item in separate ephemeral sessions. Writers received neutral briefs and, where assigned, anonymous training examples and rules. The mixed edition includes 12 brief-only and 12 profile-assisted variants. The 12 examples-only variants stay in the private reference study.

**Philosophy.** All 30 isolated GPT-6.3 Astra sessions were verified. Six readers prepared briefs, six selectors chose supporting material and 18 writers produced the three variants per target, including six private examples-only drafts. All passed on the first attempt.

**Original fiction edition.** All 12 accepted targets passed on their first attempt in each arm with the final briefs. One additional target was replaced with a reserve paragraph after exhausting the overlap retries. An earlier ambiguous brief and all its drafts were discarded and regenerated. No offline-model writing was used.

Differences in punctuation, length, reader familiarity and difficulty can affect detection. This pilot measures detection in a session. It cannot establish that a profile reproduces an author’s voice.

## Annotater round 1

This revision supersedes the original delayed reveal, two-paragraph and local-only requirements. Both cards type simultaneously. Choose one, optionally enter confidence, recognition and a reason, then reveal before advancing. Immediate feedback may influence later answers. Keep comparisons separate from the old edition, which used longer excerpts from the same works. Previous players may recognise them.

An unchecked box before starting offers anonymous sharing for eligible first guesses and the final score; sharing can be stopped during the game. The reader can view totals without contributing. The [guess counter](../votes/README.md) stores only correct guesses and total guesses per published variant. The six returning excerpts keep their original run IDs, so identical pairs share totals across editions. The server stores a score distribution by edition, without per-player scores. Use its local preview instructions to run the full experience on port 4534.

## Annotater round 2

Start or Resume opens the full-screen game at `#play`. Back to Lab post returns to the article. Browser Back and Forward switch views without advancing the round. Saved questions, reveals and results resume in the game only.

Confidence stays unset until you use the slider. Click the left end or press Home for 50%, then use the arrow keys for five-point steps up to 100%. Submitting immediately identifies the original and links its title alongside the author and locator. Only the robot passage changes to a dark monospace panel with an 820 ms sweep. Reduced motion skips both typing and the sweep.

## Results and review

After the last round, `#play` shows your total score and your score for each author. Each of the 12 illustrated envelopes shows whether you spotted or missed the robot that round.

Once you finish, choose **Review rounds** to open `#review`. Step through the rounds in order to compare your choice with the answer, reread both passages and check your notes, the writing method and the source. **Back to results** returns to the scorecard.

Choose **Download JSON** to save your results, including method statistics and private notes. Confirming a replay replaces your saved results with a new practice game.

## Development

Use the repo’s Node version. From the site root, run these commands for a synthetic game and independent skill checks.

```sh
REVERSE_PREVIEW=synthetic npm run dev
npm test --prefix skills/capture-writing-style
python3 -B skills/capture-writing-style/scripts/test_astra_writer.py
```

See the [portable skill workflow](../skills/capture-writing-style/references/workflow.md) for Capture, Write, Prepare, Compare and the separate reference study. Keep the corpus and job receipts outside this checkout. Use only validated, approved public exports. The default is `src/data/mixed-approved.json` when present. Keep `src/data/reverse-approved.json` for saved fiction games and as the fallback. Use REVERSE_PACK with an absolute path to preview a different approved export. The synthetic override works only in development. With no selected edition the production route shows an unavailable notice and the Lab index omits it.
