// Reminders for an upcoming booked trip, as local notifications on the phone
// (no server, and they work in Expo Go too):
//   - the evening before, 6 PM: "Leaving tomorrow" with what to pack;
//   - two hours before pickup: where and when to board;
//   - the morning after it ends, 10 AM: "How was it?" opening the review.
// Each has a fixed identifier per booking, so scheduling again (every time the
// booking is opened) replaces rather than duplicates them.
import * as ExpoNotifications from 'expo-notifications';
import { Platform } from 'react-native';
import { ensureNotificationPermission } from './notifications';

export type TripForReminders = {
  bookingId: string;
  title: string;
  /** The booking date, ISO ("2026-12-11" or "2026-12-11T00:00:00.000Z"). */
  date: string;
  /** "20:00" from the chosen boarding point, when there is one. */
  pickupTime?: string | null;
  pickupPlace?: string | null;
  durationDays?: number;
  carry?: string[];
};

/** The trip's calendar day at local midnight (the date part, not shifted by time zone). */
export function tripDay(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

/** The pickup moment: the trip day at the pickup time (06:00 when unknown). */
export function pickupAt(trip: Pick<TripForReminders, 'date' | 'pickupTime'>): Date | null {
  const day = tripDay(trip.date);
  if (!day) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(String(trip.pickupTime || ''));
  day.setHours(m ? Number(m[1]) : 6, m ? Number(m[2]) : 0, 0, 0);
  return day;
}

/** "8:00 PM" */
export function clock12(t?: string | null): string | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t || ''));
  if (!m) return null;
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`;
}

const channel = Platform.OS === 'android' ? { channelId: 'trips' } : {};

async function at(id: string, when: Date, title: string, body: string, route: string) {
  await ExpoNotifications.cancelScheduledNotificationAsync(id).catch(() => {});
  if (when.getTime() <= Date.now() + 60_000) return; // already past
  await ExpoNotifications.scheduleNotificationAsync({
    identifier: id,
    content: { title, body, data: { route }, ...channel } as any,
    trigger: { type: ExpoNotifications.SchedulableTriggerInputTypes.DATE, date: when } as any,
  });
}

export async function scheduleTripReminders(trip: TripForReminders): Promise<boolean> {
  const pickup = pickupAt(trip);
  const day = tripDay(trip.date);
  if (!pickup || !day) return false;
  if (!(await ensureNotificationPermission())) return false;

  const where = trip.pickupPlace ? ` at ${trip.pickupPlace}` : '';
  const time = clock12(trip.pickupTime);
  const pack = (trip.carry || []).slice(0, 3).join(', ');
  const route = `/bookings/${trip.bookingId}`;

  const eve = new Date(day); eve.setDate(eve.getDate() - 1); eve.setHours(18, 0, 0, 0);
  await at(`trip-${trip.bookingId}-eve`, eve,
    `Leaving tomorrow: ${trip.title}`,
    `${time ? `Pickup ${time}${where}. ` : ''}${pack ? `Pack: ${pack}.` : 'Check your trip pass for details.'}`,
    route).catch(() => {});

  const before = new Date(pickup.getTime() - 2 * 3600_000);
  await at(`trip-${trip.bookingId}-pickup`, before,
    `Pickup in 2 hours`,
    `${trip.title}${time ? ` · ${time}` : ''}${where}. Your trip pass has the map and contacts.`,
    route).catch(() => {});

  const end = new Date(day); end.setDate(end.getDate() + Math.max(1, trip.durationDays || 1)); end.setHours(10, 0, 0, 0);
  await at(`trip-${trip.bookingId}-review`, end,
    `How was ${trip.title}?`,
    'Rate your trip in a few seconds. It helps other travellers choose.',
    `/bookings?reviewBookingId=${trip.bookingId}`).catch(() => {});

  return true;
}
