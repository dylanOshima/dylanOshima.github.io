module.exports = (() => {
  const isDevMode = process.env.NODE_ENV !== 'production';
  return {
    "entryPoint": "./src/index.html",
    "outputDir": isDevMode ? "./public-test/" : "./public-gen/",
    "debug": isDevMode,
    "blogPostDir": './src/posts/',
  }
})();