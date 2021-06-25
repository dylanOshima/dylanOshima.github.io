const config = require('../configs/site.config');
const path = require('path');
const HTMLNode = require('./HTMLNode');
const { mdToHTML } = require('../util/astUtils');

/**
 * Holds special building and rendering for MarkDown files
 * @extends HTMLNode
 */
class MDNode extends HTMLNode {
  constructor(path, fileName, extension) {
    super(path, fileName, extension);
    if(config.debug) console.log(`Creating MDNode: '${path}'.`);
  }

  convertToHTML() {
    if(this.fileExtension === '.md') {
      this.fileContents = mdToHTML(`DRO | ${this.fileName}`, this.getFileContents());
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

module.exports = MDNode;