/**
 * Modified from: https://github.com/syntax-tree/mdast-comment-marker/blob/main/index.js
 * Because the module requires using ESM and I can't be bothered.
 */

type MarkerParameterValue = string | number | boolean;
type MarkerParameters = Record<string, MarkerParameterValue>;

interface HtmlNode {
  type: "html";
  value: string;
}

interface CommentNode {
  type: "comment";
  value: string;
}

interface Marker {
  name: string;
  attributes: string;
  parameters: MarkerParameters | null;
  node: HtmlNode | CommentNode;
}

const commentExpression = /\s*([a-zA-Z\d-]+)(\s+([\s\S]*))?\s*/;

const markerExpression = new RegExp(
  "(\\s*<!--" + commentExpression.source + "-->\\s*)",
);

function parseComment(node: unknown): Marker | null {
  if (
    node &&
    typeof node === "object" &&
    "type" in node &&
    "value" in node &&
    typeof (node as any).value === "string" &&
    ((node as any).type === "html" ||
      (node as any).type === "comment")
  ) {
    const typedNode = node as HtmlNode | CommentNode;
    const match = typedNode.value.match(
      typedNode.type === "comment"
        ? commentExpression
        : markerExpression,
    );

    if (match && match[0].length === typedNode.value.length) {
      const offset = typedNode.type === "comment" ? 1 : 2;
      const name = match[offset];
      if (!name) return null;

      const parameters = parseParameters(match[offset + 1] || "");
      if (parameters) {
        return {
          name,
          attributes: match[offset + 2] || "",
          parameters,
          node: typedNode,
        };
      }
    }
  }

  return null;
}

/**
 * Parse `value` into an object.
 */
function parseParameters(value: string): MarkerParameters | null {
  const parameters: MarkerParameters = {};

  return value
    .replace(
      /\s+([-\w]+)(?:=(?:"((?:\\[\s\S]|[^"])+)"|'((?:\\[\s\S]|[^'])+)'|((?:\\[\s\S]|[^"'\s])+)))?/gi,
      replacer,
    )
    .replace(/\s+/g, "")
    ? null
    : parameters;

  function replacer(
    _: string,
    $1: string,
    $2: string,
    $3: string,
    $4: string,
  ): string {
    let value: MarkerParameterValue = $2 || $3 || $4 || "";

    if (value === "true" || value === "") {
      value = true;
    } else if (value === "false") {
      value = false;
    } else if (!Number.isNaN(Number(value))) {
      value = Number(value);
    }
    parameters[$1] = value;

    return "";
  }
}

export default parseComment;
