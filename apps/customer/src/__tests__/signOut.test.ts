// Signing out removes the account's details kept on the phone, and keeps the
// phone's own settings (theme, consent, currency).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accountKeysIn } from '../lib/signOutCleanup';

test('sign-out clears the account, keeps the phone settings', () => {
  const stored = [
    'pkg_saved_travellers_v1', 'checkout_email_v1', 'resume_package_booking_v1', 'prayana.isha.conversations.v1',
    'pkg_booking_cache_v1_abc', 'pkg_reminders_off_abc', 'recentItineraries', 'saved_packages',
    'prayana.consent', 'prayana.fxRates', 'prayana.anonId', 'packages.browse.v1', 'monumentImages.v1',
  ];
  assert.deepEqual(accountKeysIn(stored), stored.slice(0, 8));
});
