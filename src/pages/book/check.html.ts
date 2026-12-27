// Turnstile reports its document URL to Cloudflare. Keep that document
// separate from the guest's address, which can contain a private link.
export function GET() {
  return new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex">
<title>Bot check</title></head><body style="margin:0"></body></html>`, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}
