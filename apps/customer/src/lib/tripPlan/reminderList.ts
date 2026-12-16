// The reminders a 1-min plan gets once it has a start date (pure; scheduled
// by ./reminders): a morning note on each trip day with its first stop, and
// one an hour before each timed stop that has partner tickets.
import type { GuideDay } from './guide';

export interface PlanReminder {
  id: string;
  when: Date;
  title: string;
  body: string;
}

const MORNING = { hour: 7, minute: 30 };
const MAX = 60; // Android keeps at most a few hundred alarms per app; stay well under.

/** "09:00", "9:00 AM", "2:30 pm" → minutes after midnight. */
export function stopMinutes(t?: string | null): number | null {
  const m = /^(\d{1,2}):(\d{2})\s*(am|pm)?/i.exec(String(t || '').trim());
  if (!m) return null;
  let h = Number(m[1]);
  const ap = m[3]?.toLowerCase();
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  return h < 24 ? h * 60 + Number(m[2]) : null;
}

const clock = (mins: number) => {
  const h = Math.floor(mins / 60);
  return `${h % 12 || 12}:${String(mins % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

/**
 * Every reminder for the plan, in time order, past ones left out.
 * `ticketed` holds the names of stops with partner tickets.
 */
export function planReminderList(
  key: string, days: GuideDay[], start: Date, destination: string, ticketed: Set<string>, now = new Date(),
): PlanReminder[] {
  const out: PlanReminder[] = [];
  for (const day of days) {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + day.dayNumber - 1);
    const stops = day.slots.flatMap((s) => s.places).filter((p) => p.name && p.kind !== 'transit');
    const first = stops.find((p) => stopMinutes(p.time) != null) || stops[0];
    const firstAt = first ? stopMinutes(first.time) : null;

    const morning = new Date(date);
    morning.setHours(MORNING.hour, MORNING.minute, 0, 0);
    // A day that starts before 8:30 gets its note an hour before instead.
    if (firstAt != null && firstAt < 9 * 60) morning.setHours(0, Math.max(0, firstAt - 60), 0, 0);
    out.push({
      id: `plan-${key}-d${day.dayNumber}`,
      when: morning,
      title: `Day ${day.dayNumber} in ${destination}${day.title ? `: ${day.title}` : ''}`,
      body: first
        ? `First stop: ${first.name}${firstAt != null ? ` at ${clock(firstAt)}` : ''}.${stops.length > 1 ? ` ${stops.length} stops today.` : ''}`
        : 'Your plan for today is ready.',
    });

    stops.forEach((p, i) => {
      const at = stopMinutes(p.time);
      if (at == null || !ticketed.has(p.name)) return;
      const when = new Date(date);
      when.setHours(0, Math.max(0, at - 60), 0, 0);
      out.push({
        id: `plan-${key}-d${day.dayNumber}-t${i}`,
        when,
        title: `${p.name} at ${clock(at)}`,
        body: 'In an hour. Keep your ticket ready; directions are in your plan.',
      });
    });
  }
  return out
    .filter((r) => r.when.getTime() > now.getTime() + 60_000)
    .sort((a, b) => a.when.getTime() - b.when.getTime())
    .slice(0, MAX);
}
