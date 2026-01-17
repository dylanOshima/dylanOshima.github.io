import type { Root } from "mdast";
import type { Literal, Parent } from "mdast";

import Handlebars from "handlebars";
import HtmlWebpackPlugin from "html-webpack-plugin";
import { fromMarkdown } from "mdast-util-from-markdown";
import path from "path";
import FileTree from "../DataStructures/Tree";
import {
  gen_article_list,
  gen_footer,
  gen_header,
  gen_nav,
} from "../handlebar_helpers";

Handlebars.registerHelper("nav", gen_nav);
Handlebars.registerHelper("header", gen_header);
Handlebars.registerHelper("footer", gen_footer);
Handlebars.registerHelper("articles", gen_article_list);

function isParent(node: unknown): node is Parent {
  return (
    typeof node === "object" &&
    node !== null &&
    "children" in node &&
    Array.isArray((node as Parent).children)
  );
}

function isLiteral(node: unknown): node is Literal {
  return (
    typeof node === "object" &&
    node !== null &&
    "value" in node
  );
}

function getArticleMetaInfo(astRoot: Root) {
  const [title, date, body, tags] = astRoot.children
    .slice(0, 5)
    .map(node => {
      // Parse the root node
      let head: unknown = node;
      try {
        while (isParent(head) && head.type !== "text") {
          head = head.children[0];
        }
        if (isLiteral(head) && typeof head.value === "string") {
          return head.value;
        }
        throw new Error(`Unexpected node shape: ${JSON.stringify(head)}`);
      } catch (err) {
        console.error(`Could not parse: ${node}, got: ${err}`);
        throw err;
      }
    })
    .map(value => {
      if (typeof value !== "string") {
        return null;
      }
      // Parse the text to remove the label
      const ind = value.indexOf(":");
      if (ind === -1) {
        return value.trim();
      }
      return value.slice(ind + 1).trim();
    })
    .filter((val): val is string => typeof val === "string" && val.length > 0);
  return { title, date, body, tags };
}

function getArticles(fileTree: FileTree) {
  const mdFiles = fileTree.find(/\.md$/i);
  const mdStrings = mdFiles.map(fileNode => fileNode.resolve());
  const html = mdStrings.map(md => getArticleMetaInfo(fromMarkdown(md)));
  return html;
}

function buildPlugins(startingPath: string) {
  const plugins: HtmlWebpackPlugin[] = [];
  const fileTree = new FileTree(startingPath, 0);
  const hbsFiles = fileTree.find(/\.hbs$/i);
  const articles = getArticles(fileTree);
  hbsFiles.forEach(fileNode => {
    const html = fileNode.resolve();
    const title = fileNode.node.fileName;
    const template = Handlebars.compile(html);
    let templateContent;
    if (title === "blog") {
      templateContent = template({ title, articles });
    } else {
      templateContent = template({ title });
    }
    plugins.push(
      new HtmlWebpackPlugin({
        filename: title + ".html",
        templateContent,
      }),
    );
  });

  return plugins;
}

export default buildPlugins(path.join(__dirname, "../../src/"));
