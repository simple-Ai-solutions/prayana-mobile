// Trip changes a traveller makes on a package page — activities to add or
// swap, and meals to add or drop — carried to checkout with the booking.
//
// Added meals (₹300 breakfast, ₹500 lunch or dinner, per traveller) and added
// activities from our catalogue are PRICED BY THE SERVER
// (services/packageCustomisationPricing): the app sends what was picked, never
// an amount, and shows the figures the server quote returns. Skipping a meal
// and swapping an activity stay requests the team confirms. A hotel change is
// not here: it is a switch of package option, which the server also prices.
import { create } from 'zustand';

export type AddedActivity = { day: number; title: string; city?: string; externalId?: string; fromPrice?: number };
export type SwappedActivity = { day: number; from: string; to: string };
export type MealKey = 'breakfast' | 'lunch' | 'dinner';
export type MealWant = boolean | number;

type State = {
  packageId: string | null;
  added: AddedActivity[];
  swapped: SwappedActivity[];
  /**
   * day -> meal -> wanted, only where it differs from the plan:
   * a number = add it for that many travellers (not everyone may want it),
   * true = add for everyone, false = skip.
   */
  meals: Record<number, Partial<Record<MealKey, MealWant>>>;
  start: (packageId: string) => void;
  addActivity: (a: AddedActivity) => void;
  removeAdded: (day: number, title: string) => void;
  swapActivity: (s: SwappedActivity) => void;
  undoSwap: (day: number, from: string) => void;
  setMeal: (day: number, meal: MealKey, wanted: MealWant, original: boolean) => void;
  reset: () => void;
};

const empty = { added: [], swapped: [], meals: {} };

export const useTripRequests = create<State>((set) => ({
  packageId: null,
  ...empty,
  // Requests belong to one package; opening another starts afresh.
  start: (packageId) => set((s) => (s.packageId === packageId ? s : { packageId, ...empty })),
  addActivity: (a) => set((s) => ({
    added: s.added.some((x) => x.day === a.day && x.title === a.title) ? s.added : [...s.added, a],
  })),
  removeAdded: (day, title) => set((s) => ({ added: s.added.filter((x) => !(x.day === day && x.title === title)) })),
  swapActivity: (w) => set((s) => ({
    swapped: [...s.swapped.filter((x) => !(x.day === w.day && x.from === w.from)), w],
  })),
  undoSwap: (day, from) => set((s) => ({ swapped: s.swapped.filter((x) => !(x.day === day && x.from === from)) })),
  setMeal: (day, meal, wanted, original) => set((s) => {
    const dayMeals = { ...(s.meals[day] || {}) };
    // Back to the plan: a skip undone, or an add on a meal the plan already has.
    if (wanted === original || (original && wanted !== false)) delete dayMeals[meal];
    else dayMeals[meal] = wanted;
    const meals = { ...s.meals, [day]: dayMeals };
    if (!Object.keys(dayMeals).length) delete meals[day];
    return { meals };
  }),
  reset: () => set({ ...empty }),
}));

/** One line per requested change, in day order, for summaries and the team. */
export function requestLines(s: Pick<State, 'added' | 'swapped' | 'meals'>): string[] {
  const lines: { day: number; text: string }[] = [];
  s.swapped.forEach((w) => lines.push({ day: w.day, text: `Day ${w.day}: swap "${w.from}" for "${w.to}"` }));
  s.added.forEach((a) => lines.push({
    day: a.day,
    text: `Day ${a.day}: add "${a.title}"${a.fromPrice ? ` (listed from ₹${Math.round(a.fromPrice).toLocaleString('en-IN')} per person)` : ''}`,
  }));
  Object.entries(s.meals).forEach(([d, m]) => Object.entries(m).forEach(([meal, wanted]) => {
    const forN = typeof wanted === 'number' ? ` for ${wanted} ${wanted === 1 ? 'person' : 'people'}` : '';
    lines.push({ day: Number(d), text: `Day ${d}: ${wanted ? 'add' : 'skip'} ${meal}${forN}` });
  }));
  return lines.sort((a, b) => a.day - b.day).map((l) => l.text);
}

export const requestCount = (s: Pick<State, 'added' | 'swapped' | 'meals'>) =>
  s.added.length + s.swapped.length + Object.values(s.meals).reduce((n, m) => n + Object.keys(m).length, 0);

/** Per traveller, per meal — the server's figures, for labels only. */
export const MEAL_PRICE: Record<MealKey, number> = { breakfast: 250, lunch: 400, dinner: 400 };

/** What the server prices: the picks, never an amount. */
export function customisationPayload(s: Pick<State, 'added' | 'swapped' | 'meals'>) {
  if (!requestCount(s)) return undefined;
  return {
    addedActivities: s.added.map((a) => ({ dayNumber: a.day, activity: { title: a.title, externalId: a.externalId } })),
    swappedActivities: s.swapped.map((w) => ({ dayNumber: w.day, from: w.from, newActivity: { title: w.to } })),
    mealPlanChanges: s.meals,
  };
}
