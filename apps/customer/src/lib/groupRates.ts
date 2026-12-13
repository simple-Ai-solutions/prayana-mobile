// Per-person price by party size, the way the website shows it.
//
// Some trips (the Rajasthan / Golden Triangle range) are priced by group
// size: 1 traveller pays one rate, 2–3 another, 4–5 another, 6+ another. The
// website shows these as "Price by group size" and prices the party it is
// booking for (utils/packagePricing.js resolvePrice + GroupPricingTable).
// The public API leaves the rate table out, so the app reads each rate off
// the same /packages/calculate-price quote checkout charges from.
//
// A quote's subtotal is rate × people + any per-booking markup the server
// adds (₹200 until Dec 2026, now ₹0), before GST and the ₹99 platform fee.
// The markup is read off the quote's own breakdown (adults' total minus
// count × price), so the rate is right whatever the server charges.
import { useEffect, useState } from 'react';
import { holidayPackagesAPI } from '@prayana/shared-services';

/** Used only if a quote has no breakdown to read the markup from. */
const FALLBACK_MARKUP = 0;
const SIZES = [1, 2, 3, 4, 5, 6, 7, 8];

type V = { _id?: string; name: string; pricing?: { isOnRequest?: boolean; priceType?: string } } | null | undefined;

// Only per-person options have a per-person rate; a per-group price divided
// by heads would look like a different rate at every size.
const perPersonOption = (v: V): v is NonNullable<V> => !!v && !v.pricing?.isOnRequest && (!v.pricing?.priceType || v.pricing.priceType === 'per_person');

const cache = new Map<string, Promise<number | null>>();

/** Ex-GST per-person rate the server charges a party of `n` adults. */
export function quoteRate(packageId: string, v: V, date: string | null, n: number): Promise<number | null> {
  if (!perPersonOption(v)) return Promise.resolve(null);
  const key = `${packageId}|${v._id || v.name}|${date || ''}|${n}`;
  let p = cache.get(key);
  if (!p) {
    p = holidayPackagesAPI
      .calculatePrice({ packageId, variantName: v.name, variantId: v._id, adults: n, children: 0, infants: 0, travelDate: date || undefined })
      .then((r: any) => {
        const sub = Number(r?.data?.subtotal);
        if (!Number.isFinite(sub) || sub <= 0 || r?.data?.display) return null;
        const a = r?.data?.breakdown?.adults;
        const fromBreakdown = Number(a?.total) - Number(a?.count) * Number(a?.pricePerPerson);
        const markup = Number.isFinite(fromBreakdown) && fromBreakdown >= 0 ? fromBreakdown : FALLBACK_MARKUP;
        return Math.round((sub - markup) / n);
      })
      .catch(() => {
        cache.delete(key);
        return null;
      });
    cache.set(key, p);
  }
  return p;
}

export type RateRow = { min: number; max: number | null; rate: number };

/**
 * The selected option's rates for 1–8 travellers, grouped into rows of equal
 * price. `slabbed` is false for the usual flat per-person trip, where every
 * party size pays the same and no table is needed.
 */
export function useGroupRates(packageId: string | undefined, v: V, date: string | null) {
  const [rates, setRates] = useState<(number | null)[] | null>(null);
  const key = `${packageId}|${v?._id || v?.name}|${date || ''}`;
  useEffect(() => {
    if (!packageId || !perPersonOption(v)) { setRates(null); return; }
    let alive = true;
    setRates(null);
    Promise.all(SIZES.map((n) => quoteRate(packageId, v, date, n))).then((r) => { if (alive) setRates(r); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const rows: RateRow[] = [];
  if (rates && rates.every((r) => r != null && r > 0)) {
    SIZES.forEach((n, i) => {
      const r = rates[i] as number;
      const last = rows[rows.length - 1];
      // ₹1 either way is rounding of the service charge, not a new rate.
      if (last && Math.abs(last.rate - r) <= 1) last.max = n;
      else rows.push({ min: n, max: n, rate: r });
    });
    // The last row runs on past the sizes asked about ("6+").
    if (rows.length) rows[rows.length - 1].max = null;
  }
  const slabbed = rows.length > 1;
  const rateFor = (n: number): number | null => {
    if (!slabbed) return null;
    const row = rows.find((r) => n >= r.min && (r.max == null || n <= r.max));
    return row ? row.rate : null;
  };
  return { rows, slabbed, rateFor };
}

/** Per-person rate for `adults` for each option, fetched only when `want`. */
export function useRatesAt(packageId: string | undefined, variants: NonNullable<V>[], date: string | null, adults: number, want: boolean) {
  const [map, setMap] = useState<Record<string, number | null>>({});
  const ids = variants.map((v) => v._id || v.name).join(',');
  useEffect(() => {
    if (!want || !packageId) { setMap({}); return; }
    let alive = true;
    Promise.all(variants.map(async (v) => [v._id || v.name, await quoteRate(packageId, v, date, adults)] as const))
      .then((rows) => { if (alive) setMap(Object.fromEntries(rows)); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want, packageId, ids, date, adults]);
  return (v: NonNullable<V>) => map[v._id || v.name] ?? null;
}
