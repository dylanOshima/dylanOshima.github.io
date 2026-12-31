# Fine Line design system

DRO uses a single reading column, an ink wordmark and a drawing made with the site's harmonograph. Let the drawing introduce the work. Once someone starts reading or choosing a meeting time, leave the space around the text and controls clear.

## Foundations

Edit [tokens.json](tokens/tokens.json) and generate [tokens.css](tokens/tokens.css). Each path becomes a CSS custom property. For example, `color.link` becomes `var(--color-link)`. The CSS contains the entire scale and has no runtime dependencies.

From the repository root, set `BRANDY_ROOT` to the installed Brandy plugin directory and run the following command. Pass the two formats together so the generator only produces the files this site uses.

```sh
bash "$BRANDY_ROOT/scripts/generate-tokens.sh" brand/tokens/tokens.json brand/tokens json,css
```

If the spectrum changes, regenerate the [harmonograph](assets/harmonograph.svg) with `node --experimental-transform-types brand/generate-art.mjs` on Node 22. Review the icon and logo colours with the new palette.

### Colour

Contrast values below compare each colour with paper. Use ink on paper for reading and paper on ink for a selected choice.

| Role | Token suffix | Value | Contrast |
| --- | --- | --- | --- |
| Text, wordmark and strong fills | `ink` | `#191820` | 17.60∶1 |
| Page and input surfaces | `paper` | `#FFFFFF` | — |
| Dates, bylines and secondary text | `muted` | `#615B69` | 6.54∶1 |
| Links and focus outlines | `link` | `#68359D` | 8.12∶1 |
| Control boundaries | `border` | `#87818E` | 3.78∶1 |
| Decorative separators | `rule` | `#DDDAE1` | 1.38∶1 |
| Quiet fills and code backgrounds | `subtle` | `#F6F5F8` | 1.09∶1 |
| Invalid input or failed action | `error` | `#A02030` | 7.65∶1 |
| Successful action | `success` | `#176344` | 7.23∶1 |
| Warning that needs attention | `warning` | `#8B490C` | 6.87∶1 |

Reserve violet `#7038C9`, coral `#F04454` and amber `#F6A52B` for the plotted line and mark. The gradient has low contrast in its brightest section. Keep functional text solid. Use a written status with every colour cue.

### Type and space

| Use | Face | Size at a 16 px root | Treatment |
| --- | --- | --- | --- |
| Page title | Karla 600 | 28–43 px | Use 28–32 px on inner pages and `--size-h1` on Home. Allow long titles to wrap |
| Section and subsection | Karla 600 | 26 and 20 px | Keep a 1.1 line height and more space above than below |
| Body and introduction | Lato 400 | 16 and 18 px | Set reading text at 1.6 line height and aim for a 66ch measure |
| Metadata and code | Ubuntu Mono 400 | 14 px metadata | Keep dates short and use prose scale for inline code |

Use `--space-1` through `--space-6` in quarter-rem steps. Use `--space-8`, `--space-10`, `--space-12` and `--space-16` for larger separations. Start with 8 px between choices, 16 px around grouped text and 24–32 px between sections. Separate headings, the Home feature and list entries with white space. Reserve a thin rule for the footer. Ordinary content sits flat on the page.

## Components

| Component | Appearance and behaviour |
| --- | --- |
| Wordmark | Use the supplied SVG as a home link with an accessible name that includes DRO and Dylan R Oshima. Keep its proportions. Scale from 116 px down to 68 px on phones. Allow two lines for the full name on hover and keyboard focus. |
| Harmonograph | Pair the Home curve with the introduction. On inner pages except Privacy, position a large background curve at the upper right and fade it toward the text. Give it no layout space or pointer target. On booking, keep it within a small corner of the masthead. Hide decorative art from assistive technology. Give an interactive lab experiment a visible title and labelled controls. |
| Navigation | Use short labels and keep the current page visible in ink with white lettering. Expose the same state through `aria-current="page"`. Keep the masthead on one row down to 320 px with 44 px minimum targets. Allow wrapping for enlarged text. |
| Post list | Pair a muted date with a linked title. Put an optional description beneath it. Mark drafts in text in development. The title remains usable without the description. |
| Article | Use one page heading, then a byline or date and the reading column. Underline links in prose. Scale images to the column and scroll wide code blocks within it. |
| Buttons | Use Karla 600, a 7 px corner and a minimum height of 44 px for primary actions and time choices. Fill primary actions with ink. Give secondary actions a visible border. On hover, strengthen the edge or change the fill without moving the label. Disable unavailable actions with the native `disabled` attribute. |
| Calendar and time choices | Keep seven equal day columns. Give available days circular targets, indicate today with `aria-current="date"` and expose selections with `aria-pressed`. Pair a selected time with the adjacent Next button. Keep the time zone visible. |
| Fields and status messages | Use solid paper, a border and a persistent label. Connect the inline error to the field with `aria-describedby` and set `aria-invalid`. Announce progress in a status region and a blocking failure in a single alert. Preserve entered details for retries. |

## Behaviour across screens

- **Reading.** Keep the drawing and title in one row. Let long titles wrap within their column. Test long words, narrow screens and larger browser text. A decorative drawing can shrink or disappear before a heading loses space.
- **Booking.** On wide screens, keep the meeting facts, calendar and times visible together. Up to 56rem, put the facts above the picker. At 760 px and below, stack the calendar and times. The breakpoint tokens document the media query values. Keep the literals in the media queries in sync because native CSS variables cannot supply those conditions.
- **Keyboard.** Use a 3 px focus outline with a gap around the component. Focus and selection must stay distinguishable, including in forced colours. On Next, move focus to the details heading. On Back, return it to the selected time. Focus the first invalid field after a failed validation.
- **Motion.** Loop the Home curve without playback controls. Loop the background slowly with at least 60% of the line visible. Pause both loops while hidden. Animate the name reveal when the home link receives keyboard focus or hover. The feature arrow moves 2 px on hover or keyboard focus. Use CSS under `prefers-reduced-motion: no-preference` so text stays visible and the still works without scripts. On Home only, retrace the same drawing once on pointer entry. Keyboard focus on the Home caption also replays it. Resume the Home loop from the completed trace. Keep booking still. Limit optional colour transitions to 150 ms. With reduced motion, show the finished curve immediately and reveal the name without animation. Keep a pause control with animated experiments.
- **Completion.** Use “Request sent” once the service accepts the request. A meeting still requires Dylan’s approval. Follow the [booking contract](../docs/booking-design.md) for loading, empty, retry, conflict and offline states.

## Change checks

Compare the page at 375 and 1280 px, across each breakpoint and at 200% zoom. Check the local font fallback, keyboard navigation, reduced motion, forced colours and long meeting titles. Verify at least 4.5∶1 for ordinary text and 3∶1 for large text, meaningful boundaries and focus indicators. Test focus and selected states together. Run the site checks, tests and production build after changing the shared CSS.
