---
title: Work
date: 2026-12-18
description: Projects, open source and engineering experience.
nav: 3
---

## Publishing from Obsidian

I wanted to publish this site without leaving Obsidian, so I built a plugin. I can check the notes I’ve changed and send them to GitHub Pages from the same editor I use to write them.

One question came up along the way. What happens when a post links to a draft?

Say I type `[[harmonographs]]`. I can follow that link in my notebook the moment I create the note. Until I publish it, the same link on this page would take you nowhere.

The site builds a list of pages when it starts. While I’m writing, the list includes drafts. When I publish, it leaves them out. If a link points to a missing page, the build stops and tells me which note to fix.

[See how the link index works](https://github.com/dylanOshima/dylanOshima.github.io/blob/main/src/lib/markdown/link-index.ts)

## Harmonograph

I use the same pendulum model to draw the still figures on this site and the moving curves in the [Lab](/lab/). On a reading page, I pick one moment and save the curve as an SVG. In the [playground](/lab/harmonograph-playground/), you can pause the drawing at a different moment and save your own image.

## Earlier experience

- **2020** · Frontend engineering intern at Facebook
- **2019** · Freelance full-stack engineer at Tomorrow Explored
- **2018** · Metis PoS
- **2017** · Freelance full-stack engineer at Consensys

My other projects include LogY, Disaster Help Bot and Geohappiness. I’ve also contributed to [eslint-plugin-react](https://github.com/jsx-eslint/eslint-plugin-react) and served as president of ProgSoc.
