const config = require('../configs/site.config');
const { Parser } = require("htmlparser2");
const cheerio = require('cheerio');
const { 
  fileResolver,
  writeFile,
} = require('../util/fileAccess');

class FileTree {
  /**
   * 
   * @param {string} path the root to start building from.
   */
  constructor(srcPath, fileName, fileExtension) {
    this.srcPath = srcPath;
    this.fileName = fileName;
    this.fileExtension = fileExtension;
    /**
     * fileContents holds the file contents as a string.
     * @type {string}
     * @public
     */
    this.fileContents = null;
    this.children = [];
    if (config.debug) console.log(`Creating FileTreeNode: '${srcPath}'.`);
  }

  getFileContents() {
    if(this.fileContents == null)
      this.fileContents = this.resolve();
    return this.fileContents;
  }

  printPath(depth = 0) {
    console.log(`${depth}: ${this.srcPath}`);
    this.children.forEach(child => child.printPath(depth+1));
  }

  // find(filter) {
  //   if (filter.test(this.fileName)) return [this];
  //   if (!this.node.isDirectory) return filter.test(this.node.extension) ? [this] : [];

  //   const files = this.node.children.map(child => child.find(filter));
  //   return files.reduce((prev, curr) => [...prev, ...curr]);
  // }

  resolve() {
    try {
      return fileResolver(this.srcPath);
    } catch(err) {
      console.warn(`File ${this.srcPath} cannot be resolved. Check source files.
      \n${err}.\n\n`);
      return 'FILE NOT FOUND.';
    }
  }

  fetchChildDependencies() {
    return [];
  }

  build() {console.log(`build() method not initialized for file '${this.fileName+this.fileExtension}'...`)}

  render(outputPath) {
    const outputFile = outputPath + this.fileName + this.fileExtension;
    const cb = !config.debug ? null : () => {
      console.log(`${this.fileName} has been written to '${outputFile}'...`);
    };
    writeFile(outputFile, this.getFileContents(), cb);
  }

}

module.exports = FileTree;