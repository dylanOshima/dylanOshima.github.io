// @vitest-environment happy-dom
import { expect, test } from 'vitest';
import { bindConfidence } from '../src/lib/reverse/confidence';

test('confidence stays optional until an explicit choice, including the minimum', () => {
  const form = document.createElement('form');
  form.innerHTML = '<input type="range" min="50" max="100" step="5" value="50" name="confidence"><output></output>';
  const input = form.querySelector('input')!;
  const output = form.querySelector('output')!;
  const value = bindConfidence(input, output);
  input.focus();
  expect(value()).toBeUndefined();
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }));
  expect(value()).toBe(50);
  expect(output.textContent).toContain('I guess?');
  const phrases = new Set<string>();
  for (let n = 50; n <= 100; n += 5) {
    input.value = String(n);
    input.dispatchEvent(new Event('input'));
    expect(value()).toBe(n);
    expect(input.getAttribute('aria-valuetext')).toBe(output.textContent);
    phrases.add(output.textContent!.replace(/\d+/g, ''));
  }
  expect(phrases.size).toBe(11);
  expect(output.textContent).toContain('Super obvious');
  input.value = '50';
  input.click();
  expect(value()).toBe(50);
});
