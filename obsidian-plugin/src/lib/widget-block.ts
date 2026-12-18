import type { z } from 'zod';

function scalar(v: unknown): string {
  if (typeof v === 'string') return /^[A-Za-z0-9_][A-Za-z0-9_ .-]*$/.test(v) && v.trim() === v ? v : JSON.stringify(v);
  return JSON.stringify(v);
}

function value(v: unknown): string {
  return Array.isArray(v) ? `[${v.map(scalar).join(', ')}]` : scalar(v);
}

/** YAML (one `key: value` per line) for the defaults of a zod object schema; '' if none. */
export function defaultYaml(schema: z.ZodType): string {
  let defaults: unknown;
  try {
    defaults = schema.parse({});
  } catch {
    return '';
  }
  if (!defaults || typeof defaults !== 'object') return '';
  return Object.entries(defaults)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}: ${value(v)}`)
    .join('\n');
}

export function widgetBlock(name: string, yaml: string): string {
  return '```widget ' + name + '\n' + (yaml ? yaml + '\n' : '') + '```\n';
}

export interface CardParent {
  createDiv(o: { cls: string }): CardParent;
  createEl(tag: string, o: { cls: string; text: string }): unknown;
}

export function renderFallbackCard(parent: CardParent, name: string, message: string): void {
  const card = parent.createDiv({ cls: 'dro-widget-fallback' });
  card.createEl('strong', { cls: 'dro-widget-label', text: `widget: ${name}` });
  card.createEl('pre', { cls: 'dro-widget-error', text: message });
}
