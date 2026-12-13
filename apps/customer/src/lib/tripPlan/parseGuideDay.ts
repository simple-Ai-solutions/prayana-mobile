// @ts-nocheck
// Ported from the website (prayana travel-ai-nextjs/utils/parseGuideDay.js, origin/main dd7ec0f2) — keep in step with it.
// utils/parseGuideDay.js
//
// Parses one `## Day N:` section of the Quick Itinerary (1-minute plan)
// markdown into the blocks the Travel Guide day card draws. The markdown comes
// in two shapes, both from server/services/itinerary/markdownItineraryService:
//
//   - buildMarkdownPrompt (the model writes it): each time slot has a prose
//     line, a bullet list under "**Must-see highlights:**" or
//     "**Local Experiences:**", and one "> Label: text" tip. Slot headings
//     carry their hours: "### Morning (8:00 AM - 12:00 PM)". Each highlight
//     may be followed by a "Why:" line saying why it's on the day.
//   - composeMarkdownFromStructured: each slot lists places as a "**Name**"
//     line followed by their description and "Tip:" / "Entry Fee:" /
//     "Timings:" / "Why:" / "Good to know:" lines, plus "🍽 **Dish** @
//     Restaurant" food lines. Day-level
//     extras follow the slots: "**Local Experiences:**", "_Nearby:_",
//     "✈️ _Flight:_" and "_Things to try:_".
//
// Each slot keeps all of its places. (The earlier viewer took the day's first
// highlights list — the morning's — and dealt its entries out one per slot,
// so the afternoon card showed a morning place.)

import { dropCoordinateOutliers } from "./coordinateOutliers";

const SLOT_KEYS = { morning: "morning", afternoon: "afternoon", evening: "evening", night: "evening" };

const TIP_LABEL =
  /^(Why(?:\s+we\s+include\s+it)?|Good\s+to\s+know|Best\s+Time|Dress\s+Code|Pro\s+Tip|Photography\s+Tip|Budget\s+Tip|Cultural\s+Tip|Tip|Note|Recommend(?:ation)?s?|Must[\s-]*Try|Don'?t\s+Miss|Entry\s+(?:Fee|Ticket)|Timings?|Wear|Carry|Cost|Price|Warning|Caution|Remember)\s*:\s*(.+)$/i;

// List headers that introduce places / experiences, and the day-level
// "Highlights" summary the composer writes above the slots.
const LIST_HEADER = /^(?:must[\s-]*see\s+|top\s+)?(highlights?|local\s+experiences?|experiences?|best\s+places?|places?)\s*:?$/i;

// The plan's stay is not a stop. The model sometimes lists the night's hotel
// among a day's places ("Hotel Le Littré — check in and leave luggage"); the
// guide never showed hotels, so they're dropped. "Hotel" alone isn't enough —
// in India it names restaurants too (Hotel Mylari) — so a stop is a stay only
// when its name says so AND its details are about staying.
const STAY_NAME = /\b(hotel|resort|hostel|inn|guest\s?house|homestay|home\s?stay|lodge|motel|suites?|villa|residency|zostel|oyo|b&b|bnb)\b/i;
const STAY_DETAIL = /your\s+base\b|check[\s-]?in|check[\s-]?out|\/\s*night|per\s+night|overnight|\bstay\b|accommodation|\brooms?\b|luggage|freshen\s+up/i;
function isStay(p) {
  const name = String(p?.name || "");
  if (/^check[\s-]?in\b/i.test(name)) return true;
  if (!STAY_NAME.test(name)) return false;
  const details = [p.description, p.whyIncluded, p.entryFee, ...(p.tips || []).map((t) => t.text)].filter(Boolean).join(" ");
  return STAY_DETAIL.test(details);
}

// Airports and stations are how the traveller gets somewhere, not where they
// go: the card shows them as a travel step (no number, rating or fee), like
// the package page's Flight block, and they don't count as places.
const TRANSIT = [
  [/\bairport\b/i, "air"],
  [/\b(railway station|train station|junction)\b/i, "rail"],
  [/\b(bus stand|bus station|bus terminal)\b/i, "bus"],
  [/\b(metro station)\b/i, "rail"],
  [/\b(ferry terminal|jetty)\b/i, "sea"],
];
const transitType = (name) => (TRANSIT.find(([re]) => re.test(name || "")) || [])[1] || null;

// "Settle into your accommodation" is the hotel again, as a thing to try.
const STAY_THING = /\b(accommodation|hotel|hostel|resort|check[\s-]?in|check[\s-]?out|settle into)\b/i;

function tidyDay(day) {
  const markTransit = (p) => {
    const type = p.kind !== "experience" && transitType(p.name);
    return type ? { ...p, kind: "transit", transitType: type } : p;
  };
  // A stop's travelFromPrev is the leg from the stop listed before it. When
  // that was the hotel, which isn't shown, the leg would read as starting from
  // whatever card is above — so it goes with the hotel.
  let afterStay = false;
  const slots = day.slots
    .map((s) => {
      const places = [];
      for (const p of s.places) {
        if (isStay(p)) {
          afterStay = true;
          continue;
        }
        const kept = markTransit(p);
        places.push(afterStay && kept.travelFromPrev ? { ...kept, travelFromPrev: null } : kept);
        afterStay = false;
      }
      return { ...s, places };
    })
    // A slot heading with nothing under it is noise.
    .filter((s) => s.description || s.places.length || s.foods.length || s.tips.length);
  return {
    ...day,
    slots,
    highlights: day.highlights.filter((p) => !isStay(p)).map(markTransit),
    experiences: day.experiences.filter((p) => !isStay(p)),
    thingsToTry: day.thingsToTry.filter((t) => !STAY_THING.test(t)),
    // Older plans' flight lines read "(9-10 hoursh)": an "h" added to a
    // duration that already had its unit.
    flights: day.flights.map((f) => f.replace(/(hours?|hrs?)h\)/i, "$1)")),
  };
}

const stripMd = (s) =>
  String(s || "")
    .replace(/\*\*/g, "")
    .replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|$)/g, "$1$2")
    .trim();

// "Hawa Mahal - Palace of winds" / "Hawa Mahal — …" / "Hawa Mahal: …"
function splitNameDescription(text) {
  const t = stripMd(text);
  const dash = t.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (dash && dash[1].length <= 70) return { name: dash[1].trim(), description: dash[2].trim() };
  const colon = t.match(/^([^:]{2,60}):\s+(.+)$/);
  if (colon) return { name: colon[1].trim(), description: colon[2].trim() };
  return { name: t, description: "" };
}

function parseTip(text) {
  const m = stripMd(text).match(TIP_LABEL);
  if (!m) return null;
  const label = m[1].replace(/\s+/g, " ").trim();
  return { label: label.charAt(0).toUpperCase() + label.slice(1), text: m[2].trim() };
}

export function parseGuideDay(content = "") {
  const day = {
    subtitle: null,
    slots: [],
    highlights: [],
    experiences: [],
    nearby: null,
    flights: [],
    thingsToTry: [],
  };

  let slot = null; // current time slot
  let place = null; // current "**Name**" place (composer format)
  let lastPlace = null; // last place listed, bullet or "**Name**" — owns a "Why:" line
  let food = null; // current food line
  let list = null; // "places" | "experiences" | "highlights" | "things"
  let seenContent = false;
  let composed = false; // composer format: "**Name**" places / 🍽 food lines seen

  const lines = String(content).split("\n");
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || /^-{3,}$/.test(line) || /^## Day \d+:/.test(line)) continue;
    // The last day's section runs on into "## Essential Travel Tips" (the
    // viewer splits on day headings only); that belongs to the right column.
    if (/^#{1,2}\s/.test(line)) break;

    // ### Morning (8:00 AM - 12:00 PM) / ### Evening Activities / ### Lunch
    const heading = line.match(/^###\s+(.+)$/);
    if (heading) {
      const text = stripMd(heading[1]);
      const word = (text.match(/^(morning|afternoon|evening|night)\b/i) || [])[1];
      const time = (text.match(/\(([^)]*\d[^)]*)\)/) || [])[1] || null;
      slot = {
        key: word ? SLOT_KEYS[word.toLowerCase()] : "other",
        label: word ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : text.replace(/\s*\([^)]*\)\s*$/, ""),
        time: time ? time.replace(/\s*-\s*/, " – ") : null,
        description: "",
        places: [],
        foods: [],
        tips: [],
      };
      day.slots.push(slot);
      place = food = list = lastPlace = null;
      seenContent = true;
      continue;
    }

    // Day subtitle: an italic line straight under the heading.
    if (!seenContent && /^\*[^*].*[^*]\*$/.test(line)) {
      day.subtitle = line.slice(1, -1).trim();
      seenContent = true;
      continue;
    }
    seenContent = true;

    // Day-level extras (composer format), wherever they appear.
    const nearby = line.match(/^_Nearby:_\s*(.+)$/i);
    if (nearby) {
      day.nearby = stripMd(nearby[1]);
      list = null;
      continue;
    }
    const flight = line.match(/_Flight:_\s*(.+)$/i);
    if (flight) {
      day.flights.push(stripMd(flight[1]));
      continue;
    }
    if (/^_Things to try:_$/i.test(line)) {
      list = "things";
      place = food = null;
      continue;
    }

    // "**Must-see highlights:**", "**Local Experiences:**", "**Highlights:**"
    const header = line.match(/^\*\*([^*]+)\*\*\s*$/);
    if (header && LIST_HEADER.test(header[1].trim())) {
      if (/experience/i.test(header[1])) {
        list = "experiences";
        // The composer writes the day's "**Local Experiences:**" after its
        // slots; the model writes one inside the evening slot.
        if (composed) slot = null;
      } else {
        list = slot ? "places" : "highlights";
      }
      place = food = null;
      continue;
    }

    // Bullets
    const bullet = line.match(/^[-*•]\s+(?!\[[ x]\])(.+)$/i);
    if (bullet) {
      if (list === "things") {
        day.thingsToTry.push(stripMd(bullet[1]));
        continue;
      }
      const item = splitNameDescription(bullet[1]);
      if (!item.name) continue;
      if (!slot) {
        (list === "experiences" ? day.experiences : day.highlights).push(item);
      } else {
        lastPlace = { ...item, kind: list === "experiences" ? "experience" : "place", tips: [] };
        slot.places.push(lastPlace);
      }
      continue;
    }

    // Labelled tip, as a blockquote or a plain line.
    const tip = parseTip(line.replace(/^>+\s*/, ""));
    // "Why:" and "Good to know:" belong to the place listed just above them.
    if (tip && lastPlace && !food && /^(why|good to know)/i.test(tip.label)) {
      if (/^why/i.test(tip.label)) lastPlace.whyIncluded = tip.text;
      else lastPlace.tips.push({ label: "Good to know", text: tip.text });
      continue;
    }
    if (tip) {
      if (place && !food) {
        // A place's fee and hours are facts for its meta row, not advice.
        if (/^entry/i.test(tip.label)) place.entryFee = tip.text;
        else if (/^timing/i.test(tip.label)) place.openingHours = tip.text;
        else place.tips.push(tip);
      } else if (slot) slot.tips.push(tip);
      continue;
    }
    if (/^>+\s*$/.test(line)) continue;

    // 🍽 **Dal Baati Churma** @ Chokhi Dhani
    const foodLine = line.match(/^🍽\S*\s*\*\*([^*]+)\*\*\s*(?:@\s*(.+))?$/u);
    if (foodLine && slot) {
      food = { name: foodLine[1].trim(), restaurant: foodLine[2] ? stripMd(foodLine[2]) : null, description: "" };
      // A food-only slot puts the dish's description before it, as the slot's.
      if (!slot.places.length && slot.description && !slot.foods.length) {
        food.description = slot.description;
        slot.description = "";
      }
      slot.foods.push(food);
      place = null;
      composed = true;
      continue;
    }

    // **Hawa Mahal** — a place in the composer format.
    const boldOnly = line.match(/^\*\*([^*]+)\*\*$/);
    if (boldOnly && slot) {
      place = { name: boldOnly[1].trim(), description: "", kind: "place", tips: [] };
      lastPlace = place;
      slot.places.push(place);
      food = null;
      list = null;
      composed = true;
      continue;
    }

    // Prose
    const text = stripMd(line.replace(/^>+\s*/, ""));
    if (!text) continue;
    if (food && !food.description) food.description = text;
    else if (place && !place.description) place.description = text;
    else if (slot && !slot.places.length && !slot.foods.length) {
      slot.description = slot.description ? `${slot.description} ${text}` : text;
    }
  }

  // A slot's tip that names one of its places ("Reach Hawa Mahal before 9 AM")
  // is that place's "good to know"; the rest stay with the slot.
  for (const s of day.slots) {
    s.tips = s.tips.filter((tip) => {
      const text = tip.text.toLowerCase();
      const owner = s.places.find((p) => {
        const name = p.name.toLowerCase().replace(/^the\s+/, "");
        return name.length >= 4 && text.includes(name);
      });
      if (!owner) return true;
      owner.tips.push(tip);
      return false;
    });
  }

  return tidyDay(day);
}

const MEAL_SLOT = { breakfast: "morning", lunch: "afternoon", snack: "afternoon", dinner: "evening" };

// Some stored coordinates are another place of the same name — the Paris
// plan's "Notre Dame Cathedral" sits in Ho Chi Minh City, its "Latin Quarter"
// in Galway — which put a pin in Vietnam and sent Directions there. The
// Timeline's own rule (utils/coordinateOutliers: 250 km from the day's median
// point, or not plottable at all) decides; a stop it rejects loses its
// coordinates, so Directions searches by name and city and the map leaves it out.
function dropStrayCoordinates(places) {
  const located = places.filter((p) => p.coordinates);
  const kept = new Set(dropCoordinateOutliers(located));
  for (const p of located) if (!kept.has(p)) p.coordinates = null;
}
const sameName = (a, b) => {
  const x = String(a || "").toLowerCase().trim();
  const y = String(b || "").toLowerCase().trim();
  return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
};

// Joins the structured itinerary's record of the same day (when it has
// arrived) onto the parsed markdown: each place's photo, hours, fee, rating
// and local tips, and — for model-written markdown, which has no food — the
// day's food picks in their meal's slot.
export function enrichGuideDay(parsed, structuredDay) {
  if (!structuredDay) return parsed;
  const pool = [...(structuredDay.mainPlaces || []), ...(structuredDay.additionalPlaces || [])];
  // A leg runs from the stop listed before this one in the record. When that
  // stop is the hotel, which the guide doesn't show, the leg would read as
  // starting from the card above it — so it's dropped.
  const legFrom = (match) => {
    const list = structuredDay.mainPlaces || [];
    const i = list.indexOf(match);
    const prev = i > 0 ? list[i - 1] : null;
    if (!match.travelFromPrev?.durationMinutes) return null;
    if (prev && isStay({ ...prev, tips: (prev.tips || []).map((text) => ({ text })) })) return null;
    return match.travelFromPrev;
  };
  const enrich = (p) => {
    const match = pool.find((s) => sameName(s.name, p.name));
    if (!match) return p;
    // The structured record's tips and warnings, minus any the markdown
    // already carries (the composer writes the first one into it).
    const known = new Set((p.tips || []).map((t) => t.text));
    const extraTips = [
      ...(match.goodToKnow ? [{ label: "Good to know", text: match.goodToKnow }] : []),
      ...(match.tips || []).map((text) => ({ label: "Tip", text })),
      ...(match.warnings || []).map((text) => ({ label: "Note", text })),
    ].filter((t) => typeof t.text === "string" && t.text.trim() && !known.has(t.text));
    return {
      ...p,
      tips: [...(p.tips || []), ...extraTips],
      description: p.description || match.description || "",
      // The structured record wins: regenerated reasons land there first,
      // while the guide text can be an older render of the same plan.
      whyIncluded: match.whyIncluded || p.whyIncluded || null,
      image: match.images?.[0]?.url || match.image || null,
      time: match.time || null,
      duration: match.duration || match.visitDuration || null,
      entryFee: p.entryFee || (typeof match.entryFee === "string" ? match.entryFee : null),
      openingHours: p.openingHours || match.openingHours || null,
      rating: match.rating || null,
      localTip: match.localTips?.[0] || null,
      // How the traveller gets here from the previous stop, and where it is:
      // the card's travel line and its Directions link.
      travelFromPrev: legFrom(match),
      coordinates: match.coordinates?.lat != null && match.coordinates?.lng != null ? match.coordinates : null,
    };
  };

  const slots = parsed.slots.map((s) => ({ ...s, places: s.places.map(enrich), foods: [...s.foods] }));
  const hasFood = slots.some((s) => s.foods.length);
  if (!hasFood) {
    for (const f of structuredDay.foodRecommendations || []) {
      const target = slots.find((s) => s.key === MEAL_SLOT[String(f.mealSlot || "").toLowerCase()]);
      if (target) target.foods.push({ name: f.name, restaurant: f.restaurant || null, description: f.description || "", meal: f.mealSlot });
    }
  }

  // The guide's text doesn't say which meal a dish is for; the record does.
  const mealOf = new Map(
    (structuredDay.foodRecommendations || []).map((f) => [String(f.name || "").toLowerCase().trim(), f.mealSlot])
  );
  for (const s of slots) {
    s.foods = s.foods.map((f) => (f.meal ? f : { ...f, meal: mealOf.get(String(f.name || "").toLowerCase().trim()) || null }));
  }

  // The day's extra places (the record's additionalPlaces, listed after the
  // slots as "Local Experiences") carry a visit time. With one, the place
  // joins the schedule at that time as a stop, rather than trailing the day.
  const minutesOf = (t) => {
    const m = String(t || "").match(/^(\d{1,2}):(\d{2})/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  };
  const slotFor = (mins) => slots.find((s) => s.key === (mins < 720 ? "morning" : mins < 1020 ? "afternoon" : "evening"));
  const experiences = [];
  for (const p of parsed.experiences.map(enrich)) {
    const mins = minutesOf(p.time);
    const target = mins != null && slotFor(mins);
    if (!target) {
      experiences.push(p);
      continue;
    }
    target.places.push({ ...p, kind: "place", tips: p.tips || [] });
    // Untimed places keep their order; timed ones fall into time order.
    target.places = target.places
      .map((x, i) => ({ x, i, t: minutesOf(x.time) }))
      .sort((a, b) => (a.t != null && b.t != null ? a.t - b.t : a.i - b.i))
      .map(({ x }) => x);
  }

  dropStrayCoordinates([...slots.flatMap((s) => s.places), ...experiences]);

  // Again after the join: the structured record's fee and tips ("€3000/night",
  // "Check-in and leave luggage") can be what shows a stop is the hotel.
  return tidyDay({
    ...parsed,
    subtitle: parsed.subtitle || structuredDay.subtitle || null,
    slots,
    highlights: parsed.highlights.map(enrich),
    experiences,
    nearby: parsed.nearby || (structuredDay.nearbyCity?.name
      ? `${structuredDay.nearbyCity.name}${structuredDay.nearbyCity.distance ? ` (${structuredDay.nearbyCity.distance})` : ""}${structuredDay.nearbyCity.description ? ` — ${structuredDay.nearbyCity.description}` : ""}`
      : null),
    thingsToTry: parsed.thingsToTry.length ? parsed.thingsToTry : (structuredDay.thingsToTry || []).filter((t) => typeof t === "string"),
  });
}
