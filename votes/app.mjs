// The key is the published generation run, never a user or browser ID.
export function createVotes(...editions) {
  const allowed = new Set(
    editions.flatMap((edition) =>
      !edition || edition.synthetic
        ? []
        : edition.items.flatMap((item) => Object.values(item.variants).map((v) => v.runId)),
    ),
  );
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  const empty = (status) => new Response(null, { status, headers });
  return {
    async fetch(request, env) {
      try {
        const url = new URL(request.url);
        if (url.pathname !== '/api/guesses') return empty(404);
        const variant = url.searchParams.get('variant');
        if (url.searchParams.size !== 1 || !allowed.has(variant)) return empty(404);
        if (request.method === 'GET') {
          const totals = await env.DB.prepare('SELECT hits, total FROM guesses WHERE variant = ?1')
            .bind(variant)
            .first();
          return Response.json(totals ?? { hits: 0, total: 0 }, { headers });
        }
        if (request.method !== 'POST') return empty(405);
        if (request.headers.get('origin') !== env.SITE_ORIGIN) return empty(403);
        if (request.headers.get('sec-gpc') === '1' || request.headers.get('dnt') === '1') return empty(403);
        // A one-byte body cannot contain a note, confidence or tracking fields.
        if (
          request.headers.get('content-type') !== 'text/plain;charset=UTF-8' ||
          request.headers.get('content-length') !== '1'
        )
          return empty(400);
        const vote = await request.text();
        if (vote !== '0' && vote !== '1') return empty(400);
        const limit = await env.RATE_LIMIT.limit({ key: request.headers.get('cf-connecting-ip') ?? 'local' });
        if (!limit.success) return empty(429);
        // Atomic even when two readers answer together. Return the counts before this guess.
        const previous = await env.DB.prepare(
          'INSERT INTO guesses (variant,hits,total) VALUES (?1,?2,1) ' +
            'ON CONFLICT(variant) DO UPDATE SET hits=hits+excluded.hits,total=total+1 ' +
            'RETURNING hits-?2 AS hits,total-1 AS total',
        )
          .bind(variant, Number(vote))
          .first();
        return Response.json(previous, { headers });
      } catch {
        return empty(503);
      }
    },
  };
}
