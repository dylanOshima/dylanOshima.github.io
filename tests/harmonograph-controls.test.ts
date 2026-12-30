// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { mount } from '../src/widgets/harmonograph';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('redraws edited frequencies and damping while paused and restores the original curve on reset', () => {
  const frame = vi.fn();
  vi.stubGlobal('requestAnimationFrame', frame);
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  vi.spyOn(motion, 'matches', 'get').mockReturnValue(true);
  vi.spyOn(window, 'matchMedia').mockReturnValue(motion);
  let point: number[] = [];
  const stroke = vi.fn();
  const ctx = {
    clearRect() {}, beginPath() {}, moveTo() {}, stroke,
    lineTo(x: number, y: number) { point = [x, y]; },
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  const el = document.createElement('div');
  const dispose = mount(el, { frequencies: [2, 3.01], damping: 0.002, height: 360, controls: true });
  const initial = point;
  const inputs = [...el.querySelectorAll('input')];
  expect(inputs.map(input => input.value)).toEqual(['2', '3.01', '0.002']);
  for (const [i, value] of ['1.5', '4', '0.0001'].entries()) {
    const previous = point;
    inputs[i].value = value;
    inputs[i].dispatchEvent(new Event('input'));
    expect(point).not.toEqual(previous);
  }
  el.querySelectorAll('button')[1].click();
  expect(inputs.map(input => input.value)).toEqual(['2', '3.01', '0.002']);
  expect(point).toEqual(initial);
  expect(stroke).toHaveBeenCalledTimes(5);
  expect(frame).not.toHaveBeenCalled();
  dispose();
  expect(el.children).toHaveLength(0);
});
