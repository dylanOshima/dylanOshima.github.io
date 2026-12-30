import type { HarmonographProps } from './props';
import './controls.css';

type Parameters = Pick<HarmonographProps, 'frequencies' | 'damping'>;

export function createControls(defaults: Parameters, update: (params: Parameters) => void) {
  const bar = document.createElement('div');
  bar.className = 'harmonograph-controls';

  function slider(name: string, initial: number, min: number, max: number, step: number) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(Math.min(min, initial));
    input.max = String(Math.max(max, initial));
    input.step = String(step);
    input.defaultValue = String(initial);
    const value = document.createElement('span');
    value.setAttribute('aria-hidden', 'true');
    value.textContent = input.value;
    input.addEventListener('input', () => {
      value.textContent = input.value;
      redraw();
    });
    label.append(name, input, value);
    bar.append(label);
    return input;
  }

  const frequencies = defaults.frequencies.map((f, i) => slider(`Frequency ${i + 1}`, f, -5, 5, 0.01));
  const damping = slider('Damping', defaults.damping, 0, 0.01, 0.0001);

  function redraw() {
    update({ frequencies: frequencies.map(input => input.valueAsNumber), damping: damping.valueAsNumber });
  }

  const reset = document.createElement('button');
  reset.type = 'button';
  reset.textContent = 'Reset';
  reset.addEventListener('click', () => {
    for (const input of [...frequencies, damping]) {
      input.value = input.defaultValue;
      input.nextElementSibling!.textContent = input.value;
    }
    redraw();
  });
  return { bar, reset };
}
