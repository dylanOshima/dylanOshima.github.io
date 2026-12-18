import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { byDateDesc, published } from '../lib/content';

export async function GET(context: APIContext) {
  const posts = (await published('posts')).filter((p) => !p.data.draft).sort(byDateDesc);
  return rss({
    title: 'DRO',
    description: 'DRO: software engineer, tinkerer, harmonograph enthusiast.',
    site: context.site!,
    trailingSlash: true,
    items: posts.map((p) => ({
      title: p.data.title,
      pubDate: p.data.date,
      description: p.data.description,
      link: `/blog/${p.id}/`,
    })),
  });
}
