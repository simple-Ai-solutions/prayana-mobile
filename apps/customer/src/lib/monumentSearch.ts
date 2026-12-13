// Search for the monuments screen: forgiving about spelling ("kutub" finds
// Qutub Minar, "tajmahal" finds the Taj Mahal, "elora" finds Ellora), and
// ranked so the monument whose name starts with what you typed comes first.
import type { Monument } from './popularMonuments';

const norm = (s: unknown) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Spelling-blind form: q→k, w→v, ee→i, oo→u, bh→b, double letters once. */
export const loose = (s: unknown) =>
  norm(s)
    .replace(/q/g, 'k')
    .replace(/ph/g, 'f')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/([bcdgjkpt])h/g, '$1')
    .replace(/([a-z])\1+/g, '$1');

function editDistance(a: string, b: string) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

// Consonants only: "qutb" and "qutub" are both "ktb" (vowels are where
// Indian names get spelled differently).
const skeleton = (s: string) => s.replace(/[aeiouy]/g, '');

/** How well one typed word fits a field's words: 1 starts a word, 0.6 inside one, 0.35 a typo or vowel away. */
function wordFit(token: string, words: string[]) {
  let best = 0;
  const sk = token.length >= 4 ? skeleton(token) : '';
  for (const w of words) {
    if (w.startsWith(token)) return 1;
    if (sk.length >= 3 && skeleton(w).startsWith(sk)) best = Math.max(best, 0.35);
    if (token.length >= 4 && w.includes(token)) best = Math.max(best, 0.6);
    if (token.length >= 5) {
      const d = editDistance(token, w.slice(0, token.length));
      if (d <= (token.length >= 7 ? 2 : 1)) best = Math.max(best, 0.35);
    }
  }
  return best;
}

type Fields = { name: string[]; nameCompact: string; place: string[] };
const fieldCache = new Map<Monument, Fields>();
function fieldsOf(m: Monument): Fields {
  let f = fieldCache.get(m);
  if (!f) {
    const name = loose(m.name);
    f = {
      name: [...name.split(' '), ...loose(m.query).split(' ')],
      nameCompact: name.replace(/ /g, ''),
      place: loose(`${m.city} ${m.state} ${m.searchCity || ''}`).split(' ').filter(Boolean),
    };
    fieldCache.set(m, f);
  }
  return f;
}

/** 0 when it doesn't match; higher is better. */
export function scoreMonument(m: Monument, q: string) {
  const lq = loose(q);
  if (!lq) return 0;
  const f = fieldsOf(m);
  const tokens = lq.split(' ');
  let total = 0;
  for (const t of tokens) {
    const s = Math.max(wordFit(t, f.name), 0.7 * wordFit(t, f.place));
    if (!s) {
      // "tajmahal", "redfort": the name typed without spaces.
      const compact = lq.replace(/ /g, '');
      return compact.length >= 4 && f.nameCompact.includes(compact) ? 2 : 0;
    }
    total += s;
  }
  if (norm(m.name).startsWith(norm(q))) total += 2;
  return total;
}

/** Monuments matching q, best first; ties keep the list's own order. */
export function searchMonuments(list: Monument[], q: string): Monument[] {
  if (!norm(q)) return list;
  return list
    .map((m, i) => ({ m, i, s: scoreMonument(m, q) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.m);
}

export type PlaceHit = { name: string; kind: 'city' | 'state'; state?: string; count: number };

/** Cities and states whose name starts with what was typed, with how many monuments each has. */
export function searchPlaces(list: Monument[], q: string, max = 2): PlaceHit[] {
  const lq = loose(q);
  if (lq.length < 2) return [];
  const counts = new Map<string, PlaceHit>();
  for (const m of list) {
    for (const [name, kind] of [[m.city, 'city'], [m.state, 'state']] as const) {
      if (!name) continue;
      const key = `${kind}:${name}`;
      const hit = counts.get(key) || { name, kind, state: kind === 'city' ? m.state : undefined, count: 0 };
      hit.count++;
      counts.set(key, hit);
    }
  }
  const seen = new Set<string>();
  return [...counts.values()]
    .filter((p) => loose(p.name).split(' ').some((w) => w.startsWith(lq)))
    .sort((a, b) => b.count - a.count)
    // A city and state of the same name (Delhi): keep the bigger one.
    .filter((p) => (seen.has(p.name) ? false : (seen.add(p.name), true)))
    .slice(0, max);
}
