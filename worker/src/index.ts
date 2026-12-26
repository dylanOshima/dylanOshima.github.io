import { createWorker } from './app.ts';
import type { Env } from './env.ts';

export default createWorker({
  fetch: (url, init) => fetch(url, init),
  now: () => Date.now(),
}) satisfies ExportedHandler<Env>;
