# Divya Darshana: manual QA test cases (Android)

Divya Darshana is the app's pilgrimage section: yatra packages such as Char Dham, Do Dham, Kashi, Ayodhya, Braj, Jyotirlinga and Buddhist circuits. All content comes from the live holiday-package catalogue (category "Pilgrimage"). There is no separate backend.

> **SAFETY: payments are live.** Checkout uses **live Razorpay** and the live database (pre_prod too). A booking is created as soon as **Pay ₹…** is tapped, and any payment is real money. **Always stop on the Pay step and do not tap Pay** unless a lead has approved it. Cases marked **needs approval: real money** must not be run without that approval. If one is run by mistake, report the booking ID straight away so it can be cancelled and refunded.

## Before you start

- Use an Android phone with the latest build, signed in with a test account. Sign out only where a case asks you to.
- Turn off Developer options "Don't keep activities" so back navigation behaves normally.
- Ways in:
  - Home: the **Yatras** tile in the category grid, the **Divya Darshana** hero tab (under **More** if it is not shown), the "Sacred Pilgrimage Sites" section's **See all**, the Divya Darshana promo card, and **Pilgrimage sites** in "More to explore".
  - Deep links (run with `adb shell am start -a android.intent.action.VIEW -d "<link>"`):
    - `prayana://divya-darshana` opens the Divya Darshana home.
    - `prayana://divya-darshana/packages` opens All yatras.
    - `prayana://divya-darshana/packages?filter=chardham` opens All yatras on one circuit. Filter keys: `grouptour`, `kashi`, `ayodhya`, `chardham`, `braj`, `jyotirlinga`, `buddhist`.
    - `prayana://divya-darshana/packages?q=kedarnath` opens All yatras with a search.
- Note the catalogue on the day you test: which yatras have group dates, which dates are sold out or past, and which Char Dham packages have a winter blackout. The web admin or the package page shows this. Expected results depend on it.
- Priority: **P0** blocks release, **P1** should be fixed before release, **P2** is polish.

## 1. Getting in and the Divya Darshana home

| ID | Title | Steps | Expected result | Priority |
|---|---|---|---|---|
| DD-001 | Open from the home Yatras tile | 1. Open the app home. 2. Tap **Yatras**. | The Divya Darshana home opens: a header photo, "Divya Darshana by Prayana", "Sacred yatras, cared for", a search box, and promise chips (Darshan assistance, Yatra registration, Tour manager, All meals included). A spinner shows while loading, then the sections appear. | P0 |
| DD-002 | Other entry points | From home, open Divya Darshana each way: the hero tab (or More, then Divya Darshana), **See all** on "Sacred Pilgrimage Sites", the promo card, and "Pilgrimage sites" in More to explore. | Each one opens the same Divya Darshana home. | P1 |
| DD-003 | Deep links | With the app closed, run each deep link listed under "Before you start". | Each link opens the right screen. The `filter` link opens with that circuit chip selected and the `q` link opens with a "kedarnath" search chip. | P1 |
| DD-004 | Sacred circuits tiles | On the Divya Darshana home, scroll to "Sacred circuits" and swipe the tiles. | Only circuits that have yatras are shown, from Kashi, Ayodhya, Char Dham, Braj, Jyotirlinga and Buddhist. Each tile shows "N yatras" ("1 yatra" when there is one) and a photo. | P1 |
| DD-005 | Circuit tile opens a filtered list | Tap the **Char Dham** tile. | All yatras opens with the **Char Dham** chip selected. The count matches the tile's count and every row is a Char Dham, Do Dham, Kedarnath, Badrinath, Gangotri or Yamunotri yatra. | P0 |
| DD-006 | Search from the home | Type `ayodhya` in the search box and tap the arrow (or Search on the keyboard). Then go back, clear the box and tap Search on the keyboard. | The first search opens All yatras with a "ayodhya" chip, listing only yatras that mention Ayodhya. With an empty box nothing happens: no navigation and no error. | P1 |
| DD-007 | Bottom bar: expert and parents | Tap **Talk to an expert**, return to the app, then tap **Plan for parents**. | Talk to an expert opens the dialler with +91 94497 53920. Plan for parents opens WhatsApp to the same number with "Namaste! I would like to plan a comfortable yatra for my parents." filled in. Without WhatsApp, the dialler opens instead. Nothing is sent automatically. | P1 |
| DD-008 | My yatras | Tap **My yatras** at the top right. | The bookings screen opens. Back returns to Divya Darshana. | P2 |
| DD-009 | More yatras section | Scroll to "More yatras". | At most 4 rows, from different circuits where possible (Char Dham first). **See all N** shows the full Pilgrimage count and opens All yatras with no filter. Each row shows duration (e.g. "9N · 10D"), short title, route line, up to 3 inclusions, and "from ₹X / person" or "Price on request". | P1 |

## 2. Group departures (fixed dates)

| ID | Title | Steps | Expected result | Priority |
|---|---|---|---|---|
| DD-010 | Group departures list | On the Divya Darshana home, find "Group departures". | Shows "Fixed dates, one price, a coordinator all the way." with up to 3 group yatras, soonest first. Only yatras tagged as group or fixed departure that still have a future open date are listed. | P0 |
| DD-011 | Starting city chips | Where group yatras start from more than one city, tap each "From" city chip. | Chips list starting cities, with the most yatras first. Only one city is selected at a time and the cards change to yatras from that city (up to 3). With one city only, no chips are shown. | P1 |
| DD-012 | Date chips and price per person | On a group departure card, tap each date chip. | Up to 3 dates, then "+N" if there are more. The chosen chip is filled in. The price and "per person · <date>" update to that date's own fare. **+N** opens the package page. | P0 |
| DD-013 | Past and closed dates hidden | Pick a group yatra where the admin shows a past date, a "sold_out" date and a "cancelled" date, and check its card and its **+N** list. | Past, sold-out and cancelled dates never appear as chips anywhere: not on the card, the package page or checkout. A yatra whose dates are all past or closed is missing from Group departures and the "Group dates" filter. | P0 |
| DD-014 | Seat badge on the photo | Find departures with: 1 to 4 seats left; seats sold with 10 or fewer left; plenty of seats; and no seats left but status still open. | Shown on the card photo: "ONLY N SEATS LEFT" ("ONLY 1 SEAT LEFT" for one); "FILLING FAST"; no badge; "SOLD OUT" in grey. A departure starting within a week but not short of seats gets no badge. Report it if a full date can still be picked and reserved (see DD-016). | P1 |
| DD-015 | Reserve goes to checkout with the date | Signed in, on a group card choose the second date chip and tap **Reserve**. | Checkout opens with that date already chosen and 1 adult. The date shown matches the chip (no day-early error). | P0 |
| DD-016 | Reserve on a full date | Find a departure that is full but still has status open (ask a lead to set one up), choose it on the card and tap Reserve. | Expected: checkout does not offer that date and asks you to pick another; nobody is let through to pay for a seat that does not exist. Record exactly what happens. | P1 |
| DD-017 | Reserve when signed out | Sign out, open Divya Darshana and tap **Reserve** on a group card. | A sign-in prompt says "Sign in to reserve this yatra…". After sign-in you land in checkout for that yatra and date. | P0 |
| DD-018 | Card tap opens the package | Tap the photo or title of a group card. | The package page opens with the maroon "Divya Darshana · BY PRAYANA AI" strip at the top. | P0 |

## 3. All yatras: filters, sort, photos

| ID | Title | Steps | Expected result | Priority |
|---|---|---|---|---|
| DD-019 | Circuit chips | Open All yatras (**See all**). Tap each circuit chip in turn: All, Group dates, Kashi, Ayodhya, Char Dham, Braj, Jyotirlinga, Buddhist. | Only circuits with yatras show a chip. Each chip narrows the list correctly: a Varanasi & Sarnath yatra appears under both Kashi and Buddhist, and Tirupati appears only under All. The count "N yatras" matches the rows. | P0 |
| DD-020 | Group dates chip | Tap **Group dates**. | Only group yatras with a future open date are shown. Each row has a dark "Group · <next date>" tag. | P0 |
| DD-021 | Length chips combined with a circuit | Choose **Char Dham**, then **Up to 3 nights**, **4–6 nights** and **7+ nights**. | Both filters apply together. When nothing matches, "No yatras match these filters." shows with a **Show all yatras** button, which resets everything. | P1 |
| DD-022 | Sort | Tap **Lowest price**, **Highest price** and **Soonest dates**. | The list re-orders and scrolls back to the top. Price sort follows the "from ₹" shown on each row. Soonest puts yatras with group dates first, earliest date first. The selected sort is underlined. | P1 |
| DD-023 | Search chip | Open `prayana://divya-darshana/packages?q=kedarnath badrinath`, then tap the search chip. | Only yatras matching both words are shown. Tapping the chip clears the search and the full list returns. A search with no results says: No yatras match "…". | P1 |
| DD-024 | Every card has its own photo | On All yatras with **All**, scroll the whole list slowly, then repeat on each circuit chip and on Group dates. | **No two cards ever show the same photo**, including look-alike shots of the same ghat or temple, and no filter brings a repeat back. Covers are clear outdoor or temple shots: no offices, hotel renders, people's faces or dark interiors. A card with no photo shows a flower icon, never a broken image. | P0 |
| DD-025 | Photos unique on the Divya Darshana home | On the home, compare the header photo, the circuit tile photos, the group cards and the More yatras rows. | No photo is used twice on the page. | P1 |
| DD-026 | Price on rows | Compare a row's "from ₹X / person" with the cheapest open date in checkout for the same yatra. | They match. A row never shows the price of a past, sold-out or cancelled date. | P0 |

## 4. Package page and checkout for a yatra

| ID | Title | Steps | Expected result | Priority |
|---|---|---|---|---|
| DD-027 | Divya Darshana strip on the package page | Open any yatra from Divya Darshana. Tap the phone button on the strip, then tap **Back to Divya Darshana**. | The strip shows "Divya Darshana · BY PRAYANA AI" with a call button that dials the yatra expert. Back returns to the list you came from, with the same filter and scroll position. The bottom bar shows the per-person price with "+ 5% GST & ₹99 platform fee" (or the option's own GST %). | P0 |
| DD-028 | Share a yatra | On the package page, tap Share. | The shared link is `https://prayanaai.com/divya-darshana/<slug>`, not `/packages/…`. | P2 |
| DD-029 | Group dates in checkout | From a group yatra, tap **Book now**. | Under "Pick a date" there is a row of date chips (weekday, day, month), and only bookable dates are shown. Chips show "N left" when 10 or fewer seats remain, and a per-date price when dates cost different amounts (the cheapest in green). The hint reads "<start> → <end> · group departure". | P0 |
| DD-030 | Not enough seats for the group | On a date showing "3 left", set Adults to 4, then tap that date. | The date cannot be chosen. A message says "Only 3 seats left on <date>" and "Not enough for 4 travellers. Pick another date." If the date was already chosen, **Continue** shows "Only 3 seats left on this date". | P0 |
| DD-031 | Char Dham winter closure | Open a Char Dham or Kedarnath yatra that has no group dates and a winter blackout set (for example mid-Nov to end-Apr). In checkout, pick a start date in January. | A red box shows "Not open on <date>" with the reason (for example the shrine's winter closure) and a button "Start <first open day> instead". Tapping it moves the date to the reopening day. **Continue** on the closed date shows "This trip is closed on that date". | P0 |
| DD-032 | Notice period | On a yatra that needs notice (advance booking days), try a start date inside that period. | Dates inside the notice period are not offered, or Continue says "This package needs N days' notice". | P1 |
| DD-033 | Elderly traveller details | Choose 2 adults. Fill in traveller 1 as age 72 and traveller 2 as age 68, with names and genders. | Ages up to 110 are accepted for adults. Every traveller needs a name, age and gender before Continue. An adult aged under 13 is rejected with "Adults are 13 years or older". | P0 |
| DD-034 | Children on a yatra | Set Children to 1 and add the child traveller. Try age 1, then 13, then 8. | Ages 1 and 13 are rejected with "Children are 2 to 12 years old". Age 8 is accepted. The price breakdown shows a separate Children line, and the summary reads "2 adults, 1 child". | P0 |
| DD-035 | Price breakdown: per person, GST, platform fee | Reach the Pay step with 2 adults. Open the price details. **Do not tap Pay.** | Shown: the per-person rate × travellers, "GST N%" marked "On the whole package…, not per person", "Platform fee · Per booking ₹99", and a Total marked "incl. taxes & fees" that equals the sum of the lines. The button reads "Pay ₹<amount due now>". | P0 |
| DD-036 | Split payment plans | On the Pay step, switch between Pay in full, Split into 2 and Split into 3. **Do not tap Pay.** | The Pay button amount changes to 100%, 50% or 30% of the total, and the bar shows what is due later and by when. | P1 |
| DD-037 | Saved travellers come back | **needs approval: real money.** Complete a yatra booking and payment with an approved test amount, then start checkout for another yatra. | Your own age and gender, and the people you travelled with, are offered again. Your email is filled in. The booking appears under My yatras. | P1 |
| DD-038 | Full payment for a group seat | **needs approval: real money.** On a group date showing "N left", pay in full for 1 adult. Then reopen the yatra. | Payment succeeds and the booking is confirmed. The date now shows one fewer seat left (or SOLD OUT if it was the last). | P1 |

## 5. Resilience, theme and navigation

| ID | Title | Steps | Expected result | Priority |
|---|---|---|---|---|
| DD-039 | No network on the home | Turn on aeroplane mode and open Divya Darshana. Then turn the network back on and tap **Try again**. | Offline: the spinner, then a flower icon with "Couldn't load yatras. Check your connection and try again, or ask our yatra expert." and **Try again**. No crash and no blank white screen. Back online, Try again loads the sections. | P0 |
| DD-040 | No network on All yatras | Turn on aeroplane mode and open All yatras. Turn the network back on and tap **Try again**. | "Couldn't load yatras. Check your connection and try again." with **Try again**, which then loads the list. | P1 |
| DD-041 | Network lost during checkout | Reach the Pay step, turn on aeroplane mode, and change the number of adults. **Do not tap Pay.** | No crash. The price shows as an estimate or "Updating price…" and refreshes once you are back online. | P1 |
| DD-042 | Dark mode | Turn on Settings > Appearance > Dark. Visit the Divya Darshana home, All yatras, a yatra's page and checkout. | Warm brown-black backgrounds, not grey. All text, chips, the selected date and the Reserve button are readable. The status bar icons stay visible over the header photo and after scrolling past it. Light mode looks right again after switching back. | P1 |
| DD-043 | Status bar while scrolling | On the Divya Darshana home in light mode, scroll slowly from the top past the header photo and back. | The status bar is light over the photo and dark on the cream page once the photo has scrolled away, without flicker. No content shows through behind the status bar. | P2 |
| DD-044 | Back navigation | Go Home > Yatras > Char Dham tile > a yatra > Book now. Press the system back button at each step, and also the on-screen back buttons. | In checkout, back goes Pay → Contact → Travellers → package page. Then you return to All yatras (filter kept), the Divya Darshana home, and Home. The app never exits early. | P0 |
| DD-045 | Back from a cold deep link | Close the app and open `prayana://divya-darshana/packages`, then tap the back arrow. Also open `prayana://divya-darshana` and tap back. | All yatras goes back to the Divya Darshana home and the Divya Darshana home goes to the app home. The app never shows a blank screen or closes. | P1 |
