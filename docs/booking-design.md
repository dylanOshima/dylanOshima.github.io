# Request a meeting at /book/

Follow the [site principles](DESIGN.md) and [booking contract](booking.md). Quoted text is visitor copy. Substitute the actual duration, date, time and zone throughout.

## Entry and layout

While `bookingOpen` is false, keep the page available by direct URL only, with `noindex` and no sitemap entry. When it is true, allow indexing and include the page in the sitemap. Add an underlined **Request a meeting** link to `/book/` above the copyright in the [Base footer](../src/layouts/Base.astro) on every other page using Base, including home, only when open. This keeps the large main navigation within its existing width. Use Base with its compact navigation, title “Request a meeting” and `background={false}` for clear form labels. Keep the shared footer.

Use [global styles](../src/styles/global.css) for `main`, `h1.page-title` and prose. Use Karla for headings, Lato for labels, copy and controls. Keep the white page, black text and underlined links. Add only scoped styles and a page script. No new fonts or UI library.

| Viewport | Layout in reading order |
| --- | --- |
| 375 px | Centred 300 px column. Full-width day select, two time choices per row (146 px each with an 8 px gap), stacked full-width fields, compact Turnstile, full-width submit. |
| 1280 px | Centred 512 px column. Same order and full-width fields. Three times per row with 8 px gaps, compact Turnstile and a left-aligned submit sized to its text. |

Use three columns when the content column is at least 28rem wide, two from 18rem and one below. Allow wrapping and use border-box sizing. Leave 1.5rem between groups and 0.5rem between labels and controls. Give controls at least 44 px height and 1rem text. Use thin black borders and modest rounding. Invert selected times and the primary action to white on black. Keep native radio marks visible and draw a separate offset focus outline.

## Choose a time

1. Show the h1 “Request a meeting” and “Pick a time to chat with me. I’ll send a calendar invite if I accept. A request doesn’t reserve the time.”
2. Load `GET /api/booking/slots` once on entry. On success show “30 minutes · Times shown in your time zone (Asia/Tokyo).” Read duration from `durationMinutes` and the zone from the browser. If detection fails, use UTC and say “30 minutes · Times shown in UTC.”
3. Label a native select “Day”. Offer only days with starts, earliest first, with the first available day selected. Show “Wednesday 6 January 2027”. Group by local year, month and day using the same zone as the display. Keep each original UTC start as its value. Never filter out local weekends.
4. Below it, use a fieldset with legend “Start time” and native radios in chronological order. Use 24-hour labels such as “02:00”. Include offsets if wall times repeat. Start unchecked. Changing day clears the time. Keep the visitor’s details in memory when they change their choice.
5. On selection reveal the summary and form directly below, leaving focus on the radio for arrow keys. Announce the summary politely. Example “Wednesday 6 January 2027, 02:00–02:30 (Asia/Tokyo)”. Show both dates if the end crosses midnight. Calculate the end from the instant plus the duration.

The owner offers Monday to Friday, 17:00–20:00 London time, in 30-minute meetings. At most six starts per London day, 17:00 through 19:30. On Tuesday 5 January 2027 those become Wednesday 6 January, 02:00 through 04:30 in Tokyo. Friday evening can become Saturday. Render the returned list, including gaps, without generating or truncating choices.

## Your details

Use the heading “Your details”. Keep visible labels above the fields. Trim input for validation and submission. Count name and note limits in Unicode code points, matching the Worker.

| Label | Control | Inline error |
| --- | --- | --- |
| Name | Required text, autocomplete name, 80 characters | “Enter your name using 1 to 80 characters.” |
| Email | Required email, autocomplete email, 254 characters | “Enter a valid email address using up to 254 characters.” |
| What would you like to discuss? (optional) | Four-row textarea, 500 characters. Hint “Up to 500 characters.” | “Keep your note to 500 characters or fewer.” |

Under Email show “I’ll send the invite here if I accept.” Associate hints and errors with their fields. Set aria-invalid on affected controls and focus the first invalid control. Clear resolved errors when corrected.

Before the bot check, show “The booking system stores your name, email, note, chosen time and a scrambled version of your IP address. It deletes them 30 days after the meeting, or 30 days after your request if it expires or I decline. Copies used to restore the database can last up to 7 more days. My email keeps a copy, and my calendar keeps a copy of accepted meetings.”

Place Turnstile under “Bot check” after the note. Show “Loading bot check…” until ready. Allow the challenge to receive keyboard focus. Enable “Send request” only with a selected time and fresh token. Validate on submit and send the [documented JSON](booking.md) once. While waiting, lock edits and repeat submission, mark the form busy and announce “Sending request…”.

## Recovery

Use a polite status region for progress and a single alert for failures. Keep errors beside the relevant step. Preserve typed values through all retries. After every unsuccessful POST, including a lost or unreadable reply, unlock editing, discard the token and reset Turnstile. Never resend automatically. Focus the alert after a failed send unless the recovery step below specifies a different target.

| State | Copy and action |
| --- | --- |
| JavaScript off | In noscript show “Turn on JavaScript and reload this page to see available times and send a request.” Hide inactive controls and loading text. |
| Loading slots | “Finding available times…” Hide stale choices. |
| Empty list | “I don’t have any free times right now. Please check back later.” Offer “Check again” to reload slots. |
| GET 503 unavailable, failed connection or unreadable response | “I couldn’t load available times. Check your connection and try again.” Offer “Try again” to reload slots. |
| Offline before sending | “You’re offline. Reconnect to send your request.” Keep the form and allow manual submission after reconnecting. |
| Widget blocked, missing key, load failure or timeout | “The bot check couldn’t load. Check your connection and allow Cloudflare Turnstile, then try again.” Offer “Retry bot check” to reload in place. Keep sending disabled. |
| Expired token or 403 bot_check | “Please complete the bot check again.” Reset and direct focus to the check. |
| 400 invalid | “Check the highlighted fields.” Map fields to inline errors above. For start say “Choose an available time.” and return to the picker. For turnstileToken use the bot check recovery. |
| 409 slot_taken | “That time is no longer available. Choose another time.” Hide the refused instant for this visit, clear selection and refresh slots, filtering even cached results. Focus Day when ready. Use the empty or load error state if needed. |
| 429 too_many | “I can’t take another request right now. You may already have a request waiting for review. Please try again later.” Keep the form. |
| POST 503 unavailable, lost reply, unexpected status or unreadable body | “I couldn’t confirm whether your request went through. Check your connection and try again later.” Keep the form. |

Treat invalid JSON, HTML error pages and unexpected response shapes as unavailable for the relevant operation. Never display server text.

## Sent

Only on 202 with status pending, hide the introduction and replace the picker and form with the following, focus the “Request sent” heading and clear personal data from page state. Keep the local summary. Offer “Back home” linking to `/`.

> **Request sent**
>
> Wednesday 6 January 2027, 02:00–02:30 (Asia/Tokyo)
>
> This is a request. If I accept, you’ll get a calendar invite by email. If you haven’t received an invite within seven days or by the meeting’s start, whichever comes first, please take that as a no.

## Private links

For a [private meeting link](booking.md#private-links), use the returned name as plain text for both the h1 and browser title. Let long names wrap. Show “Pick a time and I’ll send a calendar invite if I accept. A request doesn’t reserve the time.” Use the returned length and times. Keep the same local summary, details, recovery and sent states.

If the code is malformed or either call returns `404 link_closed`, hide the introduction, picker and form. Focus a single alert saying “This link doesn’t work any more. Please ask me for a new one.” Do not offer public times or a public booking link.

When the fragment changes, clear the previous meeting and entered details before loading the next one. Keep codes out of the rendered page and third-party URLs. Send them only in the booking API header.

Leave the address unchanged throughout the flow, including after a failed or successful send. The guest can reload, bookmark or copy the link for another session.

Turnstile sends its document address to its challenge frame. Load it inside a dedicated same-origin frame at `/book/check.html` with no fragment, so the link stays in the visitor’s address bar without being passed to Cloudflare.
