const {
  tokenizeLineEnding,
  markdownLineEnding,
  factorySpace,
} = require('./micromarkUtils');
const assert = require('assert');

/**
 * Parses an HTML comment and then ignores those tokens so it does not compile.
 * Edge Cases:
 * 1. When a dash exists within the comment
 */

const construct = {
  name: 'comments',
  tokenize,
  concrete: true,
}

const syntax = {
  open: [60, 33, 45, 45], // '<!--',
  close: [45, 45, 62], // '-->',
}

function tokenize(effects, ok, nok) {
  let entryPtr = 0;
  return start;

  function start(code) {
    assert(code === 60, 'Expected `<`');
    effects.enter('comment');
    effects.enter('commentStartMarker');
    effects.consume(code);
    entryPtr++;
    return begin;
  }

  function begin(code) {
    if(entryPtr >= syntax.open.length) {
      effects.exit('commentStartMarker');
      effects.enter('commentContent');
      return inside(code);
    }

    if(syntax.open[entryPtr] !== code) {
      return nok(code);
    }

    effects.consume(code);
    entryPtr++;
    return begin;
  }

  function inside(code) {
    // eof
    if(code === null) {
      return finish(code)
    }

    // eol
    if(markdownLineEnding(code)) {
      return effects.attempt(
        {tokenize: tokenizeLineEnding, partial: true},
        effects.attempt(
          {tokenize: tokenizeClosingSequence, partial: true},
          finish,
          inside,
        ),
        finish,
      )  
    }

    effects.consume(code);
    return inside;
  }

  function finish(code) {
    effects.exit('comment');
    return ok(code);
  }
  
  function tokenizeClosingSequence(effect, ok, nok) {
    let exitPtr = 0;

    return closingSequenceStart;

    function closingSequenceStart(code) {
      if(code !== 45) return nok(code);
      effects.enter('commentEndMarker');
      effects.consume(code);
      exitPtr++;
      return closingSequence;
    }
  
    function closingSequence(code) {
      if(code === 45 && exitPtr < 2) {
        effects.consume(code);
        exitPtr++;
        return closingSequence;
      }

      if(code === 62 && exitPtr === 2) {
        effects.consume(code);
        exitPtr++;
        return closingSequenceFinish;
      }

      return nok;
    }

    function closingSequenceFinish(code) {
      if (code === null || markdownLineEnding(code)) {
        effects.exit('commentEndMarker');
        return ok(code)
      }
      return nok(code);
    }
  }


}

module.exports = {
  flow: {
    60: construct,
  }
};