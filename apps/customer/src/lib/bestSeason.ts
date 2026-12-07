// When each Top 20 place is at its best, as commonly advised by tourism
// boards and travel guides (approved for the home rail, 2026-12-07).
// Windows are [startMonth, endMonth], 1-12, and may wrap the new year.
type Window = [number, number];

const SEASONS: Record<string, Window[]> = {
  goa: [[11, 2]],
  kerala: [[9, 3]],
  rajasthan: [[10, 3]],
  himachal: [[3, 6]],
  uttarakhand: [[3, 6]],
  kashmir: [[4, 10]],
  agra: [[10, 3]],
  ladakh: [[5, 9]],
  andaman: [[10, 5]],
  mysore: [[10, 3]],
  hampi: [[10, 2]],
  darjeeling: [[3, 5], [10, 11]],
  coorg: [[10, 3]],
  ooty: [[10, 6]],
  munnar: [[9, 3]],
  pushkar: [[10, 3]],
  alleppey: [[11, 2]],
  pondicherry: [[10, 3]],
  shillong: [[10, 4]],
  rann_kutch: [[11, 2]],
};

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const inWindow = (m: number, [a, b]: Window) => (a <= b ? m >= a && m <= b : m >= a || m <= b);

/** "Oct–Mar", or "Mar–May, Oct–Nov"; null when we have no advice. */
export function bestMonths(id: string): string | null {
  const w = SEASONS[id];
  return w ? w.map(([a, b]) => `${MON[a - 1]}–${MON[b - 1]}`).join(', ') : null;
}

/** True when this month is in one of the place's best windows. */
export function inSeasonNow(id: string, now = new Date()): boolean {
  const m = now.getMonth() + 1;
  return (SEASONS[id] || []).some((w) => inWindow(m, w));
}
