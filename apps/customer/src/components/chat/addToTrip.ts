// Putting a place from Isha's reply into one of your trips: which trips can
// take it (yours, or ones you edit), and the stop it becomes on a day.
import { tripRoleFor } from '../../lib/tripRole';
import type { Place } from './types';

export type TripDay = { dayNumber: number; date?: string | null; title?: string; activities?: any[] };
export type TripLite = {
  tripId: string;
  name?: string;
  startDate?: string | null;
  endDate?: string | null;
  destinations?: Array<{ name?: string }>;
  days?: TripDay[];
  userId?: string;
  collaborators?: Array<{ userId?: string; role?: string }>;
};

/** Trips you may add to, with days to add to; upcoming first, then the rest. */
export function editableTrips(trips: TripLite[], uid: string | null | undefined, today = new Date()): TripLite[] {
  const start = (t: TripLite) => (t.startDate ? new Date(t.startDate).getTime() : NaN);
  const now = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  return (trips || [])
    .filter((t) => t?.tripId && Array.isArray(t.days) && t.days.length > 0)
    .filter((t) => {
      const role = tripRoleFor(t, uid);
      return role === 'owner' || role === 'editor';
    })
    .sort((a, b) => {
      const ua = start(a) >= now;
      const ub = start(b) >= now;
      if (ua !== ub) return ua ? -1 : 1;
      // Upcoming: soonest first. Past or undated: newest first.
      const sa = start(a) || 0;
      const sb = start(b) || 0;
      return ua ? sa - sb : sb - sa;
    });
}

const same = (a?: string, b?: string) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

/** Whether the day already has this place. */
export const dayHas = (day: TripDay, place: Pick<Place, 'name'>) => (day.activities || []).some((a) => same(a?.name, place.name));

/** The stop a place becomes: after the day's others, in the next part of the day. */
export function stopFrom(place: Place, day: TripDay, image?: string | null) {
  const count = (day.activities || []).length;
  const lat = Number(place.latitude);
  const lng = Number(place.longitude);
  return {
    name: place.name,
    description: place.description || '',
    timeSlot: count < 2 ? 'morning' : count < 4 ? 'afternoon' : 'evening',
    duration: 2,
    rating: place.rating || undefined,
    category: place.category || 'general',
    coordinates: Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : { lat: 0, lng: 0 },
    image: image || place.image || place.imageUrl || '',
    notes: '',
    addedFrom: 'isha',
    activityId: `act_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`,
    order: count,
  };
}
