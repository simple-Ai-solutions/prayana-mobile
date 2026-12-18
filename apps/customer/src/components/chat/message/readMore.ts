// A long reply that also shows cards opens short: its first paragraphs, then
// "Read more". The cards (prices, Book buttons) are what most people want,
// and a full overview pushed them a few screens down.

const LONG = 700; // characters before a reply is worth shortening
const ENOUGH = 280; // keep paragraphs until the short part is this long
const MAX = 650; // …but never more than this

/** The opening paragraphs of a long reply, or null when it reads fine whole. */
export function shortReply(content: string): string | null {
  const text = String(content || '').trim();
  if (text.length < LONG) return null;
  const parts = text.split(/\n{2,}/);
  let short = '';
  for (const part of parts) {
    const next = short ? `${short}\n\n${part}` : part;
    if (short && next.length > MAX) break;
    short = next;
    if (short.length >= ENOUGH) break;
  }
  // One huge paragraph, or barely anything hidden: show it all
  if (short.length > MAX || text.length - short.length < 200) return null;
  // Don't end on a heading or a lead-in that introduces what's hidden
  short = short.replace(/\n+#{1,6} [^\n]*$/, '').replace(/:\s*$/, '.');
  return short.trim() || null;
}
