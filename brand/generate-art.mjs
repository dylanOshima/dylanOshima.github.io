// Run with Node 22: node --experimental-transform-types brand/generate-art.mjs
import { writeFileSync } from 'node:fs';
import { Harmonograph, generatePendulumParams } from '../src/widgets/harmonograph/model.ts';
import tokens from './tokens/tokens.json' with { type: 'json' };

const frequencies = [-3, 2, 4.01];
const phases = [0.0101, 0.0731, 0.00134];
const amplitudes = [320, 150, 200];
const pendulums = (axis) => frequencies.map((frequency, i) =>
  generatePendulumParams(frequency + (axis && i === 1 ? 0.01 : 0), phases[i],
    amplitudes[(i + axis) % 3], 0.000075));
const model = new Harmonograph(pendulums(0), pendulums(1));
const frame = 5444;
const point = i => [model.getX(i, frame), model.getY(i, frame)];
const pair = xy => xy.map(n => +n.toFixed(1)).join(' ');

// Cubic segments with matching tangents keep the long trace smooth at any scale.
const step = 5;
function handle(i, direction) {
  const before = point(i - 0.5);
  const after = point(i + 0.5);
  return point(i).map((v, k) => v + direction * (after[k] - before[k]) * step / 3);
}
let path = 'M' + pair(point(0));
for (let i = step; i <= 10000; i += step) {
  path += i === step ? 'C' + pair(handle(0, 1)) + ' ' : 'S';
  path += pair(handle(i, -1)) + ' ' + pair(point(i));
}
const points = Array.from({ length: 10001 }, (_, i) => point(i));
const bounds = [0, 1].map(axis => {
  const values = points.map(p => p[axis]);
  return [Math.floor(Math.min(...values)) - 6, Math.ceil(Math.max(...values)) + 6];
});
const [[x, right], [y, bottom]] = bounds;
const { violet, coral, amber } = tokens.color;
writeFileSync(new URL('./assets/harmonograph.svg', import.meta.url),
`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${right-x} ${bottom-y}">
  <title>Harmonograph at −3, 2 and 4.01</title>
  <defs>
    <linearGradient id="spectrum" x1="14%" y1="86%" x2="85%" y2="14%">
      <stop stop-color="${violet}"/>
      <stop offset=".53" stop-color="${coral}"/>
      <stop offset="1" stop-color="${amber}"/>
    </linearGradient>
  </defs>
  <path fill="none" stroke="url(#spectrum)" stroke-width="2.5" d="${path}"/>
</svg>
`);
