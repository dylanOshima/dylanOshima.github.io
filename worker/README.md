# Booking Worker

Answers `www.dro.place/api/booking/*` for the page at `/book/`. What it must do is in [docs/booking.md](../docs/booking.md). Change that first.

## Run it locally

```sh
cd worker && npm ci   # once
npm run dev
```

Serves `http://localhost:8787/api/booking/slots`. Google, Turnstile and email are fakes, so it needs no account. The owner's email, with its review link, is printed in the terminal.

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

For the owner. Every step is free. Run commands in `worker/`.

### 1. Cloudflare storage

```sh
npx wrangler login
npx wrangler d1 create dro-booking
```

Put the `database_id` it prints in `wrangler.jsonc`. It is not a secret. Then create the table:

```sh
npx wrangler d1 migrations apply DB --remote
```

### 2. Google

1. In [Google Cloud](https://console.cloud.google.com/), make a new project just for this, and turn on the **Google Calendar API**.
2. Under **Google Auth Platform**, set who can use the app. Choose one:
   - **Personal**, if it is offered. Only your own account can use it, it needs no review, and its token does not have the 7-day limit. It can only be chosen when the project is new.
   - **External**. Then go to **Audience** and press **Publish app**, so that it says **In production**. While it says **Testing**, the refresh token stops working after 7 days. You do not need Google's verification for your own use, but you will click through an "unverified app" warning.
3. Under **Clients**, create a client of type **Desktop app**.
4. Run `npm run google:setup` and follow it. It asks for two permissions: to see when you are busy, and to manage calendars it created itself. It creates a calendar named **Bookings**, then prints a refresh token and that calendar's id.

If you published the app after getting a token, run the script again, because the old token still expires. Add `-- --calendar <id>` to keep the same Bookings calendar.

Google also ends a refresh token that is unused for six months, or if you remove the app's access.

### 3. Turnstile

In the Cloudflare dashboard, add a Turnstile widget for the hostname `www.dro.place` only. Its secret goes in step 5.

Its site key is public. Save it as a GitHub repository variable (not a secret), which the Pages build passes to the page. The build fails without it:

```sh
gh variable set PUBLIC_TURNSTILE_SITE_KEY --body "<site key>"
```

### 4. Email

Under **Compute > Email Service**:

1. In **Email Sending**, onboard `dro.place`. Let Cloudflare add its SPF, DKIM and DMARC records, and check that all three are there. Its DMARC policy rejects mail that fails, so if `dro.place` sends mail from anywhere else, set that up first.
2. In **Email Routing > Destination Addresses**, add your own address and open the link Cloudflare sends. On the free plan, mail reaches only verified addresses.

### 5. Secrets

Run each one and paste the value when it asks:

```sh
npx wrangler secret put OWNER_EMAIL                   # the address verified in step 4
npx wrangler secret put GOOGLE_CALENDAR_ID            # your main calendar, usually your Gmail address, not "primary"
npx wrangler secret put GOOGLE_BOOKINGS_CALENDAR_ID   # from step 2
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put GOOGLE_REFRESH_TOKEN          # from step 2
npx wrangler secret put TURNSTILE_SECRET              # from step 3
openssl rand -hex 32 | npx wrangler secret put HASH_KEY
```

Then clear the terminal, because it still shows the refresh token.

### 6. Protect the route, then deploy

1. **Rate limit.** The free plan has one rate limiting rule for the whole zone. Under **Security > Security rules**, check that it is not already in use. Then add: path starts with `/api/booking/`, 5 requests in 10 seconds for each IP address, block for 10 seconds.
2. Deploy: `npx wrangler deploy`
3. **Fail closed.** In the Worker's route settings, set the failure mode to **Fail closed**. Otherwise, once the daily limit is used up, requests skip the Worker and go to GitHub Pages. Check this again after any change to the route.

### 7. Put the page live, without links to it

Merge the site while `bookingOpen` in `src/lib/booking/open.ts` is `false`. `/book/` then works, but nothing links to it and search engines are told to leave it out. Do this only after step 6, because the page needs the Worker.

### 8. Try it

1. `https://www.dro.place/api/booking/slots` lists times, and leaves out one when your calendar is busy.
2. Book at `https://www.dro.place/book/` with a **second email address of your own**, one that is not in Google Calendar if you can. Open the link in the email and approve.
3. **Check that the invite arrives.** Google's documentation does not say outright that invites are sent with the narrow permission we use. If none arrives, stop, and do not widen the permission without a decision.
4. **Check that the invite has a working Meet link**: open it from the second address and join. Google's documentation does not say outright that this permission allows it either. If the approval page says there is no link, look at the event a minute later.
5. Delete the event from the Bookings calendar.

### 9. Open booking

When all of step 8 works, set `bookingOpen` to `true` and push to `main`. The site then links to `/book/`.

## Private links

A link offers one kind of meeting, under its own name, to whoever has it. You still approve every request.

```sh
npm run links -- new "Mentoring with Sam" --minutes 45 --days mon,wed --hours 09:00-12:00 --bookings 5 --until 2027-03-31
npm run links -- list
npm run links -- edit <id> --until none     # changes only what you give, also --name
npm run links -- off <id>                   # or on
npm run links -- remove <id>                # for good; asks first
```

- **The guest sees the name**, on the page and in the invite.
- A new link copies the public length, days and hours, so later changes to `src/config.ts` do not reach it.
- `--bookings` counts every request that waits or was approved, also meetings you later cancelled. Raise the number to allow more.
- If a link leaks, switch it off and make a new one. It can only ask for a meeting, and 5 requests can wait at a time.
- The commands change the live database, using your Wrangler login. Add `--local` for the one of `npm run dev`.
- To start using links on a Worker that is already live, do **Deploy a change** below first.

## Later

- **Deploy a change:** `npx wrangler d1 migrations apply DB --remote`, then `npx wrangler deploy`. Nothing deploys by itself; GitHub only runs the tests.
- **Go back:** `npx wrangler rollback`. It does not undo migrations, so a migration must also work with the version before it.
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

- **Personal data** is deleted from D1 after 30 days. Cloudflare can restore a free D1 database to any point in the last 7 days, so a copy exists for up to a week more. Your email and calendar keep theirs. The name of a private link stays until you remove the link.
