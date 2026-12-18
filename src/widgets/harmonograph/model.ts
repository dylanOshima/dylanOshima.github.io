export type PendulumParams = {
  frequency: number;
  phase: number;
  amplitude: number;
  halflife: number;
};

export function generatePendulumParams(
  frequency: number,
  phase: number,
  amplitude: number,
  halflife: number,
): PendulumParams {
  return { frequency, phase, amplitude, halflife };
}

const toRadians = (v: number) => (v * Math.PI) / 180;

class Pendulum {
  frequency: number;
  phase: number;
  amplitude: number;
  damping: number;

  constructor(
    options: PendulumParams,
    private func: (x: number) => number = Math.sin,
  ) {
    this.frequency = toRadians(options.frequency);
    this.phase = options.phase;
    this.amplitude = options.amplitude;
    this.damping = options.halflife;
  }

  getValue(i: number, t: number): number {
    const phase = toRadians(t * this.phase);
    return this.amplitude * this.func(i * this.frequency + phase) * Math.exp(-(this.damping * i));
  }
}

/**
 * A harmonograph traces damped pendulums: x(t) = A * sin(t*f + p) * e^{-d*t}.
 */
export class Harmonograph {
  private xs: Pendulum[];
  private ys: Pendulum[];

  constructor(xParams: PendulumParams[], yParams: PendulumParams[]) {
    this.xs = xParams.map((p) => new Pendulum(p));
    this.ys = yParams.map((p) => new Pendulum(p, Math.cos));
  }

  getX(i: number, t: number): number {
    return this.xs.reduce((sum, p) => sum + p.getValue(i, t), 0);
  }

  getY(i: number, t: number): number {
    return this.ys.reduce((sum, p) => sum + p.getValue(i, t), 0);
  }
}
