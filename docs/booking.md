# Booking page

A visitor asks for a time on `/book/`. The owner approves or declines from an email. Only an approval creates a calendar event, and Google then invites the guest and the owner.

This is the contract between the page (`src/pages/book.astro`) and the Worker (`worker/`). Change it here first.

## Parts

- **Page**: static, built with the Astro site, on GitHub Pages.
- **Worker**: Cloudflare Workers Free, on the route `www.dro.place/api/booking/*`, so the page calls it on the same origin and there is no CORS.
- **D1**: requests and their status.
- **Turnstile**: bot check, verified by the Worker.
- **Cloudflare Email**: mail to the owner only. On the free plan it cannot reach guests.
- **Google Calendar**: free/busy, and the event on approval. Only the account handling bookings signs in. Its `calendar.app.created` grant lets the app create a separate calendar and manage events there. For bookings under the personal account use `calendar.freebusy`. For the dedicated booking account use `calendar.events.freebusy` instead, with the owner's personal calendar shared as free/busy only. Check both the personal and booking calendars for conflicts. Keep the approval inbox separate from the calendar credentials. Invite the verified approval inbox on each approved event. Grant the owner editing rights on Website bookings through Google Calendar sharing. Keep guest editing, inviting others and guest list visibility off.

The Worker is deployed by hand with the owner's login, never from the Pages workflow. `workers.dev` and preview URLs are off, so the only way in is the route. The route fails closed.

`worker/` has its own `package.json`, `tsconfig.json` and tests. The site's build and type check do not include it.

## Settings

In `worker/src/config.ts`: time zone, bookable weekdays and hours, meeting length, buffer, minimum notice, how far ahead, and the caps below. Defaults: Europe/London, Monday to Friday 17:00 to 20:00, 30 minutes, 15 minute buffer, 24 hours' notice, 21 days ahead.

Secrets and private values are Worker secrets, never in this public repository: owner's email address, calendar id, Google client id, client secret and refresh token, Turnstile secret, hash key. The Turnstile site key is public and is given to the page as `PUBLIC_TURNSTILE_SITE_KEY`, from a GitHub repository variable of that name. The Pages build fails without it.

## Going live

`bookingOpen` in `src/lib/booking/open.ts` starts as `false`: `/book/` works, but nothing links to it, and it is `noindex` and not in the sitemap. The order is: Worker deployed, site merged, one real booking tried, then `bookingOpen` set to `true`.

## Which times are offered

- Flexible meetings offer 15, 30 (default) and 60 minutes. Start every 15 minutes for the 15-minute option. All other meetings start every 30 minutes from the start of the day, in the owner's time zone. The meeting must end by the end of the day on the clock, also when the clocks change during it.
- The buffer applies before and after everything busy.
- Google's free/busy answer decides what is busy: all-day events marked busy block the day, events marked free do not.
- An error for the calendar inside a successful free/busy answer counts as unavailable.

## API

All bodies are JSON. Times are UTC, ISO 8601. Errors are `{"error": "<code>"}`.

### `GET /api/booking/slots`

`200 {"timeZone": "Europe/London", "durationMinutes": 30, "slots": ["2027-01-05T10:00:00Z"]}`

The default length and starts remain at the top level. Flexible meetings also return `alternatives`, a list of `{durationMinutes, slots}` for the other lengths. All options use one free/busy read. Slots are in order, and only times that can be requested now. An empty list means nothing is free. Cached for about a minute, ignoring query strings. A `409` on a request also clears that cache where it can, and the page itself hides a time that was just refused. `503 unavailable` if the calendar cannot be read: never guess that a time is free.

### `POST /api/booking/requests`

`{"start": "2027-01-05T10:00:00Z", "name": "…", "email": "…", "note": "…", "turnstileToken": "…"}`

`durationMinutes` is an optional integer. Omission selects the default. Validate against the current public or link options and compute the end on the server. A changed link or unavailable combination returns 409.

`name` 1 to 80 characters, `email` up to 254, `note` optional and up to 500.

| Status | Body | Meaning |
|---|---|---|
| 202 | `{"status": "pending"}` | Stored, and the owner was told |
| 400 | `invalid`, with `"fields": ["email"]` | Bad input |
| 403 | `bot_check` | Turnstile failed or expired: reset the widget and let them retry |
| 409 | `slot_taken` | A valid time that is not offered, or no longer free: reload the slots, keep what they typed |
| 429 | `too_many` | A rate limit or cap was reached |
| 503 | `unavailable` | Calendar, storage or email is down, and we could not confirm the outcome. A stored request is deleted at once if it was not decided yet. If that delete fails too, the request stays `pending` until it expires, like any other |

A Turnstile token works once, so the page resets the widget after every answer except 202. It treats any answer that is not this JSON, such as Cloudflare's own error pages, as `unavailable`. A reply can be lost after the request was stored, so the `too_many` wording allows for a request that is already waiting. The calendar check here never uses the slots cache.

### `GET /api/booking/review?token=…`

Page for the owner, from the email. It shows the request with Approve and Decline. **It changes nothing by itself**, because mail scanners open links.

### `POST /api/booking/review`

Form post with `token` and `action` (`approve` or `decline`). Approve checks the calendar again, creates the event with the guest and owner invited, and marks it approved. The page shows the guest's full address and says that it is not verified. The invite has a fixed title and description from the settings: nothing the visitor typed. The event gets a Google Meet link in the same call, so the guest has a way to join. If Google makes none, the approval stands and the page tells the owner to add one. Decline tells the guest nothing.

- Before calling Google, one atomic D1 statement claims the time: it succeeds only if no other request that overlaps, buffer included, is being approved or is approved. Two requests for one time can never both become events.
- The event id is derived from the request id, so a retry after a lost reply or a half-finished approval finds the same event instead of making a second one. "Already exists" from Google counts as success.
- If the owner later deletes or moves an approved event in Google, the next approval that overlaps it notices, marks it `released`, and may use the time. Only an explicit cancelled status or a valid changed time counts. A missing event or an incomplete answer keeps the time held.
- A claim left by a crash can be retried from the same link. A retry looks up the event id first; if the event exists and is not cancelled, the request is approved without checking the calendar again, because our own event would look busy.
- Only a definite refusal from Google puts the request back to pending. After a timeout or an unclear answer the claim stays, and Decline is refused, until a lookup of the event id gives a clear answer. A failed lookup is never a clear answer. "Not found" is accepted only when it comes at least 5 minutes after the approval started. It is still not proof, so the page then says that Google shows no event and asks the owner to check the calendar. If the request expires first, the page tells the owner to check the calendar, and never says that nothing was added.
- The review pages send `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY` and a strict content security policy, and load nothing from other hosts.

## Rules against spam

1. Order of checks: size and shape, rate limit, Turnstile, caps, calendar, then storage. Nothing is written to D1 before Turnstile passes, so the first rate limit uses the Workers rate limit binding and the daily cap comes after Turnstile.
2. Turnstile is verified on the server, including hostname and the action `booking`. If it cannot be reached, the request is refused.
3. No mail or invite goes to an address a visitor typed until the owner approves. Otherwise the form could be used to send mail to strangers.
4. A pending request does not hold its slot. Otherwise junk could fill the calendar.
5. Caps: 1 pending per email address, 3 requests a day per IP address (per /64 block for IPv6), 20 pending in total. A pending request expires after 7 days or when the meeting would start, whichever is first, and then no longer counts. Caps are enforced inside the insert, in one conditional statement, so simultaneous requests cannot pass together.
6. The Worker uses a keyed IP hash for rate limiting. D1 keeps one only for the public 24-hour cap. Daily cleanup clears hashes at least 24 hours old.
7. Review tokens are random, at least 128 bits, stored only as a hash, work once, and expire with the request.
8. Everything a visitor typed is escaped in HTML and kept out of mail headers.
9. Clear the guest name, email, note and copied link title when recording a final decision. Daily cleanup clears them on expired requests, including unresolved approvals. Keep retryable requests intact. Delete the remaining scheduling records 30 days after the meeting for approved or released events, or 30 days after submission otherwise.
10. Logs hold no names, email addresses, notes or tokens. Invocation logs are off, because the review token is in the URL.
11. The form links to the site privacy policy. Cover the data used for scheduling and spam prevention, daily cleanup, up to seven more days of restore history and separate email, calendar and link records.

## Free limits that matter

Workers Free: 100,000 requests a day for the whole Cloudflare account, 10 ms CPU and 50 subrequests a request. Because other sites in the account share that daily limit, a Cloudflare rate limiting rule goes in front of the route: about 5 requests in 10 seconds per IP address.

## Known trade-off

Someone with several addresses who passes the bot check can fill the 20 pending places and close booking until the owner declines them or they expire. That is chosen over flooding the owner's inbox or calendar.

## Private links

The owner can make a link for one kind of meeting, such as "Mentoring with Sam", and send it to someone. A request through it works like any other, approval included, but uses the link's name, length and hours. The event in the calendar has the link's name.

### The link

`https://www.dro.place/book/#<code>`. The code is 128 random bits in base64url, 22 characters. It is after the `#` so that it stays out of server logs and referrers. The page sends it to the Worker in the header `X-Booking-Link`.

A link lets someone ask, never book, so the code is stored as it is and the owner can list and copy it again.

### Settings of a link

| Setting | Default | Limits |
|---|---|---|
| Name | required | 1 to 80 characters. **The guest sees it**, on the page and in the invite |
| Minutes | guest choice of 15, 30 or 60 | `--minutes choice` or a fixed 15 to 180 in steps of 5 |
| Days and hours | the public ones | Owner's time zone, same day, long enough for one meeting |
| Bookings | no limit | 1 to 999999. Counts requests that wait, are being approved, or are approved |
| Last day | none | The last day a meeting can be on |
| On or off | on | |

New links copy the public days and hours. Existing links retain their fixed length until edited. A fixed link does not accept a different length.

A booking stays counted after its personal data is deleted: the daily cleanup adds each approved request that it deletes to a plain number on the link, in the same transaction. An approval that Google never answered clearly counts until its row is deleted. A meeting that the owner cancels in Google still counts; raise the number with `edit`.

Everything else, such as notice, buffer, start times and days ahead, is as for the public page.

### API changes

Without the header, everything works as described above. With it:

- `GET /api/booking/slots` answers with the link's times and also `"title": "Mentoring with Sam"`. Public answers have no `title`.
- `POST /api/booking/requests` takes the same body and uses the link.
- `404 {"error": "link_closed"}` from both if the link is unknown, malformed, off, past its last day or used up. The answer is the same for each, so nothing can be learned from it. It never falls back to the public settings.
- A link's slots have their own cache of about a minute, never shared with the public page or another link. The link itself is read from the database first on every call, so switching it off or changing its settings shows at once.

### Rules

1. Order of checks for a request: as above, with the link looked up after Turnstile and before the caps. Its limits are enforced inside the same conditional insert, so simultaneous requests cannot pass the last booking together, and switching a link off takes effect at once.
2. A link has its own cap of 5 waiting requests, in place of the caps per email, per IP address and in total. So strangers who fill the public page cannot block a link, and a leaked link cannot close the public page. The first rate limit, Turnstile and approval still apply.
3. A request keeps its own start and end and a copy of the link name until the decision or expiry. Changing, disabling or removing a link does not change existing requests. Requests in flight may use the previous settings, which the owner sees before deciding.
4. Times are compared with every other claim, public or not, whatever their lengths.
5. The invite has the link's name as its title. Its description only asks the guest to decline if they cannot make it, and does not name the public page. Still nothing the visitor typed.
6. The owner's email and the review page say which link was used. The email subject stays the same for all.
7. The database change only adds, so the version before it keeps working.

### Managing links

On the owner's Mac, in `worker/`, with the Cloudflare login that Wrangler already has. There is no web page for it and no API.

```sh
npm run links -- new "Mentoring with Sam" --minutes 45 --bookings 5 --until 2027-03-31
npm run links -- new "Coffee" --days mon,wed --hours 09:00-12:00
npm run links -- list
npm run links -- edit <id> --until 2027-06-30
npm run links -- off <id>
npm run links -- on <id>
npm run links -- remove <id>
```

- `new` prints the full link. `list` shows for each: short id, name, settings, how many requests wait and how many bookings are used, whether it works and why not, and the full link.
- `edit` changes only what is given. `--bookings none` and `--until none` take a limit away.
- `remove` asks first. It is for good; `off` is not.
- Bad input is refused with a plain message and changes nothing. Names with quotes, emoji and semicolons work and cannot change the SQL.
- It works on the live database. `--local` uses the one of `npm run dev`.

### The page with a link

- The heading and page title are the link's name. Explain that a request does not reserve the time and the guest gets an invite only if the owner accepts.
- Everything after that is as on the public page, with the link's length.
- `link_closed`: hide the picker and form and show "This link doesn’t work any more. Please ask me for a new one." No link to the public page.
- A changed `#` loads the new link. The address stays as it is, so reloading, bookmarking and copying it keep working. The page itself does not show or log the code, and sends it only to the booking API. Turnstile also reads the page's address. That is accepted: it is Cloudflare, which already receives the code because it runs the Worker.
