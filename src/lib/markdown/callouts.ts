import type { Root } from 'mdast';

// Obsidian callout: `> [!type]` optionally followed by `+`/`-` (foldable) and a title.
const MARKER = /^\[!([A-Za-z][\w-]*)\]([+-]?)[ \t]*([^\n]*)(?:\n([\s\S]*))?$/;

type AnyNode = {
  type: string;
  value?: string;
  children?: AnyNode[];
  data?: Record<string, unknown>;
};

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function transformCallout(node: AnyNode): AnyNode | null {
  if (node.type !== 'blockquote' || !node.children?.length) return null;
  const [first, ...restBlocks] = node.children;
  if (first.type !== 'paragraph' || !first.children?.length) return null;
  const [lead, ...restInline] = first.children;
  if (lead.type !== 'text' || lead.value === undefined) return null;

  const match = MARKER.exec(lead.value);
  if (!match) return null;
  const [, rawType, , rawTitle = '', remainder = ''] = match;

  const type = rawType.toLowerCase();
  const title = rawTitle.trim() || capitalize(type);

  const leadInline: AnyNode[] = remainder ? [{ type: 'text', value: remainder }] : [];
  const bodyParagraph: AnyNode[] =
    leadInline.length || restInline.length
      ? [{ type: 'paragraph', children: [...leadInline, ...restInline] }]
      : [];

  const titleNode: AnyNode = {
    type: 'paragraph',
    children: [{ type: 'text', value: title }],
    data: { hName: 'div', hProperties: { className: ['callout-title'] } },
  };
  const contentNode: AnyNode = {
    type: 'blockquote',
    children: [...bodyParagraph, ...restBlocks],
    data: { hName: 'div', hProperties: { className: ['callout-content'] } },
  };

  return {
    type: 'blockquote',
    children: [titleNode, contentNode],
    data: {
      hName: 'aside',
      hProperties: { className: ['callout', `callout-${type}`] },
    },
  };
}

function walk(node: AnyNode): void {
  if (!node.children) return;
  node.children = node.children.map((child) => {
    const callout = transformCallout(child);
    const target = callout ?? child;
    walk(target);
    return target;
  });
}

export function remarkCallouts() {
  return (tree: Root) => {
    walk(tree as unknown as AnyNode);
  };
}
