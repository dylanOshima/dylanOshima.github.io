# Threat model

What we protect, from whom, and the rules that keep it safe. Read this before changing data, access, or anything reachable from outside.

Do not write unfixed holes, secrets or ways in here. This repository is public. Describe open gaps in general terms and tell the owner the details privately.

Covers the static site, the deploy pipeline, the booking Worker and the [article counter](../counter/README.md). The booking contract is [booking.md](booking.md). The Worker was tested locally with simulated services. Live settings and delivery still need verification before release.

## What is worth protecting

Most important first.

1. **The owner's Google account access.** The Worker holds a refresh token. Losing it could expose or change the owner's calendar.
2. **Guests' personal data.** Names, email addresses, notes and meeting times. Losing it harms people who trusted the form.
3. **The right to publish.** Whoever can push to `main` controls what www.dro.place serves, including the booking form.
4. **The owner's calendar and inbox.** Junk wastes time and hides real requests.
5. **The domain's good name.** Mail and invites must not become a way to reach strangers.
6. **Availability and zero cost.** The free Worker allowance is shared with other sites in the Cloudflare account.

## Who might cause harm

- Bots and spammers filling in the form.
- A person who solves the bot check by hand, to annoy the owner or to send an invite to somebody else.
- Someone using up the free allowance.
- A malicious or taken-over npm package or GitHub Action.
- Our own mistakes and our own agents: a secret or draft committed here, private data in a log, a setting changed by hand.

Out of scope: a break-in at Google, Cloudflare or GitHub, someone in control of the owner's unlocked computer, and a large attack aimed at taking the site down.

## Where trust changes

- **Visitor to Worker.** Everything in a request is untrusted, even when it came from our own page. Checks in the page are only for convenience.
- **Email to review page.** The link is the only proof that the visitor is the owner. Holding it is enough to approve, so treat it like a password.
- **Private link to Worker.** Whoever has the link can see its name and free times, and ask for a meeting. It never approves one. It is stored readable, so that the owner can copy it again.
- **Owner's computer to D1.** The `links` command uses the owner's Wrangler login. There is no web page or API for it.
- **Worker to Google.** The Worker acts as the owner. An approval sends an invite to an address nobody has verified.
- **Worker to D1, Turnstile and email.** Any of them can fail. A failure must refuse the request, not skip a check.
- **Laptop to GitHub to Pages.** A push to `main` can publish the site after the build and Worker checks pass. The Obsidian plugin commits and pushes changes under `content/`. The owner deploys the Worker separately.
- **Page to third parties.** Pages serve fonts locally. The booking page loads Turnstile when a visitor chooses a time. Published posts can load giscus for GitHub Discussions after a reader opens comments or returns from that flow.

## Blog comments

Only published blog posts can load [giscus](https://github.com/giscus/giscus/blob/main/client.ts). Its external script runs with the page’s privileges after a reader requests comments or returns from sign-in. Keep the build flag off until the owner approves the installation and release. Limit installation to this repository and allow only the production origin in [giscus.json](../giscus.json).

GitHub and giscus handle authorization. The callback reaches the static host with a session in its query. Avoid logging query strings. The [loader](../src/components/comments.ts) strips the query from browser history before contacting giscus. Never put the session in a public link, error message or analytics event.

Opening comments records the post path, discussion term and time in tab session storage. The record expires after 15 minutes. A return or cancellation consumes it. Only a sign-out or recoverable session error from the active giscus frame renews it without another click. Recovery requires a saved session. Only a matching return can save a session under the provider’s local storage key and reopen the thread automatically. If storage is unavailable, the GitHub and Markdown links remain usable.

The marker records reader intent. We rely on the provider to authenticate the session and on the browser to preserve tab storage across the round trip. Scripts running on this origin can read the stored session. Review changes to those scripts and verify the production origin allowlist before activation.

Use strict matching in Announcements, where discussion creation is restricted. Treat replies as untrusted public content rendered in the provider’s frame. Moderate them on GitHub. If the provider is unavailable, keep the Markdown and discussion search links usable.

## Threats and defences

*Checked* means observed in source, settings or tests on 2026-12-26 or 2026-12-27. *Checked locally* covers the code and local tests with simulated services. *Assumed* means a requirement or expectation that still needs verification.

| Threat | Defence today | Where | Confidence |
|---|---|---|---|
| Unexpected sign-in return replaces a reader’s session | Require a matching single-use marker before saving the session. Discard unmatched returns, including on a later click | `comments.ts`, `tests/comments.test.ts` | checked locally with simulated returns, live sign-in assumed |
| Unrelated window changes the comments status | Check the giscus origin and the current frame’s window before handling messages | `comments.ts`, `tests/comments.test.ts` | checked locally |
| Outsider's pull request deploys the site | Deploy runs only on a push to `main` or by hand; the Pages environment accepts only `main` | `deploy.yml`, repository settings | checked |
| Another account claims the domain on Pages | Domain is verified with GitHub | Pages settings | checked |
| Dependency swapped in transit | `npm ci` with a lockfile; every package comes from the npm registry | `package-lock.json` | checked |
| Secret committed to this repository | Search of the history for common key formats found none; the site build uses no secrets | git history, `deploy.yml` | checked |
| Draft appears on the site | Production builds leave drafts out, and a test covers it; the draft fixture is not on the live site | `src/lib/content.ts`, `tests/build.test.ts` | checked |
| Note title runs a command when publishing | Git is called with an argument list, not through a shell | `obsidian-plugin/src/publishCommand.ts` | checked |
| Visitor reads the site over plain HTTP | HTTP redirects to HTTPS | Cloudflare | checked |
| Bot submits the form | The Worker checks the verification response, hostname and booking action. A failed check stops the request. | Worker, Turnstile | checked locally, live verification assumed |
| Junk reaches the calendar | Only an approval can create an event. Pending requests reserve no time. | Worker | checked locally |
| Form used to mail strangers | The Worker addresses review mail only to the owner. A guest invite requires approval and uses fixed wording. | Worker, email binding, Calendar | checked locally, live delivery assumed |
| Counter learns about visitors | It is sent an article name only and stores one total per article and day. Logs are off. It has its own Worker and database, without access to booking data. | `src/lib/views/`, `counter/` | checked locally |
| Counter is flooded or fed false views | Site origin, published articles only, a rate limit and a daily cap in the database. False views below the cap are accepted: the number is a guide. | `counter/` | checked locally, live limits assumed |
| Article traffic uses up the allowance bookings share | The edge rule covers all of `/api/`. An index keeps lookups small. A very popular day can still close bookings until midnight UTC; accepted. | Cloudflare, `counter/` | edge rule assumed |
| Stranger reads or changes the totals | Reading needs a key, kept in the owner's Keychain. No request can lower or delete a total. | `counter/` | checked locally |
| Flood of requests | The Worker calls a rate limiter. D1 checks per-address, per-IP or IPv6 /64 and total limits at insertion. The route requires a separate edge rule. | Worker, D1, Cloudflare | checked locally, edge enforcement assumed |
| Mail scanner approves a request | Opening the link only displays the review. A decision requires a separate POST. | Worker | checked locally |
| Review link guessed or reused | D1 stores a hash of a random 256-bit token. The link allows one final decision and expires by the meeting start or seven days, whichever comes first. | Worker, D1 | checked locally |
| Two approvals create overlapping events | D1 checks for overlapping claims in one update. Retries use the same event ID. | Worker, D1, Calendar | checked locally with simulated failures, real Google answers assumed |
| Private link leaks or is guessed | The code has 128 random bits. It stays out of request URLs and referrers, and the Worker does not log it. A link can only ask, has 5 waiting requests at most and can be switched off at once. Unknown and closed links get the same answer. Its caps and the public ones are separate. Its times are cached for a minute, which reduces calls to Google. | Worker, D1 | checked locally, live logs and quota assumed |
| A link's name changes the database | The `links` command writes all text as hex digits, and passes it to Wrangler without a shell. | `worker/scripts/links.mjs` | checked locally |
| Script or header injection from a typed field | Visitor text is escaped in HTML and kept out of mail headers. | Worker | checked locally |
| Google token misused | Setup requests calendar.app.created and one availability scope. Dedicated mode uses calendar.events.freebusy for the shared calendar, checks free/busy access and verifies the booking calendar owner. The personal calendar is shared as free/busy only. Single-account mode uses calendar.freebusy. | Setup script, Worker, Google | configuration checked locally, live grants and secret placement assumed |
| Guests' data leaks or is kept too long | D1 stores a keyed IP hash. Application logs use restricted codes. Invocation logs are disabled in configuration. A daily job removes old records. | Worker, D1, Cloudflare | checked locally, live logs and scheduled execution assumed |

## Principles

**Decided** means set in [booking.md](booking.md), or chosen by the owner where it says so. **Proposed** means the owner or lead has not agreed to it yet.

| Principle | Status |
|---|---|
| We run our own booking, and the owner approves every request | decided (owner) |
| Running cost stays at zero | decided |
| Nothing is sent to a visitor's address before approval | decided |
| If a check or service fails, refuse. Never guess that a time is free | decided |
| Nothing is written to D1 before Turnstile passes | decided |
| When junk fills the pending list, booking closes rather than flooding the owner | decided |
| Opening a link never changes anything | decided |
| Use the narrowest Google scopes that work | decided |
| Secrets and private values never enter this repository | decided |
| Clear guest details at decision or daily after expiry. Delete residual scheduling records after 30 days | decided |
| Visitors see only bookable times, never event details | proposed |
| An invite contains fixed wording, not text a visitor typed | proposed |
| The Worker is deployed separately; the Pages workflow never holds its secrets | proposed |
| The booking page tells guests what is stored and for how long, including in mail and the calendar | proposed |

## Rules for everyday changes

- Check every input again in the Worker: type, length and allowed values. Reject oversized bodies before parsing them.
- Every new Worker endpoint states who may call it, and has a test for a caller who may not.
- Keep the order of checks in `booking.md`. A new step that costs money, sends mail or writes data goes after the bot check.
- Enforce caps, single use and "one event" in the database, not by reading first and writing later. Test with two requests at once.
- Use bound parameters for every D1 query. The `links` command cannot, so there every value goes through `literal()`.
- Escape typed text wherever it is shown. Never put it in a mail header, a link or a log.
- Never log a request body, a full review URL or an error that contains either.
- Take the visitor's IP address only from the header Cloudflare sets.
- Use made-up names and `example.com` addresses in tests, screenshots and issues.
- A draft is hidden from the site, not from the public. Anything pushed here can be read by anyone.
- Never print secrets in a workflow, and never run code from a pull request with write access.
- If a secret might have leaked, revoke it first, then investigate.

## When to call Security

Before releasing a change to:

- a Worker endpoint, the order of checks, a cap, the review link, or what a private link can do;
- Google scopes, the email recipient, or what an invite contains;
- what personal data is stored, logged or shown, or for how long;
- `deploy.yml`, how the Worker is deployed, or who can push to `main`;
- a new outside script, service or secret;
- Cloudflare settings for DNS, mail, TLS, routes or rate limits.

## Known gaps

General terms only. The lead has the details.

- Before release, check the live route and rate limits, logs, cleanup schedule, Turnstile, mail delivery, calendar permissions, invitations and Meet links.
- After an interrupted approval, "not found" from Google is accepted after a wait, although it is not proof. The owner is told to check the calendar.
- Someone who passes the bot check from several addresses can close booking for a while. This is an accepted trade-off, explained in `booking.md`.
- The free plan cannot stop a determined attempt to use up the daily allowance.
- Repository, dependency, browser and mail-domain protections need hardening.
