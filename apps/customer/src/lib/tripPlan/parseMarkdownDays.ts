// @ts-nocheck
// Ported from the website (prayana travel-ai-nextjs/utils/parseMarkdownDays.js, origin/main dd7ec0f2) — keep in step with it.
// utils/parseMarkdownDays.js
//
// Pure helpers for slicing a Quick Itinerary markdown blob into overview +
// per-day sections. Used by both MarkdownViewer (rendering) and
// QuickItineraryGate (deciding what to blur). Keeping the parser in one
// place avoids the two consumers drifting on the day-detection regex.

const DAY_HEADING_REGEX = /(?=^## Day \d+:)/m;
const DAY_TITLE_REGEX = /^## Day (\d+):/;

/**
 * Resolve the raw markdown string from the many shapes the API returns it in.
 */
export function resolveMarkdownString(data) {
  if (!data) return null;
  if (typeof data === "string") return data;
  if (typeof data.markdown === "string") return data.markdown;
  if (typeof data?.markdown?.markdown === "string") return data.markdown.markdown;
  return null;
}

/**
 * Split a markdown blob into `{ overview, days }` where:
 *   - `overview` is the leading section before any `## Day N:` heading
 *     (often the description, duration, budget, etc.). May be `null`.
 *   - `days` is an ordered array of `{ dayNumber, content }`. Content
 *     includes the heading line itself so it can be rendered as-is.
 *
 * No assumptions about heading depth beyond `## Day N:`. Robust against
 * trailing whitespace and missing overview.
 */
export function splitMarkdownIntoDays(input) {
  const text = resolveMarkdownString(input);
  if (!text) return { overview: null, days: [] };

  const sections = text.split(DAY_HEADING_REGEX);
  let overview = null;
  const days = [];

  for (const section of sections) {
    const m = section.match(DAY_TITLE_REGEX);
    if (m) {
      days.push({ dayNumber: parseInt(m[1], 10), content: section });
    } else if (section.trim()) {
      overview = section;
    }
  }

  return { overview, days };
}

/**
 * Slice the markdown into `visible` and `gated` halves at `visibleDayLimit`.
 * Overview always lives in `visible`. Days 1..N go to `visible`, N+1..end to
 * `gated`. Pass `Infinity` to mark everything visible (logged-in user).
 *
 * Returns `{ visibleMarkdown, gatedMarkdown, gatedDayCount, totalDayCount }`.
 */
export function sliceMarkdownForGate(input, visibleDayLimit = 1) {
  const { overview, days } = splitMarkdownIntoDays(input);
  const totalDayCount = days.length;

  if (visibleDayLimit === Infinity || visibleDayLimit >= totalDayCount) {
    return {
      visibleMarkdown: resolveMarkdownString(input),
      gatedMarkdown: null,
      gatedDayCount: 0,
      totalDayCount,
    };
  }

  const visibleDays = days.slice(0, Math.max(0, visibleDayLimit));
  const gatedDays = days.slice(Math.max(0, visibleDayLimit));

  const visibleMarkdown = [
    overview ? overview.trimEnd() : null,
    ...visibleDays.map((d) => d.content.trimEnd()),
  ]
    .filter(Boolean)
    .join("\n\n");

  const gatedMarkdown = gatedDays.length
    ? gatedDays.map((d) => d.content.trimEnd()).join("\n\n")
    : null;

  return {
    visibleMarkdown,
    gatedMarkdown,
    gatedDayCount: gatedDays.length,
    totalDayCount,
  };
}
