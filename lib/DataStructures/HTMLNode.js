const { Parser } = require("htmlparser2");
const cheerio = require('cheerio');
const FileTree = require('./Tree');

/**
 * Holds special building and rendering for HTML files
 * @extends FileTree
 */
class HTMLNode extends FileTree {
  constructor(path, depth = 0, debug = false) {
    super(path, depth, debug);

    /**
     * dom holds a cheerio instance for querying
     * @type {CheerioAPI}
     * @public
     */
    this.dom = null;

    if(debug) console.log(`Creating HTMLNode: '${path}'.`);
  }
  
  getDOM() {
    if(this.dom == null)
      this.dom = cheerio.load(this.getFileContents(), null, true);
    return this.dom;
  }

  fetchChildDependencies() {
    // 1. Parse to retrieve dependencies files
    const $ = this.getDOM();
    
    // Parsing
    const deps = [];
    // Look for CSS deps
    const cssDeps = $('link[rel="stylesheet"]').attr('href');
    if(cssDeps != null) deps.push(cssDeps);
    // Look for JS deps
    const jsDeps = $('script[type="text/javascript"]').attr('src');
    if(jsDeps != null) deps.push(jsDeps);
    // Look for HTML deps
    const htmlDeps = $('a').map((_, el) => el.attribs['href']);
    if(htmlDeps != null) deps.push(...htmlDeps);
    
    if(this.debug) console.log(`deps of '${this.fileName}': `, deps);
    return deps;
  }

  /**
   * 
   */
  build() {

  }

  /**
   * 
   */
  render() {

  }
}

module.exports = HTMLNode;