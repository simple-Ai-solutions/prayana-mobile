// What signing out removes from this phone. Signing out of Firebase alone
// left the last account's details behind: its saved travellers and email
// filled the next person's checkout, its unfinished booking showed as
// "Resume", its Isha chats, saved items and recent trips stayed on screen.
// Settings that belong to the phone (theme, consent, currency) stay.
import AsyncStorage from '@react-native-async-storage/async-storage';

export const ACCOUNT_KEYS = [
  'pkg_saved_travellers_v1', // people booked with, and your own age/gender
  'checkout_email_v1',
  'resume_package_booking_v1',
  'recentItineraries',
  'prayana.savedActivities',
  'saved_packages',
  'prayana_recent_searches',
  'prayana_recently_viewed',
  'prayana_recent_packages',
  'monuments:recent',
  '@prayana/hotels-waitlist-email',
  'prayana.isha.conversations.v1',
  'prayana.isha.session.v1',
  'prayana.chat.sessionId',
];
export const ACCOUNT_KEY_PREFIXES = ['pkg_booking_cache_v1_', 'pkg_reminders_off_', 'pkg_last_option_v1_'];

/** The stored keys that belong to the signed-in account. */
export const accountKeysIn = (keys: readonly string[]) =>
  keys.filter((k) => ACCOUNT_KEYS.includes(k) || ACCOUNT_KEY_PREFIXES.some((p) => k.startsWith(p)));

export async function clearAccountData(): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const mine = accountKeysIn(keys);
    if (mine.length) await AsyncStorage.multiRemove(mine);
  } catch {
    // Best effort: signing out still goes ahead
  }
}
