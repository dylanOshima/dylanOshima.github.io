export function setupComments(section: HTMLElement) {
  const button = section.querySelector('button')!;
  const status = section.querySelector<HTMLElement>('[role=status]')!;
  const container = section.querySelector<HTMLElement>('.giscus')!;
  const url = new URL(location.href);
  const marker = 'dro-comments-return';
  const lifetime = 15 * 60 * 1000;
  const cancelled = url.searchParams.get('error') === 'access_denied' ||
    url.searchParams.get('giscus') === '';
  let returning = false;

  function allowReturn() {
    try {
      sessionStorage.setItem(marker, JSON.stringify({
        path: url.pathname, term: section.dataset.term, created: Date.now(),
      }));
    } catch {
      // Reading can still work without a pending sign-in return.
    }
  }

  if (url.searchParams.has('giscus') || cancelled) {
    // Consume the pending return even on cancellation or a different post.
    history.replaceState(history.state, '', url.pathname + '#comments');
    const session = url.searchParams.get('giscus');
    url.search = '';
    try {
      const raw = sessionStorage.getItem(marker);
      sessionStorage.removeItem(marker);
      const pending = raw && JSON.parse(raw);
      if (pending?.path === url.pathname && pending.term === section.dataset.term && session && !cancelled) {
        const age = Date.now() - pending.created;
        if (age >= 0 && age < lifetime) {
          localStorage.setItem('giscus-session', JSON.stringify(session));
          returning = true;
        } else {
          status.textContent = 'Sign-in timed out. Load comments and sign in again.';
        }
      }
    } catch {
      status.textContent = 'Sign-in needs browser storage. You can still open the discussion on GitHub.';
    }
  }

  function load() {
    if (!returning) {
      section.querySelector<HTMLElement>('#comments-title')!.focus();
      allowReturn();
    }
    button.hidden = true;
    status.textContent = 'Loading comments…';
    // giscus uses the current address for both the return URL and public backlink.
    if (location.search) history.replaceState(history.state, '', url.pathname + url.hash);

    function slow() {
      status.textContent = 'Comments are taking longer than usual. Reload this page or try GitHub below.';
    }

    function fail() {
      clearTimeout(timeout);
      window.removeEventListener('message', receive);
      status.textContent = 'Comments couldn’t load. Reload this page or try GitHub below.';
    }

    function receive(event: MessageEvent) {
      const frame = container.querySelector('iframe');
      if (event.origin !== 'https://giscus.app' || !frame?.contentWindow || event.source !== frame.contentWindow) return;
      const message = event.data?.giscus;
      if (message?.signOut === true) {
        allowReturn();
        return;
      }
      const error = String(message?.error ?? '');
      if (error && !error.includes('Discussion not found')) {
        // giscus clears an expired session and reloads the frame signed out.
        let saved = false;
        try {
          saved = localStorage.getItem('giscus-session') !== null;
        } catch {
          // The client cannot recover a saved session without storage.
        }
        if (saved && /Bad credentials|Invalid state value|State has expired/.test(error)) {
          allowReturn();
          clearTimeout(timeout);
          timeout = window.setTimeout(slow, 15000);
          status.textContent = 'Reloading comments…';
        } else {
          fail();
        }
        return;
      }
      // The widget owns the count, including the first comment.
      if (error || message?.resizeHeight) {
        clearTimeout(timeout);
        status.textContent = '';
      }
    }

    let timeout = window.setTimeout(slow, 15000);
    window.addEventListener('message', receive);
    try {
      const script = document.createElement('script');
      script.src = 'https://giscus.app/client.js';
      script.crossOrigin = 'anonymous';
      script.referrerPolicy = 'no-referrer';
      script.onerror = fail;
      Object.assign(script.dataset, {
        repo: 'dylanOshima/dylanOshima.github.io',
        repoId: 'MDEwOlJlcG9zaXRvcnkzODMyNjY5MTA=',
        category: 'Announcements',
        categoryId: 'DIC_kwDOFtgwXs4DOiUO',
        mapping: 'specific',
        term: section.dataset.term,
        strict: '1',
        reactionsEnabled: '0',
        theme: 'light',
        lang: 'en',
      });
      section.append(script);
    } catch {
      fail();
    }
  }

  if (returning) {
    load();
    section.scrollIntoView();
  } else {
    if (cancelled) status.textContent = 'Sign-in cancelled. You can still read comments.';
    button.hidden = false;
    button.addEventListener('click', load, { once: true });
  }
}
