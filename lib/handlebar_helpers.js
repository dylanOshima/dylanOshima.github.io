const { getArticles } = require('./util/mdUtils');
const config = require('./configs/site.config');
/**
 * Generates a nav
 */
const NAV_ITEMS = [
  // 'art',
  'bio',
  'blog',
  // 'chat',
  'work'
]

module.exports = {
  gen_nav: function(el) {
    const currentItem = el.toLowerCase();
    let output = '<ul id="nav">\n';
    NAV_ITEMS.forEach(nav_item => {
      let classes = 'nav-item';
      if (nav_item === currentItem) classes += ' current-nav-item';
      output += `<li class="${classes}"><a class="plain-link" href="./src/pages/${nav_item}.hbs">${nav_item[0].toUpperCase() + nav_item.slice(1)}</a></li>\n`
    })
    output += '</ul>'
    return output
  },
  gen_header: function(page_title) {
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
    <h1 id="title"><a class="plain-link" href="./src/index.html">DRO</a></h1>`
  },
  gen_footer: function() {
    return '</div>\n</body>\n</html>\n'
  },
  gen_article_list: function() {
    const articles = getArticles(config.blogPostDir);
    return articles.map(article => {
      const {title, date, description, tags, path} = article;
      return `<a class="plain-link" href="${path}">` +
            '\t<div class="article">' +
            `\n\t\t<div class="article-title"><h3>${title}</h3><span class="article-date">${date}</span></div>` +
            `\n\t\t<div class="article-body">${description}</div>` + 
            `\n\t\t<div class="article-tags">${tags}</div>` +
            '\n\t</div>';
            '\n</a>';
    }).join('\n');
  }
}