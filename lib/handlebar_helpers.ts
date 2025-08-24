import config from "./configs/site.config";
import { getArticles } from "./util/mdUtils";

/**
 * Navigation items for the site
 */
const NAV_ITEMS = [
  // 'art',
  "bio",
  "blog",
  // 'chat',
  "work",
] as const;

interface Article {
  title: string;
  date: string;
  description: string;
  tags: string;
  path: string;
}

export const gen_nav = (el: string): string => {
  const currentItem = el.toLowerCase();
  let output = '<ul id="nav">\n';
  NAV_ITEMS.forEach(nav_item => {
    let classes = "nav-item";
    if (nav_item === currentItem) classes += " current-nav-item";
    output += `<li class="${classes}"><a class="plain-link" href="./src/pages/${nav_item}.hbs">${
      nav_item.charAt(0).toUpperCase() + nav_item.slice(1)
    }</a></li>\n`;
  });
  output += "</ul>";
  return output;
};

export const gen_header = (page_title: string): string => {
  return `<!DOCTYPE html>
    <html lang="en">
    <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>DRO | ${page_title}</title>
    <link type="text/css" href="./src/styles.css" rel="stylesheet">
    </head>
    <body>
    <canvas width="100vw" height="100vh" id="background">Uh oh, there's supposed to be a beautiful harmonograph here. Can you find it?</canvas>
    <div class="wrapper">
    <h1 id="title"><a class="plain-link" href="./src/index.html">DRO</a></h1>`;
};

export const gen_footer = (): string => {
  return "</div>\n</body>\n</html>\n";
};

export const gen_article_list = (): string => {
  const articles = getArticles(config.blogPostDir) as Article[];
  return articles
    .map(article => {
      const { title, date, description, tags, path } = article;
      return (
        `<a class="plain-link" href="${path}">` +
        '\t<div class="article">' +
        `\n\t\t<div class="article-title"><h3>${title}</h3><span class="article-date">${date}</span></div>` +
        `\n\t\t<div class="article-body">${description}</div>` +
        `\n\t\t<div class="article-tags">${tags}</div>` +
        "\n\t</div>" +
        "\n</a>"
      );
    })
    .join("\n");
};
