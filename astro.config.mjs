// @ts-check
import { defineConfig } from 'astro/config';
import { bookingOpen } from './src/lib/booking/open.ts';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import { fileURLToPath } from 'node:url';
import { remarkWikilinks } from './src/lib/markdown/wikilinks.ts';
import { remarkEmbeds } from './src/lib/markdown/embeds.ts';
import { remarkCallouts } from './src/lib/markdown/callouts.ts';
import { remarkObsidianComments } from './src/lib/markdown/comments.ts';
import remarkWidgets from './src/lib/markdown/remark-widgets.ts';
import { buildLinkIndex } from './src/lib/markdown/link-index.ts';

// Production builds are strict: broken [[links]], missing ![[embeds]] and bad
// widgets fail the build. In dev they render as warnings / inline errors.
const isDev = process.argv.includes('dev');
const isProd = process.argv.includes('build') || process.env.NODE_ENV === 'production';

const contentDir = fileURLToPath(new URL('./content', import.meta.url));
const index = buildLinkIndex({
  contentDir,
  labDir: fileURLToPath(new URL('./src/pages/lab', import.meta.url)),
  includeDrafts: !isProd,
});

export default defineConfig({
  site: 'https://www.dro.place',
  vite: isDev ? {
    server: { proxy: { '/api/booking': 'http://127.0.0.1:8787', '/api/views': 'http://127.0.0.1:8788' } },
  } : {},
  trailingSlash: isDev ? 'ignore' : 'always',
  integrations: [sitemap({
    filter(url) {
      const { pathname } = new URL(url);
      return pathname !== '/lab/reverse-turing-test/' && (bookingOpen || pathname !== '/book/');
    },
  })],
  markdown: {
    processor: unified({
      remarkPlugins: [
        remarkObsidianComments,
        [remarkWikilinks, { index, strict: isProd }],
        [remarkEmbeds, { strict: isProd, attachmentsDir: `${contentDir}/attachments` }],
        remarkCallouts,
        [remarkWidgets, { strict: isProd }],
      ],
    }),
  },
});
