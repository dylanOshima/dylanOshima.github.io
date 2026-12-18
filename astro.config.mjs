// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://www.dro.place',
  trailingSlash: 'always',
  integrations: [sitemap()],
});
