import { registry } from './registry';

type Loadable = { load: () => Promise<{ mount: (el: HTMLElement, props: any) => () => void }> };
type Registry = Record<string, Loadable>;

/** Mounts every `[data-widget]` under `root` lazily, when it scrolls into view. Returns a disposer. */
export function initWidgets(root: ParentNode = document, reg: Registry = registry as unknown as Registry): () => void {
  const cleanups: Array<() => void> = [];
  let disposed = false;

  async function mountEl(el: HTMLElement) {
    const name = el.dataset.widget ?? '';
    const entry = Object.hasOwn(reg, name) ? reg[name] : undefined;
    try {
      if (!entry) throw new Error(`Unknown widget "${name}"`);
      const props = JSON.parse(el.dataset.props || '{}');
      const mod = await entry.load();
      if (disposed) return;
      cleanups.push(mod.mount(el, props));
      el.dataset.mounted = 'true';
    } catch (e) {
      el.classList.add('widget-error');
      el.textContent = `Widget "${name}" failed to load: ${(e as Error).message}`;
    }
  }

  const els = Array.from(root.querySelectorAll<HTMLElement>('[data-widget]'));
  if (typeof IntersectionObserver === 'undefined') {
    els.forEach(mountEl);
    return () => { disposed = true; cleanups.forEach((c) => c()); };
  }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      mountEl(e.target as HTMLElement);
    }
  }, { rootMargin: '200px' });
  els.forEach((el) => io.observe(el));
  return () => { disposed = true; io.disconnect(); cleanups.forEach((c) => c()); };
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => initWidgets());
  else initWidgets();
}
