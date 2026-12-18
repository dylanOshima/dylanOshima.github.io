import { z } from 'zod';

export const textTransitionProps = z.object({
  /** Words to cycle through. */
  words: z.array(z.string().min(1)).min(1).default(['Hello', 'World']),
  /** Milliseconds each word stays visible. */
  interval: z.number().positive().default(2500),
  /** Milliseconds between successive letters appearing. */
  stagger: z.number().min(0).default(40),
});

export type TextTransitionProps = z.output<typeof textTransitionProps>;
