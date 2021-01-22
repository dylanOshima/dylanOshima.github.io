/* eslint-disable @typescript-eslint/no-var-requires */
const FileTree = require("../DataStructures/Tree");
const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const Handlebars = require("handlebars");
const {gen_nav, gen_header, gen_footer} = require('../handlebar_helpers');

Handlebars.registerHelper('nav', gen_nav);
Handlebars.registerHelper('header', gen_header);
Handlebars.registerHelper('footer', gen_footer);

function buildPlugins(startingPath) {
  const plugins = [];
  const fileTree = new FileTree(startingPath, 0);
  const hbsFiles = fileTree.find(/\.hbs$/i);
  console.log(fileTree.find(/\.md$/i));
  hbsFiles.forEach((fileNode) => {
    const html = fileNode.resolve();
    const title = fileNode.node.fileName;
    const template = Handlebars.compile(html);
    const templateContent = template({ title });
    plugins.push(new HtmlWebpackPlugin({
      filename: title + '.html',
      templateContent
    }))
  });

  return plugins
}

module.exports = buildPlugins(path.join(__dirname, '../../src/html/'));