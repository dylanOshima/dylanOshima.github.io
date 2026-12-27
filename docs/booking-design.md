# Request a meeting at /book/

Follow the [site principles](DESIGN.md) and [booking contract](booking.md). Quoted text is visitor copy. Substitute the actual duration, date, time and zone throughout.

## Entry and layout

While `bookingOpen` is false, keep the page available by direct URL only, with `noindex` and no sitemap entry. When it is true, allow indexing and include the page in the sitemap. Add an underlined **Request a meeting** link to `/book/` above the copyright in the [Base footer](../src/layouts/Base.astro) on every other page using Base, including home, only when open. This keeps the large main navigation within its existing width. Use the shared DRO masthead, navigation, footer and background harmonograph. Keep the header compact so the month is visible on arrival. Use the site’s Karla headings, Lato text and Ubuntu Mono host name. Soften the lines behind the calendar with translucent white, give inputs solid backgrounds and render a still harmonograph when the visitor prefers reduced motion.

Follow the [Calendly monthly and daily view](https://calendly.com/blog/new-scheduling-page-ui). Group the host, meeting name, length, Google Meet and approval notice together. At desktop widths put the month and available times beside this group. On tablets put the host above them. At 760 px and below stack all three. Mark available dates with light grey circles, use white on black for the selected date and show a black Next button beside the selected time. Keep keyboard focus distinct from selection.

## Choose a time

1. Public heading “Request a meeting”. Explain “A request doesn’t reserve the time. If I accept, I’ll email you a calendar invite.”
2. Fetch `GET /api/booking/slots` on entry. Use the returned duration and display the guest’s browser time zone with UTC fallback.
3. Start on the first available local date. Render the full month from Monday, with accessible date labels. Disable unavailable days and month controls outside the range. Selecting another month picks its first available date. Use local calendar dates for the grid and original UTC instants for submissions.
4. Show all starts on that day in 24-hour time, with offsets for repeated wall times. On phones a date tap moves to the times. Selecting another date clears the time.
5. Selecting a time reveals Next. Next replaces the picker with Your details and shows the local date, time range and zone, with both dates if needed. Back restores the picker and focuses the selected time. Keep any text already entered and renew the bot check on returning to details.

The owner offers Monday to Friday, 17:00–20:00 London time, in 30-minute meetings. At most six starts per London day, 17:00 through 19:30. On Tuesday 5 January 2027 those become Wednesday 6 January, 02:00 through 04:30 in Tokyo. Friday evening can become Saturday. Render the returned list, including gaps, without generating or truncating choices.

## Your details

Use the heading “Your details”. Keep visible labels above the fields. Trim input for validation and submission. Count name and note limits in Unicode code points, matching the Worker.

| Label | Control | Inline error |
| --- | --- | --- |
| Name | Required text, autocomplete name, 80 characters | “Enter your name using 1 to 80 characters.” |
| Email | Required email, autocomplete email, 254 characters | “Enter a valid email address using up to 254 characters.” |
| What would you like to discuss? (optional) | Three-row textarea, 500 characters. | “Keep your note to 500 characters or fewer.” |

Associate errors with their fields. Set aria-invalid on affected controls and focus the first invalid control. Clear resolved errors when corrected.

Before the bot check, include an expandable “How I use your details” with “The booking system stores your name, email, note, chosen time and a scrambled version of your IP address. It deletes them 30 days after the meeting, or 30 days after your request if it expires or I decline. Backups can last up to 7 more days. I keep a copy in my email and accepted meetings in my calendar.”

Link to the booking privacy policy at `/privacy/` below the disclosure and from the homepage footer. Open the form link in a new tab without a referrer so that guests keep their entries. The review draft needs a public contact, retention criteria and international transfer details before publication.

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
| 409 slot_taken | “That time is no longer available. Choose another time.” Hide the refused instant for this visit, clear selection and refresh slots, filtering even cached results. Focus the selected date when ready. Use the empty or load error state if needed. |
| 429 too_many | “I can’t take another request right now. You may already have a request waiting for review. Please try again later.” Keep the form. |
| POST 503 unavailable, lost reply, unexpected status or unreadable body | “I couldn’t confirm whether your request went through. Check your connection and try again later.” Keep the form. |

Treat invalid JSON, HTML error pages and unexpected response shapes as unavailable for the relevant operation. Never display server text.

## Sent

Only on 202 with status pending, hide the introduction and replace the picker and form with the following, focus the “Request sent” heading and clear personal data from page state. Keep the local summary. Offer “Back home” linking to `/`.

> **Request sent**
>
> Wednesday 6 January 2027, 02:00–02:30 (Asia/Tokyo)
>
> If I accept, you’ll get a calendar invite by email. If there’s no invite within seven days or by the start of the meeting, whichever comes first, please take that as a no.

## Private links

For a [private meeting link](booking.md#private-links), use the returned name as plain text for both the h1 and browser title. Let long names wrap. Keep the public approval notice. Use the returned length and times. Keep the same local summary, details, recovery and sent states.

If the code is malformed or either call returns `404 link_closed`, hide the introduction, picker and form. Focus a single alert saying “This link doesn’t work any more. Please ask me for a new one.” Do not offer public times or a public booking link.

When the fragment changes, clear the previous meeting and entered details before loading the next one. Keep codes out of the rendered page and other services' URLs. Send them only in the booking API header.

Leave the address unchanged throughout the flow, including after a failed or successful send. The guest can reload, bookmark or copy the link for another session.
