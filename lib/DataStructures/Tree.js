const { Parser } = require("htmlparser2");
const cheerio = require('cheerio');
const {
  getFileExtension,
  getFileName,
  getPaths,
  isDirectory,
  fileResolver
} = require('../util/fileAccess');

class FileTree {

  /**
   * 
   * @param {string} path the root to start building from.
   * @param {number} depth 
   * @param {boolean} debug 
   */
  constructor(path, depth = 0, debug = false) {
    this.debug = debug;
    this.depth = depth;
    this.path = path;
    // Default values
    this.fileContents = null;
    this.children = [];
    if (debug) console.log(`Building '${path}'...`);
    // File meta info
    const fileName  = getFileName(path);
    this.extension = getFileExtension(fileName);
    const extIndex  = fileName.indexOf(this.extension);
    this.fileName = fileName.slice(0, extIndex);
  }

  fetchChildDependencies() {
    // 1. Fetch the HTML
    const rawHTML = this.resolve();
    this.fileContents = rawHTML;
    // 2. Parse to retrieve dependencies files
    //***** USING `cheerio`
    const $ = cheerio.load(rawHTML, null, true);
    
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

  printPath() {
    console.log(`${this.depth}: ${this.path}`);
    this.children.forEach(child => child.printPath());
  }

  find(filter) {
    if (filter.test(this.fileName)) return [this];
    if (!this.node.isDirectory) return filter.test(this.node.extension) ? [this] : [];

    const files = this.node.children.map(child => child.find(filter));
    return files.reduce((prev, curr) => [...prev, ...curr]);
  }

  resolve() {
    return fileResolver(this.path);
  }
}

module.exports = FileTree;