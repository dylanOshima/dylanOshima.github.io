# Booking Worker

Answers `www.dro.place/api/booking/*` for the page at `/book/`. What it must do is in [docs/booking.md](../docs/booking.md). Change that first.

## Live setup

Public and private bookings are live. The owner confirmed the first real booking. The booking Google account owns **Website bookings**. Keep the personal calendar shared with it as free/busy only. See [dedicated account setup](#dedicated-booking-account) for calendar permissions and [private links](#private-links) to create or manage a link. Skip initial provisioning and keep HASH_KEY unchanged.

- Cloudflare Email Sending is enabled for `book.dro.place`. The approval inbox is verified. Both `booking@dro.place` and `privacy@dro.place` forward to it. The [rate limit](#6-protect-the-route-then-deploy) is active.
- Keep the canonical [homepage](https://www.dro.place/) and [privacy policy](https://www.dro.place/privacy/) under Google Auth Platform → Branding. Keep the Search Console domain verification TXT record.

## Dedicated booking account

1. [Create a Google Account using an existing email address](https://support.google.com/accounts/answer/27441) with `booking@dro.place`. Verify it through the forwarded email. Keep recovery options and two-step verification up to date.
2. From the personal calendar, [share with the booking account](https://support.google.com/calendar/answer/37082) using **See only free/busy (hide details)**. Accept the share as the booking account. This blocks personal conflicts without exposing event details.
3. Check [Audience](https://console.cloud.google.com/auth/audience) on the OAuth project. An External app in production can use the new account. A Personal project can only be used by its creator. If the existing app is Personal under a different account, create a dedicated Personal project under the booking account, enable Calendar API and use its Desktop client. Do not change an existing Personal project's audience.
4. Use the SSH tunnel and working directory in [MacBook Pro setup](#set-up-from-a-macbook-pro). Run `npm run google:setup:mbp -- --booking-account`. Enter the personal calendar ID and the Desktop client credentials. Check the Google consent screen shows **booking@dro.place** before granting access. This mode requests availability on shared calendars and management of calendars created by this app. It checks personal availability, creates **Website bookings** and verifies its owner before printing credentials. For another run, append `--calendar "<Website bookings calendar ID>"`. If creation may already have happened, check Calendar settings for the ID first.
5. In the booking account, open **Website bookings → Settings and sharing**. Give the personal account **Make changes and see event details** to edit the original events. Use **Make changes and manage sharing** only for full calendar administration. Accept the share and choose a distinctive colour. Keep the calendar private. New approvals invite both the guest and the verified `OWNER_EMAIL`. Edit the event on Website bookings, even if you also see an invitation on your personal calendar. [Meet co-host permissions](https://support.google.com/meet/answer/10885841) are separate.
6. Before deploying, confirm free/busy works for both calendar IDs. Keep `OWNER_EMAIL` as the verified personal inbox and `GOOGLE_CALENDAR_ID` as the personal calendar ID. Update `GOOGLE_REFRESH_TOKEN` and `GOOGLE_BOOKINGS_CALENDAR_ID` together, plus the Google client pair only if the project changed. Preserve the old calendar. Run the live test below and check the organiser shown to the guest, Meet access from the personal account and a busy time on the personal calendar.

## Set up from a MacBook Pro

Use the MBP for the browser and the Mac mini for the code and credentials. The preview uses simulated services. You only need the provider sign-ins to go live.

**MBP Terminal.** Connect both Macs to Tailscale. Use your SSH destination for the mini in place of `mini` if needed.

```sh
ssh -o ExitOnForwardFailure=yes -L 127.0.0.1:53682:127.0.0.1:53682 mini
```

**Inside that SSH session.** Use the checkout with the calendar and private links. The old public-only checkout lacks the port option. Keep this session open through Google sign-in.

```sh
cd ~/Documents/code/dylanOshima.github.io-links/worker
git branch --show-current
node --version
npx wrangler login --device --browser=false
```

Expect `booking-links` and Node 22.24 or newer. Dependencies are already installed on the mini. Open the verification URL in the MBP browser and enter the code printed in this session. Run `npx wrangler whoami` on the mini and confirm the account owns `dro.place`. Skip login if already authenticated to that account. [Wrangler device sign-in](https://developers.cloudflare.com/workers/wrangler/commands/general/) needs no browser on the mini.

**First-time setup only**. For the existing site, follow [Resume the dro.place setup](#resume-the-droplace-setup) above.

1. Leave the D1 commands in step 1 to the lead. Keep using the same mini account.
2. Follow [Google](#2-google) in the MBP browser. At the terminal step run the following in the SSH session.

   ```sh
   npm run google:setup:mbp
   ```

   On the MBP, first visit [the local connection check](http://127.0.0.1:53682/ready) while the helper is running. Expect “Connected to the booking helper”. If it fails, check the SSH forward before granting access. The plain `npm run google:setup` command picks a random port, so it will miss this tunnel.

   Open the entire printed Google URL on the MBP. The [desktop app callback](https://developers.google.com/identity/protocols/oauth2/resources/loopback-migration) goes through SSH to the mini. Keep the terminal private. It displays credentials. No public callback, Google redirect URL entry or Tailscale Serve change is needed.
3. In the MBP browser complete [Turnstile](#3-turnstile), [email](#4-email) and the rate limit in [step 6](#6-protect-the-route-then-deploy). Use only the production hostname for the real widget.
4. In SSH run the seven secret prompts in [Secrets](#5-secrets), one at a time. Clear terminal scrollback with ⌘K when finished. Keep the client secret, refresh token, widget secret and login codes out of chat.
5. Tell the lead when done and whether the GitHub site key variable is set. If it is missing, share only the **public site key**. The lead handles D1, the initial hash key, the Worker deployment and the unlinked site release once approved. Try [the real booking](#8-try-it) on the MBP before linking the page. After launch, use the same SSH destination without the port forward for [link management](#private-links).

If port 53682 is occupied, choose a free port on both Macs. Update both numbers in the SSH forward and run `npm run google:setup -- --port <chosen-port>` with the same port. Use the connection check printed by the helper. If Google cannot connect, confirm the SSH terminal is still running the helper, and the browser is on the MBP that started SSH. If the helper already created a calendar, reuse it with `npm run google:setup:mbp -- --calendar "<calendar id>"`. The terminal must show both GOOGLE_REFRESH_TOKEN and GOOGLE_BOOKINGS_CALENDAR_ID before you count the setup as successful. If the browser lands on a failed callback, keep the full address private. Check only the port against the SSH tunnel. If they differ, stop that helper with Control-C and use the MBP command for a fresh login. Close SSH with `exit` once finished.

## Run it locally

```sh
cd worker && npm ci   # once
npm run dev
```

This starts the API at `http://localhost:8787/api/booking/slots`. To run the page too, use a second terminal in the site root with the public Turnstile test key.

```sh
PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA npm run dev -- --host 127.0.0.1 --port 4321
```

For a private preview from the MBP, forward the page port from MBP Terminal with `ssh -N -L 127.0.0.1:4321:127.0.0.1:4321 mini` and open [the booking page](http://127.0.0.1:4321/book/). Skip this if the mini already serves the preview over Tailscale. The browser calls the page’s own origin for slots and requests. Keep the Worker port local.

Google, Turnstile and email are fakes, so it needs no account. The owner's email, with its review link, is printed in the terminal.

- Any Turnstile token passes, except `fail`.
- The caps apply here too. Delete `worker/.wrangler` to start again.
- Run the daily clean-up with `curl localhost:8787/cdn-cgi/handler/scheduled`.

`npm test` and `npm run check` need no account either.

## Where things are

| | |
|---|---|
| `src/config.ts` | Hours, caps and the wording of the invite |
| `src/slots.ts` | Which times are offered |
| `src/requests.ts` | A visitor's request, and the order of checks |
| `src/review.ts` | Approve and decline |
| `src/store.ts` | The SQL for requests |
| `src/links.ts`, `scripts/links.mjs` | Private links, and the command that manages them |
| `src/google.ts`, `src/turnstile.ts` | Calls to other services |
| `dev/fakes.ts` | Fake services, for tests and `npm run dev` |

## First set-up

Full checklist for the person deploying. Use the free plans. Run commands in `worker/` on the mini. Skip completed steps and use the authenticated account from the MBP instructions above.

### 1. Cloudflare storage

```sh
npx wrangler whoami
npx wrangler d1 list
```

For a new database, run `npx wrangler d1 create dro-booking --update-config=false`. If it exists, reuse its UUID. Replace the all-zero `database_id` on the existing DB binding in `wrangler.jsonc`. Leave `wrangler.dev.jsonc` alone. Review pending migrations, then apply them once (requests and links on this branch).

```sh
npx wrangler d1 migrations list DB --remote
npx wrangler d1 migrations apply DB --remote
```

### 2. Google

1. In [Google Cloud](https://console.cloud.google.com/), make a new project just for this, and turn on the **Google Calendar API**.
2. Under [Google Auth Platform](https://support.google.com/cloud/answer/15544987), set who can use the app. Choose one:
   - **Personal**, if it is offered. Only your own account can use it, it needs no review, and its token does not have the 7-day limit. It can only be chosen when the project is new.
   - **External**. Then go to **Audience** and press **Publish app**, so that it says **In production**. While it says **Testing**, the refresh token stops working after 7 days. You do not need Google's verification for your own use, but you will click through an "unverified app" warning.
3. Under **Clients**, create a **Desktop app** client if onboarding did not create one. Keep the client ID and secret for step 5.
4. Run `npm run google:setup:mbp` over the MBP tunnel, or `npm run google:setup` when the browser and terminal are on the same Mac. Enter the client ID and secret when prompted. Use the account whose calendar will take the bookings. It asks for two permissions: to see when you are busy, and to manage calendars it created itself. It creates a calendar named **Bookings**, then prints a refresh token and that calendar's id.

**If Google says “only be accessed by developer-approved testers”**

The name at the start of that error is the app’s display name. Check the audience separately.

1. On the MBP open [Google Auth Platform → Clients](https://console.cloud.google.com/auth/clients) and select the project containing the exact Desktop client ID you entered. Then open [Audience](https://console.cloud.google.com/auth/audience).
2. For **External → Testing**, go to **Test users → Add users**, enter the Google account that owns the calendar, and save. Only the owner signs in. Guests never need to be testers. For **Personal**, use the Google account that created the app. If you still see a testing error, double-check the project and client ID.
3. While the helper is waiting, reopen its URL on the MBP and select that account. If it exited, restart it in the same SSH session with `npm run google:setup:mbp` and open the new URL.
4. [Testing access expires after seven days](https://support.google.com/cloud/answer/15549945) for these Calendar permissions. For ongoing use with an External app, set **Audience → Publish app** before generating the final token. This changes who can authorize the Google app. It does not publish the booking page.

**Production and verification are separate.** Only the owner authorises Calendar access. Guests do not sign in. For an External app, check the status in [Audience](https://console.cloud.google.com/auth/audience) before submitting anything for brand verification. Google allows [limited-audience use](https://support.google.com/cloud/answer/13464323) with an unverified-app warning. A Personal app has no publishing switch. The app's display name alone does not tell you the audience type.

If you published the app after getting a token, run the script again because the old token still expires. Use `npm run google:setup:mbp -- --calendar "<calendar id>"` over SSH to keep the same Bookings calendar.

Google also ends a refresh token that is unused for six months, or if you remove the app's access.

### 3. Turnstile

In the [Cloudflare dashboard](https://dash.cloudflare.com/), [add a Managed Turnstile widget](https://developers.cloudflare.com/turnstile/get-started/widget-management/dashboard/) for the hostname `www.dro.place` only. Its secret goes in step 5.

Its site key is public. Save it as a GitHub repository variable (not a secret), which the Pages build passes to the page. The build fails without it. In the [GitHub Actions variables](https://github.com/dylanOshima/dylanOshima.github.io/settings/variables/actions), add `PUBLIC_TURNSTILE_SITE_KEY` or run the following command.

```sh
gh variable set PUBLIC_TURNSTILE_SITE_KEY --body "<site key>"
```

### 4. Email

Under [Compute > Email Service](https://developers.cloudflare.com/email-service/get-started/send-emails/) in Cloudflare, check existing senders before confirming DNS changes.

1. In **Email Sending**, onboard the dedicated subdomain `book.dro.place`. The Worker sends from `booking@book.dro.place`. Check SPF and MX on `cf-bounce.book.dro.place`, DKIM on `cf-bounce._domainkey.book.dro.place` and DMARC on `_dmarc.book.dro.place`. Keep the sending policy scoped to that subdomain.
2. In **Email Routing > Destination Addresses**, verify the owner inbox. On the free plan, mail reaches only verified addresses. For privacy enquiries, check the root domain has no conflicting MX or SPF records before enabling Email Routing. Forward only `privacy@dro.place` to the verified inbox. Leave catch-all forwarding off.

### 5. Secrets

Run each command separately and paste the value at its prompt. On first use Wrangler may offer to create a draft Worker. Check the account and name `dro-booking` before accepting. Use your verified destination for OWNER_EMAIL, the actual primary calendar ID (usually your Gmail address) for GOOGLE_CALENDAR_ID, and the ID printed by the helper for GOOGLE_BOOKINGS_CALENDAR_ID. Use the Desktop client credentials and refresh token from step 2 and the private widget secret from step 3.

```sh
npx wrangler secret put OWNER_EMAIL
npx wrangler secret put GOOGLE_CALENDAR_ID
npx wrangler secret put GOOGLE_BOOKINGS_CALENDAR_ID
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put GOOGLE_REFRESH_TOKEN
npx wrangler secret put TURNSTILE_SECRET
```

The release lead generates HASH_KEY once on first deployment. Skip this command if it is already set.

```sh
openssl rand -hex 32 | npx wrangler secret put HASH_KEY
```

Check the names with `npx wrangler secret list`. Clear the terminal scrollback because the Google step displays the refresh token.

### 6. Protect the route, then deploy

1. **Rate limit.** The free plan has one rate limiting rule for the whole zone. Under **Security > Security rules**, check that it is not already in use. If occupied, leave the existing rule intact and review before deploying. For an unused rule, match paths starting with `/api/`, which also covers the [article counter](../counter/README.md), and block for 10 seconds after 5 requests in 10 seconds per IP address.
2. Check that the DNS entry for `www.dro.place` is proxied by Cloudflare and all eight secret names are present. Deploy with `npx wrangler deploy`.
3. **Fail closed.** In the Worker's route settings, set the failure mode to **Fail closed**. Otherwise, once the daily limit is used up, requests skip the Worker and go to GitHub Pages. Check this again after any change to the route.

### 7. Put the page live, without links to it

Merge the site while `bookingOpen` in `src/lib/booking/open.ts` is `false`. `/book/` then works, but nothing links to it and search engines are told to leave it out. Do this only after step 6, because the page needs the Worker.

### 8. Try it

1. `https://www.dro.place/api/booking/slots` lists times, and leaves out one when your calendar is busy.
2. Book at `https://www.dro.place/book/` with a **second email address of your own**, one that is not in Google Calendar if you can. Open the link in the email and approve.
3. **Check that the invite arrives.** Google's documentation does not say outright that invites are sent with the narrow permission we use. If none arrives, stop, and do not widen the permission without a decision.
4. **Check that the invite has a working Meet link**: open it from the second address and join. Google's documentation does not say outright that this permission allows it either. If the approval page says there is no link, look at the event a minute later.
5. Delete the event from the Bookings calendar.

### 9. Keep booking unlisted

After step 8, leave `bookingOpen` set to `false`. Check that `/book/` has a `noindex` tag, is absent from the sitemap and has no link in the site footer. Access stays the same. Guests can still request a meeting at `/book/` or through an existing private link.

## Private links

A link offers one kind of meeting, under its own name, to whoever has it. You still approve every request. From the MBP, connect to Tailscale and run these commands one line at a time. Copy the complete URL including the part after `#`. Use the short ID from `list` to manage it.

```sh
ssh mini
cd ~/Documents/code/dylanOshima.github.io-links/worker
npm run links -- new "Mentoring"
```

For custom hours, a booking limit or an end date, use the options below.

```sh
npm run links -- new "Mentoring with Sam" --minutes 45 --days mon,wed --hours 09:00-12:00 --bookings 5 --until 2027-03-31
npm run links -- list
npm run links -- edit <id> --until none     # changes only what you give, also --name
npm run links -- off <id>                   # or on
npm run links -- remove <id>                # for good; asks first
```

- **The guest sees the name**, on the page and in the invite.
- New links offer **15 min, 30 min or 1 hr** with 30 min selected. The 15-minute option starts every quarter hour. Other starts are half-hourly. Each link copies the public days and hours.
- Set `--minutes 45` (or another number) to fix the length. Older links keep their fixed length. Use `npm run links -- edit <id> --minutes choice` to let guests choose. Already requested meetings keep their length.
- `--bookings` counts every request that waits or was approved, also meetings you later cancelled. Raise the number to allow more.
- If a link leaks, switch it off and make a new one. It can only ask for a meeting, and 5 requests can wait at a time.
- The commands change the live database, using your Wrangler login. Add `--local` for the one of `npm run dev`.
- To start using links on a Worker that is already live, do **Deploy a change** below first.

## Later

- **Deploy a change:** `npx wrangler d1 migrations apply DB --remote`, then `npx wrangler deploy`. Nothing deploys by itself; GitHub only runs the tests.
- **Go back:** `npx wrangler rollback`. This retains database changes. For meeting lengths, revert the site first and keep the duration-aware Worker running for open tabs. Disable requests before rolling back to a Worker that ignores durationMinutes.
- **Turn booking off:** delete the route in the dashboard. The page then says booking is unavailable.
- **Nothing is offered, or it says unavailable:** look in the Worker's logs for `code`.

| Code | Meaning |
|---|---|
| `google_token_400` | The refresh token expired or was revoked. Do step 2, part 4 again with `--calendar`, then replace the secret |
| `google_freebusy_calendar_error` | A calendar id is wrong, or belongs to another account |
| `google_freebusy_bad_answer`, `google_event_get_bad_answer` | Google's answer was incomplete, so the Worker refused to guess. Try again |
| `turnstile_invalid-input-secret` | Wrong `TURNSTILE_SECRET` |
| `email_other`, `other` | An error the Worker does not know. Its text is left out, because it could hold personal data |
| `email_E_RECIPIENT_NOT_ALLOWED`, `email_E_RECIPIENT_PLAN_RESTRICTED` | `OWNER_EMAIL` is not a verified address |

- **Guest details** are cleared from D1 on a decision or during daily cleanup after expiry. The public IP hash is cleared during daily cleanup after 24 hours. Remaining scheduling records are deleted 30 days after the meeting or unsuccessful request, with up to seven more days in restore history. Email, calendar entries and private link names have separate lifetimes.
