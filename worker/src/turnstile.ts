import { config } from './config.ts';
import { type Deps, type Env, Unavailable } from './env.ts';

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
/** Our fault or Cloudflare's, so a new token would not help the visitor. */
const NOT_THE_VISITOR = ['missing-input-secret', 'invalid-input-secret', 'bad-request', 'internal-error'];

export async function passesBotCheck(deps: Deps, env: Env, token: string, ip: string): Promise<boolean> {
  if (!token) return false;
  let result: { success?: boolean; hostname?: string; action?: string; 'error-codes'?: string[] };
  try {
    const response = await deps.fetch(VERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(8000),
    });
    result = await response.json();
  } catch {
    throw new Unavailable('turnstile_unreachable');
  }
  const ourFault = result['error-codes']?.find((code) => NOT_THE_VISITOR.includes(code));
  if (ourFault || typeof result.success !== 'boolean') throw new Unavailable(`turnstile_${ourFault ?? 'bad_answer'}`);
  return (
    result.success && result.hostname === new URL(env.SITE_ORIGIN).hostname && result.action === config.turnstileAction
  );
}
