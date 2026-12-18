import { z } from 'zod';

export const harmonographProps = z.object({
  /** Frequencies (degrees per step) of the x pendulums. */
  frequencies: z.array(z.number()).min(1).default([-3, 2, 4.01]),
  /** Damping applied to every pendulum. */
  damping: z.number().min(0).default(0.0001),
  /** Show a pause/save control bar. */
  controls: z.boolean().default(false),
  /** Container height in px (width follows the container). */
  height: z.number().positive().default(360),
});

export type HarmonographProps = z.output<typeof harmonographProps>;
