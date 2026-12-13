// Day 1 of a plan that's still being written (the server's progress preview):
// its title, the stops it names, and the text in plain words.
export interface DayOnePreview {
  title: string;
  stops: string[];
  text: string;
}

const plain = (s: string) =>
  s
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/[*_`]/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .trim();

export function dayOneFromPreview(md: string | null | undefined): DayOnePreview | null {
  if (!md || typeof md !== 'string') return null;
  const m = md.match(/^##\s*Day\s*1\b[:\s-]*(.*)$/im);
  if (!m || m.index == null) return null;
  const body = md.slice(m.index + m[0].length).split(/^##\s*Day\s*2\b/im)[0];
  const lines = body.split('\n').map((l) => l.trim());
  const stops: string[] = [];
  const out: string[] = [];
  for (const l of lines) {
    if (!l || /^-{3,}$/.test(l)) continue;
    const head = l.match(/^#{3,}\s*(.+)$/);
    if (head) {
      out.push(`\n${plain(head[1])}`);
      continue;
    }
    const item = l.match(/^[-*]\s+(.+)$/);
    if (item) {
      const t = plain(item[1]);
      const name = t.split(/\s[-–—]\s|:\s/)[0].trim();
      if (name && name.length <= 70 && !stops.includes(name) && !/^\[.*\]$/.test(name)) stops.push(name);
      out.push(`• ${t}`);
      continue;
    }
    if (/^(why|best time|tip|pro tip)\s*:/i.test(plain(l.replace(/^>\s*/, '')))) continue;
    if (/^\*\*[^*]+:\*\*$/.test(l)) continue;
    out.push(plain(l.replace(/^>\s*/, '')));
  }
  const title = plain(m[1] || '') || 'Day 1';
  return { title, stops: stops.slice(0, 8), text: out.join('\n').replace(/\n{3,}/g, '\n\n').trim() };
}
