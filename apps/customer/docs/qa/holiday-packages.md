# Holiday packages: manual test cases (Android)

These cases cover the holiday package page and the three-step checkout in the customer app on an Android phone. Run them on a phone (or emulator) with the current build installed, signed in with a test account unless a case says otherwise.

> **SAFETY: payments are LIVE.** The app (and pre_prod) talks to the live database and **live Razorpay**. A booking you create is real and a payment you complete charges real money. **Stop at the "Review & pay" step. Do not tap Pay** unless someone has approved it for that run. Cases that need a real payment are marked **needs approval — real money**. If one gets paid by mistake, tell the team straight away so it can be cancelled and refunded.

**Example package:** Bhutan with Punakha, id `6a844ef64d8a64d7325ff23c`

- Package page: `prayana://packages/6a844ef64d8a64d7325ff23c`
- Checkout on a date: `prayana://packages/checkout/6a844ef64d8a64d7325ff23c?date=YYYY-MM-DD`
- Open a link from a computer with `adb shell am start -a android.intent.action.VIEW -d "<link>"`, or paste it into a notes app on the phone and tap it.

Some cases need a package with a particular setup, such as group departure dates, a notice period, a blackout, prices that change with group size, or a children's price. Ask the team which live package has that setup, or use the Bhutan one if it fits.

**How the price is built (for the maths cases):**

- **Trip price** is the per-person price × travellers, plus any extras.
- **GST** is 5% (unless the stay option sets another rate), charged once on the whole trip price. It is not charged per person.
- **Platform fee** is ₹99, charged once per booking after GST.
- **Total** = trip price + GST + ₹99.
- The server currently adds a **₹200 per-booking markup** to the trip price. There is a server fix to remove it. Until that fix is deployed, the trip price for 2 adults is 2 × rate + ₹200, not exactly double the 1-adult price. Note on each price-maths run whether the fix was live.

Priorities: **P0** blocks release, **P1** must fix soon, **P2** polish.

---

## 1. Package page

| ID | Title | Steps | Expected result | Priority |
|---|---|---|---|---|
| PKG-001 | Package page opens from a deep link | Open `prayana://packages/6a844ef64d8a64d7325ff23c`. | The Bhutan with Punakha page loads with its photo, title, nights/days chip (e.g. "5N · 6D"), the route line and the bottom bar showing a price and **Book now**. No error or blank screen. | P0 |
| PKG-002 | Unknown package id | Open `prayana://packages/000000000000000000000000`. | The page shows "Package not found" and a **Browse packages** button that opens the packages list. | P1 |
| PKG-003 | Stay options shown | On a package with several stays (e.g. Essential / Comfort / Signature), look at **Choose your stay**. | Every option is shown as a tile with its name, photo and per-person price. The cheapest has a "Lowest price" badge and the others show "+₹N" more. One option is selected (the "Most popular" one, or the one you picked last time on this trip). | P0 |
| PKG-004 | Picking a stay updates the bar | Tap a different stay (e.g. Signature). | The tile is highlighted. The bottom bar shows that stay's name and its per-person price, with "+ 5% GST & ₹99 platform fee" under it. The hotel list under the tiles changes to that stay's hotels. | P0 |
| PKG-005 | Compare options | Tap **Compare options** under the stay tiles. Then tap **Choose** on a column. | A sheet titled "Compare options" lists each stay side by side (per person, hotel type, hotels). Tapping Choose selects that stay and closes the sheet. | P1 |
| PKG-006 | Per person / For N switch | Set the group size to 2 or more on the holidays list. On the package page, switch **Per person** to **For 2**. | The tiles show each stay's total for the group, marked "incl. taxes". The bottom bar shows "for 2 · incl. taxes" with the group's total. Switching back shows per-person prices again. | P1 |
| PKG-007 | "Price per person" group-size card | Open a package whose price depends on group size (e.g. a Rajasthan / Golden Triangle trip). | A **Price per person** card says "The more of you travel, the less each person pays. + 5% GST". It has rows such as "1 traveller", "2–3 travellers", "6+ travellers", each with a "₹X / person" price. Cheaper rows say "save ₹N each". Your row is highlighted with "You: N adults = ₹…". | P1 |
| PKG-008 | Tapping a group-size row | In the Price per person card, tap the "4–5 travellers" row (or another row). | That row becomes highlighted. The group size becomes 4 and the bottom bar price changes to that row's per-person rate. Book now carries 4 adults into checkout. | P1 |
| PKG-009 | Inclusions | Look at the row of icons under the description (Hotels, meals, Transfers, Guide…). Tap it. | The icons match what the trip includes. Tapping opens the full included list and a "NOT INCLUDED" list. | P1 |
| PKG-010 | Itinerary | Scroll to **Day by day**. Tap Day 2, then tap Day 1. | Day 1 is open at first and the other days are folded. Tapping a day opens or closes it, showing the description, photo, places, hotel ("Stay: …") and meals. The day count matches the package length. | P1 |
| PKG-011 | WhatsApp button | Tap the green WhatsApp button in the bottom bar. | WhatsApp opens a chat with the Prayana number, with the message "Hi, I have a question about "Bhutan with Punakha"" already filled in. Nothing is sent until you tap send. | P1 |
| PKG-012 | Book now goes to checkout | Pick a stay and tap **Book now**. | Checkout opens at "1 of 3 · Date & travellers". It shows the same stay (as "Your stay" with a **Change** link) and the same number of adults as the package page. | P0 |
| PKG-013 | Book now when signed out | Sign out. Open the package and tap **Book now**. | You are asked to sign in. After signing in you land on checkout with the same stay and travellers. | P0 |

## 2. Checkout step 1: Date & travellers

| ID | Title | Steps | Expected result | Priority |
|---|---|---|---|---|
| PKG-014 | Step header and summary | Open checkout from Book now. | The top bar shows "Checkout" and "1 of 3 · Date & travellers". The summary card shows the trip photo, title, "5N/6D · N travellers" and the stay name. | P0 |
| PKG-015 | Changing the stay in checkout | Tap **Change** next to "Your stay" and pick another stay. | All stays are listed with their per-person prices. Picking one closes the list, and the price details and bottom total update to the new stay. | P1 |
| PKG-016 | Flexible trip: free date picker | On a trip without group departure dates, open checkout with no date. Tap **Start date** and pick a date. | The section is titled "When do you start?". After picking, the text under it says "Ends <date> · N nights", and the end date is the start plus the trip's nights. There is no separate end date field. | P0 |
| PKG-017 | Group departure: date chips | Open checkout for a package with group departure dates. | The section is titled "Pick a date" and shows a row of chips (weekday, day, month). Chips with 10 or fewer seats say "N left". When dates have different prices, each chip shows its price and the cheapest is green. Under the row it says "Group departure — it runs only on these dates." Tapping a chip selects it and shows "<start> → <end> · group departure". | P0 |
| PKG-018 | Date from the link is kept | Open `prayana://packages/checkout/6a844ef64d8a64d7325ff23c?date=<a valid open date>`. | That date is already selected (as the start date or as the highlighted chip, scrolled into view), and the end date is filled in. Continue works without picking again. | P1 |
| PKG-019 | Notice period: early dates blocked | On a package with a booking notice (e.g. 7 days), open the start date picker. Then open checkout with `?date=` set to tomorrow and tap Continue. | In the picker, dates inside the notice period can't be picked. With tomorrow passed in the link, Continue shows "This package needs 7 days' notice" and "Earliest start: <date>", and you stay on step 1. | P0 |
| PKG-020 | Notice period: departures hidden | On a group-departure package with a notice period, check a departure that starts inside it. | That departure is not offered as a chip. | P1 |
| PKG-021 | Peak-season blackout warning | On a package with a blackout (for example 15 Dec 2026 – 15 Jan 2027), open checkout with `?date=2026-12-20`. | A red box under the start date says "Not open on Sun, 20 Dec 2026", gives the package's reason (or "This trip is not running on these dates."), and has a **Start Sat, 16 Jan 2027 instead** button. | P0 |
| PKG-022 | "Start <date> instead" | In PKG-021, tap **Start … instead**. | The start date changes to 16 Jan 2027, the end date moves to match, the red box disappears and the price refreshes. | P0 |
| PKG-023 | Blackout edges | Using the same blackout, pick 14 Dec 2026, then 15 Dec 2026, then 15 Jan 2027, then 16 Jan 2027. | 14 Dec: no warning. 15 Dec and 15 Jan: warning, next open day 16 Jan 2027. 16 Jan: no warning. | P1 |
| PKG-024 | Continue on a closed date | Leave a blackout date selected and tap **Continue**. | A message says "This trip is closed on that date" and "Pick Sat, 16 Jan 2027 or later". You stay on step 1. | P0 |
| PKG-025 | Sold-out and closed departures | On a group-departure package where one date is full or closed, look at the chips. | Full, closed or sold-out departures are not shown. If every departure is gone, the trip shows the free date picker instead ("When do you start?"), not an empty row. | P0 |
| PKG-026 | Not enough seats for the group | Pick a chip showing "2 left", then raise Adults to 3. Tap Continue. Then tap that chip again. | Continue says "Only 2 seats left on this date" and "Pick another date for 3 travellers". Tapping the chip shows "Only 2 seats left on <day> <mon>" and "Not enough for 3 travellers. Pick another date." The chip looks greyed out. | P0 |
| PKG-027 | No date picked | Clear or don't pick a date and tap Continue. | A message says "Pick a start date" (flexible trip) or "Pick a date" (group departure). You stay on step 1. | P1 |
| PKG-028 | Traveller counters | Use the Adults and Children +/− buttons. | Adults can't go below 1 or above 20. Children can't go below 0 or above 10. The summary card, price details and bottom bar update each time. | P1 |
| PKG-029 | Single rooms | On a stay with a single-room supplement, set Single rooms to 1, then try to go above the number of adults. | A Rooms section explains the supplement. Each room adds that amount, shown in the price details as "Single rooms ₹X × 1 room". You can't add more single rooms than adults. | P2 |
| PKG-030 | Extras | On a package with extras, tick one. For a "per couple" extra, change "How many couples?". | The extra is ticked, its price shows in the price details, and the total goes up by that amount (plus GST). The couples counter can't go above what the number of travellers allows. | P2 |

## 3. Price maths

Read the numbers in the step 1 **Price details** with **See all** open.

| ID | Title | Steps | Expected result | Priority |
|---|---|---|---|---|
| PKG-031 | Price details lines | On step 1 tap **See all**. | Lines are shown for: the stay (trip price) "₹rate × N adults", any extras, "GST 5%" with "On the whole package (₹…), not per person", "Platform fee · Per booking ₹99", and a bold **Total** with "N travellers · incl. taxes & fees". Tap **Hide** and you see just the stay line, one "…fees & GST" line and the Total. | P0 |
| PKG-032 | GST is 5% of the trip price | With 2 adults and no extras or coupon, note the trip price and the GST line. | GST = 5% of the trip price, rounded to the rupee. It is not 5% per person added twice, and it is not charged on the ₹99. | P0 |
| PKG-033 | Total adds up | Same screen as PKG-032. | Total = trip price + GST + ₹99, to the rupee. The bottom bar shows the same total with "incl. taxes & fees". | P0 |
| PKG-034 | 1 vs 2 adults | Note the trip price with 1 adult, then with 2 adults (same stay and date). | **With the server fix deployed:** the trip price for 2 adults is exactly double the 1-adult price. GST doubles too, but the ₹99 fee stays the same, so the total is less than double. **Before the fix:** each trip price includes the ₹200 markup once, so 2 adults = 2 × (1-adult price − ₹200) + ₹200. Write down which case you saw. | P0 |
| PKG-035 | Per-person price matches the page | Compare the per-person price on the package page's bottom bar with "Your stay … ₹X per person" in checkout and the "₹X × N adults" line. | All three show the same per-person rate (before GST). | P1 |
| PKG-036 | Children's price | Add 1 child (2–12) on a package with a children's rate. | A separate "Children ₹X × 1 child" line appears at the child rate, not the adult rate. GST is 5% of adults + children together. Total = all lines + GST + ₹99. | P1 |
| PKG-037 | Group-size tiers in checkout | On a group-size-priced trip, go from 1 to 2, 4 and 6 adults. | "₹X per person for N" under Your stay changes at each tier, matching the Price per person card on the package page. The adults line is that tier's rate × adults. | P1 |
| PKG-038 | Price while offline | Turn on airplane mode, then change Adults on step 1. | The price details say "Estimate" with "Fees, taxes and extras are added once the price loads", and the bar hint says "estimate". When you go back online and change something, the full breakdown comes back. | P1 |

## 4. Checkout step 2: Contact

| ID | Title | Steps | Expected result | Priority |
|---|---|---|---|---|
| PKG-039 | Contact filled from the account | Continue to step 2 with an account that has a name, email and phone. | The header shows "2 of 3 · Contact". Name, email and phone are filled in, with "Filled in from your account. Change them if someone else is the lead traveller." No "Guest" or "User 1234" names appear. | P1 |
| PKG-040 | Invalid contact details | Try each one and tap Continue: an empty name; email `abc@` ; phone `12345`. | Each shows its own message: "Name required", "Valid email required", "Valid phone required". You stay on step 2. | P0 |
| PKG-041 | Traveller age and type rules | With 2 adults and 1 child, fill traveller cards: give an adult age 10, then the child age 15. Leave traveller 2's name blank. | Continue shows "Traveller 2 is an adult / Adults are 13 years or older", "Traveller 3 is a child / Children are 2 to 12 years old", and "Add Traveller 2's name". Each time, the card with the problem opens. Age takes only up to 3 digits. | P0 |
| PKG-042 | Traveller cards one at a time | Fill traveller 1's age and gender, then tap **Add traveller 2 · Adult**. Before finishing traveller 2, tap **Add traveller 3**. | Traveller 1 shows your contact name ("· contact person"). Finished cards fold to "Name · 34 yrs · Male" with a tick. You can't add the next traveller until the open one is complete (a message says what's missing). Gender is optional, and tapping a selected gender clears it. | P1 |
| PKG-043 | Saved travellers | After one booking with named travellers (see PKG-050), start another checkout and open traveller 2. | Chips such as "Asha · 31" appear above the name. Tapping one fills the name, age (a year older if saved last year) and gender. Your own age and gender are already filled in. | P2 |
| PKG-044 | Slim Continue above the keyboard | On step 2, tap into the phone field, then special requests, then a traveller's age. | While the keyboard is up, the big bottom bar hides and a slim **Continue →** sits just above the keyboard. The field you are typing in is never hidden behind the keyboard or the button. Tapping the slim Continue closes the keyboard and checks the step. | P0 |

## 5. Checkout step 3: Review & pay

| ID | Title | Steps | Expected result | Priority |
|---|---|---|---|---|
| PKG-045 | Review summary | Continue to step 3. | The header shows "3 of 3 · Review & pay". The review card shows the stay, travellers, travel dates, names with ages, contact, and email, all matching what you entered. The price details match step 1. | P0 |
| PKG-046 | Part payment: pay now, rest later | Look at **Choose payment plan** and try each plan: Pay in full, Split into 2, Split into 3. | Each plan shows what you pay now: 100%, 50% or 30% of the total, rounded up. For a split plan, a "Payment schedule" shows "Due now" and later dates with amounts that add up to the total. The bottom bar shows "Pay ₹<now>" and "now · ₹<rest> later, by <date>". The note says "You'll pay ₹X now and the rest (₹Y) later, no interest." | P0 |
| PKG-047 | Coupon | Type an invalid code and tap Apply. Then apply a valid test code (ask the team), then tap Remove. | Invalid: red text such as "This code can't be used here". Valid: green "<CODE> applied: you save ₹N", a "Coupon <CODE>" line in the price details, a lower total, and the box locks. Remove clears it and the total goes back. | P1 |
| PKG-048 | Cancellation terms | On a package with its own cancellation rules, look at **Cancellation terms**. | Rows read like "15+ days before departure · 100% refunded", "7–14 days before departure · 50% refunded", then "No refund" in red for the last stretch. A note says refunds are less the ₹99 platform fee. | P1 |
| PKG-049 | Terms must be ticked | Without ticking "I agree to the …", tap Pay. Then tap one of the linked terms. | Pay shows "Please accept the terms to continue" and nothing is charged (no booking, no Razorpay window). Tapping a linked document opens it in the app. | P0 |
| PKG-050 | Full booking and payment | **Needs approval — real money.** With approval, tick terms, tap Pay, and complete payment in Razorpay. | The booking screen shows "Booked — payment received" with a reference. For a split plan it also shows "₹X left to pay by <date>". The booking appears in My Bookings › Packages. | P0 |
| PKG-051 | Closing the Razorpay window | **Needs approval: creates a real (unpaid) booking.** With approval, tap Pay and then close the Razorpay window without paying. Tap Pay again. | Closing returns you to the review quietly with no error message. Paying again reuses the same booking (the team can confirm only one booking was created), unless you changed travellers, plan, dates or coupon in between. | P1 |

## 6. Navigation, network and display

| ID | Title | Steps | Expected result | Priority |
|---|---|---|---|---|
| PKG-052 | Back steps through checkout | On step 3, press the phone's Back button twice, then once more. Repeat with the top-left arrow. | Back goes from step 3 to step 2, then to step 1, keeping everything you typed. Only from step 1 does Back leave checkout, back to the package page. | P0 |
| PKG-053 | No network on the package page | Turn on airplane mode and open the package deep link. Then go back online and open it again. | Offline: the page shows an error or "Package not found" (no crash or endless spinner). Online: it loads normally. | P1 |
| PKG-054 | No network at Pay | **Stop before paying.** On step 3 with terms ticked, turn on airplane mode and tap Pay. | An error such as "Something went wrong" or "Could not create booking" appears. Nothing is charged and the button is usable again. | P1 |
| PKG-055 | Dark mode | Switch the phone to dark mode and go through the package page and all three checkout steps. | All text is readable on dark backgrounds, including chips, the blackout box, price details, plan cards, traveller cards and the slim Continue. No white blocks or invisible text. | P1 |
