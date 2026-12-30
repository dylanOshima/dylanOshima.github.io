import { PublicPack } from '../../../skills/capture-writing-style/public.mjs';
import { type Action, type Pack, type Active, download } from './state';
import { Store } from './storage';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const play = get('play');
const sides = ['A', 'B'] as const;

function pair(a: string[], b: string[]) {
  const links = el('div');
  links.className = 'jumps';
  for (const id of ['A', 'B', 'choose']) {
    const link = el('a', id === 'choose' ? 'Choose' : 'Passage ' + id);
    link.href = '#' + id;
    links.append(link);
  }
  play.append(links);
  for (const side of sides) {
    const section = el('section');
    section.className = 'pair';
    const heading = el('h3', side);
    heading.id = side;
    heading.tabIndex = -1;
    section.append(heading, ...(side === 'A' ? a : b).map((p) => el('p', p)));
    play.append(section);
  }
}

function read(pack: Pack, active: Active, apply: (a: Action) => void) {
  const index = active.rounds.length;
  const row = active.order[index];
  const item = pack.items.find((i) => i.itemId === row.itemId)!;
  const robot = item.variants[row.arm].paragraphs;
  play.replaceChildren(el('h2', `${active.mode === 'practice' ? 'Practice · ' : ''}${index + 1} of 12`));
  if (row.robotSide === 'A') pair(robot, item.original);
  else pair(item.original, robot);
  play.append(get<HTMLTemplateElement>('choices').content.cloneNode(true));
  const form = play.querySelector('form')!;
  form.onsubmit = (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const confidence = Number(data.get('confidence'));
    const note = String(data.get('note')).trim();
    form.querySelector('button')!.disabled = true;
    apply({
      chosenSide: data.get('choice') as 'A' | 'B',
      recognised: data.has('recognised'),
      ...(confidence ? { confidence } : {}),
      ...(note ? { note } : {}),
    });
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
  const rows = active.rounds.map((r, index) => ({ r, index, hit: r.robotSide === r.chosenSide }));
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
    await (await fetch('/lab/reverse-turing-test/edition.json', { cache: 'no-store' })).json(),
  );
  const store = await Store.open(pack);
  const notice = get('notice');
  const intro = play.cloneNode(true) as HTMLElement;
  let busy = false;
  async function apply(action: Action | 'resume') {
    if (busy) return;
    busy = true;
    try {
      await store.apply(action);
      get<HTMLDetailsElement>('privacy').open = false;
      render(true);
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
  function render(move = false) {
    const active = store.state.active;
    notice.textContent = !store.persistent
      ? 'Storage unavailable. Changes last only in this tab. New views have unknown history.'
      : store.stale
        ? 'Another tab changed the game. Its saved progress is shown here.'
        : '';
    get('clear').hidden = !active && !store.state.seen;
    if (store.conflict) {
      play.replaceChildren(
        el('h2', 'Saved game unavailable'),
        el('p', 'The edition changed or the saved game is damaged. Reset below to play again.'),
      );
      get<HTMLDetailsElement>('privacy').open = true;
    } else if (active && !active.current) review(pack, active, apply);
    else if (active && move) read(pack, active, apply);
    else {
      play.replaceChildren(...Array.from(intro.children, (c) => c.cloneNode(true)));
      const button = get<HTMLButtonElement>('begin');
      button.textContent = active ? 'Resume' : 'Start';
      button.disabled = false;
      button.onclick = () => void apply(active ? 'resume' : 'start');
    }
    if (move) {
      const heading = play.querySelector('h2')!;
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: 'start' });
    }
  }
  render();
}
