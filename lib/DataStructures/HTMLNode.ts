import * as cheerio from "cheerio";
import path from "path";
import config from "../configs/site.config";
import { getFileName } from "../util/fileAccess";
import { FileTree } from "./Tree";

export interface IHTMLNode extends FileTree {
  getDOM(): cheerio.CheerioAPI;
}

/**
 * Holds special building and rendering for HTML files
 * @extends FileTree
 */
class HTMLNode extends FileTree {
  private dom: cheerio.CheerioAPI | null;

  constructor(path: string, fileName: string, extension: string) {
    super(path, fileName, extension);
    this.dom = null;
    if (config.debug) console.log(`Creating HTMLNode: '${path}'.`);
  }

  public getDOM(): cheerio.CheerioAPI {
    if (!this.dom) {
      this.dom = cheerio.load(this.getFileContents());
    }
    return this.dom;
  }

  fetchChildDependencies(): string[] {
    const $ = this.getDOM();
    const deps: string[] = [];

    // Look for CSS deps
    const cssDeps = $('link[rel="stylesheet"]').attr("href");
    if (cssDeps != null) deps.push(cssDeps);

    // Look for JS deps
    const jsDeps = $('script[type="text/javascript"]').attr("src");
    if (jsDeps != null) deps.push(jsDeps);

    // Look for HTML deps
    const htmlDeps = $("a")
      .filter((_, el) => el.attribs["external"] == null)
      .map((_, el) => el.attribs["href"])
      .get();

    if (htmlDeps != null) deps.push(...htmlDeps);

    return deps;
  }

  /**
   * @param {string} outputPath the location of the outputted file
   */
  build(_outputPath: string): void {
    // Change relative imports
    const $ = this.getDOM();

    // Update CSS deps
    const cssDeps = $('link[rel="stylesheet"]');
    if (cssDeps.length) {
      const fileName = path.basename(cssDeps.attr("href") || "");
      cssDeps.attr("href", fileName);
    }

    // Update JS deps
    const jsDeps = $('script[type="text/javascript"]');
    if (jsDeps.length) {
      const fileName = getFileName(jsDeps.attr("src") || "") + ".js";
      jsDeps.attr("src", fileName);
    }

    // Update HTML deps
    const htmlDeps = $("a").filter(
      (_, el) => el.attribs["external"] == null,
    );
    if (htmlDeps.length) {
      htmlDeps.each((_, el) => {
        const fileName =
          getFileName(el.attribs["href"] || "") + ".html";
        el.attribs["href"] = fileName;
      });
    }

    // Update
    this.fileContents = $.root().html() || "";
  }
}

export default HTMLNode;
