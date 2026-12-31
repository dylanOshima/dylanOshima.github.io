# Design principles

Start with the [Fine Line kit and assets](../design.md). These principles apply the [brand guide](../brand/brand-guide.md) and [design system](../brand/design-system.md) to dro.place.

## Where readers start

1. **Welcome readers into Dylan’s working notebook.** Keep the changing greeting on [Home](../src/pages/index.astro). Introduce Dylan once, in the first person. Give readers a route to finished work and an experiment they can try.
2. **Show a decision.** For a project, describe the problem, explain one choice and link to the result. Home links to the [publishing steps](../README.md#publish) on GitHub. In the lab, tell visitors what to change and what to watch for.
3. **Give the line room where it helps.** On Home, loop the curve beside the introduction. On inner pages, place a large, slow loop in the upper right background. Fade it toward the text and let titles use the full column. Keep the drawing clear of pointer and keyboard interaction. Pause while hidden and show the finished drawing immediately for reduced motion. Leave Privacy plain. On [booking](booking-design.md), keep a small still in the compact header. Give looping experiments labelled controls and a pause option.
4. **Keep the next choice clear.** Use a single reading column with one h1 and ordered headings. Give the calendar and times extra width side by side, then stack them on phones. Use paper on ink for the current navigation link or selected date. Expose the state with `aria-current` or `aria-pressed` and keep keyboard focus distinct.

## Shared components

Keep the wordmark and navigation in a single compact row at 320 px and above. Allow extra lines for enlarged text. Use [Base](../src/layouts/Base.astro) for local fonts, the DRO home link, navigation, artwork and footer. [Global CSS](../src/styles/global.css) applies the shared tokens to the column, typography and navigation. Reuse [PostList](../src/components/PostList.astro) for dated entries. Prefer native HTML and keep controls scoped to their page until another page needs them.

## Actions and recovery

Write short sentences in sentence case. Label the action (“Send request”), report the outcome (“Request sent”) and explain what happens next (“If I accept, I’ll email you a calendar invite”). Reserve “confirmed” for an agreement.

Cover first use, loading, empty results, errors, offline use and completion. Keep labels visible, announce changes and give a specific recovery action (“Choose another time”). Preserve details through retries for the same meeting. Follow the [booking flow](booking-design.md) when a private link changes or closes.

## Blog comments

When enabled, place [Comments](../src/components/Comments.astro) below the article on published blog posts only. Explain before loading that anyone can read and that replies show the writer’s GitHub username publicly. Load giscus when the reader asks or returns from GitHub sign-in. Return to the same post and thread. If the reader cancels, keep the option to read without signing in.

Announce loading, an empty thread and errors in the reading column. If the embed fails or times out, offer a reload. Keep the GitHub discussion search and Markdown source links outside the embed so both work even without JavaScript.

## Review a screen

Check at 375 and 1280 px, around breakpoints and at 200% zoom. Keep body copy and footer copyright at least 1rem. Check keyboard order, visible focus, screen reader announcements, forced colours and reduced motion. Hide decorative art from assistive technology. Aim for at least 4.5∶1 contrast for ordinary text and 3∶1 for large text, meaningful control boundaries and focus indicators.
