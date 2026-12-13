// Photos for monuments the catalogue has no picture for, from the same batched
// place-image lookup the web landing page uses (8 per request, Pexels dropped).
// Rows on screen are asked first; the rest of the list follows in the
// background so photos are ready before you scroll to them. Found URLs are
// kept on the phone, so later visits don't ask again.
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { makeAPICall } from '@prayana/shared-services';
import type { Monument } from './popularMonuments';
import { sizedImageUrl } from './imageUrl';

const STORE_KEY = 'monumentImages.v1';
const cache = new Map<string, string | null>();
const inFlight = new Set<string>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

// Load the saved URLs once. Misses (null) aren't saved, so they get retried.
const ready: Promise<void> = AsyncStorage.getItem(STORE_KEY)
  .then((raw) => {
    const saved: Record<string, string> = raw ? JSON.parse(raw) : {};
    Object.entries(saved).forEach(([k, v]) => { if (!cache.has(k)) cache.set(k, v); });
  })
  .catch(() => {})
  .finally(notify);

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function save() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const out: Record<string, string> = {};
    cache.forEach((v, k) => { if (v) out[k] = v; });
    AsyncStorage.setItem(STORE_KEY, JSON.stringify(out)).catch(() => {});
  }, 800);
}

/** Size a monument photo for a box `widthPt` wide (small WebP from our CDN when possible). */
export const monumentPhoto = (url: string | undefined, widthPt: number) => (url ? sizedImageUrl(url, widthPt) : undefined);

async function fetchChunk(chunk: Monument[]) {
  try {
    const res: any = await makeAPICall('/destinations/place-images-batch', {
      method: 'POST',
      body: JSON.stringify({ places: chunk.map((m) => ({ placeName: m.name, location: `${m.city}, ${m.state}`, count: 1 })) }),
      timeout: 20000,
    });
    const got: Record<string, string> = {};
    for (const r of res?.data || []) {
      const url = r?.data?.[0]?.url;
      if (r?.ok && url && !String(url).includes('pexels.com')) got[r.placeName] = url;
    }
    chunk.forEach((m) => cache.set(m.name, got[m.name] || null));
    save();
  } catch {
    // Leave these uncached so a later render can try again.
  } finally {
    chunk.forEach((m) => inFlight.delete(m.name));
  }
  notify(); // show this chunk now, don't wait for the others
}

// One queue for every screen. Rows on screen go to the front, look-ahead to
// the back; a name is only marked in flight once its request starts, so rows
// you scroll to never wait behind the background batch.
const MAX_REQUESTS = 3;
let queue: Monument[] = [];
let running = 0;

function pump() {
  while (running < MAX_REQUESTS) {
    const chunk: Monument[] = [];
    const seen = new Set<string>();
    queue = queue.filter((m) => {
      if (cache.has(m.name) || inFlight.has(m.name) || seen.has(m.name)) return false;
      seen.add(m.name);
      if (chunk.length < 8) { chunk.push(m); return false; }
      return true;
    });
    if (!chunk.length) return;
    chunk.forEach((m) => inFlight.add(m.name));
    running++;
    fetchChunk(chunk).finally(() => { running--; pump(); });
  }
}

/** Look up photos for `monuments`; `first` puts them ahead of anything already waiting. */
export async function loadMonumentImages(monuments: Monument[], first = true) {
  await ready;
  const need = monuments.filter((m) => !m.image && !cache.has(m.name) && !inFlight.has(m.name));
  if (!need.length) return;
  queue = first ? [...need, ...queue] : [...queue, ...need];
  pump();
}

/** Start downloading the photos (at `widthPt` size) into the disk cache. */
export function prefetchMonumentPhotos(monuments: Monument[], widthPt: number) {
  const urls = monuments
    .map((m) => monumentPhoto(m.image || cache.get(m.name) || undefined, widthPt))
    .filter((u): u is string => !!u);
  if (urls.length) Image.prefetch(urls, 'memory-disk').catch(() => {});
}

export function useMonumentImages(monuments: Monument[]): Record<string, string> {
  const [, bump] = useState(0);

  useEffect(() => {
    const l = () => bump((n) => n + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);

  useEffect(() => { loadMonumentImages(monuments); }, [monuments]);

  // No two monuments may show the same photo: the lookup sometimes answers
  // two places with one picture (Ajanta and Ellora both got a Nashik cave).
  // Catalogue photos are claimed first; a looked-up photo already shown for an
  // earlier monument is dropped, so that row falls back to its placeholder.
  const out: Record<string, string> = {};
  const used = new Set<string>();
  monuments.forEach((m) => {
    if (m.image) { out[m.name] = m.image; used.add(m.image); }
  });
  monuments.forEach((m) => {
    if (m.image) return;
    const url = cache.get(m.name);
    if (url && !used.has(url)) { out[m.name] = url; used.add(url); }
  });
  return out;
}
