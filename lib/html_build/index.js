/* eslint-disable @typescript-eslint/no-var-requires */
const FileTree = require("../DataStructures/Tree");
const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const Handlebars = require("handlebars");
const micromark = require('micromark')
const fromMarkdown = require('mdast-util-from-markdown');
const {gen_nav, gen_header, gen_footer, gen_article_list} = require('../handlebar_helpers');

Handlebars.registerHelper('nav', gen_nav);
Handlebars.registerHelper('header', gen_header);
Handlebars.registerHelper('footer', gen_footer);
Handlebars.registerHelper('articles', gen_article_list);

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

function getArticles(fileTree) {
  const mdFiles = fileTree.find(/\.md$/i);
  const mdStrings = mdFiles.map(fileNode => fileNode.resolve());
  const html = mdStrings.map(
    md => getArticleMetaInfo(fromMarkdown(md))
  );
  return html; 
}

function buildPlugins(startingPath) {
  const plugins = [];
  const fileTree = new FileTree(startingPath, 0);
  const hbsFiles = fileTree.find(/\.hbs$/i);
  hbsFiles.forEach((fileNode) => {
    const html = fileNode.resolve();
    const title = fileNode.node.fileName;
    const template = Handlebars.compile(html);
    let templateContent;
    if (title === 'blog') {
      const articles = getArticles(fileTree);
      templateContent = template({ title, articles });
    } else {
      templateContent = template({ title });
    }
    plugins.push(new HtmlWebpackPlugin({
      filename: title + '.html',
      templateContent
    }))
  });

  return plugins
}

module.exports = buildPlugins(path.join(__dirname, '../../src/html/'));