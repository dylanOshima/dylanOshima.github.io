import { bindConfidence } from './confidence';
import { countingAllowed, showGuesses } from './community';
import { cards } from './cards';
import { PublicPack } from '../../../skills/capture-writing-style/public.mjs';
import { type Action, type Pack, type Active, download, canShare } from './state';
import { Store } from './storage';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const play = get('stage');
const sides = ['A', 'B'] as const;

function read(pack: Pack, active: Active, apply: (a: Action, share?: boolean) => void) {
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
      ' · ', item.authorName, ' · ', source, ' · ', item.locator,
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
  if (pack.synthetic || !canShare(active) || !countingAllowed()) get('share').remove();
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
    apply(
      {
        chosenSide: data.get('choice') as 'A' | 'B',
        recognised: data.has('recognised'),
        ...(confidence ? { confidence } : {}),
        ...(note ? { note } : {}),
      },
      canShare(active) && data.has('share'),
    );
  };
}

function review(pack: Pack, active: Active, apply: (a: Action) => void) {
  const result = download(pack, active);
  const { game, primary, sensitivity } = result.scores;
  const practice = active.mode === 'practice';
  play.replaceChildren(
    el(
      'h2',
      `${practice ? 'Practice · ' : ''}You spotted the robot ${game.hits} ${game.hits === 1 ? 'time' : 'times'} out of 12.`,
    ),
    el('p', 'Random guessing averages 50%, or six out of twelve.'),
    el('h3', 'Your calls'),
  );
  const rows = active.rounds.map((r, index) => ({
    r,
    index,
    hit: r.robotSide === r.chosenSide,
  }));
  for (const { r, index, hit } of rows.sort((a, b) => Number(a.hit) - Number(b.hit))) {
    const item = pack.items.find((i) => i.itemId === r.itemId)!;
    const entry = el('details');
    entry.append(
      el(
        'summary',
        `${index + 1} · ${hit ? 'Spotted' : 'Missed'} · You chose ${r.chosenSide}${r.note ? ' — ' + r.note : ''}`,
      ),
      el(
        'p',
        `Robot ${r.robotSide} · ${r.confidence ? r.confidence + '% confidence' : 'Confidence unset'} · ${r.recognised ? 'Recognised' : 'Unrecognised'} · Exposure ${r.exposure}`,
      ),
    );
    for (const side of sides) {
      const generated = side === r.robotSide;
      entry.append(
        el('h3', side + ' · ' + (generated ? 'Robot' : pack.synthetic ? 'Synthetic reference' : 'Human')),
        ...(generated ? item.variants[r.arm].paragraphs : item.original).map((p) => el('p', p)),
      );
    }
    const source = el('a', item.title);
    source.href = item.url;
    entry.append(
      source,
      el('small', [item.authorName, item.edition, item.locator, item.attribution, item.rights].join(' · ')),
      el(
        'small',
        pack.model +
          ' · ' +
          (r.arm === 'brief' ? 'Brief only' : 'Brief, examples and profile') +
          ' · ' +
          pack.methodNotes,
      ),
    );
    play.append(entry);
  }
  const save = el('button', 'Download JSON');
  save.onclick = () => {
    const link = el('a');
    link.download = 'reverse-' + active.sessionId + '.json';
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  };
  const replay = el('button', 'Replay as practice');
  replay.className = 'quiet';
  replay.onclick = () => {
    if (confirm('Replace these results with a practice game?')) apply('practice');
  };
  play.append(
    el('p', 'Your download includes notes and answers. Replay replaces these results.'),
    save,
    replay,
    el('h2', 'Detection by method'),
    el(
      'p',
      'The primary comparison counts first views in available local history, including recognised passages. Practice, repeats and unknown history are excluded.',
    ),
  );
  const format = (s: { total: number; hits: number }) =>
    s.total ? `${s.hits}/${s.total} (${((100 * s.hits) / s.total).toFixed(1)}%)` : 'No eligible rounds';
  for (const [label, stats] of [
    ['All rounds', game],
    ['Primary', primary],
    ['Without recognised passages', sensitivity],
  ] as const) {
    play.append(el('h3', label));
    for (const arm of ['brief', 'profile'] as const) {
      const s = stats[arm];
      play.append(
        el('p', (arm === 'brief' ? 'Brief only' : 'Examples and profile') + ' · ' + format(s)),
        el(
          'small',
          stats === sensitivity
            ? `Excluded ${primary[arm].recognised} recognised`
            : `${s.recognised} recognised · ${s.repeat} repeat · ${s.unknown} unknown`,
        ),
        el(
          'small',
          s.authors
            .map((a) => pack.items.find((i) => i.authorId === a.authorId)!.authorName + ' ' + format(a))
            .join(' · '),
        ),
      );
    }
    if (stats.delta !== undefined)
      play.append(
        el(
          'p',
          `Brief minus profile · ${stats.delta > 0 ? '+' : ''}${Number(stats.delta.toFixed(1))} percentage points`,
        ),
      );
  }
  play.append(
    el(
      'p',
      'Positive means you spotted fewer robots with examples and a profile. One answer in six moves the rate by 16.7 points. Different passages, familiarity, factual clues and luck all matter. Missing a robot tells us little about how closely it matched a voice.',
    ),
  );
}

export async function start() {
  const pack = PublicPack.parse(
    await (
      await fetch('/lab/reverse-turing-test/edition.json', {
        cache: 'no-store',
      })
    ).json(),
  );
  const store = await Store.open(pack);
  const notice = get('notice');
  const room = get('play');
  const intro = get('intro');
  const button = get<HTMLButtonElement>('begin');
  button.onclick = () => { location.hash = 'play'; };
  let busy = false;
  async function apply(action: Action | 'resume', share = false) {
    if (busy) return;
    busy = true;
    try {
      const before = store.state.active;
      const optedIn = share && typeof action === 'object' && !!before && canShare(before);
      await store.apply(action);
      get<HTMLDetailsElement>('privacy').open = false;
      render(true, optedIn && store.persistent && !store.stale);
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
  function render(move = false, optedIn = false) {
    const active = store.state.active;
    notice.textContent = !store.persistent
      ? 'Storage unavailable. Changes last only in this tab. New views have unknown history.'
      : store.stale
        ? 'Another tab changed the game. Its saved progress is shown here.'
        : '';
    get('clear').hidden = !active && !store.state.seen;
    const playing = location.hash === '#play' && !!active && !store.conflict;
    room.hidden = !playing;
    intro.hidden = playing;
    button.textContent = active ? 'Resume' : 'Start';
    button.disabled = store.conflict;
    if (!playing) {
      play.replaceChildren();
      if (location.hash === '#play') history.replaceState(null, '', '#intro');
      if (store.conflict) {
        notice.textContent = 'Saved game unavailable. The edition changed or the saved game is damaged. Reset below to play again.';
        get<HTMLDetailsElement>('privacy').open = true;
      } else if (move) button.focus();
      return;
    }
    if (active.reveal) {
      read(pack, active, apply);
      if (!pack.synthetic) void showGuesses(get('community'), active.rounds.at(-1)!, optedIn);
    } else if (!active.current) review(pack, active, apply);
    else read(pack, active, apply);
    if (move) {
      const heading = play.querySelector('h2')!;
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }
  function route() {
    if (location.hash === '#play' && !store.conflict)
      return apply(store.state.active ? 'resume' : 'start');
    render(!room.hidden);
  }
  window.addEventListener('hashchange', route);
  await route();
}
