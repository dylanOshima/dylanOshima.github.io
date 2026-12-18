import { existsSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import type { Image, PhrasingContent, Root, Text } from 'mdast';
import type { Plugin } from 'unified';
import { SKIP, visit } from 'unist-util-visit';
import type { VFile } from 'vfile';

export interface EmbedOptions {
  /** Shared attachments folder. Default: <cwd>/content/attachments. */
  attachmentsDir?: string;
  /** Throw on missing embeds (production builds). Default false. */
  strict?: boolean;
  /** Called with a message for each missing embed when not strict. Default console.warn. */
  onWarning?: (message: string) => void;
}

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.svg', '.bmp', '.tif', '.tiff']);

// ![[file.ext|alt]]
const EMBED = /!\[\[([^\[\]|#]+)(?:\|([^\[\]]*))?\]\]/g;

function toUrl(fromDir: string, absFile: string): string {
  const rel = relative(fromDir, absFile).split(sep).map(encodeURIComponent).join('/');
  return rel.startsWith('.') ? rel : `./${rel}`;
}

export const remarkEmbeds: Plugin<[EmbedOptions?], Root> = (options = {}) => {
  const attachmentsDir = resolve(options.attachmentsDir ?? join(process.cwd(), 'content', 'attachments'));
  const strict = options.strict ?? false;
  const warn = options.onWarning ?? ((m: string) => console.warn(m));

  return (tree: Root, file: VFile) => {
    const noteDir = file.path ? dirname(resolve(file.path)) : undefined;

    const locate = (name: string): string | undefined => {
      const candidates = [noteDir && join(noteDir, name), join(attachmentsDir, name)];
      return candidates.find((c): c is string => !!c && existsSync(c));
    };

    visit(tree, 'text', (node: Text, i, parent) => {
      if (!parent || i === undefined || !node.value.includes('![[')) return;

      const out: PhrasingContent[] = [];
      let last = 0;
      for (const m of node.value.matchAll(EMBED)) {
        const [raw, rawName, alias] = m;
        const name = rawName.trim();
        if (!IMAGE_EXT.has(extname(name).toLowerCase())) continue; // note transclusion: not handled

        const start = m.index;
        if (start > last) out.push({ type: 'text', value: node.value.slice(last, start) });
        last = start + raw.length;

        const alt = alias?.trim() || basename(name, extname(name));
        const found = locate(name);
        if (!found) {
          const msg = `Missing embed ![[${name}]] in ${file.path ?? '<unknown file>'} (looked in note folder and ${attachmentsDir})`;
          if (strict) throw new Error(msg);
          file.message(msg, { place: node.position, ruleId: 'embed', source: 'remark-embeds' });
          warn(msg);
          out.push({
            type: 'emphasis',
            data: { hName: 'span', hProperties: { className: ['broken-embed'], title: `Missing embed: ${name}` } },
            children: [{ type: 'text', value: name }],
          });
          continue;
        }

        const url = noteDir ? toUrl(noteDir, found) : found;
        const image: Image = { type: 'image', url, alt, title: null };
        out.push(image);
      }
      if (out.length === 0) return;
      if (last < node.value.length) out.push({ type: 'text', value: node.value.slice(last) });

      parent.children.splice(i, 1, ...out);
      return [SKIP, i + out.length];
    });
  };
};

export default remarkEmbeds;
