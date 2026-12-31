import { curveSvg } from './curve';

export function mountCurve(image: HTMLImageElement) {
  const svg = curveSvg(Math.random() * 10000);
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const home = image.dataset.curve === 'home';
  const halfCycle = home ? 3600 : 10000;
  image.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
  if (!Element.prototype.animate) return;

  // Only the local model supplies markup.
  const drawing = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  const path = drawing.querySelector('path');
  if (!path) return;
  path.style.strokeDasharray = '1';
  drawing.setAttribute('aria-hidden', 'true');
  const frame = document.createElement('div');
  frame.className = 'curve-frame';
  image.replaceWith(frame);
  frame.append(image, drawing);

  let loop: Animation | undefined;
  let draw: Animation | undefined;

  function startLoop(fromFinished = false) {
    if (!motion.matches || document.hidden || draw || loop) return;
    loop = path!.animate([
      { strokeDashoffset: home ? '0.8' : '0.4' },
      { strokeDashoffset: '0', offset: 0.84 },
      { strokeDashoffset: '0' },
    ], { duration: halfCycle, easing: 'ease-in-out', iterations: Infinity, direction: 'alternate' });
    // The replay ends on the full trace, at the loop's reversal.
    if (fromFinished) loop.currentTime = halfCycle;
  }

  function stopDraw() {
    if (!draw) return;
    draw.onfinish = null;
    draw.cancel();
    draw = undefined;
  }

  function replay() {
    if (!motion.matches || document.hidden) return;
    const current = getComputedStyle(path!).strokeDashoffset || '0';
    stopDraw();
    loop?.cancel();
    loop = undefined;
    draw = path!.animate([
      { strokeDashoffset: current, easing: 'ease-in-out' },
      { strokeDashoffset: '0.94', offset: 0.24, easing: 'ease-out' },
      { strokeDashoffset: '0' },
    ], { duration: 1400 });
    draw.onfinish = () => {
      draw = undefined;
      startLoop(true);
    };
  }

  function suspend() {
    stopDraw();
    loop?.pause();
  }

  function update() {
    if (!motion.matches) {
      stopDraw();
      loop?.cancel();
      loop = undefined;
    } else if (document.hidden) {
      suspend();
    } else if (loop) {
      loop.play();
    } else {
      startLoop(true);
    }
  }

  if (home) {
    frame.addEventListener('pointerenter', (event) => {
      if (event.pointerType !== 'touch') replay();
    });
    frame.parentElement?.querySelector('a')?.addEventListener('focus', replay);
  }
  startLoop();

  motion.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
  window.addEventListener('pagehide', suspend);
  window.addEventListener('pageshow', update);
}
