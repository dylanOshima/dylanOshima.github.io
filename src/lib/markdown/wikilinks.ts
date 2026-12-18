import type { Link, PhrasingContent, Root, Text } from 'mdast';
import type { Plugin } from 'unified';
import { SKIP, visit } from 'unist-util-visit';
import type { VFile } from 'vfile';

export interface WikilinkOptions {
  /** Lookup of note file name / slug → URL. Keys are matched case-insensitively. */
  index: Map<string, string> | Record<string, string>;
  /** Throw on unresolved links (production builds). Default false. */
  strict?: boolean;
  /** Called with a message for each unresolved link when not strict. Default console.warn. */
  onWarning?: (message: string) => void;
}

// [[target#heading|alias]] not preceded by "!" (those are embeds).
const WIKILINK = /(?<!!)\[\[([^\[\]|#]*)(?:#([^\[\]|]*))?(?:\|([^\[\]]*))?\]\]/g;

/** GitHub-style heading slug, matching Astro's default heading ids. */
export function slugifyHeading(heading: string): string {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

function normalizeIndex(index: WikilinkOptions['index']): Map<string, string> {
  const entries = index instanceof Map ? [...index] : Object.entries(index);
  return new Map(entries.map(([k, v]) => [k.trim().toLowerCase(), v]));
}

function lookup(index: Map<string, string>, target: string): string | undefined {
  const key = target.trim().toLowerCase().replace(/\.md$/, '');
  // Allow path-style targets like "posts/hello-world" by falling back to the basename.
  return index.get(key) ?? index.get(key.split('/').pop() ?? key);
}

export const remarkWikilinks: Plugin<[WikilinkOptions], Root> = (options) => {
  const index = normalizeIndex(options.index);
  const strict = options.strict ?? false;
  const warn = options.onWarning ?? ((m: string) => console.warn(m));

  return (tree: Root, file: VFile) => {
    visit(tree, 'text', (node: Text, i, parent) => {
      if (!parent || i === undefined || parent.type === 'link' || parent.type === 'linkReference') return;
      if (!node.value.includes('[[')) return;

      const out: PhrasingContent[] = [];
      let last = 0;
      for (const m of node.value.matchAll(WIKILINK)) {
        const [raw, rawTarget, heading, alias] = m;
        const target = rawTarget.trim();
        const start = m.index;
        if (start > last) out.push({ type: 'text', value: node.value.slice(last, start) });
        last = start + raw.length;

        const anchor = heading !== undefined && heading.trim() ? `#${slugifyHeading(heading)}` : '';
        const label =
          alias?.trim() || (target ? (heading?.trim() ? `${target} > ${heading.trim()}` : target) : heading?.trim() ?? '');

        const base = target ? lookup(index, target) : '';
        if (base === undefined) {
          const where = file.path ?? '<unknown file>';
          const msg = `Unresolved wikilink [[${target}]] in ${where}`;
          if (strict) throw new Error(msg);
          file.message(msg, { place: node.position, ruleId: 'wikilink', source: 'remark-wikilinks' });
          warn(msg);
          out.push({
            type: 'emphasis',
            data: {
              hName: 'span',
              hProperties: { className: ['broken-link'], title: `Unresolved link: ${target}` },
            },
            children: [{ type: 'text', value: label }],
          });
          continue;
        }

        const link: Link = { type: 'link', url: `${base}${anchor}`, children: [{ type: 'text', value: label }] };
        out.push(link);
      }
      if (out.length === 0) return;
      if (last < node.value.length) out.push({ type: 'text', value: node.value.slice(last) });

      parent.children.splice(i, 1, ...out);
      return [SKIP, i + out.length];
    });
  };
};

export default remarkWikilinks;
