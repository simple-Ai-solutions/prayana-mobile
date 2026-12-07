// Saved places: the account's Favourites (favoritesAPI, synced to the server),
// held here so every heart on a place card shows the same state. Loaded once,
// on first use. Separate from the Wishlist, which holds activities.
import { useEffect } from 'react';
import { create } from 'zustand';
import Toast from 'react-native-toast-message';
import { favoritesAPI } from '@prayana/shared-services';

export type PlaceToSave = { placeId: string; name: string; image?: string; location?: string; description?: string; rating?: number };

type State = { ids: string[]; loaded: boolean };
const useSavedPlaces = create<State>(() => ({ ids: [], loaded: false }));
let loading: Promise<void> | null = null;

function load() {
  if (!loading) {
    loading = (async () => {
      try {
        const res: any = await favoritesAPI.getFavorites();
        const ids = (res?.favorites || []).map((f: any) => String(f?.placeId)).filter(Boolean);
        useSavedPlaces.setState({ ids, loaded: true });
      } catch {
        useSavedPlaces.setState({ loaded: true });
      }
    })();
  }
  return loading;
}

export function useIsPlaceSaved(placeId: string) {
  useEffect(() => { load(); }, []);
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
