/**
 * An extension to MicroMark that allows the parsing of handlebar script helper functions..
 */

const construct = {
  name: 'HelperFunctions',
  tokenize: tokenize
}

function tokenize(effects, ok, nok) {

  return start

  // First curly brace
  function start(code) {
    console.log('STATE: START') // DEBUG
    effects.enter('helperFunction');
    effects.enter('helperFunctionMarker');
    effects.consume(code);
    return begin;
  }

  /**
   *  Second curly brace. Sets markers
   */ 
  function begin(code) {
    console.log('STATE: BEGIN') // DEBUG
    if(code !== 123) return nok(code);
    effects.consume(code);
    effects.exit('helperFunctionMarker');
    effects.enter('helperFunctionString');
    effects.enter('chunkString', {contentType: 'string'})
    return inside
  }

  function inside(code) {
    console.log(`STATE: INSIDE (code: ${String.fromCharCode(code)})`) // DEBUG
    // New line and EOF codes
    if (code === -5 || code === -4 || code === -3 || code === null) {
      return nok(code)
    }

    if (code === 92) {
      effects.consume(code);
      return insideEscape
    }

    if (code === 125) {
      effects.exit('chunkString')
      effects.exit('helperFunctionString')
      effects.enter('helperFunctionMarker')
      effects.consume(code);
      return end
    }

    effects.consume(code)
    return inside
  }

  function end(code) {
    console.log(`STATE: END (code: ${String.fromCharCode(code)})`) // DEBUG
    if(code !== 125) return nok;
    effects.consume(code)
    effects.exit('helperFunctionMarker')
    effects.exit('helperFunction')
    return ok;
  }

  function insideEscape(code) {
    console.log('STATE: INSIDE-ESCAPE')
    if (code === 92 || code === 125) {
      effects.consume(code)
      return inside
    }
    return inside(code)
  }
}

function renderHtml(data = {}) {
  return {
    enter: {helperFunctionString: enterHelperFunctionString},
    exit: {helperFunctionString: exitHelperFunctionString},
  }

  function enterHelperFunctionString() {
    this.buffer()
  }

  function exitHelperFunctionString() {
    var id = this.resume()
    if (id in data) {
      this.raw(this.encode(data[id]))
    }
  }
}


module.exports = {
  HelperFunctions: {
    text: {
      123: construct,
    }
  },
  HelperFunctionsHTML: renderHtml
};