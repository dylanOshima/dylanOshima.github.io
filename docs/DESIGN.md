# Design principles

How the product should look, read and behave. Read this before designing or building a screen.

Each principle is **decided** (the owner said it and the source is linked) or **proposed** (waiting for the owner).

## Principles

1. **Keep one reading column.** The same rhythm carries visitors from the [home introduction](../src/pages/index.astro) into longer pages. For the [booking flow](booking-design.md), keep the month and times together on wide screens. Stack them on phones. _(proposed)_
2. **Let type do the organising.** The large DRO link already gives each page its identity. Use a page title and short section headings. Avoid a second oversized banner. _(proposed)_
3. **Make the current choice obvious.** The navigation reverses black and white for the current page. On the booking page use a filled date and time with a pressed state and an adjacent Next button. Avoid marking selection with a faint border alone. _(proposed)_
4. **Keep decoration behind the task.** The harmonograph belongs in the background. Give text fields a solid surface. Avoid lines through labels or animated feedback that competes with reading. _(proposed)_
5. **Write as Dylan.** The home page welcomes readers in the first person. Say “If I accept” and name the next step. Avoid impersonal phrases like “subject to administrator approval”. _(proposed)_

## The design system

[Base](../src/layouts/Base.astro) supplies the document, fonts, DRO link, navigation, optional background and footer.
[Global CSS](../src/styles/global.css) owns the column and page colour variables, breakpoints, heading styles, prose and navigation.
Reuse [PostList](../src/components/PostList.astro) for dated entries. Keep single-page controls scoped to their page until a second use warrants sharing. Use native HTML before adding dependencies. _(proposed)_

## Every screen

Check the existing light theme at 375 and 1280 px, across the column breakpoint and with zoom. For interactive pages, specify first use, loading, empty, error, offline and completion. Keep entered work through recovery. _(proposed)_

## Accessibility

Use one h1, ordered headings, visible labels and keyboard focus. Keep body copy and the footer copyright at least 1rem. Target 4.5:1 contrast for normal text and 3:1 for large text and control boundaries. Check forced colours, keyboard order, screen reader announcements and reduced motion. Keep decoration out of the accessibility tree. _(proposed)_

## Wording

Use short sentences and sentence case. Name the action on the button (“Send request”), the result in the heading (“Request sent”) and a way forward in an error (“Choose another time”). Reserve “confirmed” for an actual agreement. _(proposed)_

## Open questions

No open questions block the [booking page](booking-design.md). These patterns are inferred from the current site and await owner review.
