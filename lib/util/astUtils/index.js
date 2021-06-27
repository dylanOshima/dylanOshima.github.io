const parseComment = require('./CommentNodeParsing');
const HBSHelpers = require('../../handlebar_helpers');
const micromark = require('micromark');
// micromark extensions
const {
  HelperFunctions,
  HelperFunctionsHTML
} = require('./HBSHelperExt');
const IgnoreComments = require('./IgnoreCommentsExt');

function mdToHTML(title, blogContent) {
  return micromark(blogContent, {
    extensions: [
      // IgnoreComments,
      HelperFunctions,
    ],
    htmlExtensions: [
      HelperFunctionsHTML(HBSHelpers),
    ]
  });
}

module.exports = {
  parseComment,
  mdToHTML,
}