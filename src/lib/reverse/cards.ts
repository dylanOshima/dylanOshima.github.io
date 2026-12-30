import '../../styles/robot-reveal.css';

type Side = 'A' | 'B';

export function cards(
  a: string,
  b: string,
  onChoose: (side: Side) => void,
  reveal?: { robotSide: Side; chosenSide: Side },
): HTMLElement {
  const grid = document.createElement('div');
  grid.className = 'passages';
  const motion = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const animate = !reveal && motion;
  const skip = document.createElement('button');
  const updates: ((fraction: number) => void)[] = [];
  let frame: number;

  function finish() {
    if (!updates.length) return;
    cancelAnimationFrame(frame);
    for (const update of updates.splice(0)) update(1);
    if (document.activeElement === skip) grid.querySelector('input')?.focus();
    skip.remove();
  }

  for (const side of ['A', 'B'] as const) {
    const passage = side === 'A' ? a : b;
    const sheet = document.createElement(reveal ? 'div' : 'label');
    sheet.className = 'sheet';
    const heading = document.createElement('strong');
    heading.textContent = side;
    const body = document.createElement('span');
    body.className = 'handwriting';
    body.textContent = passage;
    if (reveal) {
      heading.textContent += side === reveal.robotSide ? ' · Robot' : ' · Reference';
      if (side === reveal.robotSide) {
        sheet.classList.add('robot');
        const machine = document.createElement('span');
        machine.className = 'machine';
        machine.textContent = passage;
        body.replaceChildren(machine);
        if (motion) {
          body.classList.add('scanning');
          body.dataset.ink = passage;
        }
      }
      if (side === reveal.chosenSide) {
        heading.textContent += ' · Your choice';
        sheet.classList.add('chosen');
      }
    } else {
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'choice';
      radio.value = side;
      radio.required = true;
      radio.setAttribute('aria-label', side + '. ' + passage);
      body.setAttribute('aria-hidden', 'true');
      radio.onchange = () => {
        finish();
        onChoose(side);
      };
      heading.prepend(radio);
    }
    if (animate) {
      // Keep the unwritten suffix in flow so wrapping stays stable.
      const ink = document.createTextNode('');
      const tail = document.createElement('span');
      tail.className = 'unwritten';
      tail.textContent = passage;
      body.replaceChildren(ink, tail);
      updates.push((fraction) => {
        const end = Math.floor(passage.length * fraction);
        ink.data = passage.slice(0, end);
        if (fraction === 1) tail.remove();
        else tail.textContent = passage.slice(end);
      });
    }
    sheet.append(heading, body);
    grid.append(sheet);
  }

  if (animate) {
    skip.type = 'button';
    skip.className = 'quiet skip-typing';
    skip.textContent = 'Skip typing';
    skip.onclick = finish;
    grid.prepend(skip);
    const start = performance.now();
    function tick(now: number) {
      const fraction = (now - start) / 1800;
      if (fraction >= 1 || !grid.isConnected) return finish();
      for (const update of updates) update(fraction);
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }
  return grid;
}
