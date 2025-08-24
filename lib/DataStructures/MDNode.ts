import config from "../configs/site.config";
import { mdToHTML } from "../util/astUtils";
import HTMLNode from "./HTMLNode";

export interface IMDNode extends HTMLNode {
  convertToHTML(): void;
}

/**
 * Holds special building and rendering for MarkDown files
 * @extends HTMLNode
 */
class MDNode extends HTMLNode {
  constructor(path: string, fileName: string, extension: string) {
    super(path, fileName, extension);
    if (config.debug) console.log(`Creating MDNode: '${path}'.`);
  }

  public convertToHTML(): void {
    if (this.fileExtension === ".md") {
      this.fileContents = mdToHTML(this.getFileContents());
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

export default MDNode;
