const NAV_ITEMS = [
  // "art",
  "bio",
  "blog",
  // "chat",
  "work",
];

export function gen_nav(el: string) {
  const currentItem = el.toLowerCase();
  let output = '<ul id="nav">\n';
  NAV_ITEMS.forEach(nav_item => {
    let classes = "nav-item";
    if (nav_item === currentItem) classes += " current-nav-item";
    const label = nav_item[0]
      ? nav_item[0].toUpperCase() + nav_item.slice(1)
      : nav_item;
    output += `<li class="${classes}"><a href="./${nav_item}.html">${label}</a></li>\n`;
  });
  output += "</ul>";
  return output;
}

export function gen_header(page_title: string) {
  return `<!DOCTYPE html>
    <html lang="en">
    <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>DRO | ${page_title}</title>
    </head>
    <body>
    <canvas width="100vw" height="100vh" id="background">Uh oh, there's supposed to be a beautiful harmonograph here. Can you find it?</canvas>
    <div class="wrapper">
    <h1 id="title">DRO</h1>`;
}

export function gen_footer() {
  return "</div>\n</body>\n</html>\n";
}

export function gen_article_list(data: { data: { root: { articles: Array<Record<string, string>> } } }) {
  const articles = data.data.root.articles;
  return articles
    .map(article => {
      const { title, date, body, tags } = article;
      return (
        '\t<div class="article">' +
        `\n\t\t<div class="article-title"><h2>${title}</h2><span class="article-date">${date}</span></div>` +
        `\n\t\t<div class="article-body">${body}</div>` +
        `\n\t\t<div class="article-tags">${tags}</div>` +
        "\n\t</div>"
      );
    })
    .join("\n");
}
