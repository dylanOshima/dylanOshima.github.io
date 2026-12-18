import type { TextTransitionProps } from './props';

/** Builds a word as a wrapper span containing one span per letter. */
export function initializeElement(text: string): HTMLElement {
  const wrapper = document.createElement('span');
  wrapper.className = 'text-transition-word';
  for (const c of text) {
    const letter = document.createElement('span');
    letter.textContent = c;
    letter.className = 'text-transition-letter';
    letter.style.opacity = '0';
    wrapper.appendChild(letter);
  }
  return wrapper;
}

export function mount(el: HTMLElement, props: TextTransitionProps): () => void {
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let index = 0;
  let current: HTMLElement | undefined;

  const show = () => {
    const next = initializeElement(props.words[index % props.words.length]!);
    current?.remove();
    current = next;
    el.appendChild(next);
    Array.from(next.children).forEach((child, i) => {
      const id = setTimeout(() => {
        timers.delete(id);
        (child as HTMLElement).style.opacity = '1';
      }, i * props.stagger);
      timers.add(id);
    });
    index += 1;
  };

  show();
  const loop = props.words.length > 1 ? setInterval(show, props.interval) : undefined;

  return () => {
    if (loop !== undefined) clearInterval(loop);
    timers.forEach(clearTimeout);
    timers.clear();
    current?.remove();
  };
}
