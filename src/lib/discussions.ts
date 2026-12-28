import { postPath, type PostFrontmatter } from './schema';

type Post = {
  id: string;
  filePath?: string;
  data: Pick<PostFrontmatter, 'draft' | 'discussionPath'>;
};

export type Discussion = { term: string; sourceUrl: string };

const sourceRoot = 'https://github.com/dylanOshima/dylanOshima.github.io/blob/main/';

/** Call once with all posts in getStaticPaths. Draft previews have no discussion. */
export function discussionsById(posts: readonly Post[]): Map<string, Discussion> {
  const discussions = new Map<string, Discussion>();
  const owners = new Map<string, string>();
  for (const { id, filePath, data } of posts) {
    if (data.draft) continue;
    const current = postPath.safeParse(filePath);
    if (!current.success) throw new Error(`Missing or invalid filePath for published post "${id}"`);
    const term = data.discussionPath === undefined ? current.data : postPath.parse(data.discussionPath);
    const owner = owners.get(term);
    if (owner !== undefined) {
      throw new Error(`Duplicate discussion term "${term}" for posts "${owner}" and "${id}"`);
    }
    owners.set(term, id);
    const sourceUrl = sourceRoot + current.data.split('/').map(encodeURIComponent).join('/');
    discussions.set(id, { term, sourceUrl });
  }
  return discussions;
}
