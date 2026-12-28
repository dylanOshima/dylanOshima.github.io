# Article counter

Counts views of blog articles, so Dylan can see which ones reached people. A separate small Worker answers one address, `www.dro.place/api/views`. It shares no code, database or secret with the [booking Worker](../worker/README.md).

## What it does

1. An article page (`/blog/<name>/`) sends the article's name once it is on screen. No other page loads the script. An article with `layout: bare` isn't counted, because it has no link to the privacy policy.
2. The Worker adds one to that article's total for the day.
3. `npm run views` reads the totals.

The page sends nothing if the visitor turned counting off on the [privacy page](../src/pages/privacy.astro), if the browser sends Do Not Track or Global Privacy Control, or if it blocks storage. If the counter is down, the article works as usual and the view is lost.

## What is stored

| Field | Example |
|---|---|
| `day` | `2026-12-28`, in UTC |
| `article` | `hello-world` |
| `views` | `12` |

Nothing about the visitor. No cookies, address, browser, referrer or time of day. Logs are off. The rate limiter sees the IP address and we never store it. Totals have no end date.

**If you change any of this, change the privacy page first.**

## What the number means

- A view is one page load. The same person can add several. Going back to the page may not add one.
- It is always a little low: ad blockers, opted-out visitors and people without JavaScript are missing.
- It can be faked by somebody who copies the request, up to 30 a minute per connection and 20,000 a day in total.
- After 20,000 views in one day, for all articles together, counting stops until midnight UTC.
- Every view uses one request of the daily allowance that bookings share. 100,000 views in a day would close bookings until midnight UTC.
- Days before `countingSince` are unknown, not zero.
- Renaming an article starts a new total.

## Read the totals

```sh
npm run --silent views -- 2026-12-21 2026-12-27
```

Both days count, in UTC. The command can only read. Its key is in this Mac's Keychain as `dro-place-views`.

## Run it locally

```sh
npm ci && npm run dev     # here
npm run dev               # in the site root, second terminal
```

Open `http://localhost:4321/blog/hello-world/`. The local reading key is `local`. Nothing reaches the live site.

## Put it live

Only with Dylan's yes. The order matters: the counter answers before any page uses it, and the new privacy text arrives in the same push as the script. Use Node 22.19 or newer, in `counter/`.

1. `npm ci`, then `npx wrangler login` and choose the account that owns `dro.place`.
2. `npx wrangler d1 create dro-counter`. If it offers to add the database to the configuration, say no. Put the `database_id` it prints in `wrangler.jsonc` and commit it. The ID is not a secret.
3. `npx wrangler d1 migrations apply DB --remote`
4. Make the reading key. It goes to the Keychain and to Cloudflare, and never appears on screen:

   ```sh
   KEY=$(openssl rand -hex 32)
   security add-generic-password -U -a dro.place -s dro-place-views -w "$KEY"
   printf %s "$KEY" | npx wrangler secret put READ_KEY
   unset KEY
   ```

   If Wrangler offers to create the Worker, say yes. Do not read the totals before step 7: until then the key could go to GitHub Pages.
5. **Protect the shared allowance.** All Workers in the account, bookings included, share 100,000 requests a day. In Cloudflare, under **Security > Security rules**, change the existing rate limiting rule from paths starting with `/api/booking/` to paths starting with `/api/`. Keep 5 requests in 10 seconds per IP address. The counter's own limit can't do this, because it runs inside the Worker.
6. `npx wrangler deploy`
7. **Fail closed.** In the settings of the route `www.dro.place/api/views*`, set the failure mode to **Fail closed**, as for bookings. Otherwise, once the allowance is used up, reading would send the key to GitHub Pages.
8. Read today's total: `npm run --silent views -- $(date -u +%F) $(date -u +%F)`. If it answers, push the site to `main`. Keep these commits out of the local `main` until now, because publishing a note from Obsidian pushes everything there.
9. When the GitHub deploy has finished, open an article in a browser that doesn't send Do Not Track or Global Privacy Control. Wait a moment, then read today's total. Turn counting off on the privacy page, open the article again and check that the total stays the same.

## Undo it

Remove `ViewCounter` from `src/components/Entry.astro`. In `src/pages/privacy.astro`, take out the counting section with its script and style, put back the first paragraph and keep the comments section. Remove the counting test from `tests/build.test.ts` and delete `tests/views-choice.test.ts`: the site is only published if its tests pass. Then push. Pages then stop sending. Keep `counter/` until the next step is done. Then, in `counter/`, `npx wrangler delete --name dro-counter` removes the Worker, and `npx wrangler d1 delete dro-counter` removes the totals for good. Remove the key too: `security delete-generic-password -s dro-place-views`.
