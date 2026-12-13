// Turns a 1-min plan (its markdown, plus the structured record when it has
// arrived) into what the guide screen draws: the header facts, each day's
// slots and stops, the closing tips, map points and calendar events. Parsing
// is the website's own (parseGuideDay / enrichGuideDay), so both show the same.
import { splitMarkdownIntoDays } from './parseMarkdownDays';
import { parseGuideDay, enrichGuideDay } from './parseGuideDay';
import { durationMinutes, parseTripDate } from './openingHours';

export interface GuideStop {
  name: string;
  description?: string;
  whyIncluded?: string | null;
  tips?: { label: string; text: string }[];
  image?: string | null;
  time?: string | null;
  duration?: string | null;
  entryFee?: string | null;
  openingHours?: any;
  rating?: number | null;
  travelFromPrev?: { durationMinutes?: number; distance?: string; mode?: string; distanceKm?: number } | null;
  coordinates?: { lat: number; lng: number } | null;
  kind?: string;
  weeklyHours?: any;
}

export interface GuideSlot {
  key: string;
  label: string;
  time: string | null;
  description: string;
  places: GuideStop[];
  foods: { name: string; restaurant?: string | null; description?: string; meal?: string | null }[];
  tips: { label: string; text: string }[];
}

export interface GuideDay {
  dayNumber: number;
  title: string;
  subtitle: string | null;
  slots: GuideSlot[];
  highlights: GuideStop[];
  experiences: GuideStop[];
  nearby: string | null;
  thingsToTry: string[];
  /** Stops with coordinates, in visiting order — the day's map and route. */
  route: { name: string; lat: number; lng: number }[];
  image: string | null;
}

export interface GuideMeta {
  title: string;
  tagline: string | null;
  destination: string | null;
  from: string | null;
  duration: string | null;
  transport: string | null;
  budget: string | null;
  bestTime: string | null;
}

export interface TipSection {
  title: string;
  items: string[];
}

export interface Guide {
  meta: GuideMeta;
  days: GuideDay[];
  tips: TipSection[];
}

const field = (text: string, label: string): string | null => {
  const m = text.match(new RegExp(`\\*\\*${label}:\\*\\*\\s*([^\\n]+)`, 'i'));
  return m ? m[1].replace(/\*\*/g, '').trim() || null : null;
};

const TRANSPORT_LABEL: Record<string, string> = { car_bus: 'Car / bus', bike: 'Motorbike', flight: 'Flight' };
export const transportLabel = (t: string | null | undefined) =>
  !t ? null : TRANSPORT_LABEL[String(t).trim().toLowerCase()] || String(t).trim();

/** The header block above Day 1: title, the "> tagline" and the **Label:** facts. */
export function parseMeta(markdown: string): GuideMeta {
  const { overview } = splitMarkdownIntoDays(markdown);
  const head = overview || '';
  const title = (head.match(/^#\s+(.+)$/m)?.[1] || '').trim();
  const tagline = (head.match(/^>\s*(.+)$/m)?.[1] || '').trim() || null;
  return {
    title,
    tagline,
    destination: field(head, 'Destination'),
    from: field(head, 'From'),
    duration: field(head, 'Duration'),
    transport: transportLabel(field(head, 'Transport')),
    budget: field(head, 'Budget'),
    bestTime: field(head, 'Best Time'),
  };
}

/** "## Essential Travel Tips" and the like, after the last day: ### sections of bullets. */
export function parseTips(markdown: string): TipSection[] {
  // Whatever "## " section follows the last day ("## Essential Travel Tips").
  const lastDay = markdown.lastIndexOf('## Day ');
  const from = markdown.indexOf('\n## ', lastDay < 0 ? 0 : lastDay + 3);
  if (from < 0) return [];
  const tail = markdown.slice(from);
  const sections: TipSection[] = [];
  let cur: TipSection | null = null;
  for (const raw of tail.split('\n')) {
    const line = raw.trim();
    const h = line.match(/^###\s+(.+)$/);
    if (h) {
      cur = { title: h[1].replace(/\*\*/g, '').trim(), items: [] };
      sections.push(cur);
      continue;
    }
    const b = line.match(/^[-*]\s+(.+)$/);
    if (b && cur) cur.items.push(b[1].replace(/\*\*/g, '').trim());
  }
  return sections.filter((s) => s.items.length);
}

function dayTitle(content: string, n: number): string {
  const m = content.match(/^## Day \d+:\s*(.+)$/m);
  return (m?.[1] || `Day ${n}`).trim();
}

/** The structured record's day for a day number, if it has arrived. */
function structuredDayFor(structured: any, n: number) {
  const days = structured?.days;
  if (!Array.isArray(days)) return null;
  return days.find((d: any) => Number(d?.dayNumber) === n) || null;
}

export function buildGuide(markdown: string, structured?: any): Guide {
  const meta = parseMeta(markdown);
  const { days } = splitMarkdownIntoDays(markdown);
  const out: GuideDay[] = days.map(({ dayNumber, content }: { dayNumber: number; content: string }) => {
    const parsed = parseGuideDay(content);
    const sDay = structuredDayFor(structured, dayNumber);
    const g = sDay ? enrichGuideDay(parsed, sDay) : parsed;
    const stops: GuideStop[] = g.slots.flatMap((s: GuideSlot) => s.places);
    const route = stops
      .filter((p) => p.coordinates && typeof p.coordinates.lat === 'number' && typeof p.coordinates.lng === 'number')
      .map((p) => ({ name: p.name, lat: p.coordinates!.lat, lng: p.coordinates!.lng }));
    const image =
      stops.find((p) => p.image)?.image ||
      (typeof sDay?.primaryImage === 'string' ? sDay.primaryImage : null) ||
      null;
    return {
      dayNumber,
      title: dayTitle(content, dayNumber),
      subtitle: g.subtitle || null,
      slots: g.slots,
      highlights: g.highlights,
      experiences: g.experiences,
      nearby: g.nearby || null,
      thingsToTry: g.thingsToTry || [],
      route,
      image,
    };
  });
  return { meta, days: out, tips: parseTips(markdown) };
}

/** Every stop name of a day, for ticket and photo look-ups. */
export const stopNames = (day: GuideDay) =>
  [...new Set(day.slots.flatMap((s) => s.places.map((p) => p.name)).filter(Boolean))];

/** The whole day's route in Google Maps, stops as waypoints in order. */
export function routeHref(route: { lat: number; lng: number }[]): string | null {
  if (route.length < 2) return null;
  const ll = (s: { lat: number; lng: number }) => `${s.lat},${s.lng}`;
  const mid = route.slice(1, -1).map(ll).join('|');
  return `https://www.google.com/maps/dir/?api=1&origin=${ll(route[0])}&destination=${ll(route[route.length - 1])}${
    mid ? `&waypoints=${encodeURIComponent(mid)}` : ''
  }`;
}

/** Directions to one stop: its pin when known, else a search by name and place. */
export function directionsHref(stop: GuideStop, place: string): string {
  if (stop.coordinates) {
    return `https://www.google.com/maps/dir/?api=1&destination=${stop.coordinates.lat},${stop.coordinates.lng}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${stop.name}, ${place}`)}`;
}

/** "2h 15m" / "40 min" for a leg's minutes. */
export function legText(mins?: number | null): string | null {
  if (!mins || mins <= 0) return null;
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  if (!h) return `${m} min`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

const minutesOf = (t?: string | null) => {
  const m = String(t || '').match(/^(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/**
 * The plan as calendar events (.ics) from a start date: each timed stop on its
 * day. Null when no stop has a time (the website's rule).
 */
export function icsFor(days: GuideDay[], startDate: string | Date, title: string, zone?: string | null): string | null {
  const start = parseTripDate(startDate);
  if (!start) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const esc = (s: string) => String(s || '').replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
  const events: string[] = [];
  for (const day of days) {
    const date = new Date(start);
    date.setDate(date.getDate() + day.dayNumber - 1);
    const ymd = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
    for (const p of day.slots.flatMap((s) => s.places)) {
      const at = minutesOf(p.time);
      if (at == null || p.kind === 'experience' || p.kind === 'transit') continue;
      const end = at + (durationMinutes(p.duration) || 60);
      const t = (m: number) => `${pad(Math.floor(Math.min(m, 1439) / 60))}${pad(Math.min(m, 1439) % 60)}00`;
      const tz = zone ? `;TZID=${zone}` : '';
      events.push(
        [
          'BEGIN:VEVENT',
          `UID:${ymd}-${at}-${events.length}@prayana.ai`,
          `DTSTAMP:${stamp}`,
          `DTSTART${tz}:${ymd}T${t(at)}`,
          `DTEND${tz}:${ymd}T${t(end)}`,
          `SUMMARY:${esc(`Day ${day.dayNumber}: ${p.name}`)}`,
          p.whyIncluded ? `DESCRIPTION:${esc(p.whyIncluded)}` : null,
          'END:VEVENT',
        ]
          .filter(Boolean)
          .join('\r\n'),
      );
    }
  }
  if (!events.length) return null;
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PrayanaAI//Travel Guide//EN', `X-WR-CALNAME:${esc(title)}`, ...events, 'END:VCALENDAR'].join('\r\n');
}
