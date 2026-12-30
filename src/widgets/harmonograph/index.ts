import { color } from '../../../brand/tokens/tokens.json';
import { Harmonograph, generatePendulumParams } from './model';
import { createControls } from './controls';
import type { HarmonographProps } from './props';

const NUM_POINTS = 10000;
const AMPLITUDES = [320, 150, 200];
const PHASES = [0.0101, 0.0731, 0.00134];

function createModel({ frequencies, damping }: Pick<HarmonographProps, 'frequencies' | 'damping'>) {
  const xParams = frequencies.map((f, i) =>
    generatePendulumParams(f, PHASES[i % PHASES.length]!, AMPLITUDES[i % AMPLITUDES.length]!, damping),
  );
  // y pendulums are slightly detuned so the figure is not degenerate
  const yParams = frequencies.map((f, i) =>
    generatePendulumParams(f + (i === 1 ? 0.01 : 0), PHASES[i % PHASES.length]!, AMPLITUDES[(i + 1) % AMPLITUDES.length]!, damping),
  );
  return new Harmonograph(xParams, yParams);
}

export function mount(el: HTMLElement, props: HarmonographProps): () => void {
  const canvas = document.createElement('canvas');
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = `${props.height}px`;
  if (props.controls) canvas.className = 'harmonograph-canvas';
  el.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return () => {};
  }

  let model = createModel(props);

  let t = 1;
  let raf: number | undefined;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let paused = motion.matches;
  let pause: HTMLButtonElement | undefined;

  const size = () => {
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.floor(rect.width));
    canvas.height = Math.max(1, Math.floor(rect.height));
  };

  const draw = () => {
    const { width, height } = canvas;
    const cx = width / 2;
    const cy = height / 2;
    const dim = Math.min(width, height);
    const scale = (1.45 * dim) / (800 * Math.abs(Math.sin(0.0008 * t + 2)) + 400) / 2;
    ctx.clearRect(0, 0, width, height);
    ctx.beginPath();
    for (let i = 0; i < NUM_POINTS; i++) {
      const x = cx + scale * model.getX(i, t);
      const y = cy + scale * model.getY(i, t);
      if (i <= 1) ctx.moveTo(cx, cy);
      else ctx.lineTo(x, y);
    }
    const gradient = ctx.createRadialGradient(cx, cy, 20, cx, cy, dim / 2);
    gradient.addColorStop(0, color.violet);
    gradient.addColorStop(0.45, color.coral);
    gradient.addColorStop(1, color.amber);
    ctx.strokeStyle = gradient;
    ctx.globalAlpha = 0.3;
    ctx.stroke();
  };

  const tick = () => {
    raf = undefined;
    if (paused) return;
    if (t >= NUM_POINTS) {
      setPaused(true);
      return;
    }
    t += 1;
    draw();
    raf = requestAnimationFrame(tick);
  };
  const start = () => {
    if (raf === undefined && !paused) raf = requestAnimationFrame(tick);
  };

  const setPaused = (value: boolean) => {
    paused = value;
    if (pause) pause.textContent = paused ? 'Play' : 'Pause';
    if (!paused) {
      if (t >= NUM_POINTS) t = 0;
      start();
    }
  };
  const onMotionChange = () => {
    if (motion.matches || !props.controls) setPaused(motion.matches);
  };
  motion.addEventListener('change', onMotionChange);

  size();
  draw();

  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { size(); draw(); }) : undefined;
  observer?.observe(canvas);

  let bar: HTMLElement | undefined;
  if (props.controls) {
    const controls = createControls(props, params => {
      model = createModel(params);
      draw();
    });
    bar = controls.bar;
    pause = document.createElement('button');
    pause.type = 'button';
    pause.addEventListener('click', () => setPaused(!paused));
    const save = document.createElement('button');
    save.type = 'button';
    save.textContent = 'Save PNG';
    save.addEventListener('click', () => {
      const a = document.createElement('a');
      a.download = 'harmonograph.png';
      a.href = canvas.toDataURL();
      a.click();
    });
    bar.append(pause, controls.reset, save);
    el.appendChild(bar);
  }

  setPaused(paused);

  return () => {
    motion.removeEventListener('change', onMotionChange);
    paused = true;
    if (raf !== undefined) cancelAnimationFrame(raf);
    observer?.disconnect();
    canvas.remove();
    bar?.remove();
  };
}
