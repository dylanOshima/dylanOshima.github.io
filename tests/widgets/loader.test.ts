// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { initWidgets } from '../../src/widgets/loader';

describe('widget loader', () => {
  it('lazily imports and mounts when visible, and cleans up', async () => {
    let cb: (e: any[]) => void = () => {};
    const observe = vi.fn();
    class FakeIO {
      constructor(c: any) { cb = c; }
      observe = observe; unobserve = vi.fn(); disconnect = vi.fn();
    }
    vi.stubGlobal('IntersectionObserver', FakeIO);
    document.body.innerHTML = `<div id="w" data-widget="fake" data-props='{"n":3}'></div>`;
    const cleanup = vi.fn();
    const mount = vi.fn(() => cleanup);
    const load = vi.fn(async () => ({ mount }));
    const dispose = initWidgets(document, { fake: { load } });
    expect(load).not.toHaveBeenCalled();
    const el = document.getElementById('w')!;
    cb([{ isIntersecting: true, target: el }]);
    await vi.waitFor(() => expect(mount).toHaveBeenCalledWith(el, { n: 3 }));
    expect(el.dataset.mounted).toBe('true');
    dispose();
    expect(cleanup).toHaveBeenCalled();
  });

  it('shows an error for unknown widgets', async () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    document.body.innerHTML = `<div id="w" data-widget="nope"></div>`;
    initWidgets(document, {});
    await vi.waitFor(() => expect(document.getElementById('w')!.classList.contains('widget-error')).toBe(true));
  });
});
