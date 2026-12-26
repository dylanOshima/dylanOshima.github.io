# Threat model

What we protect, from whom, and the rules that keep it safe. Read this before changing data, access, or anything reachable from outside.

Do not write unfixed holes, secrets or ways in here. This repository is public. Describe open gaps in general terms and tell the owner the details privately.

Covers the static site, the deploy pipeline and the booking Worker. The booking contract is [booking.md](booking.md). The Worker was not built when this was written (2026-12-26), so its defences are requirements until someone tests them.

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
- **Worker to Google.** The Worker acts as the owner. An approval sends an invite to an address nobody has verified.
- **Worker to D1, Turnstile and email.** Any of them can fail. A failure must refuse the request, not skip a check.
- **Laptop to GitHub to Pages.** A push to `main` goes live with no further approval. The Obsidian plugin commits and pushes everything changed under `content/`.
- **Page to third parties.** Pages load fonts from Google. The booking page will also load Turnstile.

## Threats and defences

*Checked* means seen working or read in the source or settings on 2026-12-26. *Assumed* means required or expected, but not tested.

| Threat | Defence today | Where | Confidence |
|---|---|---|---|
| Outsider's pull request deploys the site | Deploy runs only on a push to `main` or by hand; the Pages environment accepts only `main` | `deploy.yml`, repository settings | checked |
| Another account claims the domain on Pages | Domain is verified with GitHub | Pages settings | checked |
| Dependency swapped in transit | `npm ci` with a lockfile; every package comes from the npm registry | `package-lock.json` | checked |
| Secret committed to this repository | Search of the history for common key formats found none; the site build uses no secrets | git history, `deploy.yml` | checked |
| Draft appears on the site | Production builds leave drafts out, and a test covers it; the draft fixture is not on the live site | `src/lib/content.ts`, `tests/build.test.ts` | checked |
| Note title runs a command when publishing | Git is called with an argument list, not through a shell | `obsidian-plugin/src/publishCommand.ts` | checked |
| Visitor reads the site over plain HTTP | HTTP redirects to HTTPS | Cloudflare | checked |
| Bot submits the form | Turnstile verified by the Worker, with hostname and action; refused if it cannot be reached | Worker | assumed |
| Junk reaches the calendar | Only the owner's approval creates an event; pending requests hold no slot | Worker | assumed |
| Form used to mail strangers | No mail or invite to a typed address before approval | Worker, email binding | assumed |
| Flood of requests | Rate limit; caps per email address, per IP address (per /64 for IPv6) and in total; a Cloudflare rule in front of the route | Worker, Cloudflare | assumed |
| Mail scanner approves a request | Opening the link changes nothing; approval is a separate POST | Worker | assumed |
| Review link guessed or reused | Random token of at least 128 bits, stored as a hash, single use, expires with the request (7 days at most) | Worker, D1 | assumed |
| Double approval, or two requests for one time, creates two events | One atomic D1 statement claims the time before Google is called; the event id is derived from the request id | Worker, D1 | assumed |
| Script or header injection from a typed field | Escaped in HTML; kept out of mail headers | Worker | assumed |
| Google token misused | Narrowest scopes that work; kept as a Worker secret | Google, Cloudflare | assumed |
| Guests' data leaks or is kept too long | Hashed IP addresses, no personal data in logs, deleted by a daily job | Worker, D1 | assumed |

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
| Keep little personal data, and delete it after 30 days | decided |
| Visitors see only bookable times, never event details | proposed |
| An invite contains fixed wording, not text a visitor typed | proposed |
| The Worker is deployed separately; the Pages workflow never holds its secrets | proposed |
| The booking page tells guests what is stored and for how long, including in mail and the calendar | proposed |

## Rules for everyday changes

- Check every input again in the Worker: type, length and allowed values. Reject oversized bodies before parsing them.
- Every new Worker endpoint states who may call it, and has a test for a caller who may not.
- Keep the order of checks in `booking.md`. A new step that costs money, sends mail or writes data goes after the bot check.
- Enforce caps, single use and "one event" in the database, not by reading first and writing later. Test with two requests at once.
- Use bound parameters for every D1 query.
- Escape typed text wherever it is shown. Never put it in a mail header, a link or a log.
- Never log a request body, a full review URL or an error that contains either.
- Take the visitor's IP address only from the header Cloudflare sets.
- Use made-up names and `example.com` addresses in tests, screenshots and issues.
- A draft is hidden from the site, not from the public. Anything pushed here can be read by anyone.
- Never print secrets in a workflow, and never run code from a pull request with write access.
- If a secret might have leaked, revoke it first, then investigate.

## When to call Security

Before releasing a change to:

- a Worker endpoint, the order of checks, a cap, or the review link;
- Google scopes, the email recipient, or what an invite contains;
- what personal data is stored, logged or shown, or for how long;
- `deploy.yml`, how the Worker is deployed, or who can push to `main`;
- a new outside script, service or secret;
- Cloudflare settings for DNS, mail, TLS, routes or rate limits.

## Known gaps

General terms only. The lead has the details.

- No Worker defence has been tested yet. Each needs evidence before the booking page is released.
- Someone who passes the bot check from several addresses can close booking for a while. This is an accepted trade-off, explained in `booking.md`.
- The free plan cannot stop a determined attempt to use up the daily allowance.
- Repository, dependency, browser and mail-domain protections need hardening.
