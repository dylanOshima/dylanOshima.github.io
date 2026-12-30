import { asksNotToTrack, choice } from '../views/choice';

type Side = 'A' | 'B';
type Guess = { robotSide: Side; chosenSide: Side; runId: string };

export function countingAllowed() {
  return !asksNotToTrack() && choice() === 'yes';
}

export function totals(hits: number, total: number, robot: Side, submitted: boolean) {
  if (!Number.isSafeInteger(total) || !Number.isSafeInteger(hits) || hits < 0 || total < hits)
    throw Error('Invalid vote counts');
  if (!total)
    return submitted
      ? 'You’re the first to share a guess on this pair.'
      : 'No shared guesses on this pair yet.';
  const a = robot === 'A' ? hits : total - hits;
  return (
    (submitted ? 'Other guesses' : 'Shared guesses') +
    ' · A ' +
    a +
    ' (' +
    Math.round((a / total) * 100) +
    '%) · B ' +
    (total - a) +
    ' (' +
    (100 - Math.round((a / total) * 100)) +
    '%)'
  );
}

export async function guesses(guess: Guess, optedIn = false) {
  const send = optedIn && countingAllowed();
  try {
    const response = await fetch('/api/guesses?variant=' + encodeURIComponent(guess.runId), {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
      ...(send ? { method: 'POST', body: guess.robotSide === guess.chosenSide ? '1' : '0' } : {}),
    });
    if (!response.ok) throw Error();
    const { hits, total } = await response.json();
    return totals(hits, total, guess.robotSide, send);
  } catch {
    return send
      ? 'Couldn’t confirm your anonymous guess. Your result is saved here.'
      : 'Shared guesses are unavailable.';
  }
}

export async function shareScore(revision: string, hits: number) {
  try {
    await fetch('/api/labs/writer-detector/score?edition=' + encodeURIComponent(revision), {
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: String(hits),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Best effort only. Never replay a saved answer.
  }
}
