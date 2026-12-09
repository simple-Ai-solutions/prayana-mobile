// Saved places: the account's Favourites (favoritesAPI, synced to the server),
// held here so every heart on a place card shows the same state. Loaded once,
// on first use. Separate from the Wishlist, which holds activities.
import { useEffect } from 'react';
import { create } from 'zustand';
import Toast from 'react-native-toast-message';
import { favoritesAPI } from '@prayana/shared-services';
import { useAuth } from '@prayana/shared-hooks';

export type PlaceToSave = { placeId: string; name: string; image?: string; location?: string; description?: string; rating?: number };

type State = { ids: string[]; loaded: boolean };
const useSavedPlaces = create<State>(() => ({ ids: [], loaded: false }));
// Loaded once per signed-in account. Keyed by uid so the list loads after the
// session is restored at launch (the first hearts render before that), again
// after signing in as someone else, and empties on sign-out.
let loadedFor: string | null = null;

function load(uid: string, tries = 0) {
  if (loadedFor === uid && tries === 0) return;
  loadedFor = uid;
  (async () => {
    try {
      const res: any = await favoritesAPI.getFavorites();
      if (loadedFor !== uid) return; // the account changed meanwhile
      if (res?.signedIn === false) {
        // The account is back but its token isn't ready yet: try again shortly
        if (tries < 3) setTimeout(() => loadedFor === uid && load(uid, tries + 1), 2000);
        else loadedFor = null;
        return;
      }
      const ids = (res?.favorites || []).map((f: any) => String(f?.placeId)).filter(Boolean);
      useSavedPlaces.setState({ ids, loaded: true });
    } catch {
      if (loadedFor === uid) loadedFor = null;
    }
  })();
}

function reset() {
  if (loadedFor === null && !useSavedPlaces.getState().ids.length) return;
  loadedFor = null;
  useSavedPlaces.setState({ ids: [], loaded: false });
}

export function useIsPlaceSaved(placeId: string) {
  const { user } = useAuth();
  const uid = (user as any)?.uid as string | undefined;
  const signedIn = !!uid && uid !== 'guest-user';
  useEffect(() => {
    if (signedIn) load(uid!);
    else reset();
  }, [signedIn, uid]);
  return useSavedPlaces((s) => s.ids.includes(placeId));
}

/** Saves or unsaves straight away on screen, then tells the server; puts it
 *  back if the server says no (most often: not signed in). Returns the new state. */
export function togglePlace(p: PlaceToSave): boolean {
  const was = useSavedPlaces.getState().ids.includes(p.placeId);
  const set = (on: boolean) => useSavedPlaces.setState((s) => ({
    ids: on ? [p.placeId, ...s.ids.filter((x) => x !== p.placeId)] : s.ids.filter((x) => x !== p.placeId),
  }));
  set(!was);
  (async () => {
    const res: any = was
      ? await favoritesAPI.removeFavorite(p.placeId)
      : await favoritesAPI.addFavorite({
          placeId: p.placeId,
          placeName: p.name,
          placeImage: p.image,
          placeLocation: p.location || 'India',
          placeData: { description: p.description, rating: p.rating },
        });
    if (!res?.success && res?.error !== 'Already in favorites') {
      set(was);
      Toast.show({ type: 'info', text1: 'Sign in to save places', text2: 'Your favourites follow you to every device.' });
    }
  })().catch(() => set(was));
  return !was;
}
