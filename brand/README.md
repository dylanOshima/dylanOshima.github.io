# DRO · Fine Line

<img src="assets/logo-primary.svg" alt="DRO" width="240"> <img src="assets/harmonograph.svg" alt="" width="116">

The identity for Dylan R. Oshima’s working notebook at [dro.place](https://www.dro.place/).

- [Brand guide](brand-guide.md) covers voice, the signature and where to use the drawing.
- [Design system](design-system.md) covers typography, spacing, interaction and accessibility.
- [Migration notes](MIGRATION.md) map the changes to Astro and explain how to check them.
- [JSON tokens](tokens/tokens.json) are the source values. [CSS custom properties](tokens/tokens.css) are the generated web version.

## Choose an asset

| File | Use |
| --- | --- |
| [Primary](assets/logo-primary.svg) | Ink on a white panel with margins |
| [Wordmark](assets/logo-wordmark.svg) | Ink on transparent for the header |
| [Inverse](assets/logo-inverse.svg) | White on transparent for dark surfaces |
| [Mark](assets/logo-mark.svg) | White D with a spectrum stem on ink for icons |
| [Harmonograph](assets/harmonograph.svg) | Decorative still, generated with the [site’s pendulum model](../src/widgets/harmonograph/model.ts) |

Keep the letters and drawing separate so they can scale independently. The SVGs have no external dependencies. Use the wordmark with the accessible name “DRO” and give a decorative drawing an empty alt attribute.
