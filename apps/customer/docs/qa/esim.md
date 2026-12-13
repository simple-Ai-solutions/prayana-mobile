# Travel eSIM: manual QA test cases

> **SAFETY: payments are real.** eSIM checkout uses **live Razorpay**, and every paid order makes the provider (Matrix or eSIM Go) issue a real eSIM that we are charged for. Staging (pre_prod) uses the same live database and live Razorpay. **Stop before pressing "Pay securely"** on checkout, and before paying in the Razorpay sheet when you recharge, unless you are buying on purpose and have approval. Cases that need a payment are marked **needs approval: real money**. If you open the Razorpay sheet by mistake, press back to close it. That cancels it quietly and nothing is charged.

**What this covers:** the eSIM home (Top picks, search, Countries/Regions/Global tabs, chips, region rows, "Your eSIM" card), a destination's plans (sheet and the `/esim/[country]` page: Country/Regional, Standard/Unlimited, filters, sort, the "How long is your trip?" helper), checkout up to Pay (traveller details, Matrix KYC fields, promo code, price), the order page (install, QR, passport upload, usage, recharge, GST invoice, troubleshooting), My eSIMs, and the refund policy.

**Assumptions:**
- An Android phone with the current customer build and a signed-in test account. Some cases ask for signed out or guest.
- Open screens with deep links: `adb shell am start -a android.intent.action.VIEW -d "prayana://esim"`. Variants: `prayana://esim?country=JP` (opens Japan's plans), `prayana://esim/my-orders`, `prayana://esim/refund-policy`.
- **Development builds only:** sample data that needs no purchase:
  - `prayana://esim?sample=1`: home with a "Your eSIM" card (Singapore, 900 MB left).
  - `prayana://esim/order/sample?paid=1`: issued, ready to install.
  - `prayana://esim/order/sample-wait?paid=1`: just paid, still being created.
  - `prayana://esim/order/sample-kyc`: a Matrix order waiting for passport photos.
  - `prayana://esim/order/sample-used`: in use, 3.2 GB left of 5 GB.
  - `prayana://esim/my-orders?sample=1`: My eSIMs with sample orders.
- "Offline" means turning mobile data and Wi-Fi off from quick settings.
- Prices come from the live catalogue and change over time. Check that they are consistent between screens, not that they equal a fixed number.
- The app does not check whether the phone supports eSIM. It shows a "Compatible devices" list, and the one-tap install falls back to the QR code.
- Matrix KYC asks for passport photos only (photo page required, back page optional). There is no ticket upload in the app.
- Light mode unless a case says dark mode.

## 1. eSIM home (`prayana://esim`)

| ID | Title | Steps | Expected result | Priority |
|---|---|---|---|---|
| ESIM-001 | Home opens | Open `prayana://esim`. | A short skeleton first. Then: back arrow, "Travel eSIM", "Data in 120+ countries · instant QR", a "My eSIMs" pill, Top picks posters, a search box "Where are you travelling?" and the Countries / Regions / Global tabs. Countries is selected. | P0 |
| ESIM-002 | Top picks auto-scroll | Leave the home alone for about 15 s. | Top picks moves one card every few seconds and goes back to the first after the last. Each card shows a country photo, flag and a "from ₹…" price. No two cards share a photo. | P1 |
| ESIM-003 | Top picks pause | Swipe Top picks by hand. Then tap in the search box and type. | After a swipe the row stays still for a while before moving again. While you type it does not move. Tapping a card opens that country's plans. | P2 |
| ESIM-004 | Sticky search and tabs | Scroll down slowly in small steps, taking a screenshot at each step. | The title bar and Top picks scroll away. The search box and tabs stay pinned at the top. No jump, gap or overlap at the moment they pin. | P1 |
| ESIM-005 | Search by name | Type `jap`. | "1 destination" and a Japan row with flag and a "from ₹…" price. The tabs look unselected while a search is shown. Tapping the row opens Japan's plans. | P0 |
| ESIM-006 | Search by ISO code, and Enter | Type `th`, then press the keyboard's search key. | Thailand is listed (a code match counts). The search key opens the first result's plans. | P2 |
| ESIM-007 | Search with no match | Type `zzzz`. Then tap the ✕ in the box. | `No destination matches "zzzz"`. No crash and no empty white area. ✕ clears the box and the previous tab comes back. | P1 |
| ESIM-008 | Chips on Countries | On Countries, tap **Popular**, **Asia**, **Europe**, **Middle East**, **Best value** in turn. | The grid below changes each time and matches the chip, e.g. Middle East shows UAE, Saudi Arabia, Qatar, Turkey. Popular cards have a "Most booked" badge. Best value cards have "Lowest price". | P1 |
| ESIM-009 | See all countries | Tap **See all N countries**. | A sheet lists every country, featured first (France, Spain, Italy, Thailand, Japan…), then the rest A to Z. N matches the number listed. | P1 |
| ESIM-010 | Regions tab | Tap **Regions**. Tap **Europe**, then tap it again. | Europe, Asia Pacific and Americas rows, each with a "from ₹…" price. Tapping Europe opens up to 6 countries plus "Show all N in Europe". Tapping it again closes it. Only one region is open at a time. | P1 |
| ESIM-011 | Global tab | Tap **Global**. Tap a plan, then tap it again. | A list of plans that cover 50+ countries, each showing how many countries it covers. Tapping a plan selects it and shows **Buy this plan**. Tapping it again clears the selection. | P1 |
| ESIM-012 | Your eSIM card | Use an account with an active eSIM, or open `prayana://esim?sample=1` (dev build). | On Countries, above the chips, a "Your eSIM" card shows the country and data left. Tapping it opens that order (sample: My eSIMs). | P1 |
| ESIM-013 | Pull to refresh | Pull the home down. | A spinner shows, then prices reload. No duplicated rows. | P2 |
| ESIM-014 | Offline on open | Go offline. Open `prayana://esim`. Go back online and tap **Try again**. | A cloud icon with an error message and **Try again**. No made-up prices are ever shown. After Try again the home loads normally. | P0 |
| ESIM-015 | Dark mode, home | Switch the phone to dark mode. Open the home and go through all three tabs. | Text is readable everywhere. Cards, chips, the pinned bar and the selected tab use dark backgrounds. There are no white blocks or dark text on a dark background. | P1 |

## 2. Choosing a plan (sheet from home, and `/esim/[country]`)

| ID | Title | Steps | Expected result | Priority |
|---|---|---|---|---|
| ESIM-016 | Plans sheet opens | Tap Japan (or open `prayana://esim?country=JP`). | The sheet slides up with Japan's photo and name, then "Japan only · N" / "Regional · M", Standard / Unlimited, DURATION and DATA chips, and plan rows. One plan is already selected. The bottom bar shows its data, days, price and **Buy now**. | P0 |
| ESIM-017 | Country vs Regional never mixed | In Japan's sheet, switch between **Japan only** and **Regional**. | Japan only lists only Japan plans. Regional lists multi-country plans, which show "N countries" and never "Albania" or another single country name. The counts on the two buttons match the rows. | P0 |
| ESIM-018 | Standard vs Unlimited | Tap **Unlimited**, then **Standard**. | Unlimited rows say "Unlimited". Standard rows show MB or GB, e.g. "500 MB", "1 GB", "1.5 GB". A country with no unlimited plans falls back to Standard and never shows an empty list. | P1 |
| ESIM-019 | Duration and Data filters | Tap a DURATION chip (e.g. "7 days"), then a DATA chip. Then tap **All** on both. | Only plans that match both chips remain. **All** brings every plan back. If no plan matches you see "No plans match these filters." and **Clear filters** works. | P1 |
| ESIM-020 | Sort | Tap each sort: Best value, Price: low to high, Price: high to low, Most data, Longest validity. | The order changes each time and is right: prices go up or down, data goes from most to least, days from longest to shortest. Best value puts the biggest discount first. "Popular" plans stay at the top. | P1 |
| ESIM-021 | Trip helper | In the sheet, pick "7 days" and "Maps & chat", then "1 month" and "Videos & calls". | "BEST FOR YOU" shows a plan that lasts at least the trip and has enough data, with "≈ ₹X a day · you need about N GB". If nothing lasts the trip you see "CLOSEST MATCH" and "No plan lasts … days. Top up when this one runs out.", or no suggestion. Tapping the button selects that plan and it then reads "Selected". | P1 |
| ESIM-022 | Prices agree | Note the selected plan's price in the sheet. Tap **Buy now**. | Checkout's "You pay" and the Pay bar show the same rupee amount. Amounts are whole rupees with a comma for thousands (₹1,299). | P0 |
| ESIM-023 | Plan details and refund link | On a plan, tap **DETAILS**, then "Read the full policy ›". | Details show data, validity, network (e.g. 4G/5G), and calls/SMS only when the provider gives them (otherwise "Data only"). The refund policy page opens. Back returns to the plan. | P2 |
| ESIM-024 | Country page offline | Open a country's plans and go offline before it loads (or open the `/esim/[country]` page offline). | An error with **Retry** and **Browse other countries**. Retry works once online. | P1 |
| ESIM-025 | Buy while signed out or as a guest | Sign out (or use guest). Open a plan and tap **Buy now**. | A sign-in prompt says "Sign in to buy an eSIM — your order and QR code are tied to your account." Checkout does not open until you sign in. | P0 |

## 3. Checkout (`/esim/checkout/[bundle]`): stop before Pay

| ID | Title | Steps | Expected result | Priority |
|---|---|---|---|---|
| ESIM-026 | Checkout layout | Signed in, open checkout for a standard (non-Matrix) plan. | "Checkout · One page · about a minute". A plan ticket (data, validity, network) with **Change**. A traveller row filled from your account with **Edit**. A Price card with "Plan price", any "Discount", "Taxes: Included", "You pay". A promo box, trust chips and the refund line. A pinned bar shows the total and **Pay securely**. | P0 |
| ESIM-027 | Matrix plan asks for more | Open checkout for a plan that needs KYC (Matrix, e.g. a Japan or China plan that asks for a passport). | Extra fields: Leaving, Coming back, Passport number, Date of birth, Home address, City, State, PIN. If you saved a passport in the Identity Vault, a note says "Passport ending XXXX is saved — enter the full number to confirm." | P0 |
| ESIM-028 | Contact validation | Clear the last name and tap **Pay securely**. Repeat with email `abc@`, and with phone `12345`. | Toasts "Add your name", then "Add a valid email", then "Add a valid phone number". The traveller section opens and the page scrolls to it. Razorpay does not open. | P0 |
| ESIM-029 | Matrix field validation | On a Matrix plan, leave in turn: date of birth, travel dates, passport (or enter 5 characters), address. Tap Pay each time. | Toasts "Date of birth required", "Travel dates required", "Passport number required", "Complete address required". Razorpay does not open. | P0 |
| ESIM-030 | Valid promo code | Type a current valid code (ask the team) and tap **Apply**. Then tap **Remove**. | Price card shows "Promo CODE −₹X", "You pay" drops by X, and "You save ₹…" appears. The Pay bar shows the same total. Remove puts the price back. | P0 |
| ESIM-031 | Invalid promo code | Type `NOTACODE` and tap **Apply**. Try an empty box too. | An inline message, e.g. "This code can't be applied to this plan." The price does not change. An empty box does nothing. | P1 |
| ESIM-032 | Promo offline | Go offline, type a code and tap **Apply**. | An error message, no crash, and no change to the price. Apply works again once online. | P2 |
| ESIM-033 | Keyboard and Pay bar | Tap any text field so the keyboard opens. Then close the keyboard. | The Pay bar hides while typing and never covers the field. It comes back when the keyboard closes. | P1 |
| ESIM-034 | Back mid-checkout | Fill some fields, then press the Android back button (and also try the on-screen back arrow). | You go back to the plans without a crash or a half-made order. Reopening checkout starts clean apart from account pre-fill. | P1 |
| ESIM-035 | Close Razorpay without paying | **Careful:** tap **Pay securely**. When the Razorpay sheet opens, press back **at once** without choosing a payment method. | The sheet closes, you are back on checkout with no error toast, and the button works again. Nothing is charged. | P1 |
| ESIM-036 | Dark mode, checkout | Dark mode on, open checkout for both a standard and a Matrix plan. | All fields, labels, the price card, promo box and Pay bar are readable. The Pay button is light with dark text. | P2 |
| ESIM-037 | Full purchase (**needs approval: real money**) | With approval, buy the cheapest standard plan and pay. | Razorpay opens with the same amount as "You pay". After paying you land on the order page with "Payment done · ₹X paid". The QR email arrives. | P0 |
| ESIM-038 | Payment fails (**needs approval: real money**) | With approval, start a payment and let it fail (e.g. a declined card or a cancelled UPI request). | A "Payment failed" toast. You stay on checkout and can try again. No order shows as paid in My eSIMs. | P1 |

## 4. Order page and install (`/esim/order/[orderId]`)

| ID | Title | Steps | Expected result | Priority |
|---|---|---|---|---|
| ESIM-039 | Being created | Open `prayana://esim/order/sample-wait?paid=1` (dev), or a real order just after paying. | "Payment done" banner and "Creating your eSIM · Usually under a minute. This page updates by itself." For a real order, the page switches to the install card without you pulling to refresh. | P0 |
| ESIM-040 | Install on this phone | Open `prayana://esim/order/sample?paid=1` (dev) or an issued real order. Tap **Install on this phone**. | "DO THIS NOW · Install while you're on Wi-Fi". Android's eSIM setup opens. On a phone without eSIM support you get "This phone can't install from a link · Scan the QR code below from Settings → Add eSIM.", not a crash. **Do not finish installing a sample, or a real eSIM you may need later.** A deleted eSIM cannot be reinstalled. | P0 |
| ESIM-041 | QR and manual codes | On the same order, scroll to "Your eSIM QR code". Tap copy on the SM-DP+ address and on the activation code. | The QR is shown. Each copy shows a toast such as "Activation code copied" and the value pastes correctly. | P0 |
| ESIM-042 | Install guide and troubleshooting | Open the install guide. Open each Troubleshooting item. | Step-by-step steps (Open Settings → Add eSIM → … → Turn on roaming). Each problem expands to its answer and closes again. | P2 |
| ESIM-043 | Passport upload (Matrix KYC) | Open `prayana://esim/order/sample-kyc` (dev) or a real Matrix order with status "KYC required". Tap **Photo page**, pick an image, then **Send passport**. | "Add your passport to switch it on". **Send passport** stays disabled until a photo-page image is picked. With a real order: "Passport sent" toast, then "Passport sent · being checked". With the sample there is no real server, so expect the failure toast in ESIM-044. | P0 |
| ESIM-044 | Passport upload fails | Pick a photo, go offline, tap **Send passport**. Also deny photo access when asked. | Offline: "Couldn't send your passport" with a reason, and the photo stays picked so you can retry. Denied: "Photo access needed · Allow photos to add your passport." | P1 |
| ESIM-045 | Usage meter | Open `prayana://esim/order/sample-used` (dev). Then open `prayana://esim/order/sample?paid=1`. | sample-used: a ring showing "64% left", "3.2 GB left" and "1.8 GB used of 5 GB". sample (never connected): "Not connected yet" with "Usage shows here once the eSIM connects…", and no 0% figure. | P1 |
| ESIM-046 | Used up or new eSIM, data figures | Open a real order whose data is used up (ask the team for one). Also check one that has just connected and used nothing yet, and the same orders in My eSIMs. | Used up: "0 MB left" and "Running low — top up below". Nothing used: "0 MB used of …". **Known bug:** both zeros currently show as "Unlimited" ("Unlimited left" / "Unlimited used"). Log it if you see it. | P1 |
| ESIM-047 | Recharge (top-up) | Open an active Matrix order. Tap **Add more data**. | The panel opens with top-up plans and prices. Tapping again closes it. Non-Matrix or inactive orders show no recharge section. Stop here. Paying for a top-up is **needs approval: real money**. | P1 |
| ESIM-048 | GST invoice | On a paid order, tap **Download GST invoice**. | "Preparing invoice…", then the Android share sheet with a PDF named like `Prayana-eSIM-invoice-ESIM-….pdf`. The PDF opens and shows the paid amount. If the invoice isn't ready: "Couldn't get the invoice · The invoice is not ready yet…" | P1 |
| ESIM-049 | Order not found or offline | Open `prayana://esim/order/doesnotexist`. Then open a real order while offline. | "Order not found." for the bad id, and "Couldn't load this order. Please try again." offline. No crash or endless spinner. | P2 |

## 5. My eSIMs and refund policy

| ID | Title | Steps | Expected result | Priority |
|---|---|---|---|---|
| ESIM-050 | My eSIMs list | Tap **My eSIMs** on the home, or open `prayana://esim/my-orders`. | Each order shows country, data, a status pill (Active, KYC required, Validating, Processing, Completed, Failed, Refunded, Payment pending) and data left for active ones. Tapping one opens its order page. | P0 |
| ESIM-051 | Empty and offline states | Use an account with no eSIMs. Then go offline and pull to refresh. | "No eSIMs yet" for the empty account. Offline: "Couldn't load your eSIMs. Please try again." with a retry, not the empty state. | P1 |
| ESIM-052 | Refund policy | Open `prayana://esim/refund-policy` and scroll to the end. Press back. | The full policy is readable in light and dark mode. It agrees with checkout's "Refund if unused (7 days)" and "Once installed and active, eSIMs can't be refunded." Back returns to the previous screen. | P2 |
