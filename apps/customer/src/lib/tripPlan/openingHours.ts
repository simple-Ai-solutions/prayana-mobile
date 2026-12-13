// @ts-nocheck
// Ported from the website (prayana travel-ai-nextjs/utils/openingHours.js, origin/main dd7ec0f2) — keep in step with it.
// Opening hours for the Travel Guide: read what the place data says (Google's
// week, "09:30-18:00 (Closed Mon)", "24/7"…) and check it against the time the
// plan has you there. A plan that sends you to the Louvre on a Tuesday, or to
// the Musée d'Orsay an hour before it shuts, should say so.

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const SHORT = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
const DAY_NAME = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const clean = (s) =>
  String(s || "")
    .replace(/[   ]/g, " ")
    .replace(/\s*[–—]\s*/g, "-")
    .trim();

function parseClock(text, meridiem) {
  const m = String(text).match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] || 0);
  const ap = (m[3] || meridiem || "").toLowerCase();
  if (h > 24 || min > 59) return null;
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  return { minutes: h * 60 + min, meridiem: m[3] ? m[3].toLowerCase() : null };
}

// One day's hours → { open24 } | { closed } | { ranges: [[open, close]] } | null
export function parseDayHours(text) {
  const t = clean(text).toLowerCase();
  if (!t) return null;
  if (/open 24 hours|24\s*\/\s*7|24 hours/.test(t)) return { open24: true };
  if (/^closed\b/.test(t)) return { closed: true };
  const ranges = [];
  for (const part of t.split(/,|\band\b/)) {
    const [a, b] = part.split("-");
    if (!a || !b) continue;
    const end = parseClock(b);
    // Google leaves the meridiem off the start when it matches the end
    // ("2:00 – 6:00 PM").
    const start = parseClock(a, end?.meridiem && !/(am|pm)/i.test(a) ? end.meridiem : null);
    if (!start || !end) continue;
    let close = end.minutes;
    if (close <= start.minutes) close += 1440; // past midnight ("11:30 AM – 12:00 AM")
    ranges.push([start.minutes, close]);
  }
  return ranges.length ? { ranges } : null;
}

// The whole text → { byDay: [7 × dayHours|null] } or { every: dayHours }.
export function parseOpeningHours(text) {
  const raw = clean(text);
  if (!raw) return null;
  const week = raw
    .split(/\s*[•|;]\s*/)
    .map((p) => p.match(/^(monday|tuesday|wednesday|thursday|friday|saturday|sunday):\s*(.+)$/i))
    .filter(Boolean);
  if (week.length >= 2) {
    const byDay = Array(7).fill(null);
    for (const m of week) byDay[WEEKDAYS.indexOf(m[1].toLowerCase())] = parseDayHours(m[2]);
    return { byDay };
  }
  // "09:30-18:00 (Closed Mon)" / "10:00-19:00, closed Tuesdays"
  const closedDays = [];
  const closedMatch = raw.match(/closed\s+((?:(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*[\s,&/]*(?:and\s+)?)+)/i);
  if (closedMatch) {
    for (const d of closedMatch[1].toLowerCase().match(/sun|mon|tue|wed|thu|fri|sat/g) || []) closedDays.push(SHORT[d]);
  }
  const every = parseDayHours(raw.replace(/\(.*?\)/g, "").replace(/closed\s+\w+.*/i, ""));
  if (!every) return null;
  if (!closedDays.length) return { every };
  return { byDay: Array.from({ length: 7 }, (_, i) => (closedDays.includes(i) ? { closed: true } : every)) };
}

// "2-3 hours" → 120, "1.5 hours" → 90, "45 min" → 45 (the low end: it's the
// least the visit needs).
export function durationMinutes(text) {
  const t = String(text || "").toLowerCase();
  const m = t.match(/(\d+(?:\.\d+)?)\s*(?:-\s*\d+(?:\.\d+)?\s*)?(h|hr|hour|min|m\b)/);
  if (!m) return null;
  const n = Number(m[1]);
  return m[2].startsWith("h") ? Math.round(n * 60) : Math.round(n);
}

const hhmm = (mins) => {
  const m = ((mins % 1440) + 1440) % 1440;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
};

// The most common open-day hours in a week (what "usually" means without a date).
function usualDay(byDay) {
  const counts = new Map();
  for (const d of byDay) {
    if (!d || d.closed) continue;
    const key = JSON.stringify(d);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  let best = null;
  let n = 0;
  for (const [k, c] of counts) if (c > n) [best, n] = [k, c];
  return best ? JSON.parse(best) : null;
}

/**
 * Check a visit against the hours.
 *   hoursCheck({ time: "17:00", openingHours: "09:30-18:00 (Closed Mon)", duration: "2-3 hours" })
 *   → { tone: "warn", text: "Closes 18:00 — about 1 hr there" }
 * weekday (0 = Sunday) when the trip has dates; without one, only a problem on
 * every open day is reported, plus the days it's shut.
 * Returns null when there's nothing to say (or nothing to go on).
 */
export function hoursCheck(place, weekday = null) {
  const arrive = (() => {
    const m = String(place?.time || "").match(/^(\d{1,2}):(\d{2})/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  })();
  const parsed = parseOpeningHours(place?.openingHours);
  if (arrive == null || !parsed) return null;

  let day = parsed.every || null;
  let closedNote = null;
  if (parsed.byDay) {
    if (weekday != null) {
      day = parsed.byDay[weekday];
      if (day?.closed) return { tone: "stop", text: `Closed on ${DAY_NAME[weekday]}s — move it to another day` };
    } else {
      day = usualDay(parsed.byDay);
      const shut = parsed.byDay.map((d, i) => (d?.closed ? DAY_NAME[i] : null)).filter(Boolean);
      if (shut.length && shut.length < 7) closedNote = `Closed ${shut.map((d) => `${d}s`).join(" & ")}`;
    }
  }
  if (!day || day.open24 || !day.ranges) return closedNote ? { tone: "info", text: closedNote } : null;

  const need = durationMinutes(place?.duration) ?? 60;
  const at = day.ranges.find(([o, c]) => arrive >= o && arrive < c) || null;
  const next = day.ranges.find(([o]) => o > arrive) || null;
  const lastClose = day.ranges[day.ranges.length - 1][1];

  let problem = null;
  if (!at && next && arrive < next[0]) {
    problem = { tone: "warn", text: `Opens ${hhmm(next[0])} — you arrive ${hhmm(arrive)}` };
  } else if (!at && arrive >= lastClose) {
    problem = { tone: "stop", text: `Closes ${hhmm(lastClose)}, before you get there` };
  } else if (at) {
    const left = at[1] - arrive;
    if (left < Math.min(need, 120) && left < 90) {
      const there = left >= 60 ? `about ${Math.round(left / 30) / 2} hr` : `${left} min`;
      problem = { tone: "warn", text: `Closes ${hhmm(at[1])} — only ${there} there` };
    }
  }
  if (problem) return closedNote ? { ...problem, text: `${problem.text} · c${closedNote.slice(1)}` } : problem;
  return closedNote ? { tone: "info", text: closedNote } : null;
}

/**
 * A trip date as a local calendar day. "2026-10-19" through new Date() is UTC
 * midnight, which is the 18th west of Greenwich; this keeps it the 19th.
 */
export function parseTripDate(value) {
  if (!value) return null;
  const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}
