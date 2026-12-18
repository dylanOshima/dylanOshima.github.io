# dro.place rebuild: Astro + Obsidian-as-CMS — Design

Date: 2026-12-18 · Status: approved in chat (sections 1–3); sections 4–6 use defaults the user approved by asking to proceed.

## Problem

The site's source (`Personal-Site-Build`) is a hand-rolled Handlebars + micromark + webpack pipeline with two
competing, unfinished TypeScript migrations, no working hot reload, and a submodule dance to publish into
`dylanOshima.github.io`. Writing a post is too much friction, and experimental pages have no home.

## Goals

1. Author and manage the site in **Obsidian**, with a custom plugin as the CMS.
2. Support both **blog posts** (markdown) and **experiments**: prose with interactive widgets, and fully custom code pages.
3. **Live reload**: with `npm run dev` running, saving a note or source file (by a human or an AI) updates the open browser.
4. **Push to publish**: pushing to `main` builds and deploys to https://www.dro.place.

## Non-goals

- Redirects from old URLs (nothing links to the old site).
- Obsidian Dataview / Canvas / Excalidraw rendering.
- Live preview pane inside Obsidian (the browser is the preview).
- Comments, analytics, search. (Can come later.)
- Rewriting post content (bio is stale; the user edits it in Obsidian later).

## Decisions

| Decision | Choice |
|---|---|
| Generator | **Astro** (latest), npm, TypeScript strict |
| Repo | Single repo `dylanOshima/dylanOshima.github.io`; Personal-Site-Build + stray-clone histories merged in (`-s ours`), Personal-Site-Build archived after cutover |
| Content home | `content/` in the repo, opened as its own Obsidian vault |
| Deploy | GitHub Actions → GitHub Pages (Pages source switched from legacy branch to Actions); custom domain `www.dro.place` |
| Widgets in markdown | Fenced code block ` ```widget <name> ` + YAML props (no MDX — Obsidian can't render it) |
| Widget runtime | Framework-free `mount(el, props)` TS modules; loaded lazily per widget |

## 1. Repo layout

```
dylanOshima.github.io/
├── content/                  # Obsidian vault
│   ├── .obsidian/            # committed: core settings + plugins/dro-site/ (built plugin)
│   ├── posts/                # <slug>.md or <slug>/index.md (+ colocated images)
│   ├── pages/                # bio.md, work.md
│   ├── experiments/          # prose experiments
│   ├── attachments/          # shared images for ![[embeds]]
│   └── _templates/           # post.md, experiment.md, page.md
├── src/
│   ├── content.config.ts     # collections + zod schemas
│   ├── pages/                # index, blog/, blog/[slug], lab/, lab/[slug], [slug] (pages), rss.xml
│   │   └── lab/<name>.astro  # fully custom experiments (export `meta`)
│   ├── layouts/              # Base.astro (head, nav, harmonograph bg), Post.astro, Bare.astro
│   ├── widgets/              # harmonograph/, text-transition/, registry.ts, loader.ts
│   ├── lib/markdown/         # remark/rehype: wikilinks, embeds, callouts, widget blocks, obsidian comments
│   └── styles/global.css
├── obsidian-plugin/          # plugin source; esbuild → content/.obsidian/plugins/dro-site/
├── public/                   # favicon set, CNAME
├── tests/                    # vitest unit + build smoke tests
└── .github/workflows/deploy.yml
```

Old built files (`*.html`, `*.js`, `styles.css` at root) and all of the old `lib/`, Handlebars and webpack code are deleted.
Harmonograph, TextTransition, styles and favicon are ported. Live content migrated: posts *Harmonographs* (2020-02-28)
and *Hello World: What Software Say When Born* (2021-06-06), pages *bio* and *work*, recovered from the live HTML in git history
(`404f0e4`) and Personal-Site-Build sources.

## 2. Content model

Frontmatter (zod schema, build fails with file + field on error):

```yaml
title: string            # required
date: date               # required
description: string      # optional
tags: string[]           # default []
draft: boolean           # default false
updated: date            # optional
slug: string             # optional; default = file/folder name
layout: string           # optional; post | bare | <custom>, default per collection
nav: number              # pages only; position in nav if set
```

| Collection | Source | URL | Listed on |
|---|---|---|---|
| posts | `content/posts/` | `/blog/<slug>/` | `/blog/`, home, `/rss.xml` |
| experiments | `content/experiments/` | `/lab/<slug>/` | `/lab/` |
| pages | `content/pages/` | `/<slug>/` | nav (if `nav` set) |
| custom lab pages | `src/pages/lab/*.astro` | `/lab/<name>/` | `/lab/` via exported `meta = {title, date, description}` |

- **Drafts**: rendered in dev with a "DRAFT" banner; excluded from production build, RSS and sitemap.
- **Obsidian syntax**: `[[note]]`, `[[note|label]]`, `[[note#heading]]` → resolved URLs (index of all collection entries by
  file name and slug). Unresolved: dev warning + red link; production build fails.
  `![[img.png]]` / `![[img.png|alt]]` → resolved from note's folder then `content/attachments/`, rendered as an optimized image.
  `> [!type] Title` callouts → styled `<aside class="callout callout-type">`. `%%comments%%` stripped.
- **Extras**: `/rss.xml`, `sitemap-index.xml`, per-page title/description/OpenGraph meta.

## 3. Widgets

Authoring:

````md
```widget harmonograph
frequencies: [2, 3.01]
damping: 0.002
controls: true
```
````

- `src/widgets/registry.ts` — single source of truth: `name → { load: () => import(module), props: zod schema, description, defaults }`.
  Consumed by the remark plugin, the client loader, and the Obsidian plugin.
- Each widget module exports `mount(el: HTMLElement, props): () => void` (returns cleanup).
- **Build**: remark plugin `remarkWidgets` parses YAML, validates against schema. Unknown widget / invalid props → build error
  with file:line; in dev an inline error box is rendered instead.
  Output: `<div data-widget="harmonograph" data-props='{"…"}'></div>`.
- **Client**: `loader.ts` (included only on pages containing widgets) uses IntersectionObserver to dynamic-import and mount
  each widget when visible. Pages without widgets ship zero widget JS.
- **Obsidian**: plugin registers a `widget` code-block processor that mounts the same widget modules (bundled into the plugin)
  in reading view; falls back to a labelled card if mounting throws.
- Custom `.astro` lab pages may import widgets directly.

## 4. Obsidian plugin (`dro-site`)

Desktop-only (uses `child_process` for git). Commands:

- **New post / New experiment / New page**: prompt for title → slugify → create file in the right folder from
  `content/_templates/<kind>.md` with `{{title}}`, `{{date}}`, `{{slug}}` filled → open it. Refuses to overwrite an existing slug.
- **Insert widget**: fuzzy-pick from the registry → insert fenced block with default props at cursor.
  Editor suggest: typing ` ```widget ` offers widget names.
- **Publish**:
  1. Validate frontmatter of changed notes under `content/` against the same zod schemas (shared module).
  2. Warn (modal, confirm) if any changed note has `draft: true`.
  3. `git add content/ && git commit -m "content: <changed titles>" && git push` in the repo root (vault parent).
  4. Notice with result + link to the GitHub Actions run page. Errors (dirty non-content changes are fine and untouched;
     push rejected; no network) are shown verbatim in a notice; nothing is retried automatically.
- Built with esbuild from `obsidian-plugin/` into `content/.obsidian/plugins/dro-site/` (`npm run plugin:build`,
  `npm run plugin:dev` watch mode). The built `main.js` is committed so the vault works on a fresh clone.

## 5. Dev & deploy

- `npm run dev` → `astro dev` (Vite HMR; content/ changes reload the page, CSS/widget changes hot-swap).
- `npm run build`, `npm run preview`, `npm run check` (astro check + tsc), `npm test` (vitest).
- `.github/workflows/deploy.yml`: on push to `main` (and manual dispatch): checkout → setup-node (from `.nvmrc`) → `npm ci`
  → `npm run check` → `npm test` → `npm run build` → `actions/upload-pages-artifact` → `actions/deploy-pages`.
- **Cutover** (after review, done with the user): switch Pages source to "GitHub Actions" (`gh api -X PUT repos/…/pages
  -f build_type=workflow`), confirm `cname=www.dro.place`, merge branch to `main`, verify https://www.dro.place, archive
  Personal-Site-Build. Cloudflare config unchanged.

## 6. Testing

- **Unit (vitest)**: wikilink resolution (hit, alias, heading, miss), embed resolution, callout transform, comment stripping,
  widget block (valid, unknown name, invalid props), slugify, template fill, frontmatter validation.
- **Build smoke test**: run `astro build` on fixture + real content; assert expected routes exist (`/`, `/blog/`, each post,
  `/lab/`, `/bio/`, `/rss.xml`), drafts absent, no widget JS on widget-free pages.
- **Manual**: `npm run dev`, edit a post → browser updates without manual refresh; open `content/` in Obsidian, run each command.

## Risks

- Obsidian plugin bundling widget code that touches `window` sizing (harmonograph) — mitigated by the fallback card.
- Pages source switch is a live-site change — done only at cutover, with the user.
