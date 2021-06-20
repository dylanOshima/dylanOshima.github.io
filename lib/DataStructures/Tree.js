const { Parser } = require("htmlparser2");
const cheerio = require('cheerio');
const { fileResolver } = require('../util/fileAccess');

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
    /**
     * fileContents holds the file contents as a string.
     * @type {string}
     * @public
     */
    this.fileContents = null;
    this.children = [];
    if (debug) console.log(`Creating FileTreeNode: '${path}'.`);
  }

  getFileContents() {
    if(this.fileContents == null)
      this.fileContents = this.resolve();
    return this.fileContents;
  }

  printPath() {
    console.log(`${this.depth}: ${this.path}`);
    this.children.forEach(child => child.printPath());
  }

  // find(filter) {
  //   if (filter.test(this.fileName)) return [this];
  //   if (!this.node.isDirectory) return filter.test(this.node.extension) ? [this] : [];

  //   const files = this.node.children.map(child => child.find(filter));
  //   return files.reduce((prev, curr) => [...prev, ...curr]);
  // }

  resolve() {
    return fileResolver(this.path);
  }

}

module.exports = FileTree;