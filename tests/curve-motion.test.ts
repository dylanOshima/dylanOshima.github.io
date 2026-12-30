// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { mountCurve } from '../src/lib/curve-motion';

const originalAnimate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');

afterEach(() => {
  if (originalAnimate) Object.defineProperty(Element.prototype, 'animate', originalAnimate);
  else Reflect.deleteProperty(Element.prototype, 'animate');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

function setup(mode: string, allowed = true) {
  const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
  const matches = vi.spyOn(motion, 'matches', 'get').mockReturnValue(allowed);
  vi.stubGlobal('matchMedia', () => motion);
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  const animation = { pause: vi.fn(), play: vi.fn(), cancel: vi.fn() };
  const animate = vi.fn(() => animation);
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
  const image = document.createElement('img');
  image.dataset.curve = mode;
  document.body.append(image);
  mountCurve(image);
  return {
    image, animation, animate,
    visibility(value: boolean) {
      hidden.mockReturnValue(value);
      document.dispatchEvent(new Event('visibilitychange'));
    },
    preference(value: boolean) {
      matches.mockReturnValue(value);
      motion.dispatchEvent(new Event('change'));
    },
  };
}

it('resumes the same loop on return', () => {
  const { animation, animate, visibility } = setup('home');
  expect(animate).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ duration: 3600, iterations: Infinity, direction: 'alternate' }));
  visibility(true);
  expect(animation.pause).toHaveBeenCalled();
  visibility(false);
  expect(animation.play).toHaveBeenCalledTimes(1);
  window.dispatchEvent(new Event('pagehide'));
  expect(animation.pause).toHaveBeenCalledTimes(2);
  window.dispatchEvent(new Event('pageshow'));
  expect(animation.play).toHaveBeenCalledTimes(2);
  expect(animate).toHaveBeenCalledTimes(1);
});

it('shows the whole trace at reduced motion and restores motion on the same path', () => {
  const { animate, animation, preference } = setup('home', false);
  const path = document.querySelector('path');
  expect(path).toBeTruthy();
  expect(animate).not.toHaveBeenCalled();
  preference(true);
  preference(false);
  expect(animation.cancel).toHaveBeenCalled();
  preference(true);
  expect(animate).toHaveBeenCalledTimes(2);
  expect(document.querySelector('path')).toBe(path);
});

it('finishes Work once on interruption without restarting', () => {
  const { image, visibility } = setup('work');
  const initial = decodeURIComponent(image.src);
  expect(initial).toContain('animation: draw');
  visibility(true);
  visibility(false);
  expect(decodeURIComponent(image.src)).toBe(initial.replace(/<style>.*?<\/style>/s, ''));
});

it.each([['work', false], ['still', true]] as const)('keeps %s static', (mode, allowed) => {
  const { image, animate } = setup(mode, allowed);
  expect(decodeURIComponent(image.src)).not.toContain('animation');
  expect(animate).not.toHaveBeenCalled();
});
