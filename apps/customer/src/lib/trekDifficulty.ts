// How hard a trek is: Easy, Easy–Moderate, Moderate or Hard.
//
// No listing stores a difficulty yet, so this is a curated list of how these
// routes are commonly rated by trekkers, approved by Prayana (2026-12-07).
// An operator's own `difficulty` field, once listings carry one, wins over it.
// Matched on the title, like trekArt, because location fields are unreliable.

export type Difficulty = 'Easy' | 'Easy–Moderate' | 'Moderate' | 'Hard';

const LIST: { test: RegExp; level: Difficulty }[] = [
  { test: /bandaje|kumara ?parvatha|kudremukh peak/i, level: 'Hard' },
  { test: /kodachadri|netravathi|gangadikal|dudhsagar|kedarkantha/i, level: 'Moderate' },
  { test: /kurinjal|didupe|ermayi/i, level: 'Easy–Moderate' },
  { test: /skandagiri|nelji|ballarayana|mullayanagiri|amboli|kodaikanal|uttari betta/i, level: 'Easy' },
];

const LEVELS: Difficulty[] = ['Easy', 'Easy–Moderate', 'Moderate', 'Hard'];

/** Normalise an operator's value ("easy", "Moderate", "difficult"...). */
function fromField(v: unknown): Difficulty | null {
  const s = String(v || '').toLowerCase().replace(/\s+/g, '');
  if (!s) return null;
  if (/hard|difficult|challenging|strenuous/.test(s)) return 'Hard';
  if (/easy.*moderate|beginner.*moderate/.test(s)) return 'Easy–Moderate';
  if (/moderate|medium/.test(s)) return 'Moderate';
  if (/easy|beginner/.test(s)) return 'Easy';
  return null;
}

export function difficultyOf(a: { title?: string; difficulty?: unknown } = {}): Difficulty | null {
  return fromField(a?.difficulty) || LIST.find((d) => d.test.test(a?.title || ''))?.level || null;
}

/** A colour per level, light-on-dark safe: green, teal, amber, red. */
export const DIFFICULTY_COLOR: Record<Difficulty, string> = {
  Easy: '#22C55E',
  'Easy–Moderate': '#14B8A6',
  Moderate: '#F59E0B',
  Hard: '#EF4444',
};

/** Filter groups: "Easy" also lists Easy–Moderate; "Moderate" lists it too. */
export const isEasyish = (d: Difficulty | null) => d === 'Easy' || d === 'Easy–Moderate';
export const isModerateish = (d: Difficulty | null) => d === 'Easy–Moderate' || d === 'Moderate';
export const isHard = (d: Difficulty | null) => d === 'Hard';

export { LEVELS as DIFFICULTY_LEVELS };
