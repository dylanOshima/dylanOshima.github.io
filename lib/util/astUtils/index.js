const parseComment = require('./CommentNodeParsing');
const micromark = require('micromark');

function mdToHTML(title, blogContent) {
  return micromark(blogContent);
}

module.exports = {
  parseComment,
  mdToHTML,
}