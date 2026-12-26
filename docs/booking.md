# Booking page

A visitor asks for a time on `/book/`. The owner approves or declines from an email. Only an approval creates a calendar event, and Google then sends the guest the invite.

This is the contract between the page (`src/pages/book.astro`) and the Worker (`worker/`). Change it here first.

## Parts

- **Page**: static, built with the Astro site, on GitHub Pages.
- **Worker**: Cloudflare Workers Free, on the route `www.dro.place/api/booking/*`, so the page calls it on the same origin and there is no CORS.
- **D1**: requests and their status.
- **Turnstile**: bot check, verified by the Worker.
- **Cloudflare Email**: mail to the owner only. On the free plan it cannot reach guests.
- **Google Calendar**: free/busy, and the event on approval. Uses the owner's OAuth refresh token with the narrowest scopes that work.

`worker/` has its own `package.json`, `tsconfig.json` and tests. The site's build and type check do not include it.

## Settings

In `worker/src/config.ts`: time zone, bookable weekdays and hours, meeting length, buffer, minimum notice, how far ahead, and the caps below. Defaults: Europe/London, Monday to Friday 10:00 to 17:00, 30 minutes, 15 minute buffer, 24 hours' notice, 21 days ahead.

Secrets and private values are Worker secrets, never in this public repository: owner's email address, calendar id, Google client id, client secret and refresh token, Turnstile secret, hash key. The Turnstile site key is public and is given to the page as `PUBLIC_TURNSTILE_SITE_KEY`.

## API

All bodies are JSON. Times are UTC, ISO 8601. Errors are `{"error": "<code>"}`.

### `GET /api/booking/slots`

`200 {"timeZone": "Europe/London", "durationMinutes": 30, "slots": ["2027-01-05T10:00:00Z"]}`

Slots are in order, and only times that can be requested now. An empty list means nothing is free. Cached for about a minute. `503 unavailable` if the calendar cannot be read: never guess that a time is free.

### `POST /api/booking/requests`

`{"start": "2027-01-05T10:00:00Z", "name": "…", "email": "…", "note": "…", "turnstileToken": "…"}`

`name` 1 to 80 characters, `email` up to 254, `note` optional and up to 500.

| Status | Body | Meaning |
|---|---|---|
| 202 | `{"status": "pending"}` | Stored, and the owner was told |
| 400 | `invalid`, with `"fields": ["email"]` | Bad input |
| 403 | `bot_check` | Turnstile failed or expired: reset the widget and let them retry |
| 409 | `slot_taken` | No longer free: reload the slots, keep what they typed |
| 429 | `too_many` | A rate limit or cap was reached |
| 503 | `unavailable` | Calendar, storage or email is down. Nothing was kept |

### `GET /api/booking/review?token=…`

Page for the owner, from the email. It shows the request with Approve and Decline. **It changes nothing by itself**, because mail scanners open links.

### `POST /api/booking/review`

Form post with `token` and `action` (`approve` or `decline`). Approve checks the calendar again, creates the event with the guest invited, and marks it approved. Doing it twice, or at the same time, creates one event. Decline tells the guest nothing.

## Rules against spam

1. Order of checks: size and shape, rate limit, Turnstile, caps, calendar, then storage. Nothing is written to D1 before Turnstile passes.
2. Turnstile is verified on the server, including hostname and action. If it cannot be reached, the request is refused.
3. No mail or invite goes to an address a visitor typed until the owner approves. Otherwise the form could be used to send mail to strangers.
4. A pending request does not hold its slot. Otherwise junk could fill the calendar.
5. Caps: 1 pending per email address, 3 requests a day per IP address, 20 pending in total.
6. IP addresses are stored only as a keyed hash.
7. Review tokens are random, at least 128 bits, stored only as a hash, work once, and expire at the meeting's start.
8. Everything a visitor typed is escaped in HTML and kept out of mail headers.
9. Personal data is deleted 30 days after the meeting time, or 30 days after the request if it was declined or expired, by a daily cron.
10. Logs hold no names, email addresses, notes or tokens.

## Free limits that matter

Workers Free: 100,000 requests a day for the whole Cloudflare account, 10 ms CPU and 50 subrequests a request. Because other sites in the account share that daily limit, a Cloudflare rate limiting rule goes in front of the route.
