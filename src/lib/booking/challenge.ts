interface Turnstile {
  render(element: HTMLElement, options: Record<string, unknown>): string;
  remove(id: string): void;
  reset(id: string): void;
}
declare global {
  interface Window { turnstile?: Turnstile }
}

export function challenge(host: HTMLElement, update: (state: 'loading' | 'ready' | 'failed' | 'expired', token?: string) => void) {
  let id: string | undefined;
  let script: HTMLScriptElement | undefined;
  let timer: number;
  let generation = 0;

  function clear() {
    generation++;
    clearTimeout(timer);
    if (id !== undefined) window.turnstile?.remove(id);
    id = undefined;
    script?.remove();
    host.replaceChildren();
  }

  function load() {
    clear();
    const attempt = generation;
    update('loading');
    function fail() {
      if (generation !== attempt) return;
      clear();
      update('failed');
    }
    function render() {
      if (generation !== attempt) return;
      if (!window.turnstile) return fail();
      try {
        id = window.turnstile.render(host, {
          sitekey: host.dataset.key, action: 'booking', size: 'compact', theme: 'light',
          retry: 'never', 'refresh-expired': 'manual',
          'before-interactive-callback': () => {
            if (generation === attempt) {
              clearTimeout(timer);
              update('ready');
            }
          },
          callback: (token: string) => {
            if (generation === attempt) {
              clearTimeout(timer);
              update('ready', token);
            }
          },
          'error-callback': () => { queueMicrotask(fail); return true; },
          'timeout-callback': fail,
          'expired-callback': () => {
            if (generation === attempt) {
              update('expired');
              reset();
            }
          },
        });
      } catch { fail(); }
    }
    if (!host.dataset.key) return fail();
    timer = window.setTimeout(fail, 20000);
    if (window.turnstile) return render();
    script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.onload = render;
    script.onerror = fail;
    document.head.append(script);
  }

  function reset() {
    if (id === undefined || !window.turnstile) return load();
    update('loading');
    clearTimeout(timer);
    const attempt = generation;
    timer = window.setTimeout(() => {
      if (attempt === generation) {
        clear();
        update('failed');
      }
    }, 20000);
    try { window.turnstile.reset(id); } catch { load(); }
  }

  return { load, reset, clear };
}
