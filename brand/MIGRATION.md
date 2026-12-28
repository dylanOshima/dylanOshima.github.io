# Applying Fine Line to Astro

The site uses this directory directly. Keep it alongside `src/` when copying the project for a build. Use the Node 22 version specified by the [site README](../README.md) and install from the updated lockfile with `npm ci`.

## What changed

| Previous treatment | Fine Line | Where to work |
| --- | --- | --- |
| `--page-bg-color`, black text and literal greys | Use `--color-paper`, `--color-ink`, `--color-muted`, `--color-rule` and `--color-border` | [Tokens](tokens/tokens.json) and [global CSS](../src/styles/global.css) |
| `--text-width` switched between 40vw and 80vw | Cap the shared column and give prose a readable measure. Let booking manage its wider calendar. | [Global CSS](../src/styles/global.css) and [booking styles](../src/pages/book.astro) |
| Letter spacing on the DRO text and a negative end margin | Use the [outlined wordmark](assets/logo-wordmark.svg) with a home link and a text alternative | [Base](../src/layouts/Base.astro) |
| Fixed, animated background | Let the home drawing settle once. Use a still in reading headers and at a smaller scale on booking. Keep interactive drawing in the lab. | [Base](../src/layouts/Base.astro), [post layout](../src/layouts/Post.astro) and [harmonograph widget](../src/widgets/harmonograph/index.ts) |
| Three large justified navigation labels | Bio, Blog, Work and Lab. Give the current page a filled selection and a distinct keyboard focus indicator. | [Base](../src/layouts/Base.astro) |
| Google Fonts stylesheet in the page head | Bundle Karla, Lato and Ubuntu Mono locally with Fontsource | [Package dependencies](../package.json) |
| Age, location and university introduction | Rotate the welcome, introduce Dylan once and point readers to [the publishing example](../content/pages/work.md) at `/work/#publishing-from-obsidian` | [Home](../src/pages/index.astro) and [Bio](../content/pages/bio.md) |
| Previous gradient icon | Use the white and spectrum [square D](assets/logo-mark.svg) for raster exports | [Favicon directory](../public/favicon/) |

## Maintain the assets

1. Edit [tokens.json](tokens/tokens.json) and follow the [token generation instructions](design-system.md#foundations). The [generated CSS](tokens/tokens.css) is checked in. An ordinary Astro build does not need the Brandy plugin.
2. If the spectrum or pendulum model changes, rebuild the [still](assets/harmonograph.svg) with `node --experimental-transform-types brand/generate-art.mjs`. The [generator](generate-art.mjs) uses frame 5444 and frequencies −3, 2 and 4.01. Changing the illustration does not change the widget’s playback settings.
3. If the mark or palette changes, update the corresponding SVGs as well. Run `node brand/generate-icons.mjs` after `npm ci` to export the six PNGs and the 16, 32 and 48 px ICO. Bump the version query in Base, Bare, the manifest and browserconfig for new exports. Astro embeds the SVG directly or gives it a content hash. Verify the icon at 16 px before shipping.

## Check a change

Run `npm run check`, `npm test` and `npm run build` from the repository root. Then inspect the following on a phone and a wide screen.

- On Home, follow the publishing example to its heading. Check all four navigation destinations and return with the wordmark.
- Open a long article. Check that the drawing stays clear of the title and body at 200% zoom. Check the lab widget separately with reduced motion enabled.
- With test availability, tab through meeting length, date and time. Make sure the selected item remains distinguishable from the focused one. Stop before sending a real request.
- Check the privacy link and confirm that the browser loads the fonts from the site itself.
