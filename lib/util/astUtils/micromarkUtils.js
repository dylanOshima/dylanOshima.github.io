const assert = require('assert');

/**
 * Functions are taken from:
 * [factorySpace](https://github.com/micromark/micromark/blob/main/packages/micromark-factory-space/dev/index.js)
 * [markdown utils](https://github.com/micromark/micromark/blob/0b0e68dcda98a962afddb7b0d59b719d853f8456/packages/micromark-util-character/dev/index.js)
 * 
 * Remove when this becomes its own module so we can use ESM
 */

module.exports = {
  factorySpace,
  markdownLineEnding,
  tokenizeLineEnding
}

/** @type {Tokenizer} */
function tokenizeLineEnding(effects, ok, nok) {
  const self = this

  return start

  /** @type {State} */
  function start(code) {
    assert(markdownLineEnding(code), 'expected eol');
    effects.enter('lineEnding');
    effects.consume(code);
    effects.exit('lineEnding');
    return ok(code); //lineStart
  }

  /** @type {State} */
  function lineStart(code) {
    // TODO: Understand wtf this is doing.
    return self.parser.lazy[self.now().line] ? nok(code) : ok(code)
  }
}

function markdownLineEnding(code) {
  return code !== null && code < -2;
}

function markdownSpace(code) {
  return (
    code === -2 ||
    code === -1 ||
    code === 32
  )
}

/**
 * @param {Effects} effects
 * @param {State} ok
 * @param {string} type
 * @param {number} [max=Infinity]
 * @returns {State}
 */
function factorySpace(effects, ok, type, max) {
  const limit = max ? max - 1 : Number.POSITIVE_INFINITY
  let size = 0

  return start

  /** @type {State} */
  function start(code) {
    if (markdownSpace(code)) {
      effects.enter(type)
      return prefix(code)
    }

    return ok(code)
  }

  /** @type {State} */
  function prefix(code) {
    if (markdownSpace(code) && size++ < limit) {
      effects.consume(code)
      return prefix
    }

    effects.exit(type)
    return ok(code)
  }
}