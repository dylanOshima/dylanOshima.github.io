import { color } from '../../brand/tokens/tokens.json';
import { generatePendulumParams, Harmonograph } from '../widgets/harmonograph/model';

// The Fine Line pendulums from brand/generate-art.mjs, sampled at a new phase per visit.
const phases = [0.0101, 0.0731, 0.00134];
const amplitudes = [320, 150, 200];
const pendulums = (axis: number) => [-3, 2, 4.01].map((frequency, i) =>
  generatePendulumParams(frequency + (axis && i === 1 ? 0.01 : 0), phases[i],
    amplitudes[(i + axis) % 3], 0.000075));
const model = new Harmonograph(pendulums(0), pendulums(1));

export function curveSvg(frame: number): string {
  const point = (i: number) => [model.getX(i, frame), model.getY(i, frame)];
  const pair = (x: number, y: number) => `${+x.toFixed(1)} ${+y.toFixed(1)}`;
  const step = 5;
  const [x, y] = point(0);
  let left = x, right = x, top = y, bottom = y;
  let path = `M${pair(x, y)}`;

  // Smooth cubic segments share a tangent at each sampled point.
  for (let i = 0; i <= 10000; i += step) {
    const [px, py] = point(i);
    const [ax, ay] = point(i - 0.5);
    const [bx, by] = point(i + 0.5);
    const dx = (bx - ax) * step / 3;
    const dy = (by - ay) * step / 3;
    path += i === 0 ? `C${pair(px + dx, py + dy)} ` :
      `${i === step ? '' : 'S'}${pair(px - dx, py - dy)} ${pair(px, py)}`;
    left = Math.min(left, px);
    right = Math.max(right, px);
    top = Math.min(top, py);
    bottom = Math.max(bottom, py);
  }

  // Keep the intrinsic ratio of the fallback, even when the trace is wide.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="978" height="1047"
    viewBox="${pair(left - 10, top - 10)} ${pair(right - left + 20, bottom - top + 20)}">
    <linearGradient id="spectrum" x1="14%" y1="86%" x2="85%" y2="14%">
      <stop stop-color="${color.violet}"/>
      <stop offset=".53" stop-color="${color.coral}"/>
      <stop offset="1" stop-color="${color.amber}"/>
    </linearGradient>
    <path fill="none" stroke="url(#spectrum)" stroke-width="2.5" pathLength="1" d="${path}"/>
  </svg>`;
}

export function curveSource(svg: string, animate: boolean): string {
  const draw = `<style>
    @keyframes draw { from { stroke-dashoffset: 1 } to { stroke-dashoffset: 0 } }
    path { stroke-dasharray: 1; animation: draw 1.4s ease-out }
  </style>`;
  const image = animate ? svg.replace('</svg>', draw + '</svg>') : svg;
  return 'data:image/svg+xml,' + encodeURIComponent(image);
}
