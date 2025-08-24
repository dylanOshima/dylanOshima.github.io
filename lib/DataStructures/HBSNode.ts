import config from "../configs/site.config";
import Handlebars from "../util/hbsUtils";
import HTMLNode from "./HTMLNode";

export interface IHBSNode extends HTMLNode {
  convertToHTML(): void;
}

/**
 * Holds special building and rendering for HandleBar Script files
 * @extends HTMLNode
 */
class HBSNode extends HTMLNode {
  constructor(path: string, fileName: string, extension: string) {
    super(path, fileName, extension);
    if (config.debug) console.log(`Creating HBSNode: '${path}'.`);
  }

  public convertToHTML(): void {
    if (this.fileExtension === ".hbs") {
      const hbsString = this.getFileContents();
      const title = this.fileName;
      const template = Handlebars.compile(hbsString);
      this.fileContents = template({ title });
      this.fileExtension = ".html";
    }
  }

  fetchChildDependencies(): string[] {
    this.convertToHTML();
    return super.fetchChildDependencies();
  }

  /**
   * @param {string} outputPath the location of the outputted file
   */
  build(outputPath: string): void {
    this.convertToHTML();
    super.build(outputPath);
  }
}

export default HBSNode;
