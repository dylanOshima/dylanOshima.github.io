import { restore, update, type Action, type Pack, type State } from './state';

const key = 'dro-reverse-v1';

// A Web Lock serialises cooperating tabs. Compare the entire saved snapshot,
// including session identity, schedule, displayed round and exposure history.
export class Store {
  raw: string | null = null;
  state: State = {};
  conflict = false;
  persistent = !!navigator.locks;
  stale = false;

  static async open(pack: Pack) {
    const bytes = new TextEncoder().encode(JSON.stringify(pack));
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return new Store(pack, Array.from(new Uint8Array(digest)).join('.'));
  }

  private constructor(
    private pack: Pack,
    private digest: string,
  ) {
    if (this.persistent) {
      try {
        this.load(localStorage.getItem(key));
      } catch {
        this.persistent = false;
      }
    }
  }

  private load(raw: string | null) {
    this.raw = raw;
    this.state = {};
    this.conflict = false;
    try {
      if (!raw) return;
      const { digest, ...payload } = JSON.parse(raw);
      if (payload.active && digest !== this.digest) throw Error('Edition changed');
      this.state = restore(this.pack, JSON.stringify(payload));
    } catch {
      this.conflict = true;
      try {
        const { seen } = JSON.parse(raw!);
        this.state = restore(this.pack, JSON.stringify({ seen }));
      } catch {
        /* Only full erasure is possible. */
      }
    }
  }

  async apply(action: Action | 'resume') {
    this.stale = false;
    if (this.persistent) {
      try {
        await navigator.locks.request(key, () => {
          const actual = localStorage.getItem(key);
          if (actual !== this.raw) {
            this.load(actual);
            this.stale = true;
            return;
          }
          if (action === 'resume') return;
          const next = update(this.pack, this.state, action);
          const raw =
            action === 'erase' ? null : JSON.stringify(next.active ? { ...next, digest: this.digest } : next);
          if (raw === null) localStorage.removeItem(key);
          else localStorage.setItem(key, raw);
          this.load(raw);
        });
        return;
      } catch {
        this.persistent = false;
      }
    }
    if (action === 'resume') return;
    this.state = update(this.pack, this.state, action, false);
    this.conflict = false;
  }
}
