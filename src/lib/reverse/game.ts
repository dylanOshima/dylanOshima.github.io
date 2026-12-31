import { scorecard, review } from './results';
import { bindConfidence } from './confidence';
import { countingAllowed, guesses } from './community';
import { cards } from './cards';
import { PublicPack } from '../../../skills/capture-writing-style/public.mjs';
import { type Action, type Pack, type Active } from './state';
import { Store } from './storage';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const play = get('stage');

function read(pack: Pack, active: Active, apply: (a: Action) => void) {
  const index = active.rounds.length - Number(!!active.reveal);
  const row = active.order[index];
  const item = pack.items.find((i) => i.itemId === row.itemId)!;
  const robot = item.variants[row.arm].paragraphs.join(' ');
  const original = item.original.join(' ');
  const [a, b] = row.robotSide === 'A' ? [robot, original] : [original, robot];
  const progress = `${active.mode === 'practice' ? 'Practice · ' : ''}${index + 1} of 12`;
  const counter = el('p', progress);
  counter.className = 'counter';
  const meter = el('progress');
  meter.max = active.order.length;
  meter.value = index + 1;
  meter.setAttribute('aria-label', 'Round');
  counter.append(meter);
  if (active.reveal) {
    const { chosenSide, robotSide } = active.rounds[index];
    const verdict = chosenSide === robotSide ? 'Correct!' : 'You missed it.';
    const community = el('p');
    community.id = 'community';
    community.setAttribute('role', 'status');
    const next = el('button', active.rounds.length === active.order.length ? 'See results' : 'Next round');
    next.onclick = () => apply('next');
    const pair = cards(a, b, () => {}, { chosenSide, robotSide });
    const reference = pair.querySelectorAll('.sheet')[robotSide === 'A' ? 1 : 0];
    const citation = el('footer');
    const source = el('a', item.title);
    source.href = item.url;
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    citation.append(
      el('b', pack.synthetic ? 'Synthetic reference' : 'Human original'),
      ' · ',
      item.authorName,
      ' · ',
      source,
      ' · ',
      item.locator,
    );
    reference.append(citation);
    play.replaceChildren(
      counter,
      el('h2', `${verdict} The robot wrote ${robotSide}.`),
      pair,
      community,
      next,
    );
    return;
  }

  play.replaceChildren(
    counter,
    el('h2', 'Which passage did the robot write?'),
    get<HTMLTemplateElement>('choices').content.cloneNode(true),
  );
  const form = play.querySelector('form')!;
  const options = get('choose');
  const getConfidence = bindConfidence(get('confidence'), form.querySelector('output')!);
  form.prepend(
    cards(a, b, () => {
      options.hidden = false;
    }),
  );
  form.onsubmit = (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const confidence = getConfidence();
    const note = String(data.get('note')).trim();
    form.querySelector<HTMLButtonElement>('[type=submit]')!.disabled = true;
    apply({
      chosenSide: data.get('choice') as 'A' | 'B',
      recognised: data.has('recognised'),
      ...(confidence ? { confidence } : {}),
      ...(note ? { note } : {}),
    });
  };
}

export async function start() {
  const primary = PublicPack.parse(
    await (
      await fetch('/lab/writer-detector/edition.json', {
        cache: 'no-store',
      })
    ).json(),
  );
  let store = await Store.open(primary);
  if (store.conflict && get('switch-edition')) {
    const response = await fetch('/lab/writer-detector/fiction.json', {
      cache: 'no-store',
    });
    store = await Store.open(primary, PublicPack.parse(await response.json()));
  }
  const switchEdition = get<HTMLButtonElement>('switch-edition');
  if (switchEdition)
    switchEdition.onclick = () => {
      if (
        confirm(
          'Replace your fiction game, answers and notes with a new mixed game? Seen passage IDs will be kept.',
        )
      )
        void begin();
    };
  const notice = get('notice');
  const room = get('play');
  const intro = get('intro');
  const button = get<HTMLButtonElement>('begin');
  const consent = get<HTMLInputElement>('share-game');
  const option = get('sharing');
  const stop = get<HTMLButtonElement>('stop-sharing');
  function begin() {
    return apply('start', !option.hidden && consent.checked);
  }
  button.onclick = () => {
    if (store.state.active) location.hash = 'play';
    else void begin();
  };
  stop.onclick = () => void apply('stop');
  let busy = false;
  async function apply(action: Action | 'resume' | 'stop', share = false) {
    if (busy) return;
    busy = true;
    try {
      const result = await store.apply(action, share);
      if (action === 'stop' && !store.stale) {
        stop.hidden = true;
        notice.textContent = store.persistent
          ? 'Sharing stopped for this game.'
          : 'Sharing stopped in this tab. Storage unavailable. Other tabs and saved games may still share.';
        return;
      }
      if (action === 'start' && !store.stale && location.hash !== '#play')
        history.pushState(null, '', '#play');
      get<HTMLDetailsElement>('privacy').open = false;
      render(true, result?.community);
    } finally {
      busy = false;
    }
  }
  get('clear').onclick = () => {
    if (confirm('Delete answers and notes, keeping seen excerpt IDs?')) void apply('clear');
  };
  get('erase').onclick = () => {
    if (confirm('Delete all game data, including repeat history?')) void apply('erase');
  };
  function render(move = false, community?: Promise<string>) {
    const pack = store.pack;
    const active = store.state.active;
    const fiction = !!active && pack !== primary;
    if (switchEdition) switchEdition.hidden = !fiction;
    notice.textContent = !store.persistent
      ? 'Storage unavailable. Changes last only in this tab. New views have unknown history.'
      : store.stale
        ? 'Another tab changed the game. Its saved progress is shown here.'
        : '';
    get('clear').hidden = !active && !store.state.seen;
    if (location.hash === '#review' && (!active || store.conflict || active.current || active.reveal))
      history.replaceState(null, '', active && !store.conflict ? '#play' : '#intro');
    const reviewing = location.hash === '#review';
    const playing = (reviewing || location.hash === '#play') && !!active && !store.conflict;
    room.hidden = !playing;
    intro.hidden = playing;
    button.textContent = fiction ? 'Resume fiction game' : active ? 'Resume' : 'Start';
    button.disabled = store.conflict;
    consent.checked = false;
    option.hidden =
      playing ||
      store.conflict ||
      (!!active && !fiction) ||
      primary.synthetic ||
      !store.persistent ||
      !countingAllowed();
    stop.hidden = !playing || !store.sharing || active.rounds.length === 12;
    if (!playing) {
      play.replaceChildren();
      if (location.hash === '#play') history.replaceState(null, '', '#intro');
      if (store.conflict) {
        notice.textContent =
          'Saved game unavailable. The edition changed or the saved game is damaged. Reset below to play again.';
        get<HTMLDetailsElement>('privacy').open = true;
      } else if (move) button.focus();
      return;
    }
    if (active.reveal) {
      read(pack, active, apply);
      if (!pack.synthetic) {
        const node = get('community');
        node.textContent = 'Checking shared guesses…';
        void (community ?? guesses(active.rounds.at(-1)!)).then((message) => {
          node.textContent = message;
        });
      }
    } else if (!active.current)
      play.replaceChildren(
        reviewing ? review(pack, active) : scorecard(pack, active, () => void apply('practice')),
      );
    else read(pack, active, apply);
    if (move) {
      const target = reviewing ? play.querySelector('a')! : play.querySelector('h2')!;
      if (!reviewing) target.tabIndex = -1;
      target.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }
  function route() {
    if (location.hash === '#review') return apply('resume');
    if (location.hash === '#play' && !store.conflict) return apply(store.state.active ? 'resume' : 'start');
    render(!room.hidden);
  }
  window.addEventListener('hashchange', route);
  await route();
}
