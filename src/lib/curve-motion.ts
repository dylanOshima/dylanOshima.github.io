import { curveSource, curveSvg } from './curve';

export function mountCurve(image: HTMLImageElement) {
  const svg = curveSvg(Math.random() * 10000);
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const mode = image.dataset.curve;
  const drawOnce = mode === 'work' && motion.matches && !document.hidden;
  image.src = curveSource(svg, drawOnce);

  if (drawOnce) {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const finish = () => {
      controller.abort();
      image.src = curveSource(svg, false);
    };
    motion.addEventListener('change', finish, options);
    document.addEventListener('visibilitychange', finish, options);
    window.addEventListener('pagehide', finish, options);
  }

  if (mode !== 'home' || !Element.prototype.animate) return;

  // Only the local model supplies markup.
  const drawing = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  const path = drawing.querySelector('path');
  if (!path) return;
  drawing.setAttribute('aria-hidden', 'true');
  const frame = document.createElement('div');
  frame.className = 'curve-frame';
  image.replaceWith(frame);
  frame.append(image, drawing);

  let loop: Animation | undefined;
  function update() {
    if (!motion.matches) {
      loop?.cancel();
      loop = undefined;
      return;
    }
    if (document.hidden) {
      loop?.pause();
      return;
    }
    if (loop) {
      loop.play();
      return;
    }
    // Leave a few turns visible at the reversal and linger on the finished figure.
    loop = path!.animate([
      { strokeDasharray: '1', strokeDashoffset: '0.8' },
      { strokeDasharray: '1', strokeDashoffset: '0', offset: 0.84 },
      { strokeDasharray: '1', strokeDashoffset: '0' },
    ], { duration: 3600, easing: 'ease-in-out', iterations: Infinity, direction: 'alternate' });
  }

  motion.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
  window.addEventListener('pagehide', () => loop?.pause());
  window.addEventListener('pageshow', update);
  update();
}
