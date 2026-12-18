import { describe, expect, it } from 'vitest';
import { registry, widgetNames } from '../../src/widgets/registry';

describe('widget registry', () => {
  it('registers harmonograph and text-transition', () => {
    expect(widgetNames).toEqual(expect.arrayContaining(['harmonograph', 'text-transition']));
  });

  for (const name of Object.keys(registry)) {
    describe(name, () => {
      const entry = registry[name as keyof typeof registry];
      it('has a description', () => {
        expect(entry.description.length).toBeGreaterThan(0);
      });
      it('schema parses {} to defaults', () => {
        const parsed = entry.props.safeParse({});
        expect(parsed.success).toBe(true);
      });
      it('load() resolves a module with mount', async () => {
        const mod = await entry.load();
        expect(typeof mod.mount).toBe('function');
      });
    });
  }
});
