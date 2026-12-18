import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { defaultYaml, renderFallbackCard, widgetBlock } from '../../obsidian-plugin/src/lib/widget-block';
import { registry } from '../../src/widgets/registry';

describe('defaultYaml', () => {
  it('emits schema defaults as YAML', () => {
    const schema = z.object({
      words: z.array(z.string()).default(['a', 'b']),
      interval: z.number().default(2500),
      controls: z.boolean().default(false),
      label: z.string().default('x: y'),
    });
    expect(defaultYaml(schema)).toBe('words: [a, b]\ninterval: 2500\ncontrols: false\nlabel: "x: y"');
  });
  it('works for registry widgets', () => {
    expect(defaultYaml(registry['text-transition'].props)).toContain('words: [Hello, World]');
    expect(defaultYaml(registry.harmonograph.props)).toContain('controls: false');
  });
  it('returns empty string when nothing has a default', () => {
    expect(defaultYaml(z.object({ a: z.string().optional() }))).toBe('');
  });
});

describe('widgetBlock', () => {
  it('wraps yaml in a fenced widget block', () => {
    expect(widgetBlock('foo', 'a: 1')).toBe('```widget foo\na: 1\n```\n');
    expect(widgetBlock('foo', '')).toBe('```widget foo\n```\n');
  });
});

describe('renderFallbackCard', () => {
  it('renders a labelled card with the error', () => {
    const calls: [string, string | undefined][] = [];
    const mk = (cls: string): any => ({
      createDiv: (o: any) => (calls.push(['div', o.cls]), mk(o.cls)),
      createEl: (_t: string, o: any) => (calls.push([o.cls, o.text]), mk(o.cls)),
    });
    renderFallbackCard(mk('root'), 'foo', 'boom');
    expect(calls).toContainEqual(['dro-widget-label', 'widget: foo']);
    expect(calls).toContainEqual(['dro-widget-error', 'boom']);
  });
});
