// Your role in a shared trip, from its record: the owner (the trip is yours),
// else the role the owner gave you, else a viewer — the same rule the server
// uses for live edits (socketServer: an unknown member is a viewer). A trip
// with no owner on record is a new one of yours.
export type TripRole = 'owner' | 'editor' | 'viewer';

export function tripRoleFor(trip: any, uid?: string | null): TripRole | null {
  if (!trip || !uid) return null;
  const owner = trip.userId || trip.ownerId || null;
  if (!owner || owner === uid) return 'owner';
  const me = Array.isArray(trip.collaborators) ? trip.collaborators.find((c: any) => c?.userId === uid) : null;
  const role = me?.role;
  return role === 'owner' || role === 'editor' || role === 'viewer' ? role : 'viewer';
}
