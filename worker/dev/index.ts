import { createWorker } from '../src/app.ts';
import { config } from '../src/config.ts';
import type { Env } from '../src/env.ts';
import { candidateSlots, toIso } from '../src/slots.ts';
import { Fakes } from './fakes.ts';

const fakes = new Fakes('localhost');
const worker = createWorker({ fetch: fakes.fetch, now: () => Date.now() });

/** Prints the owner's email instead of sending it. */
function withFakes(env: Env): Env {
  // One busy half hour, so the list has a gap in it.
  const busy = candidateSlots(Date.now(), config)[2];
  fakes.busy[env.GOOGLE_CALENDAR_ID] = busy ? [{ start: toIso(busy), end: toIso(busy + 30 * 60_000) }] : [];
  return {
    ...env,
    EMAIL: {
      send: async (email) => {
        await fakes.send(email);
        console.log(`--- email to the owner: ${email.subject}\n${email.text}---`);
      },
    },
  };
}

export default {
  fetch: (request, env, ctx) => worker.fetch(request, withFakes(env), ctx),
  scheduled: (controller, env) => worker.scheduled(controller, withFakes(env)),
} satisfies ExportedHandler<Env>;
