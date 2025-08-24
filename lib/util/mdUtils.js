const fromMarkdown = require("mdast-util-from-markdown");
const parseComment = require("./astUtils/CommentNodeParsing");
const { getPaths, fileResolver } = require("./fileAccess");

/**
 * Fetches the meta information in a markdown file.
 * ASSUMES: that meta information is stored in an HTML comment in the root level of the markdown.
 * @param {Root} article - the root node of the markdown AST
 */
function getArticleMetaInfo(astRoot) {
  for (const childNode of astRoot.children) {
    const commentNode = parseComment(childNode);
    if (commentNode != null) return commentNode.parameters;
  }
  return null;
}

function getArticles(mdDir) {
  if (mdDir == null || mdDir.length === 0) {
    console.warn("No markdown directory specified in site config.");
    return [];
  }
  const mdFilePaths = getPaths(mdDir);
  const mdStrings = mdFilePaths.map(path => fileResolver(path));
  const html = mdStrings.map((md, i) => {
    const metaInfo = getArticleMetaInfo(fromMarkdown(md));
    return {
      ...metaInfo,
      path: mdFilePaths[i],
    };
  });
  return html;
}

module.exports = {
  getArticles,
};
