export function setupComments(section: HTMLElement) {
  const button = section.querySelector('button')!;
  const status = section.querySelector<HTMLElement>('[role=status]')!;
  const container = section.querySelector<HTMLElement>('.giscus')!;
  const url = new URL(location.href);
  const session = url.searchParams.get('giscus');
  const cancelled = (url.searchParams.has('giscus') && !session) ||
    url.searchParams.get('error') === 'access_denied';

  // Scrub the callback even if the external client never executes.
  if (session || cancelled) history.replaceState(history.state, '', url.pathname + '#comments');

  function load() {
    if (!session) section.querySelector<HTMLElement>('#comments-title')!.focus();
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
      const error = String(message?.error ?? '');
      if (error && !error.includes('Discussion not found')) {
        // giscus clears an expired session and reloads the frame signed out.
        if (/Bad credentials|Invalid state value|State has expired/.test(error) &&
            localStorage.getItem('giscus-session') !== null) {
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
      // Match giscus/client.ts storage format so a blocked script leaves no token in the URL.
      if (session) localStorage.setItem('giscus-session', JSON.stringify(session));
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

  if (session) {
    load();
    section.scrollIntoView();
  } else {
    if (cancelled) status.textContent = 'Sign-in cancelled. You can still read comments.';
    button.hidden = false;
    button.addEventListener('click', load, { once: true });
  }
}
