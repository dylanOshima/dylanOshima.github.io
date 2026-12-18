import {
  App,
  Editor,
  type EditorPosition,
  EditorSuggest,
  type EditorSuggestContext,
  type EditorSuggestTriggerInfo,
  FuzzySuggestModal,
  MarkdownRenderChild,
  Plugin,
  TFile,
  parseYaml,
} from 'obsidian';
import { registry, widgetNames, type WidgetName } from '../../src/widgets/registry';
import { defaultYaml, renderFallbackCard, widgetBlock } from './lib/widget-block';

class WidgetChild extends MarkdownRenderChild {
  cleanup: (() => void) | undefined;
  onunload() {
    this.cleanup?.();
  }
}

class WidgetPicker extends FuzzySuggestModal<WidgetName> {
  constructor(app: App, private onPick: (n: WidgetName) => void) {
    super(app);
    this.setPlaceholder('Insert widget...');
  }
  getItems() {
    return widgetNames;
  }
  getItemText(n: WidgetName) {
    return `${n} - ${registry[n].description}`;
  }
  onChooseItem(n: WidgetName) {
    this.onPick(n);
  }
}

class WidgetSuggest extends EditorSuggest<WidgetName> {
  onTrigger(cursor: EditorPosition, editor: Editor, _f: TFile | null): EditorSuggestTriggerInfo | null {
    const line = editor.getLine(cursor.line).slice(0, cursor.ch);
    const m = /^(\s*(?:```|~~~)widget\s+)(\S*)$/.exec(line);
    if (!m) return null;
    return {
      start: { line: cursor.line, ch: m[1].length },
      end: cursor,
      query: m[2],
    };
  }
  getSuggestions(ctx: EditorSuggestContext) {
    const q = ctx.query.toLowerCase();
    return widgetNames.filter((n) => n.includes(q));
  }
  renderSuggestion(n: WidgetName, el: HTMLElement) {
    el.createDiv({ text: n });
    el.createEl('small', { text: registry[n].description });
  }
  selectSuggestion(n: WidgetName) {
    const ctx = this.context;
    if (!ctx) return;
    const yaml = defaultYaml(registry[n].props);
    const after = ctx.editor.getLine(ctx.end.line).slice(ctx.end.ch);
    ctx.editor.replaceRange(n + '\n' + (yaml ? yaml + '\n' : '') + '```' + after, ctx.start, {
      line: ctx.end.line,
      ch: ctx.end.ch + after.length,
    });
  }
}

export function registerWidgets(plugin: Plugin) {
  plugin.registerMarkdownCodeBlockProcessor('widget', (source, el, ctx) => {
    const info = ctx.getSectionInfo(el);
    const first = info?.text.split('\n')[info.lineStart] ?? '';
    const widgetName = /widget\s+(\S+)/.exec(first)?.[1] ?? '';
    const child = new WidgetChild(el);
    ctx.addChild(child);
    const fail = (e: unknown) => {
      el.empty();
      renderFallbackCard(el as never, widgetName || '(unnamed)', e instanceof Error ? e.message : String(e));
    };
    if (!(widgetNames as string[]).includes(widgetName)) return fail(new Error(`Unknown widget "${widgetName}"`));
    const entry = registry[widgetName as WidgetName];
    try {
      const props = entry.props.parse(parseYaml(source) ?? {});
      entry
        .load()
        .then((m) => {
          try {
            child.cleanup = (m.mount as (e: HTMLElement, p: unknown) => () => void)(el, props);
          } catch (e) {
            fail(e);
          }
        })
        .catch(fail);
    } catch (e) {
      fail(e);
    }
  });

  plugin.addCommand({
    id: 'insert-widget',
    name: 'Insert widget',
    editorCallback: (editor) =>
      new WidgetPicker(plugin.app, (n) => editor.replaceSelection(widgetBlock(n, defaultYaml(registry[n].props)))).open(),
  });

  plugin.registerEditorSuggest(new WidgetSuggest(plugin.app));
}
