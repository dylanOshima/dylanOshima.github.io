const HBSHelpers = require('../../handlebar_helpers');
const micromark = require('micromark');
// micromark extensions
const {
  HelperFunctions,
  HelperFunctionsHTML
} = require('./HBSHelperExt');
const IgnoreComments = require('./IgnoreCommentsExt');

function mdToHTML(content) {
  console.log('HBSHelpers: ', HBSHelpers);
  return micromark(content, {
    extensions: [
      IgnoreComments,
      HelperFunctions,
    ],
    htmlExtensions: [
      HelperFunctionsHTML(HBSHelpers),
    ],
  });
}

module.exports = {
  mdToHTML,
}