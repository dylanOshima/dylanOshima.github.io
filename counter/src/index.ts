import { createWorker, type Env } from './app.ts';

// Export nothing else here: Cloudflare refuses to start a Worker whose entry file exports a plain value.
export default createWorker({ fetch: (...args) => fetch(...args), now: Date.now }) satisfies ExportedHandler<Env>;
