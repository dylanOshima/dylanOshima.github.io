import type { Root } from "mdast";
import fromMarkdown from "mdast-util-from-markdown";
import parseComment from "./astUtils/CommentNodeParsing";
import { fileResolver, getPaths } from "./fileAccess";

interface ArticleMetaInfo {
  title: string;
  date: string;
  description: string;
  tags: string;
}

interface Article extends ArticleMetaInfo {
  path: string;
}

/**
 * Fetches the meta information in a markdown file.
 * ASSUMES: that meta information is stored in an HTML comment in the root level of the markdown.
 * @param astRoot - the root node of the markdown AST
 */
function getArticleMetaInfo(astRoot: Root): ArticleMetaInfo | null {
  for (const childNode of astRoot.children) {
    const commentNode = parseComment(childNode);
    if (commentNode == null) {
      continue;
    }
    const params = commentNode.parameters;
    // Validate that all required fields are present
    if (params == null) {
      return null;
    }
    if (
      typeof params.title !== "string" ||
      typeof params.date !== "string" ||
      typeof params.description !== "string" ||
      typeof params.tags !== "string"
    ) {
      return null;
    }
    return {
      title: params.title,
      date: params.date,
      description: params.description,
      tags: params.tags,
    };
  }
  return null;
}

export function getArticles(mdDir: string): Article[] {
  if (mdDir == null || mdDir.length === 0) {
    console.warn("No markdown directory specified in site config.");
    return [];
  }
  const mdFilePaths = getPaths(mdDir);
  const mdStrings = mdFilePaths.map(path => fileResolver(path));
  const articles = mdFilePaths.map((path, i) => {
    const md = mdStrings[i];
    if (!md) {
      throw new Error(`Failed to read markdown file: ${path}`);
    }
    const metaInfo = getArticleMetaInfo(fromMarkdown(md));
    if (!metaInfo) {
      throw new Error(
        `Missing or invalid meta information in markdown file: ${path}`,
      );
    }
    const article: Article = {
      ...metaInfo,
      path,
    };
    return article;
  });
  return articles;
}
