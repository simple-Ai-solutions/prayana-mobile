// Photos for monuments the catalogue has no picture for, from the same batched
// place-image lookup the web landing page uses (8 per request, Pexels dropped).
// Asked only for the rows on screen, and kept for the session.
import { useEffect, useState } from 'react';
import { makeAPICall } from '@prayana/shared-services';
import type { Monument } from './popularMonuments';

const cache = new Map<string, string | null>();
const inFlight = new Set<string>();

export function useMonumentImages(monuments: Monument[]): Record<string, string> {
  const [, bump] = useState(0);

  useEffect(() => {
    const need = monuments.filter((m) => !m.image && !cache.has(m.name) && !inFlight.has(m.name));
    if (!need.length) return;
    need.forEach((m) => inFlight.add(m.name));
    let alive = true;
    const chunks: Monument[][] = [];
    for (let i = 0; i < need.length; i += 8) chunks.push(need.slice(i, i + 8));
    Promise.all(chunks.map(async (chunk) => {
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
      } catch {
        // Leave these uncached so a later render can try again.
      } finally {
        chunk.forEach((m) => inFlight.delete(m.name));
      }
    })).then(() => { if (alive) bump((n) => n + 1); });
    return () => { alive = false; };
  }, [monuments]);

  const out: Record<string, string> = {};
  monuments.forEach((m) => {
    const url = m.image || cache.get(m.name);
    if (url) out[m.name] = url;
  });
  return out;
}
