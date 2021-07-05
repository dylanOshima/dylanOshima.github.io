const config = require('../configs/site.config');
const webpack = require('webpack');
const FileTree = require('./Tree');
const webpackConfigFactory = require('../configs/js.config');

/**
 * Holds special building and rendering for HTML files
 * @extends FileTree
 */
class JSNode extends FileTree {
  constructor(path, fileName, fileExtension) {
    super(path, fileName, fileExtension);

    if(config.debug) console.log(`Creating JSNode: '${path}'.`);
  }

  build() {
    this.fileExtension = '.js';
  }

  render(outputPath) {
    const entrypoint = {
      [this.fileName]: [this.srcPath]
    };
    const config = webpackConfigFactory(outputPath, entrypoint, true);
    const webpackCompiler = webpack(config);
    webpackCompiler.run((err, res) => {
      const fullFileName = this.fileName + this.fileExtension;
      if(err) console.error(`Webpack error occured when building ${fullFileName}`);
      if(config.debug) {
        console.log(`${fullFileName} has been written to '${outputPath}'...`);
        console.log(res);
      }
    })
  }
}

module.exports = JSNode;