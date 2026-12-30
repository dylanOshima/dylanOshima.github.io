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
  const animate = vi.fn(() => ({
    pause: vi.fn(), play: vi.fn(), cancel: vi.fn(),
    currentTime: 0, onfinish: null as (() => void) | null,
  }));
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
  const image = document.createElement('img');
  image.dataset.curve = mode;
  const caption = document.createElement('a');
  caption.href = '/lab/harmonograph-playground/';
  document.body.append(image, caption);
  mountCurve(image);
  return {
    image, caption, animate,
    latest: () => animate.mock.results.at(-1)!.value,
    enter(pointerType = 'mouse') {
      image.parentElement!.dispatchEvent(new PointerEvent('pointerenter', { pointerType }));
    },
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
  const { latest, animate, visibility } = setup('home');
  const animation = latest();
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
  const { animate, latest, preference } = setup('home', false);
  const path = document.querySelector('path');
  expect(path).toBeTruthy();
  expect(animate).not.toHaveBeenCalled();
  preference(true);
  preference(false);
  expect(latest().cancel).toHaveBeenCalled();
  preference(true);
  expect(animate).toHaveBeenCalledTimes(2);
  expect(document.querySelector('path')).toBe(path);
});

it('replaces an interrupted Home replay and returns to the full-trace reversal', () => {
  const { caption, latest, enter, animate } = setup('home');
  const loop = latest();
  enter();
  expect(loop.cancel).toHaveBeenCalledOnce();
  const first = latest();
  enter();
  expect(first.cancel).toHaveBeenCalledOnce();
  expect(first.onfinish).toBeNull();
  latest().onfinish!();
  expect(latest().currentTime).toBe(3600);
  caption.focus();
  expect(animate).toHaveBeenCalledTimes(5);
  latest().onfinish!();
  expect(latest().currentTime).toBe(3600);
});

it('ends the Work entrance when hidden and only draws again on hover', () => {
  const { latest, visibility, animate, enter } = setup('work');
  expect(animate).toHaveBeenCalledOnce();
  visibility(true);
  expect(latest().cancel).toHaveBeenCalledOnce();
  visibility(false);
  expect(animate).toHaveBeenCalledOnce();
  enter();
  latest().onfinish!();
  expect(animate).toHaveBeenCalledTimes(2);
});

it.each(['home', 'work', 'still'])('ignores touch and reduced motion on %s', (mode) => {
  const { enter, caption, animate, preference, latest } = setup(mode, false);
  enter();
  caption.focus();
  expect(animate).not.toHaveBeenCalled();
  preference(true);
  enter('touch');
  expect(animate).toHaveBeenCalledTimes(mode === 'home' ? 1 : 0);
  enter();
  const replay = latest();
  preference(false);
  expect(replay.cancel).toHaveBeenCalledOnce();
  expect(replay.onfinish).toBeNull();
});

it('leaves reading pages still between repeated entries', () => {
  const { enter, animate, latest } = setup('still');
  expect(animate).not.toHaveBeenCalled();
  enter();
  latest().onfinish!();
  enter();
  latest().onfinish!();
  expect(animate).toHaveBeenCalledTimes(2);
});
