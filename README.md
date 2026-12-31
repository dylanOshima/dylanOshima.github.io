# dro.place

Personal site, built with [Astro](https://astro.build). Posts and pages are written in Obsidian; pushing to `main` deploys to https://www.dro.place via GitHub Pages.

Requires Node 22 (see `.nvmrc`; `package.json` needs `>=22.23.4`).

Two small Cloudflare Workers sit beside it: [bookings](worker/README.md) and the [article counter](counter/README.md). Both are deployed by hand.

See [Design](design.md) for the Fine Line brand guide, site principles and assets.

## Develop

```sh
npm ci
npm run dev        # astro dev, with HMR at http://localhost:4321
npm run build      # static build to dist/
npm run preview    # serve dist/ locally
npm run check      # astro check + tsc --noEmit
npm test           # vitest
```

With `npm run dev` running, saving a note or source file (by you or an AI tool) reloads the open browser page.

## Write

Content lives in `content/`, which is its own Obsidian vault.

- `content/posts/` blog posts, as `<slug>.md` or `<slug>/index.md` (with colocated images).
- `content/experiments/` prose experiments.
- `content/pages/` standalone pages such as `bio.md` and `work.md`.
- `content/attachments/` shared images for `![[embeds]]`.
- `content/_templates/` templates for new posts, experiments and pages.

Frontmatter (validated at build time; errors name the file and field):

```yaml
title: My post        # required
date: 2026-12-18      # required
description: optional
tags: [example]       # default []
draft: true           # default false; drafts show in dev only
```

Obsidian syntax is supported: `[[note]]`, `[[note|label]]`, `[[note#heading]]`, `![[image.png]]`, `> [!note]` callouts and `%%comments%%`. Unresolved links are a warning in dev and a build failure in production.

Custom experiment pages can also be written as `src/pages/lab/<name>.astro`, exporting `meta = { title, date, description }`.

## Blog comments

The thread key is the published post’s repository-relative Markdown path. Editing a title, slug or body keeps the thread. When moving or renaming a file, keep its original key in frontmatter. For example, after moving `hello-world.md` to `welcome.md`, add

```yaml
discussionPath: content/posts/hello-world.md
```

The Markdown link follows the new file. Keep the original path reserved for that thread. Duplicate keys fail the build.

Comments are off by default. Use `PUBLIC_BLOG_COMMENTS=true npm run build` for a local build with the section enabled.

Before enabling comments on Pages, verify the giscus installation, Announcements category and [origin settings](giscus.json) on `main`, then obtain owner approval.

1. In the GitHub repository, open **Settings → Secrets and variables → Actions → Variables**. Set the repository variable `PUBLIC_BLOG_COMMENTS` to exactly `true`.
2. Run [Deploy to GitHub Pages](.github/workflows/deploy.yml) on `main`. Only the Pages build step reads the variable. Changing it alone leaves the published site unchanged.
3. To hide comments again, delete the variable or set it to `false` and run the workflow again on `main`. Existing discussions stay on GitHub.

## Widgets

Interactive widgets are embedded in notes as fenced blocks with YAML props:

````md
```widget harmonograph
frequencies: [2, 3.01]
damping: 0.002
controls: true
```
````

Widgets are registered in `src/widgets/registry.ts`. An unknown widget name or invalid props fails the build with the file and line; in dev, an inline error box is shown instead. Widget JS loads only on pages that use widgets, and each widget mounts when it scrolls into view.

In Obsidian, the `dro-site` plugin provides an **Insert widget** command and mounts the same widgets in reading view. Typing ` ```widget ` suggests widget names.

## Publish

Publishing is done from the `dro-site` Obsidian plugin (desktop only, built into `content/.obsidian/plugins/dro-site/`):

1. Frontmatter of changed notes under `content/` is validated.
2. You are warned if any changed note has `draft: true`.
3. `git add content/`, commit `content: <changed titles>`, and `git push` from the repo root.
4. A notice shows the result and a link to the GitHub Actions run.

Errors such as a rejected push or no network are shown in a notice. Nothing is retried automatically. Non-content changes in the working tree are left alone.

Plugin build: `npm run plugin:build`, or `npm run plugin:dev` for watch mode.

## Deploy

Pushing to `main`, or running the workflow manually, runs `.github/workflows/deploy.yml`: checkout, Node setup from `.nvmrc`, `npm ci`, `npm run check`, `npm test`, `npm run build`, then upload and deploy to GitHub Pages.

One-time cutover (done with the repo owner):

1. Switch Pages source to GitHub Actions: `gh api -X PUT repos/dylanOshima/dylanOshima.github.io/pages -f build_type=workflow`.
2. Confirm the custom domain is still `www.dro.place` (`CNAME` in `public/`).
3. Merge the rebuild branch to `main`.
4. Verify https://www.dro.place.
5. Archive the old `Personal-Site-Build` repo.

Cloudflare configuration is unchanged.
# Lab storage

Labs that need shared persistent data use the manually deployed Cloudflare Worker and D1 database `dro-labs` in Western Europe (WEUR). The Worker is bound to `DB` and serves `www.dro.place/api/guesses*`; it is separate from the booking and article counter databases. Deployment, remote migrations, dry-run, rollback, owner read access, and vote count limitations are documented in [votes/README.md](votes/README.md).

Local Worker previews use disposable in-memory SQLite and do not connect to production D1. New labs register their accepted operations, public dimensions, and bounded response values in code. Give a new data shape its own migration when its constraints or retention policy differ.
