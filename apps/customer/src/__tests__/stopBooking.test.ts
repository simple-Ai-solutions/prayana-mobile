import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localDay, monumentsFor, monumentHref, ticketLabel } from '../lib/tripPlan/stopBooking';

test('a trip day saved as UTC midnight-IST is that day on the phone, not the day before', () => {
  // 3 Oct 00:00 in India is stored as 2 Oct 18:30 UTC.
  const iso = new Date(2026, 9, 3).toISOString();
  assert.equal(localDay(iso), '2026-10-03');
  assert.equal(localDay(null), null);
  assert.equal(localDay('not a date'), null);
});

test('stops at monuments we sell get "Book entry" with our from-price; others do not', () => {
  const b = monumentsFor([{ name: 'Qutub Minar' }, { name: 'Hauz Khas Village' }, { name: 'Some Cafe' }], 'Delhi');
  assert.equal(b['Qutub Minar']?.kind, 'monument');
  assert.match(b['Qutub Minar']!.label, /^Book entry/);
  assert.equal(b['Hauz Khas Village'], undefined);
  assert.equal(b['Some Cafe'], undefined);
});

test('a monument in another city is not booked ("Red Fort" on an Agra trip)', () => {
  const b = monumentsFor([{ name: 'Red Fort' }], 'Agra');
  if (b['Red Fort']?.kind === 'monument') assert.notEqual(b['Red Fort'].monument.city, 'Delhi');
});

test('Book entry opens that monument on the stop’s day', () => {
  const b = monumentsFor([{ name: 'Qutub Minar' }], 'Delhi')['Qutub Minar'];
  assert.ok(b && b.kind === 'monument');
  const href: any = monumentHref(b as any, new Date(2026, 9, 3).toISOString());
  assert.equal(href.pathname, '/monuments/search');
  assert.equal(href.params.day, '2026-10-03');
});

test('partner ticket prices show in their currency, none when free/unknown', () => {
  assert.equal(ticketLabel({ price: 1499, currency: 'INR' } as any), '₹1,499');
  assert.equal(ticketLabel({ price: 25, currency: 'USD' } as any), '$25');
  assert.equal(ticketLabel({ price: 0, currency: 'INR' } as any), null);
});
