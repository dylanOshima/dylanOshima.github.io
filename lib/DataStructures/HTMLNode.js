const config = require('../configs/site.config');
const { Parser } = require("htmlparser2");
const cheerio = require('cheerio');
const path = require('path');
const FileTree = require('./Tree');
const { getFileName } = require('../util/fileAccess');
/**
 * Holds special building and rendering for HTML files
 * @extends FileTree
 */
class HTMLNode extends FileTree {
  constructor(path, fileName, extension) {
    super(path, fileName, extension);

    /**
     * dom holds a cheerio instance for querying
     * @type {CheerioAPI}
     * @public
     */
    this.dom = null;

    if(config.debug) console.log(`Creating HTMLNode: '${path}'.`);
  }
  
  getDOM() {
    this.dom = cheerio.load(this.getFileContents(), null, true);
    return this.dom;
  }

  fetchChildDependencies() {
    const $ = this.getDOM();
    const deps = [];
    // Look for CSS deps
    const cssDeps = $('link[rel="stylesheet"]').attr('href');
    if(cssDeps != null) deps.push(cssDeps);
    // Look for JS deps
    const jsDeps = $('script[type="text/javascript"]').attr('src');
    if(jsDeps != null) deps.push(jsDeps);
    // Look for HTML deps
    const htmlDeps = $('a')
      .filter((_, el) => el.attribs['external'] == null)
      .map((_, el) => el.attribs['href']);
    if(htmlDeps != null) deps.push(...htmlDeps);

    return deps;
  }

  /**
   * 
   * @param {string} outputPath the location of the outputted file
   */
  build(outputPath) {
    // Change relative imports
    const $ = this.getDOM();
    // Update CSS deps
    const cssDeps = $('link[rel="stylesheet"]');
    if(cssDeps != null && cssDeps.length) {
      const fileName = path.basename(cssDeps.attr('href'));
      cssDeps.attr('href', fileName);
    }
    // Update JS deps
    const jsDeps = $('script[type="text/javascript"]');
    if(jsDeps != null && jsDeps.length) {
      const fileName = getFileName(jsDeps.attr('src')) + '.js';
      jsDeps.attr('src', fileName); 
    }
    // Update HTML deps
    const htmlDeps = $('a')
    if(htmlDeps != null) {
      htmlDeps.filter((_, el) => el.attribs['external'] == null)
        .map((_, el) => {
          const fileName = getFileName(el.attribs['href']) + '.html';
          el.attribs['href'] = fileName; 
        });
    }
    // Update
    this.fileContents = $.root().html();
  }
}

module.exports = HTMLNode;