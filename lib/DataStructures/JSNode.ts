import webpack from "webpack";
import webpackConfigFactory from "../configs/js.config";
import config from "../configs/site.config";
import { FileTree } from "./Tree";

/**
 * Holds special building and rendering for JS/TS files
 * @extends FileTree
 */
class JSNode extends FileTree {
  constructor(path: string, fileName: string, fileExtension: string) {
    super(path, fileName, fileExtension);
    if (config.debug) console.log(`Creating JSNode: '${path}'.`);
  }

  build(): void {
    this.fileExtension = ".js";
  }

  render(outputPath: string): void {
    const entrypoint = {
      [this.fileName]: [this.srcPath],
    };
    const webpackConfig = webpackConfigFactory(
      outputPath,
      entrypoint,
      true,
    );
    const webpackCompiler = webpack(webpackConfig);
    if (!webpackCompiler) {
      throw new Error("Failed to create webpack compiler");
    }
    webpackCompiler.run((err, stats) => {
      const fullFileName = this.fileName + this.fileExtension;

      // Check for errors, including compilation errors
      const statsString = stats?.toString({
        colors: true,
        errors: true,
        errorDetails: true,
      });

      if (err || (stats && stats.hasErrors())) {
        console.error(
          `Webpack error occurred when building ${fullFileName}:`,
          err || statsString,
        );
        return;
      }

      if (config.debug && stats) {
        console.log(
          `${fullFileName} has been written to '${outputPath}'...`,
        );
        console.log(statsString);
      }
    });
  }
}

export default JSNode;
