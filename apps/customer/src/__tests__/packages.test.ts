// Holiday packages: the plain rules behind the package page and checkout
// (lib/packageTrip.ts, lib/groupRates.ts). Run with `npm test`.
//
// Not covered here: components/packages/HolidayCards.tsx `firstBookable` —
// importing it pulls in @prayana/shared-ui, which calls React.createContext at
// load time and the React stub has no createContext, so it can't load in Node.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  MAX_PARTY,
  usePartySize,
  gstRate,
  gstNote,
  PLATFORM_FEE,
  indiaDay,
  seatsLeft,
  isSellableDeparture,
  hasGroupDates,
  refundSchedule,
  ageNow,
  loadSavedTravellers,
  rememberTravellers,
  loadSavedEmail,
  rememberEmail,
  closedDate,
  firstOpenOnOrAfter,
} from '../lib/packageTrip';
import { quoteRate, useGroupRates, useRatesAt } from '../lib/groupRates';

const g = globalThis as any;

/* ─── Party size ─── */

describe('usePartySize', () => {
  test('starts at 1 and clamps picks to 1..MAX_PARTY whole people', () => {
    const s = usePartySize as any;
    assert.equal(MAX_PARTY, 10);
    assert.equal(s.getState().size, 1);
    s.getState().setSize(4);
    assert.equal(s.getState().size, 4);
    s.getState().setSize(15);
    assert.equal(s.getState().size, 10);
    s.getState().setSize(3.7);
    assert.equal(s.getState().size, 3);
    s.getState().setSize(0);
    assert.equal(s.getState().size, 1);
    s.getState().setSize(-5);
    assert.equal(s.getState().size, 1);
    s.getState().setSize(NaN);
    assert.equal(s.getState().size, 1);
  });
});

/* ─── GST and fees ─── */

describe('gstRate', () => {
  test('defaults to 5% when the option has no tax set', () => {
    assert.equal(gstRate(undefined), 5);
    assert.equal(gstRate(null), 5);
    assert.equal(gstRate({}), 5);
    assert.equal(gstRate({ pricing: {} }), 5);
    assert.equal(gstRate({ pricing: { taxPercent: null } }), 5);
    assert.equal(gstRate({ pricing: { taxPercent: '' } }), 5);
  });
  test("uses the option's own rate, including 0", () => {
    assert.equal(gstRate({ pricing: { taxPercent: 0 } }), 0);
    assert.equal(gstRate({ pricing: { taxPercent: 12 } }), 12);
    assert.equal(gstRate({ pricing: { taxPercent: '18' } }), 18);
  });
  test('falls back to 5% for nonsense values', () => {
    assert.equal(gstRate({ pricing: { taxPercent: -1 } }), 5);
    assert.equal(gstRate({ pricing: { taxPercent: 'abc' } }), 5);
  });
});

describe('platform fee and GST note', () => {
  test('platform fee is ₹99 per booking', () => {
    assert.equal(PLATFORM_FEE, 99);
  });
  test('note names the GST rate and the platform fee', () => {
    assert.equal(gstNote(5), '+ 5% GST & ₹99 platform fee');
    assert.equal(gstNote(12), '+ 12% GST & ₹99 platform fee');
  });
});

/* ─── Departures ─── */

describe('indiaDay', () => {
  test('reads a stored departure as its day in India', () => {
    assert.equal(indiaDay('2026-12-14T18:30:00Z'), '2026-12-15');
    assert.equal(indiaDay('2026-12-14T18:29:00Z'), '2026-12-14');
    assert.equal(indiaDay('2026-12-15'), '2026-12-15');
  });
  test('empty input gives an empty string', () => {
    assert.equal(indiaDay(''), '');
    assert.equal(indiaDay(null), '');
    assert.equal(indiaDay(undefined), '');
  });
});

describe('seatsLeft', () => {
  test('is available minus booked', () => {
    assert.equal(seatsLeft({ availableSlots: 10, bookedSlots: 3 }), 7);
    assert.equal(seatsLeft({ availableSlots: '10', bookedSlots: '4' }), 6);
    assert.equal(seatsLeft({ availableSlots: 12 }), 12);
  });
  test('is 0 with no data', () => {
    assert.equal(seatsLeft({}), 0);
    assert.equal(seatsLeft(null), 0);
    assert.equal(seatsLeft(undefined), 0);
  });
});

describe('isSellableDeparture', () => {
  test('open and filling_fast dates with seats sell', () => {
    assert.equal(isSellableDeparture({ status: 'open', availableSlots: 10, bookedSlots: 2 }), true);
    assert.equal(isSellableDeparture({ status: 'filling_fast', availableSlots: 10, bookedSlots: 9 }), true);
  });
  test('a date with no status counts as open', () => {
    assert.equal(isSellableDeparture({ availableSlots: 5 }), true);
  });
  test('full, closed and other statuses do not sell', () => {
    assert.equal(isSellableDeparture({ status: 'full', availableSlots: 10, bookedSlots: 2 }), false);
    assert.equal(isSellableDeparture({ status: 'closed', availableSlots: 10, bookedSlots: 0 }), false);
    assert.equal(isSellableDeparture({ status: 'cancelled', availableSlots: 10, bookedSlots: 0 }), false);
  });
  test('an open date with no seats left does not sell', () => {
    assert.equal(isSellableDeparture({ status: 'open', availableSlots: 10, bookedSlots: 10 }), false);
    assert.equal(isSellableDeparture({ status: 'filling_fast', availableSlots: 10, bookedSlots: 12 }), false);
    assert.equal(isSellableDeparture({ status: 'open' }), false);
  });
  test('no departure does not sell', () => {
    assert.equal(isSellableDeparture(null), false);
    assert.equal(isSellableDeparture(undefined), false);
  });
});

describe('hasGroupDates', () => {
  // Far past / far future so today's date can't change the answer.
  const FUTURE = { _id: 'f', startDate: '2099-06-01T00:00:00Z', endDate: '2099-06-07T00:00:00Z', status: 'open', availableSlots: 20, bookedSlots: 0 };
  const PAST = { _id: 'p', startDate: '2000-06-01T00:00:00Z', endDate: '2000-06-07T00:00:00Z', status: 'open', availableSlots: 20, bookedSlots: 0 };

  test('a fixed package with an open future date has group dates', () => {
    assert.equal(hasGroupDates({ packageType: 'fixed', departures: [PAST, FUTURE] }), true);
    assert.equal(hasGroupDates({ packageType: 'fixed', departures: [{ ...FUTURE, status: 'filling_fast' }] }), true);
  });
  test('only past dates → false (bookable any day instead)', () => {
    assert.equal(hasGroupDates({ packageType: 'fixed', departures: [PAST] }), false);
  });
  test('only full / closed / sold-out future dates → false', () => {
    assert.equal(hasGroupDates({ packageType: 'fixed', departures: [{ ...FUTURE, status: 'full' }] }), false);
    assert.equal(hasGroupDates({ packageType: 'fixed', departures: [{ ...FUTURE, status: 'closed' }] }), false);
    assert.equal(hasGroupDates({ packageType: 'fixed', departures: [{ ...FUTURE, bookedSlots: 20 }] }), false);
  });
  test('no departures at all → false', () => {
    assert.equal(hasGroupDates({ packageType: 'fixed' }), false);
    assert.equal(hasGroupDates({ packageType: 'fixed', departures: [] }), false);
    assert.equal(hasGroupDates({ packageType: 'fixed', departures: 'nope' }), false);
  });
  test('a non-fixed package never has group dates', () => {
    assert.equal(hasGroupDates({ packageType: 'flexible', departures: [FUTURE] }), false);
    assert.equal(hasGroupDates({ departures: [FUTURE] }), false);
    assert.equal(hasGroupDates(null), false);
  });
  test('a date inside the notice period does not count', () => {
    // ~274 years' notice puts 2099 inside the notice period.
    assert.equal(hasGroupDates({ packageType: 'fixed', availability: { advanceBookingDays: 100000 }, departures: [FUTURE] }), false);
    // A small notice period leaves a 2099 date on sale.
    assert.equal(hasGroupDates({ packageType: 'fixed', availability: { advanceBookingDays: 30 }, departures: [FUTURE] }), true);
  });
});

/* ─── Refunds ─── */

describe('refundSchedule', () => {
  // Local dates in January (no DST change), so day maths is exact.
  const TRIP = new Date(2027, 0, 31); // 31 Jan 2027, midnight
  const NOW = new Date(2027, 0, 1, 12, 0); // 1 Jan 2027, noon → 30 days to go
  const d = (day: number) => new Date(2027, 0, day);
  const tiers = (t: ReturnType<typeof refundSchedule>) =>
    t.map((x) => ({ from: x.from && x.from.getTime(), until: x.until && x.until.getTime(), percent: x.percent }));
  const tier = (from: Date | null, until: Date | null, percent: number) =>
    ({ from: from && from.getTime(), until: until && until.getTime(), percent });

  test('moderate default: 75% to 14 days, 50% to 7 days, then nothing', () => {
    assert.deepEqual(tiers(refundSchedule({ type: 'moderate' }, TRIP, NOW)), [
      tier(null, d(17), 75),
      tier(d(18), d(24), 50),
      tier(d(25), null, 0),
    ]);
  });
  test('no policy, or an unknown type, falls back to moderate', () => {
    const moderate = tiers(refundSchedule({ type: 'moderate' }, TRIP, NOW));
    assert.deepEqual(tiers(refundSchedule(undefined, TRIP, NOW)), moderate);
    assert.deepEqual(tiers(refundSchedule({}, TRIP, NOW)), moderate);
    assert.deepEqual(tiers(refundSchedule({ type: 'weird' }, TRIP, NOW)), moderate);
  });
  test('flexible default: 100% to 7 days, 50% to 3 days, then nothing', () => {
    assert.deepEqual(tiers(refundSchedule({ type: 'flexible' }, TRIP, NOW)), [
      tier(null, d(24), 100),
      tier(d(25), d(28), 50),
      tier(d(29), null, 0),
    ]);
  });
  test('strict default: 50% to 30 days, 25% to 14 days, then nothing', () => {
    assert.deepEqual(tiers(refundSchedule({ type: 'strict' }, TRIP, NOW)), [
      tier(null, d(1), 50),
      tier(d(2), d(17), 25),
      tier(d(18), null, 0),
    ]);
  });
  test('non_refundable: nothing back at any time', () => {
    assert.deepEqual(tiers(refundSchedule({ type: 'non_refundable' }, TRIP, NOW)), [tier(null, null, 0)]);
  });
  test("the package's own rules win over the type's defaults", () => {
    const policy = {
      type: 'strict',
      // Out of order on purpose; the schedule sorts them.
      rules: [{ daysBeforeTravel: 7, refundPercent: 50 }, { daysBeforeTravel: 15, refundPercent: 100 }],
    };
    assert.deepEqual(tiers(refundSchedule(policy, TRIP, NOW)), [
      tier(null, d(16), 100),
      tier(d(17), d(24), 50),
      // Added: nearer than the smallest rule gets nothing.
      tier(d(25), null, 0),
    ]);
  });
  test('own rules ending at 0 days keep their own last percent', () => {
    const policy = { rules: [{ daysBeforeTravel: 10, refundPercent: 80 }, { daysBeforeTravel: 0, refundPercent: 20 }] };
    assert.deepEqual(tiers(refundSchedule(policy, TRIP, NOW)), [tier(null, d(21), 80), tier(d(22), null, 20)]);
  });
  test('own rules are clamped to 0–100% and 0+ days', () => {
    const policy = { rules: [{ daysBeforeTravel: 10, refundPercent: 150 }, { daysBeforeTravel: -5, refundPercent: -20 }] };
    assert.deepEqual(tiers(refundSchedule(policy, TRIP, NOW)), [tier(null, d(21), 100), tier(d(22), null, 0)]);
  });
  test('an empty rules list uses the type default', () => {
    assert.deepEqual(
      tiers(refundSchedule({ type: 'flexible', rules: [] }, TRIP, NOW)),
      tiers(refundSchedule({ type: 'flexible' }, TRIP, NOW)),
    );
  });
  test('neighbouring tiers with the same percent merge', () => {
    const policy = { rules: [{ daysBeforeTravel: 10, refundPercent: 50 }, { daysBeforeTravel: 5, refundPercent: 50 }] };
    assert.deepEqual(tiers(refundSchedule(policy, TRIP, NOW)), [tier(null, d(26), 50), tier(d(27), null, 0)]);
  });
  test('tiers already passed are dropped; the first left starts now', () => {
    // 26 Jan midnight: exactly 5 days to go.
    assert.deepEqual(tiers(refundSchedule({ type: 'flexible' }, TRIP, new Date(2027, 0, 26))), [
      tier(null, d(28), 50),
      tier(d(29), null, 0),
    ]);
    // 28 Jan noon: 2.5 days → 3 by the server's count, so 50% still holds today.
    assert.deepEqual(tiers(refundSchedule({ type: 'flexible' }, TRIP, new Date(2027, 0, 28, 12))), [
      tier(null, d(28), 50),
      tier(d(29), null, 0),
    ]);
    // 29 Jan: under 3 days, nothing back.
    assert.deepEqual(tiers(refundSchedule({ type: 'flexible' }, TRIP, new Date(2027, 0, 29, 12))), [tier(null, null, 0)]);
  });
  test('the last day of a tier is R days before the trip, that day included', () => {
    // 17 Jan 23:00 → ceil(13.04) = 14 days: still the 75% tier.
    const t = refundSchedule({ type: 'moderate' }, TRIP, new Date(2027, 0, 17, 23));
    assert.equal(t[0].percent, 75);
    assert.equal(t[0].until!.getTime(), d(17).getTime());
    // 18 Jan 01:00 → 13 days: the 75% tier is gone.
    assert.equal(refundSchedule({ type: 'moderate' }, TRIP, new Date(2027, 0, 18, 1))[0].percent, 50);
  });
});

/* ─── Saved travellers and email (in-memory storage stub) ─── */

describe('saved travellers and email', () => {
  const year = new Date().getFullYear();

  test('ageNow adds the years since the age was saved', () => {
    assert.equal(ageNow({ age: 30, year }), 30);
    assert.equal(ageNow({ age: 30, year: year - 3 }), 33);
    // A year in the future never makes someone younger.
    assert.equal(ageNow({ age: 30, year: year + 2 }), 30);
  });

  test('nothing saved yet → empty', async () => {
    assert.deepEqual(await loadSavedTravellers(), { self: null, people: [] });
  });

  test('remember then load: lead traveller and named others, trimmed', async () => {
    await rememberTravellers({ age: 34, gender: 'male' }, [
      { name: '  Asha Rao ', age: 31, gender: 'female' },
      { name: '   ', age: 6, gender: '' }, // no name: not kept
    ]);
    const v = await loadSavedTravellers();
    assert.deepEqual(v.self, { age: 34, gender: 'male', year });
    assert.deepEqual(v.people, [{ name: 'Asha Rao', age: 31, gender: 'female', year }]);
  });

  test('newest first, one per name (case-insensitive)', async () => {
    await rememberTravellers({ age: 35, gender: '' }, [
      { name: 'Ravi', age: 60, gender: 'male' },
      { name: 'asha rao', age: 32, gender: 'female' },
    ]);
    const v = await loadSavedTravellers();
    assert.deepEqual(v.self, { age: 35, gender: '', year });
    assert.deepEqual(v.people.map((p) => p.name), ['Ravi', 'asha rao']);
    assert.equal(v.people[1].age, 32);
  });

  test('keeps at most 12 people', async () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ name: `P${i}`, age: 20 + i, gender: '' as const }));
    await rememberTravellers({ age: 40, gender: 'female' }, many);
    const v = await loadSavedTravellers();
    assert.equal(v.people.length, 12);
    assert.equal(v.people[0].name, 'P0');
    assert.equal(v.people[11].name, 'P11');
  });

  test('unreadable saved data loads as empty', async () => {
    await AsyncStorage.setItem('pkg_saved_travellers_v1', '{not json');
    assert.deepEqual(await loadSavedTravellers(), { self: null, people: [] });
    await AsyncStorage.setItem('pkg_saved_travellers_v1', JSON.stringify({ self: null, people: 'x' }));
    assert.deepEqual(await loadSavedTravellers(), { self: null, people: [] });
  });

  test('email: none saved → null', async () => {
    assert.equal(await loadSavedEmail(), null);
  });

  test('email: a valid one is saved trimmed', async () => {
    rememberEmail('  traveller@example.com ');
    assert.equal(await loadSavedEmail(), 'traveller@example.com');
  });

  test('email: an invalid one does not replace the saved one', async () => {
    rememberEmail('not-an-email');
    rememberEmail('a@b');
    rememberEmail('two words@example.com');
    assert.equal(await loadSavedEmail(), 'traveller@example.com');
  });
});

/* ─── Closed dates ─── */

describe('closedDate / firstOpenOnOrAfter', () => {
  // The real peak-season blackout.
  const PEAK = {
    pricing: { blackoutDates: [{ startDate: '2026-12-15T00:00:00Z', endDate: '2027-01-15T00:00:00Z', reason: 'Peak season — not running' }] },
  };

  test('the day before a blackout is open', () => {
    assert.equal(closedDate(PEAK, '2026-12-14'), null);
    assert.equal(firstOpenOnOrAfter(PEAK, '2026-12-14'), '2026-12-14');
  });
  test('both ends and the middle of a blackout are closed, next open the day after', () => {
    for (const day of ['2026-12-15', '2027-01-10', '2027-01-15']) {
      assert.deepEqual(closedDate(PEAK, day), { reason: 'Peak season — not running', nextOpen: '2027-01-16' }, day);
      assert.equal(firstOpenOnOrAfter(PEAK, day), '2027-01-16', day);
    }
  });
  test('the day after a blackout is open', () => {
    assert.equal(closedDate(PEAK, '2027-01-16'), null);
    assert.equal(firstOpenOnOrAfter(PEAK, '2027-01-16'), '2027-01-16');
  });
  test('back-to-back blackouts are skipped together', () => {
    const pkg = {
      pricing: {
        blackoutDates: [
          { startDate: '2026-12-15T00:00:00Z', endDate: '2027-01-15T00:00:00Z', reason: 'Peak season' },
          { startDate: '2027-01-16T00:00:00Z', endDate: '2027-01-20T00:00:00Z', reason: 'Festival' },
        ],
      },
    };
    assert.deepEqual(closedDate(pkg, '2026-12-20'), { reason: 'Peak season', nextOpen: '2027-01-21' });
    assert.deepEqual(closedDate(pkg, '2027-01-18'), { reason: 'Festival', nextOpen: '2027-01-21' });
    assert.equal(firstOpenOnOrAfter(pkg, '2027-01-01'), '2027-01-21');
  });
  test('a blackout with no reason gets the generic text', () => {
    const noReason = { pricing: { blackoutDates: [{ startDate: '2027-03-01T00:00:00Z', endDate: '2027-03-02T00:00:00Z' }] } };
    const blank = { pricing: { blackoutDates: [{ startDate: '2027-03-01T00:00:00Z', endDate: '2027-03-02T00:00:00Z', reason: '   ' }] } };
    const expected = { reason: 'This trip is not running on these dates.', nextOpen: '2027-03-03' };
    assert.deepEqual(closedDate(noReason, '2027-03-01'), expected);
    assert.deepEqual(closedDate(blank, '2027-03-02'), expected);
  });
  test('a start after availableTo is refused, with no next open day', () => {
    const pkg = { availability: { availableTo: '2027-06-30T00:00:00Z' } };
    assert.equal(closedDate(pkg, '2027-06-30'), null);
    assert.deepEqual(closedDate(pkg, '2027-07-01'), { reason: 'This trip is not on sale for these dates yet.', nextOpen: null });
  });
  test('blackout ending at the sale window end: no next open day', () => {
    const pkg = {
      ...PEAK,
      availability: { availableTo: '2027-01-15T00:00:00Z' },
    };
    assert.deepEqual(closedDate(pkg, '2027-01-01'), { reason: 'Peak season — not running', nextOpen: null });
  });
  test('blackouts with unreadable dates are ignored', () => {
    const pkg = { pricing: { blackoutDates: [{ startDate: 'soon', endDate: '2027-01-15T00:00:00Z' }, null, {}] } };
    assert.equal(closedDate(pkg, '2027-01-01'), null);
  });
  test('a package with no rules is open every day', () => {
    assert.equal(closedDate({}, '2027-01-10'), null);
    assert.equal(closedDate(null, '2027-01-10'), null);
    assert.equal(closedDate({ pricing: { blackoutDates: [] } }, '2027-01-10'), null);
  });
  test('only YYYY-MM-DD is checked', () => {
    assert.equal(closedDate(PEAK, '2026-12-20T00:00:00Z'), null);
    assert.equal(closedDate(PEAK, '20/12/2026'), null);
    assert.equal(closedDate(PEAK, ''), null);
    assert.equal(firstOpenOnOrAfter(PEAK, ''), '');
  });
});

/* ─── Group rates ─── */

describe('quoteRate', () => {
  const STD = { _id: 'v-std', name: 'Standard' };
  // A fake server quote; counts calls and records the request.
  const fake = (data: any) => {
    const calls: any[] = [];
    g.__calculatePrice = async (body: any) => { calls.push(body); return { data }; };
    return calls;
  };
  const adults = (count: number, pricePerPerson: number, total: number) => ({ adults: { count, pricePerPerson, total } });

  test('₹200 markup, 1 adult: 10199 → 9999', async () => {
    fake({ subtotal: 10199, breakdown: adults(1, 9999, 10199) });
    assert.equal(await quoteRate('pkg-m200-1', STD, null, 1), 9999);
  });
  test('₹200 markup, 2 adults: 20198 → 9999', async () => {
    fake({ subtotal: 20198, breakdown: adults(2, 9999, 20198) });
    assert.equal(await quoteRate('pkg-m200-2', STD, null, 2), 9999);
  });
  test('no markup (after the server fix), 2 adults: 19998 → 9999', async () => {
    fake({ subtotal: 19998, breakdown: adults(2, 9999, 19998) });
    assert.equal(await quoteRate('pkg-m0-2', STD, null, 2), 9999);
  });
  test('no breakdown: no markup taken off', async () => {
    fake({ subtotal: 19998 });
    assert.equal(await quoteRate('pkg-nobd-a', STD, null, 2), 9999);
    fake({ subtotal: 20198 });
    assert.equal(await quoteRate('pkg-nobd-b', STD, null, 2), 10099);
  });
  test('a breakdown below count × price (a discount) is not read as negative markup', async () => {
    fake({ subtotal: 18000, breakdown: adults(2, 9999, 18000) });
    assert.equal(await quoteRate('pkg-negmk', STD, null, 2), 9000);
  });
  test('rounds to whole rupees', async () => {
    fake({ subtotal: 10000 });
    assert.equal(await quoteRate('pkg-round', STD, null, 3), 3333);
  });
  test('sends the option, party and date to the quote', async () => {
    const calls = fake({ subtotal: 10000 });
    await quoteRate('pkg-body', STD, '2027-02-10', 4);
    assert.deepEqual(calls, [{ packageId: 'pkg-body', variantName: 'Standard', variantId: 'v-std', adults: 4, children: 0, infants: 0, travelDate: '2027-02-10' }]);
    const calls2 = fake({ subtotal: 10000 });
    await quoteRate('pkg-body-nodate', STD, null, 1);
    assert.equal(calls2[0].travelDate, undefined);
  });
  test('per-group and on-request options have no per-person rate (no call made)', async () => {
    const calls = fake({ subtotal: 10000 });
    assert.equal(await quoteRate('pkg-grp', { name: 'Van', pricing: { priceType: 'per_group' } }, null, 2), null);
    assert.equal(await quoteRate('pkg-req', { name: 'Lux', pricing: { isOnRequest: true } }, null, 2), null);
    assert.equal(await quoteRate('pkg-none', null, null, 2), null);
    assert.equal(await quoteRate('pkg-none', undefined, null, 2), null);
    assert.equal(calls.length, 0);
  });
  test('an explicit per_person option is priced', async () => {
    fake({ subtotal: 5000 });
    assert.equal(await quoteRate('pkg-pp', { name: 'Std', pricing: { priceType: 'per_person' } }, null, 1), 5000);
  });
  test('a currency-converted (display) quote → null', async () => {
    fake({ subtotal: 20198, breakdown: adults(2, 9999, 20198), display: { currency: 'USD', finalPrice: 250 } });
    assert.equal(await quoteRate('pkg-display', STD, null, 2), null);
  });
  test('a zero or missing subtotal → null', async () => {
    fake({ subtotal: 0 });
    assert.equal(await quoteRate('pkg-zero', STD, null, 1), null);
    fake({});
    assert.equal(await quoteRate('pkg-missing', STD, null, 1), null);
  });
  test('a successful quote is cached by package, option, date and size', async () => {
    const calls = fake({ subtotal: 10199, breakdown: adults(1, 9999, 10199) });
    assert.equal(await quoteRate('pkg-cache', STD, null, 1), 9999);
    assert.equal(await quoteRate('pkg-cache', STD, null, 1), 9999);
    assert.equal(calls.length, 1);
    // A different date is a different quote.
    await quoteRate('pkg-cache', STD, '2027-03-01', 1);
    assert.equal(calls.length, 2);
  });
  test('a failed quote → null and is not cached', async () => {
    let calls = 0;
    g.__calculatePrice = async () => { calls++; throw new Error('offline'); };
    assert.equal(await quoteRate('pkg-fail', STD, null, 2), null);
    g.__calculatePrice = async () => { calls++; return { data: { subtotal: 19998, breakdown: adults(2, 9999, 19998) } }; };
    assert.equal(await quoteRate('pkg-fail', STD, null, 2), 9999);
    assert.equal(calls, 2);
  });
});

describe('group-rate hooks (stubbed React: no effects run)', () => {
  test('useGroupRates shows no table before any rate loads', () => {
    const r = useGroupRates('pkg-hook', { name: 'Std' }, null);
    assert.deepEqual(r.rows, []);
    assert.equal(r.slabbed, false);
    assert.equal(r.rateFor(2), null);
  });
  test('useRatesAt has no rate before loading', () => {
    const rateAt = useRatesAt('pkg-hook', [{ name: 'Std' }], null, 2, true);
    assert.equal(rateAt({ name: 'Std' }), null);
  });
});
