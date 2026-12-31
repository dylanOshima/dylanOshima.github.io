// @vitest-environment happy-dom
import { afterEach, expect, test, vi } from 'vitest';
import { cards } from '../src/lib/reverse/cards';

const a = 'First line.\n\nSecond line.';
const b = 'Another <passage> entirely.';
afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test('both passages type together and choosing a label finishes both', () => {
  vi.useFakeTimers();
  const choose = vi.fn();
  const form = document.createElement('form');
  form.append(cards(a, b, choose));
  document.body.append(form);
  const inputs = form.querySelectorAll('input');
  expect([...inputs].map(i => [i.name, i.value, i.checked])).toEqual([
    ['choice', 'A', false], ['choice', 'B', false],
  ]);
  expect(inputs[1].getAttribute('aria-label')).toContain(b);
  vi.advanceTimersByTime(250);
  expect(form.querySelectorAll(".unwritten")).toHaveLength(2);
  for (const tail of form.querySelectorAll('.unwritten')) {
    expect(tail.textContent.length).toBeGreaterThan(0);
    expect(tail.textContent.length).toBeLessThan(a.length);
  }
  form.querySelectorAll('label')[1].click();
  expect(choose).toHaveBeenCalledExactlyOnceWith('B');
  expect(form.querySelector(':checked')).toBe(inputs[1]);
  expect(form.querySelector(".robot, .machine, [data-ink]")).toBeNull();
  expect(form.querySelector('.unwritten, button')).toBeNull();
});

test('skip completes the passages without selecting either', () => {
  const choose = vi.fn();
  const pair = cards(a, b, choose);
  pair.querySelector('button')!.click();
  expect(pair.querySelector('.unwritten, :checked')).toBeNull();
  expect(pair.textContent).toContain(b);
  expect(choose).not.toHaveBeenCalled();
});

test('reduced motion and review show complete text immediately', () => {
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
  expect(cards(a, b, vi.fn()).querySelector('button, .unwritten')).toBeNull();
  const pair = cards(a, b, vi.fn(), { chosenSide: 'A', robotSide: 'B' });
  expect(pair.querySelector('input, button, .unwritten')).toBeNull();
  expect(pair.textContent).toContain('A · Reference · Your choice');
  expect(pair.textContent).toContain('B · Robot');
  expect(pair.querySelector(".machine")?.textContent).toBe(b);
  expect(pair.querySelector(".scanning, [data-ink]")).toBeNull();
  expect(pair.textContent).toContain(a);
});

test.each(['A', 'B'] as const)('only robot %s scans, with one readable copy of each passage', robotSide => {
  const pair = cards(a, b, vi.fn(), { chosenSide: 'B', robotSide });
  const sheets = pair.querySelectorAll('.sheet');
  const robot = sheets[robotSide === 'A' ? 0 : 1];
  expect(pair.querySelector('.robot')).toBe(robot);
  expect(pair.querySelector('.chosen')).toBe(sheets[1]);
  expect([...pair.querySelectorAll('.handwriting')].map(node => node.textContent)).toEqual([a, b]);
  expect(pair.querySelectorAll('.machine')).toHaveLength(1);
  expect(robot.querySelector('.machine')?.textContent).toBe(robotSide === 'A' ? a : b);
  expect(robot.querySelector('.scanning')?.getAttribute('data-ink')).toBe(robotSide === 'A' ? a : b);
  expect(pair.querySelector('[aria-live], .machine[aria-hidden]')).toBeNull();
});
