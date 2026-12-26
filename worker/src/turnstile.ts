import { config } from './config.ts';
import { type Deps, type Env, TURNSTILE_FAULTS, Unavailable } from './env.ts';

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export async function passesBotCheck(deps: Deps, env: Env, token: string, ip: string): Promise<boolean> {
  if (!token) return false;
  let ok: boolean;
  let result: { success?: boolean; hostname?: string; action?: string; 'error-codes'?: unknown } | null;
  try {
    const response = await deps.fetch(VERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(8000),
    });
    ok = response.ok;
    result = await response.json();
  } catch {
    throw new Unavailable('turnstile_unreachable');
  }
  // Our fault or Cloudflare's, so a new token would not help the visitor.
  const codes = result?.['error-codes'];
  const fault = TURNSTILE_FAULTS.find((one) => Array.isArray(codes) && codes.includes(one));
  if (fault) throw new Unavailable(`turnstile_${fault}`);
  if (!ok) throw new Unavailable('turnstile_status');
  if (typeof result?.success !== 'boolean') throw new Unavailable('turnstile_bad_answer');
  return (
    result.success && result.hostname === new URL(env.SITE_ORIGIN).hostname && result.action === config.turnstileAction
  );
}
