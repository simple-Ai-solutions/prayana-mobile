// Photos for partner hotels, whose rate sheets carry none: Google Places
// photos of the hotel from our place-images service, kept in S3 after the
// first look. Kept in memory for the session, four lookups at a time.
import { useEffect, useState } from 'react';
import { makeAPICall } from '@prayana/shared-services';

const found = new Map<string, string[]>();
const pending = new Map<string, Promise<string[]>>();
const queue: (() => Promise<void>)[] = [];
let running = 0;
const MAX_PARALLEL = 4;

function pump() {
  while (running < MAX_PARALLEL && queue.length) {
    const job = queue.shift()!;
    running += 1;
    job().finally(() => {
      running -= 1;
      pump();
    });
  }
}

/** "Hotel Park Grace, Bhoopatwala, Haridwar" → the name to look up, and where it is. */
export function splitPhotoQuery(query: string): { placeName: string; location: string } {
  const [placeName, ...rest] = String(query || '').split(',').map((s) => s.trim()).filter(Boolean);
  return { placeName: placeName || '', location: rest.join(', ') };
}

function lookup(query: string, count: number): Promise<string[]> {
  const key = `${query}|${count}`;
  if (found.has(key)) return Promise.resolve(found.get(key)!);
  if (pending.has(key)) return pending.get(key)!;
  const p = new Promise<string[]>((resolve) => {
    queue.push(async () => {
      let urls: string[] = [];
      try {
        const res: any = await makeAPICall('/destinations/place-images', {
          method: 'POST',
          timeout: 25000,
          body: JSON.stringify({ ...splitPhotoQuery(query), count }),
        });
        urls = [...new Set<string>((res?.data || []).map((i: any) => i?.url).filter((u: unknown) => typeof u === 'string' && /^https?:\/\//.test(u)))];
        found.set(key, urls);
      } catch {
        // Not remembered: the next screen that needs it asks again.
      }
      pending.delete(key);
      resolve(urls);
    });
    pump();
  });
  pending.set(key, p);
  return p;
}

/** Photo addresses for a hotel; null while they're being looked up, [] when it has none. */
export function useHotelPhotos(query?: string | null, count = 1): string[] | null {
  const key = `${query}|${count}`;
  const [state, setState] = useState<{ key: string; urls: string[] } | null>(null);
  useEffect(() => {
    if (!query) return undefined;
    let alive = true;
    lookup(query, count).then((urls) => { if (alive) setState({ key, urls }); });
    return () => { alive = false; };
  }, [key, query, count]);
  if (!query) return [];
  return found.get(key) || (state?.key === key ? state.urls : null);
}
