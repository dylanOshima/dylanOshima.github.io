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
  let widget: Turnstile | undefined;
  let timer: number;
  let generation = 0;

  function clear() {
    generation++;
    clearTimeout(timer);
    if (id !== undefined) widget?.remove(id);
    id = undefined;
    widget = undefined;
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
    function render(frame: HTMLIFrameElement) {
      if (generation !== attempt) return;
      widget = frame.contentWindow?.turnstile;
      const body = frame.contentDocument?.body;
      if (!widget || !body) return fail();
      try {
        id = widget.render(body, {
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
    const frame = document.createElement('iframe');
    frame.title = 'Bot check';
    frame.width = '160';
    frame.height = '150';
    frame.style.border = '0';
    frame.src = '/book/check.html';
    frame.onload = () => {
      if (generation !== attempt) return;
      const doc = frame.contentDocument;
      if (!doc) return fail();
      const script = doc.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.onload = () => render(frame);
      script.onerror = fail;
      doc.head.append(script);
    };
    host.append(frame);
  }

  function reset() {
    if (id === undefined || !widget) return load();
    update('loading');
    clearTimeout(timer);
    const attempt = generation;
    timer = window.setTimeout(() => {
      if (attempt === generation) {
        clear();
        update('failed');
      }
    }, 20000);
    try { widget.reset(id); } catch { load(); }
  }

  return { load, reset, clear };
}
