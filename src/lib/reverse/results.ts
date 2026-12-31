import { download, type Pack, type Active } from './state';
import '../../styles/reverse-results.css';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

export function describeHits(authors: { name: string; hits: number }[]) {
  const scores = authors.map((a) => a.hits);
  const best = Math.max(...scores);
  const leaders = authors.filter((a) => a.hits === best).map((a) => a.name);
  if (!best) return 'No imitations spotted this time.';
  if (scores.reduce((sum, n) => sum + n, 0) === 12) return 'Every imitation spotted this time.';
  if (leaders.length === authors.length) return 'Even across all ' + authors.length + ' writers.';
  if (authors.length === 6) {
    const count = best === 2 ? 'both imitations' : 'one imitation';
    return 'You spotted ' + count + ' for ' + leaders.length + ' of ' + authors.length + ' writers.';
  }
  return 'You spotted the most imitations of ' + leaders.join(' and ') + '.';
}

export function scorecard(pack: Pack, active: Active, practice: () => void) {
  const result = download(pack, active);
  const save = el('button', 'Download JSON');
  save.className = 'quiet';
  save.onclick = () => {
    const link = el('a');
    link.download = 'writer-detector-' + active.sessionId + '.json';
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  };
  const replay = el('button', 'Replay as practice');
  replay.className = 'quiet';
  replay.onclick = () => {
    if (confirm('Replace these results with a practice game?')) practice();
  };
  const authors = [...new Map(pack.items.map((i) => [i.authorId, i.authorName]))].map(([id, name]) => {
    const rounds = active.rounds.filter((r) => r.authorId === id);
    return { name, hits: rounds.filter(spotted).length, total: rounds.length };
  });
  const hits = result.scores.game.hits;
  const insight = el('p', describeHits(authors));
  insight.className = 'insight';
  const card = el('section');
  card.id = 'scorecard';
  const paper = el('div');
  paper.className = 'sheet';
  const heading = el('h2', (active.mode === 'practice' ? 'Practice · ' : '') + 'Robots spotted');
  heading.append(el('span', hits + ' / 12'));
  const tally = el('ol');
  tally.className = 'tally';
  active.rounds.forEach((r, i) => {
    const letter = el('li');
    letter.setAttribute('aria-label', label(r, i));
    letter.title = label(r, i);
    letter.style.animationDelay = i * 65 + 'ms';
    letter.className = spotted(r) ? 'hit' : 'miss';
    tally.append(letter);
  });
  const list = el('ul');
  list.className = 'authors';
  for (const a of authors) {
    const row = el('li', a.name + ' ');
    row.append(el('b', a.hits + ' / ' + a.total));
    list.append(row);
  }
  paper.append(heading, tally, insight, list);
  const link = el('a', 'Review rounds');
  link.href = '#review';
  const actions = el('div');
  actions.append(link, save, replay);
  card.append(
    paper,
    actions,
    el('p', 'JSON includes your notes and answers. Replay replaces these results.'),
  );
  return card;
}

type Round = Active['rounds'][number];
const spotted = (r: Round) => r.chosenSide === r.robotSide;
const label = (r: Round, i: number) => 'Round ' + (i + 1) + ' · ' + (spotted(r) ? 'Spotted' : 'Missed');

export function review(pack: Pack, active: Active) {
  const page = el('section');
  page.id = 'review';
  const back = el('a', 'Back to results');
  back.href = '#play';
  const nav = el('nav');
  nav.setAttribute('aria-label', 'Review rounds');
  const prev = el('button', 'Previous');
  const next = el('button', 'Next');
  const title = el('h2');
  title.setAttribute('aria-live', 'polite');
  const controls = el('div');
  controls.append(prev, title, next);
  const article = el('article');
  page.append(back, nav, controls, article);
  let index = 0;
  const buttons = active.rounds.map((r, i) => {
    const button = el('button', String(i + 1));
    button.className = 'quiet';
    button.append(el('span', spotted(r) ? '✓' : '×'));
    button.setAttribute('aria-label', label(r, i));
    button.onclick = () => show(i);
    button.onkeydown = (e) => {
      const target = (
        { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: active.rounds.length - 1 } as Record<
          string,
          number
        >
      )[e.key];
      if (buttons[target]) {
        e.preventDefault();
        buttons[target].focus();
        show(target);
      }
    };
    nav.append(button);
    return button;
  });
  prev.onclick = () => show(index - 1);
  next.onclick = () => show(index + 1);
  function show(i: number) {
    const r = active.rounds[i];
    if (!r) return;
    buttons[index].removeAttribute('aria-current');
    buttons[i].setAttribute('aria-current', 'step');
    index = i;
    prev.setAttribute('aria-disabled', String(i === 0));
    next.setAttribute('aria-disabled', String(i === buttons.length - 1));
    title.textContent = (active.mode === 'practice' ? 'Practice · ' : '') + label(r, i);
    const item = pack.items.find((item) => item.itemId === r.itemId)!;
    const pair = el('div');
    pair.className = 'passages';
    for (const side of ['A', 'B']) {
      const robot = side === r.robotSide;
      const sheet = el('section');
      sheet.className = 'sheet';
      sheet.append(
        el(
          'h3',
          side + ' · ' + (robot ? 'Robot' : pack.synthetic ? 'Synthetic reference' : 'Human original'),
        ),
        ...(robot ? item.variants[r.arm].paragraphs : item.original).map((p) => el('p', p)),
      );
      pair.append(sheet);
    }
    const source = el('a', item.title);
    source.href = item.url;
    const citation = el('p', item.authorName + ' · ');
    citation.append(source, ' · ' + [item.edition, item.locator, item.attribution, item.rights].join(' · '));
    const note = el('details');
    if (r.note) note.append(el('summary', 'Your note'), el('p', r.note));
    article.replaceChildren(
      el(
        'p',
        [
          'You chose ' + r.chosenSide,
          'Robot ' + r.robotSide,
          r.confidence ? r.confidence + '% confidence' : 'Confidence unset',
          r.recognised ? 'Recognised' : 'Unrecognised',
          'Exposure: ' + r.exposure,
        ].join(' · '),
      ),
      r.note ? note : el('p', 'No note saved'),
      pair,
      citation,
      el(
        'p',
        [pack.model, r.arm === 'brief' ? 'Brief only' : 'Brief, examples and profile', pack.methodNotes].join(
          ' · ',
        ),
      ),
    );
  }
  show(0);
  return page;
}
