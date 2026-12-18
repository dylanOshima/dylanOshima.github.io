import { parse as parseYaml } from 'yaml';
import { visit } from 'unist-util-visit';
import type { Code, Root } from 'mdast';
import { registry, widgetNames } from '../../widgets/registry';

export type RemarkWidgetsOptions = {
  /** Throw on unknown widget / invalid props (build). When false, render an inline error box (dev). Default true. */
  strict?: boolean;
};

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function render(name: string, props: unknown): string {
  return `<div data-widget="${escapeHtml(name)}" data-props='${escapeHtml(JSON.stringify(props))}'></div>`;
}

/** Transforms ```widget <name> fenced blocks (YAML body) into mount-point divs. */
export default function remarkWidgets(options: RemarkWidgetsOptions = {}) {
  const strict = options.strict ?? true;

  return (tree: Root, file: { path?: string }) => {
    visit(tree, 'code', (node: Code, index, parent) => {
      if (node.lang !== 'widget' || !parent || index === undefined) return;
      const name = (node.meta ?? '').trim().split(/\s+/)[0] ?? '';
      const where = `${file?.path ?? '<unknown>'}:${node.position?.start.line ?? '?'}`;

      let error: string | undefined;
      let html: string | undefined;
      const entry = Object.hasOwn(registry, name) ? registry[name as keyof typeof registry] : undefined;
      if (!entry) {
        error = `Unknown widget "${name}". Available: ${widgetNames.join(', ')}`;
      } else {
        try {
          const raw = node.value.trim() ? parseYaml(node.value) : {};
          const result = entry.props.safeParse(raw ?? {});
          if (result.success) html = render(name, result.data);
          else
            error = `Invalid props for widget "${name}": ${result.error.issues
              .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
              .join('; ')}`;
        } catch (e) {
          error = `Invalid YAML for widget "${name}": ${(e as Error).message}`;
        }
      }

      if (error) {
        if (strict) throw new Error(`${where}: ${error}`);
        html = `<div class="widget-error" role="alert"><strong>Widget error</strong> (${escapeHtml(where)}): ${escapeHtml(error)}</div>`;
      }
      parent.children[index] = { type: 'html', value: html!, position: node.position };
    });
  };
}
