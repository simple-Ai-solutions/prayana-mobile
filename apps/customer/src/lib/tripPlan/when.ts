/** "Made today", "Made yesterday", "Made 3 days ago". */
export function madeWhen(at: number, now = Date.now(), verb = 'Made'): string {
  const d = Math.floor((new Date(now).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86400000);
  return d <= 0 ? `${verb} today` : d === 1 ? `${verb} yesterday` : `${verb} ${d} days ago`;
}
