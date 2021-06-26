const parseComment = require('./CommentNodeParsing');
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
      // HelperFunctions,
    ]
  });
}

module.exports = {
  parseComment,
  mdToHTML,
}