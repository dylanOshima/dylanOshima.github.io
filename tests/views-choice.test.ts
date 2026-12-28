// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';
import { expect, it } from 'vitest';
import * as choiceModule from '../src/lib/views/choice';

it('does what the button says when another tab changed the choice first', () => {
  const page = readFileSync('src/pages/privacy.astro', 'utf8');
  const script = /<script>([\s\S]*?)<\/script>/.exec(page)![1]!.replace(/import .*;/, '');
  document.body.innerHTML = '<div class="views" hidden><p id="views-state"></p><button id="views-choice"></button></div>';
  localStorage.clear();
  const code = transformSync(script, { loader: 'ts' }).code;
  new Function('asksNotToTrack', 'choice', 'choose', code)(choiceModule.asksNotToTrack, choiceModule.choice, choiceModule.choose);
  const button = document.querySelector('button')!;
  expect(button.textContent).toBe('Don’t count my views');

  // Another tab says no, and this one has not noticed.
  choiceModule.choose('no');
  button.click();
  expect(choiceModule.choice()).toBe('no');
  expect(button.textContent).toBe('Count my views');

  // Another tab says yes, and this one is told.
  choiceModule.choose('yes');
  window.dispatchEvent(new Event('storage'));
  expect(button.textContent).toBe('Don’t count my views');
  button.click();
  button.click();
  expect(choiceModule.choice()).toBe('yes');
});
