// The rows of Isha's compare table for bookable options: price, time and
// rating side by side, with "Cheapest" and "Best rated" only where they mean
// something (two or more options of one kind, priced in one currency).
import type { InventoryItem } from '../types';

export type CompareRow = {
  item: InventoryItem;
  price: number | null;
  time: string | null;
  rating: number | null;
  reviews: number;
  tags: ('Cheapest' | 'Best rated')[];
};

export const priceOf = (item: InventoryItem): number | null => {
  const p = item.offer ? item.offer.finalPrice : item.price;
  return typeof p === 'number' && Number.isFinite(p) && p > 0 ? p : null;
};

export function timeOf(item: InventoryItem): string | null {
  if (item.nights != null && item.days != null) return `${item.nights}N / ${item.days}D`;
  if (item.duration) return String(item.duration);
  if (item.distanceKm) return `${item.distanceKm} km`;
  return null;
}

// Only ratings with reviews behind them, as on the cards
const ratingOf = (item: InventoryItem) =>
  typeof item.rating === 'number' && item.rating > 0 && (item.reviewCount || 0) > 0
    ? item.rating
    : null;

/** [] when there's nothing worth comparing */
export function compareRows(items: InventoryItem[]): CompareRow[] {
  const list = (items || []).filter((i) => i && i.title);
  if (list.length < 2) return [];
  const kinds = new Set(list.map((i) => i.kind));
  if (kinds.size > 1) return [];

  const rows: CompareRow[] = list.map((item) => ({
    item,
    price: priceOf(item),
    time: timeOf(item),
    rating: ratingOf(item),
    reviews: item.reviewCount || 0,
    tags: [],
  }));

  const priced = rows.filter((r) => r.price != null);
  const currencies = new Set(priced.map((r) => r.item.currency || 'INR'));
  // Nothing to set side by side: no two prices and no two ratings
  const rated = rows.filter((r) => r.rating != null);
  if (priced.length < 2 && rated.length < 2) return [];

  if (priced.length >= 2 && currencies.size === 1) {
    const min = Math.min(...priced.map((r) => r.price as number));
    const cheapest = priced.filter((r) => r.price === min);
    if (cheapest.length === 1) cheapest[0].tags.push('Cheapest');
  }
  if (rated.length >= 2) {
    const max = Math.max(...rated.map((r) => r.rating as number));
    const best = rated.filter((r) => r.rating === max);
    // A tie goes to the one more people reviewed
    best.sort((a, b) => b.reviews - a.reviews);
    if (best.length === 1 || best[0].reviews > best[1].reviews) best[0].tags.push('Best rated');
  }
  return rows;
}
