// Framework-free frontmatter schema. Shared by Astro content collections and
// the Obsidian plugin, so it must only depend on zod.
import { z } from 'zod';

export const baseSchema = z.object({
  title: z.string().min(1),
  date: z.coerce.date(),
  description: z.string().optional(),
  tags: z.array(z.string()).default([]),
  draft: z.boolean().default(false),
  updated: z.coerce.date().optional(),
  /** Defaults to the file/folder name when omitted. */
  slug: z.string().optional(),
  layout: z.string().optional(),
});

export const postPath = z.string().refine((path) =>
  path.startsWith('content/posts/') &&
  /[^/]\.mdx?$/.test(path) &&
  !/[\\\x00-\x1f\x7f]/.test(path) &&
  path.split('/').every((part) => part && part !== '.' && part !== '..'),
  'Expected a repository-relative Markdown path under content/posts/',
);

/** `nav` is only meaningful on pages; reject it elsewhere. */
export const postSchema = baseSchema.extend({
  nav: z.never().optional(),
  /** When moving a post, retain its original repository path for giscus. */
  discussionPath: postPath.optional(),
});
export const experimentSchema = baseSchema.extend({ nav: z.never().optional() });
export const pageSchema = baseSchema.extend({ nav: z.number().optional() });

export type PostFrontmatter = z.infer<typeof postSchema>;
export type ExperimentFrontmatter = z.infer<typeof experimentSchema>;
export type PageFrontmatter = z.infer<typeof pageSchema>;
