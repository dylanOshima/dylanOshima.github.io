import { expect, it } from 'vitest';
import { curveSource, curveSvg } from '../src/lib/curve';

it('samples different phases of the Fine Line plot without changing intrinsic size', () => {
  const original = curveSvg(5444);
  expect(original).toContain('M379.7 561.2C393.7 559.9 403.6 550.3 408.7 532.8');
  for (const frame of [0, 1234.56, 9999.99]) {
    const svg = curveSvg(frame);
    expect(svg).not.toEqual(original);
    expect(svg).toContain('width="978" height="1047"');
    expect(svg).not.toMatch(/NaN|Infinity/);
  }
});

it('removes drawing motion without changing the trace on interruption', () => {
  const svg = curveSvg(1200);
  const still = decodeURIComponent(curveSource(svg, false));
  const drawing = decodeURIComponent(curveSource(svg, true));
  expect(still).not.toContain('animation');
  expect(drawing).toContain('animation: draw 1.4s');
  expect(drawing.replace(/<style>.*?<\/style>/s, '')).toBe(still);
});
