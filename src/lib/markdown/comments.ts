import type { Root } from 'mdast';

// Obsidian comments: %%...%% inline, or %%-delimited blocks spanning paragraphs.
const INLINE = /%%[\s\S]*?%%/g;

type AnyNode = {
  type: string;
  value?: string;
  children?: AnyNode[];
};

function plainText(node: AnyNode): string {
  if (node.type === 'text') return node.value ?? '';
  return (node.children ?? []).map(plainText).join('');
}

function paragraphOf(text: string): AnyNode {
  return { type: 'paragraph', children: [{ type: 'text', value: text }] };
}

// Removes inline comments from every text node. Code nodes hold `value` rather
// than text children, so `%%` inside code is left alone.
function stripInline(node: AnyNode): void {
  if (!node.children) return;
  node.children = node.children.filter((child) => {
    if (child.type === 'text' && child.value !== undefined) {
      child.value = child.value.replace(INLINE, '');
      return child.value !== '';
    }
    return true;
  });
  node.children.forEach(stripInline);
}

// Removes block comments that open on a paragraph and close on a later sibling.
function stripBlocks(node: AnyNode): void {
  if (!node.children) return;
  const kept: AnyNode[] = [];
  let open = false;

  for (const child of node.children) {
    if (open) {
      const text = plainText(child);
      const close = text.indexOf('%%');
      if (close === -1) continue;
      open = false;
      const rest = text.slice(close + 2);
      if (child.type === 'paragraph' && rest.trim()) kept.push(paragraphOf(rest));
      continue;
    }
    if (child.type === 'paragraph') {
      const text = plainText(child);
      const idx = text.indexOf('%%');
      if (idx !== -1) {
        open = true;
        const before = text.slice(0, idx);
        if (before.trim()) kept.push(paragraphOf(before));
        continue;
      }
    }
    kept.push(child);
  }

  node.children = kept.filter((c) => !(c.type === 'paragraph' && !c.children?.length));
  node.children.forEach(stripBlocks);
}

export function remarkObsidianComments() {
  return (tree: Root) => {
    const root = tree as unknown as AnyNode;
    stripInline(root);
    stripBlocks(root);
  };
}
