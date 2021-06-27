const assert = require('assert');
/**
 * An extension to MicroMark that allows the parsing of handlebar script helper functions..
 */

const construct = {
  name: 'HelperFunctions',
  tokenize,
  concrete: true,
}

function tokenize(effects, ok, nok) {

  return start

  // First curly brace
  function start(code) {
    assert(code === 123, 'expected `{`');
    effects.enter('helperFunction');
    effects.enter('helperFunctionMarker');
    effects.consume(code);
    return begin;
  }

  /**
   * Second curly brace. Sets markers
   */ 
  function begin(code) {
    if(code !== 123) return nok(code);
    effects.consume(code);
    effects.exit('helperFunctionMarker');
    effects.enter('helperFunctionString');
    effects.enter('chunkString', {contentType: 'string'})
    return inside
  }

  function inside(code) {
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
    if(code !== 125) return nok;
    effects.consume(code)
    effects.exit('helperFunctionMarker')
    effects.exit('helperFunction')
    return ok;
  }

  function insideEscape(code) {
    if (code === 92 || code === 125) {
      effects.consume(code)
      return inside
    }
    return inside(code)
  }
}

const paramExpression = /\s+(?:"((?:\\[\s\S]|[^"])+)"|'((?:\\[\s\S]|[^'])+)'|((?:\\[\s\S]|[^"'\s])+))?/gi;
const characterExpression = /&quot;|&amp;|&lt;|&gt;/g;
const characterReferences = {'&quot;': '"', '&amp;':'&', '&lt;':'<', '&gt;':'>'};

function renderHtml(data = {}) {
  return {
    enter: {helperFunctionString: enterHelperFunctionString},
    exit: {helperFunctionString: exitHelperFunctionString},
  }

  function enterHelperFunctionString() {
    this.buffer();
  }

  function exitHelperFunctionString() {
    let value = this.resume();
    value = decode(value);
    const { funcName, params } = parseHelperFunctionInput(value); 
    if (funcName in data) {
      this.raw(data[funcName](...params));
    }
  }

  /** 
   * We need to decode the characters because MicroMark automatically encodes them.
   * See: https://github.com/micromark/micromark/blob/main/packages/micromark-util-encode/index.js
   */ 
  function decode(inputStr) {
    return inputStr.replace(characterExpression, value => {
      return characterReferences[value];
    });
  }

  /**
   * Gets the function and input parameters.
   * Assumes that the first item in the input is the function name, followed
   * by the parameters separated by spaces.
   * @param {string} inputStr the string between the double brackets
   */
  function parseHelperFunctionInput(inputStr) {
    const splitIndex = inputStr.indexOf(' ');
    if(splitIndex < 0) {
      return { funcName: inputStr, params: [] };
    }
    const paramRaw = inputStr.slice(splitIndex);
    return {
      funcName: inputStr.slice(0, splitIndex),
      params: parseHelperFunctionParams(paramRaw),
    }
  }

  function parseHelperFunctionParams(inputStr) {
    const props = [];

    if(inputStr == null || inputStr.length === 0) return props;
    
    inputStr.replace(paramExpression, (_, $1, $2, $3, $4) => {
      let param = $1 || $2 || $3 || $4;
      param = param.trim();
      if(param === 'true') {
        props.push(true);
      } else if(param === 'false') {
        props.push(false);
      } else if(!Number.isNaN(Number(param))) {
        props.push(Number(param));
      } else {
        props.push(param);
      }
      return '';
    });

    return props;
  }
}


module.exports = {
  HelperFunctions: {
    flow: {
      123: construct
    },
  },
  HelperFunctionsHTML: renderHtml
};