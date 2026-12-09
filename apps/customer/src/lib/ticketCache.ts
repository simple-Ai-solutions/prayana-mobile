// A copy of the account's monument tickets kept on the phone, so the entry QR
// still opens at the gate with no signal (monuments often have none). Written
// every time My Tickets or a ticket page loads them from the server; read when
// the server can't be reached. A file per account in the app's documents
// folder (no size cap like AsyncStorage's, and ASI's PDF e-tickets are big).
// QRs drawn from a code, QR pictures and PDFs all live inside the ticket, so
// they work offline; only a QR given as a web link needs the internet.
import * as FileSystem from 'expo-file-system/legacy';

type Saved<T> = { savedAt: number; tickets: T[] };

const fileFor = (uid: string) => `${FileSystem.documentDirectory}monument-tickets-${uid.replace(/[^A-Za-z0-9_-]/g, '')}.json`;

// Old visits don't need to be carried around: the newest ones are kept.
const KEEP = 40;

export async function saveTickets<T>(uid: string, tickets: T[]): Promise<void> {
  if (!uid || !FileSystem.documentDirectory) return;
  try {
    const body: Saved<T> = { savedAt: Date.now(), tickets: tickets.slice(0, KEEP) };
    await FileSystem.writeAsStringAsync(fileFor(uid), JSON.stringify(body));
  } catch {
    // A full disk only costs the offline copy.
  }
}

export async function loadTickets<T>(uid: string): Promise<Saved<T> | null> {
  if (!uid || !FileSystem.documentDirectory) return null;
  try {
    const raw = await FileSystem.readAsStringAsync(fileFor(uid));
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.tickets) ? parsed : null;
  } catch {
    return null; // nothing saved yet
  }
}

/** Removed on sign-out, so the next person on this phone doesn't see them. */
export async function clearTickets(uid: string): Promise<void> {
  if (!uid || !FileSystem.documentDirectory) return;
  try {
    await FileSystem.deleteAsync(fileFor(uid), { idempotent: true });
  } catch {
    // nothing to remove
  }
}

/** "9 Dec, 11:45 am" in India time, for "Saved copy from …". */
export function savedLabel(ms: number): string {
  const d = new Date(ms + 330 * 60 * 1000);
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()];
  const h = d.getUTCHours();
  return `${d.getUTCDate()} ${M}, ${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
