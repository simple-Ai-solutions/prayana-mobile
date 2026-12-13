# Monuments: manual QA test cases

> **SAFETY: payments are real.** The monuments checkout uses **live Razorpay**, and bookings go to real ONDC/ASI sellers. Staging (pre_prod) uses the same live database and live Razorpay. **Stop at the checkout's Review step. Do not press "Pay ₹…"** unless you are making a real booking on purpose and have approval. Cases that need a payment are marked **needs approval: real money**. If the button reads "Confirm" with the note "Test mode: no payment is taken", the server is in test mode and no money moves. Even then, the order still goes to the seller, so ask before you press it.

**What this covers:** the monuments list (Top picks, search and suggestions, state, Near me, All and Museums bubbles, Indian/Foreign prices), the monument page, the live ticket search and checkout up to Pay, My tickets, and the ticket (QR) page with Cancel and Complaint.

**Assumptions:**
- An Android phone with the current customer build installed and a signed-in test account. Some cases ask for signed out.
- Turn mobile data/Wi-Fi off and on from quick settings when a case says "offline".
- Open screens with deep links: `adb shell am start -a android.intent.action.VIEW -d "prayana://monuments"`. Change the URL as needed: `prayana://monuments/taj-mahal`, `prayana://monuments/my-tickets`.
- **Development builds only:** `prayana://monuments/my-tickets?sample=1` and `prayana://monuments/ticket/sample` (or `.../ticket/sample-asi`) show made-up tickets. Their Cancel and Complaint buttons talk to an offline stand-in, not a seller. Use these for the cancel and complaint cases unless you have a real ticket you are allowed to cancel.
- Light mode unless a case says dark mode.

## 1. Monuments list (`prayana://monuments`)

| ID | Title | Steps | Expected result | Priority |
|---|---|---|---|---|
| MON-001 | List opens | Open `prayana://monuments`. | Header shows "Monument tickets", "Official ASI · QR entry" and a "My tickets" pill. Below that: Top picks, the search box, the bubbles and "Popular monuments" with rows. Each row has a photo, name, place, ₹ price and a Book button. | P0 |
| MON-002 | Top picks auto-scroll | Open the list and leave it alone for about 15 s. | The Top picks row moves to the next card on its own every few seconds. After the last card it goes back to the first. Each card shows a different photo and "from ₹…" (or "Free entry"). | P1 |
| MON-003 | Top picks pause after a swipe | Swipe Top picks by hand. | The row stays where you left it for a while before moving on its own again. A tap on a card opens that monument's page. | P2 |
| MON-004 | Next visit card | Sign in with an account that has an issued ticket for today or later. Open the list. | A "Next visit" card appears under Top picks. It shows the soonest upcoming visit. Past or cancelled tickets never appear here. | P1 |
| MON-005 | Indian/Foreign toggle | Note the Taj Mahal's price. Tap **Foreign**. | Prices change everywhere on the screen, e.g. Taj Mahal goes from ₹45 to ₹1,050. Rows without a foreign price show no price. Tap **Indian** to go back. | P0 |
| MON-006 | Foreign carries to booking | With **Foreign** on, tap **Book** on any row. | The ticket search opens with Foreign already selected. | P1 |
| MON-007 | State bubble | Tap the **Delhi** bubble. | The list title changes to "Delhi" and only Delhi monuments are listed. The bubble's count matches the number of rows. The bubble shows a ring. | P1 |
| MON-008 | Tap a selected bubble again | With Delhi selected, tap **Delhi** again. | The list goes back to "Popular monuments". | P2 |
| MON-009 | All and Museums | Tap **All**, then **Museums**. | "All monuments" lists every monument, with walks and food tours at the end. "Museums" lists only museums, with "Museum" next to their price. | P1 |
| MON-010 | Short state names | Scroll the bubbles to Uttar Pradesh, Madhya Pradesh and Jammu & Kashmir. | The labels read "UP", "MP" and "J & K". No label is cut off. | P2 |
| MON-011 | Near me, location allowed | Tap **Near me** and allow location. | "Finding monuments near you…" appears, then "Closest to you" with up to 20 rows sorted by "… km away", nearest first. | P1 |
| MON-012 | Near me, location denied | Deny the location prompt, or turn location off for the app in Settings. Tap **Near me**. | "Location is off" with an **Open settings** button, which opens the app's Android settings. No endless spinner. | P1 |
| MON-013 | Near me, no GPS fix | Turn on location but turn off device location services (or stay indoors with no last-known fix). Tap **Near me**. | Within about 10 s: "Couldn't find your location" and **Try again**. | P2 |
| MON-014 | Sticky search on scroll | Scroll the list down slowly in small steps. | The search box, bubbles and toggle stick to the top below the status bar. Nothing scrolls under the clock. They do not jump or flicker while sticking. | P1 |
| MON-015 | Dark mode | Turn on system dark mode and open the list. | Dark background. All text, prices, bubble labels, the Indian/Foreign toggle and Book buttons can be read. No white blocks. | P1 |

## 2. Search and suggestions

| ID | Title | Steps | Expected result | Priority |
|---|---|---|---|---|
| MON-016 | Empty box suggestions | Tap the search box without typing. | The box moves to the top and a panel opens headed "Popular", listing up to 5 Top-pick monuments with photo, place and price. The bubbles are hidden while the panel is open. Top picks stop moving. | P0 |
| MON-017 | Recent searches | Open Qutub Minar from a suggestion, go back, then tap the box again. | The heading is "Recent and popular". Qutub Minar is first and marked "Recent · Delhi". Repeat with 4 monuments: only the last 3 are kept as recent. This survives an app restart. | P2 |
| MON-018 | Typing shows matches | Type `qut`. | Qutub Minar is listed, with the typed letters in bold. Tapping it opens its page. | P0 |
| MON-019 | Misspellings | Type each and check the top suggestion: `kutub`, `tajmahal`, `elora`, `golkonda`, `humayoon`. | Qutub Minar, Taj Mahal, Ellora Caves, Golconda Fort, Humayun's Tomb. | P0 |
| MON-020 | Place row and "See all" | Clear the box and type `agra`. | First row: "Agra" with a pin icon, "8 monuments · Uttar Pradesh". Then up to 4 monuments with Agra Fort first. Footer: "See all 8 results". | P1 |
| MON-021 | Tap the place row | In MON-020, tap the **Agra** row. | The keyboard closes. The box reads "Agra" and the list shows "8 matches". | P1 |
| MON-022 | See all | Type `fort` and tap **See all N results**. | The panel closes and the list shows "N matches", with the same N as the footer. | P1 |
| MON-023 | State search | Type `madhya`. | The place row reads "Madhya Pradesh · N monuments" and Madhya Pradesh monuments are listed. Delhi (city and state) appears only once when you type `delhi`. | P2 |
| MON-024 | No match | Type `xyzzy`. | The panel shows "Ask ticket sellers for "xyzzy"" with "Not in our list yet". Tapping it opens the ticket search for "xyzzy". | P1 |
| MON-025 | No match, keyboard search | Type `xyzzy`, then press the keyboard's search key. | The ticket search opens for "xyzzy". With a match (e.g. `taj`), the search key only closes the keyboard. | P2 |
| MON-026 | No match after closing panel | Type `xyzzy`, then close the keyboard with Back. | The list area shows "Not in our list yet … "xyzzy"" and a **Search sellers** button. | P2 |
| MON-027 | Clear search | Type `taj` and tap the ⊗ in the box. | The box empties and the list returns to the selected bubble's list. | P2 |
| MON-028 | Search ignores bubble | Select **Goa**, then type `taj`. | Taj Mahal is found. Search covers every monument, whatever bubble is on. | P2 |

## 3. Monument page (`prayana://monuments/<slug>`)

| ID | Title | Steps | Expected result | Priority |
|---|---|---|---|---|
| MON-029 | Deep link opens page | Open `prayana://monuments/taj-mahal`. | Taj Mahal page: photo gallery, name, Agra, Uttar Pradesh, facts (built 1653, UNESCO 1983), and a bottom bar with Indian/Foreign, "from ₹45" and **Book tickets**. | P0 |
| MON-030 | Gallery auto-advances | Stay on the page for about 15 s. | When there are several photos, they move on their own and loop. Each photo shows its credit (Wikimedia Commons / Google Maps). | P1 |
| MON-031 | Hours and closed day | On Taj Mahal, look at Opening hours and tap **See all week**. | Friday reads "Closed". The other days read "30 min before sunrise to 30 min before sunset". "Know before you go" says "Closed on Fridays." Tap **Show less** to collapse. | P1 |
| MON-032 | How far is it? (allowed) | Tap **How far is it?** and allow location. | The row changes to "N km from you", "As the crow flies". No location prompt appeared before you tapped. | P1 |
| MON-033 | How far is it? (denied) | Deny location and tap **How far is it?**. | Toast "Allow location to see how far it is." The page keeps working. | P2 |
| MON-034 | Foreign price on page | Tap **Foreign** in the bottom bar. | Price reads "from ₹1,050". **Book tickets** opens the ticket search with Foreign selected. | P1 |
| MON-035 | Unknown slug | Open `prayana://monuments/not-a-monument`. | "We couldn't find this monument" with an **All monuments** button, which opens the list. No crash. | P1 |
| MON-036 | Share | Tap the share icon. | The Android share sheet opens with "Taj Mahal, Agra, Uttar Pradesh — book entry tickets on Prayana: https://prayanaai.com/monuments/taj-mahal". | P2 |
| MON-037 | Nearby and directions | Scroll to Location and Nearby monuments. Tap a nearby monument, then press Back. Tap **Get directions**. | The nearby monument's page opens. Back returns to the Taj page. Get directions opens Google Maps. | P2 |
| MON-038 | Back from deep link | Open a monument page by deep link with the app closed, then tap the back arrow. | You land on the monuments list, not out of the app. | P1 |
| MON-039 | Offline page | Turn off data and open `prayana://monuments/red-fort`. | The page still shows the name, facts, our price and Book tickets. Google parts (rating, extra photos) may be missing, with no error loop and no crash. | P2 |

## 4. Ticket search and checkout (`/monuments/search`, `/monuments/book`)

| ID | Title | Steps | Expected result | Priority |
|---|---|---|---|---|
| MON-040 | Live tickets load | From Taj Mahal, tap **Book tickets**. | "Asking the official ticket seller. This takes a few seconds." Then "Which entry?", "When are you going?" (days, closed days marked "Closed"), "Entry slot" and "Who's coming?" with counters. | P0 |
| MON-041 | Closed day | On the Taj Mahal search, look at the next Friday. | Marked "Closed". You cannot book that day. | P1 |
| MON-042 | Signed out | Sign out and open a monument's ticket search. Pick tickets. | The button reads "Sign in". Tapping it asks you to sign in and keeps your choice. After you sign in you come back to the same choice. | P1 |
| MON-043 | No network on search | Turn data off and tap **Book** on a monument. | "Couldn't load tickets" with **Try again**. Turn data on and tap Try again: tickets load. | P1 |
| MON-044 | No tickets found | Search sellers for `xyzzy` (MON-024). | "No tickets for xyzzy right now" with **Try again** and **Change city**. No crash. | P2 |
| MON-045 | Checkout up to review (stop before Pay) | Pick 1 adult, tap **Continue**. Fill the visitor details, tap Continue. | "Confirming your tickets and price…", then "Final price", "Your visit", and a Pay button with the seller's amount. **Stop here. Do not press Pay.** | P0 |
| MON-046 | Back from review | On the review step from MON-045, press Android Back. | You go back to the details step, not out of checkout. Press Back again to leave. | P1 |
| MON-047 | Timed-out checkout | Leave the review step open for a long time (e.g. an hour), then go on, or reopen an old checkout link. | "This booking has timed out" with **Back to tickets**. | P2 |
| MON-048 | Pay and get a ticket (**needs approval: real money**) | Only with approval: from MON-045, press **Pay** and complete Razorpay. | The ticket page opens with confetti, "You're all set!" and "Share your story". The QR appears, or "Your QR is on its way from the seller". The ticket shows under My tickets › Upcoming and as "Next visit" on the list. | P0 |
| MON-049 | Cancel Razorpay sheet (**needs approval: real money**) | Only with approval: press **Pay**, then close the Razorpay sheet without paying. | You return to the review step with no "Payment failed" error and no booking created. | P1 |

## 5. My tickets and the ticket page

| ID | Title | Steps | Expected result | Priority |
|---|---|---|---|---|
| MON-050 | My tickets signed out | Sign out and open `prayana://monuments/my-tickets`. | "Sign in to see your tickets" with a **Sign in** button. | P1 |
| MON-051 | Chips and empty states | Sign in with an account that has no tickets and open My tickets. | Upcoming / Past / Cancelled chips. Upcoming says "No tickets yet", with a **Book tickets** button that opens the list. | P1 |
| MON-052 | Offline saved tickets | With tickets loaded once, turn data off and reopen My tickets. | A yellow note: "No internet · showing your saved tickets from …. QR codes still work at the gate." The QR codes still show. | P0 |
| MON-053 | QR full screen | Tap a pass's QR on My tickets. | The QR opens full screen with **Full ticket** and **Done**. The QR is large and sharp enough to scan from another phone. | P1 |
| MON-054 | Ticket page facts | Open a ticket (dev: `prayana://monuments/ticket/sample`). | "ENTRY PASS", the status (Active/Pending/…), Date, slot entry, Visitors (e.g. "2 adults · Indian"), Booking ref (8 characters, capital letters) and Paid. With several passes, arrows/dots move between QRs. | P0 |
| MON-055 | ASI PDF ticket | Dev: open `prayana://monuments/ticket/sample-asi`. | One QR per visitor is shown, and "Open ASI e-ticket (PDF)" opens the phone's PDF viewer. | P2 |
| MON-056 | Cancel flow (sample) | On the sample ticket, open Manage booking › Cancel. Choose "The whole booking", pick a reason, view the quote. Do **not** do this on a real ticket without approval. | The sheet shows Tickets cancelled, Cancellation charges and "You get back ₹…", plus "Nothing is cancelled until you confirm." After you confirm, the status changes to Cancelled and the QR is faded and stamped. | P1 |
| MON-057 | Complaint flow (sample) | On the sample ticket, raise a complaint ("What went wrong?"), then reopen it. | The status shows "Sent to the seller", then the seller's question or offer. Accept, reject and escalate are available as the stage allows. | P2 |
| MON-058 | Share story has no QR | From the post-booking screen, or "Share ticket" where shown, open **Share your story**. | A 9:16 card with the monument photo, name and visit day, and the note "No QR on it, so it's safe to post". No QR on the card. | P1 |
| MON-059 | Refresh status | On a real ticket, tap Refresh status twice quickly. | One toast ("Status is up to date" or "Status check sent"). The second tap does not send a second request. | P2 |
| MON-060 | Ticket not found | Open `prayana://monuments/ticket/does-not-exist` while signed in. | "Ticket not found" with a **My tickets** button. | P2 |
