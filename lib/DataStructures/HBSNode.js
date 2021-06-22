const config = require('../configs/site.config');
const { Parser } = require("htmlparser2");
const cheerio = require('cheerio');
const path = require('path');
const HTMLNode = require('./HTMLNode');
const Handlebars = require('../util/hbsUtils');
/**
 * Holds special building and rendering for HandleBar Script files
 * @extends HTMLNode
 */
class HBSNode extends HTMLNode {
  constructor(path, fileName, extension) {
    super(path, fileName, extension);
    if(config.debug) console.log(`Creating HBSNode: '${path}'.`);
  }

  convertToHTML() {
    if(this.fileExtension === '.hbs') {
      const hbsString = this.getFileContents();
      const title = this.fileName;
      const template = Handlebars.compile(hbsString);
      this.fileContents = template({ title });
      this.fileExtension = '.html';
    }
  }

  fetchChildDependencies() {
    this.convertToHTML();
    return super.fetchChildDependencies();
  }

  /**
   * 
   * @param {string} outputPath the location of the outputted file
   */
  build(outputPath) {
    this.convertToHTML();
    super.build(outputPath);
  }
}

module.exports = HBSNode;