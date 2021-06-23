const { getPaths, fileResolver } = require('./fileAccess');
const fromMarkdown = require('mdast-util-from-markdown');

/**
 * 
 * @param {Root} article - the root node of the markdown AST
 */
function getArticleMetaInfo(astRoot) {

  const [title, date, body, tags] = astRoot.children.slice(0,5).map((node) => {
    // Parse the root node
    let head = node;
    try {
      while(head.type !== 'text') {
        head = head.children[0];
      }
      return head.value;
    } catch(err) {
      console.error(`Could not parse: ${node}, got: ${err}`);
    }
  }).map(value => {
    // Parse the text to remove the label
    let ind = value.indexOf(':');
    return value.slice(ind + 1).trim();
  });
  return {title, date, body, tags}
}

function getArticles(mdDir) {
  const mdFilePaths = getPaths(mdDir);
  const mdStrings = mdFilePaths.map(path => fileResolver(path));
  const html = mdStrings.map(
    (md, i) => {
      return {
        ...getArticleMetaInfo(fromMarkdown(md)),
        path: mdFilePaths[i],
      };
    }
  );
  return html; 
}

module.exports = {
  getArticles,
}