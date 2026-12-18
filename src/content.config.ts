import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { experimentSchema, pageSchema, postSchema } from './lib/schema';

// Loader's default id is the slugified file path; a frontmatter `slug`
// overrides it. For folder entries (foo/index.md) we use the folder name.
const loader = (base: string) =>
  glob({
    pattern: '**/[^_]*.{md,mdx}',
    base,
    generateId: ({ entry, data }) => {
      if (typeof data.slug === 'string' && data.slug) return data.slug;
      const noExt = entry.replace(/\.(md|mdx)$/, '');
      return noExt.replace(/\/index$/, '');
    },
  });

export const collections = {
  posts: defineCollection({ loader: loader('./content/posts'), schema: postSchema }),
  experiments: defineCollection({ loader: loader('./content/experiments'), schema: experimentSchema }),
  pages: defineCollection({ loader: loader('./content/pages'), schema: pageSchema }),
};
