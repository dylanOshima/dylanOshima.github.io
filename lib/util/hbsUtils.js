const Handlebars = require("handlebars");
const {gen_nav, gen_header, gen_footer, gen_article_list} = require('../handlebar_helpers');

Handlebars.registerHelper('nav', gen_nav);
Handlebars.registerHelper('header', gen_header);
Handlebars.registerHelper('footer', gen_footer);
Handlebars.registerHelper('articles', gen_article_list);

module.exports = Handlebars;