// One-tap edits to a stop in a saved plan. Each is a plain instruction for
// Isha's refine (POST /itinerary/:slug/refine), which already knows how to
// remove, swap and add places; a move is a remove plus an add.

export type StopEdit =
  | { kind: 'remove' }
  | { kind: 'swap' }
  | { kind: 'move'; toDay: number };

const KEEP = 'Keep everything else as it is.';

/** The instruction refine gets for one edit to `name` on day `day`. */
export function stopEditInstruction(name: string, day: number, edit: StopEdit): string {
  const n = `"${name.replace(/"/g, "'").trim()}"`;
  switch (edit.kind) {
    case 'remove':
      return `Remove ${n} from Day ${day}. ${KEEP}`;
    case 'swap':
      return `Swap ${n} on Day ${day} for a different place of the same kind nearby that isn't already in the plan. ${KEEP}`;
    case 'move':
      return `Move ${n} from Day ${day} to Day ${edit.toDay}: remove it from Day ${day} and add it to Day ${edit.toDay} with the same details. ${KEEP}`;
  }
}

/** The other days a stop can move to (days that exist in the plan). */
export function moveTargets(day: number, days: number[]): number[] {
  return [...new Set(days)].filter((d) => Number.isInteger(d) && d !== day).sort((a, b) => a - b);
}
