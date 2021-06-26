const construct = {
  name: 'IgnoreComments',
  tokenize: tokenize
}

function tokenize(effects, ok, nok) {
  return start

  function start(code) {
    console.log('***** IgnoreCommentsExt > start:', effects);
    return nok(code)
  }
}

module.exports = {
  text: {
    123: construct,
  }
};