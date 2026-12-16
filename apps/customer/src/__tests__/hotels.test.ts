// Hotels: the plain rules behind the search, the results list, the guest form
// and My Bookings (lib/hotels.ts, lib/hotelGuests.ts), plus the legal documents
// and links hotels use. Run with `npm test`.
//
// Not covered here: lib/hotelPhotos.ts and lib/hotelsConfig.ts call the API
// client, which can't load in Node.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  inr, todayIST, addDays, nightsBetween, fmtDay, fmtDayLong, fmtRange, fmtWhen, comingWeekend, usableStay, monthCells, pickDay,
  roomsParam, parseRooms, guestsLabel, queryParams, parseQuery, queryKey, placeName, comboTitle, distanceLabel, groupOptions,
  emptyFilters, filterParams, activeFilters, ownPasses, mixHotels, errorText, showsTbo, startPlaces, START_PLACES, hotelBookingTabs, filterHotelBookings,
} from '../lib/hotels';
import {
  blankGuests, guestErrors, guestLabel, guestPayload, normalizePhone, panRequiredSet, sameShape, clockTime, blankTravel, travelErrors, travelPayload, legLine, PHONE, EMAIL, GSTIN,
} from '../lib/hotelGuests';
import { requiredDocsFor } from '../lib/legalRegistry';
import { mapWebPath, resolveDeepLink } from '../lib/deepLinks';

const TODAY = '2026-12-16'; // a Wednesday

describe('money and dates', () => {
  test('rupees are grouped the Indian way', () => {
    assert.equal(inr(0), '₹0');
    assert.equal(inr(999), '₹999');
    assert.equal(inr(1234567.4), '₹12,34,567');
    assert.equal(inr(null), '₹0');
  });
  test('today is the day in India, not in UTC', () => {
    assert.equal(todayIST(Date.parse('2026-12-15T18:29:00Z')), '2026-12-15');
    assert.equal(todayIST(Date.parse('2026-12-15T18:31:00Z')), '2026-12-16');
  });
  test('adding days crosses months, years and leap days', () => {
    assert.equal(addDays('2026-12-31', 1), '2027-01-01');
    assert.equal(addDays('2028-02-28', 1), '2028-02-29');
    assert.equal(nightsBetween('2026-12-30', '2027-01-02'), 3);
    assert.equal(nightsBetween('', '2027-01-02'), 0);
  });
  test('dates read as people write them', () => {
    assert.equal(fmtDay('2026-12-16'), 'Wed, 16 Dec');
    assert.equal(fmtDayLong('2027-01-20'), 'Wed, 20 Jan 2027');
    assert.equal(fmtRange('2027-01-20', '2027-01-22'), '20–22 Jan');
    assert.equal(fmtRange('2027-01-30', '2027-02-02'), '30 Jan – 2 Feb');
  });
  test("a hotel's deadline without a zone is India time; one with a zone is converted", () => {
    assert.equal(fmtWhen('2026-12-18T14:00:00'), 'Fri, 18 Dec, 2:00 pm');
    assert.equal(fmtWhen('2026-12-18T08:30:00Z'), 'Fri, 18 Dec, 2:00 pm');
    assert.equal(fmtWhen('2026-12-18T23:59:59'), 'Fri, 18 Dec, 11:59 pm');
    assert.equal(fmtWhen('nonsense'), '');
  });
  test('this weekend is Friday to Sunday, and today counts when it is Friday', () => {
    assert.deepEqual(comingWeekend(TODAY), { checkIn: '2026-12-18', checkOut: '2026-12-20' });
    assert.deepEqual(comingWeekend('2026-12-18'), { checkIn: '2026-12-18', checkOut: '2026-12-20' });
    assert.deepEqual(comingWeekend('2026-12-19'), { checkIn: '2026-12-25', checkOut: '2026-12-27' });
  });
  test('a stay in the past, too long or too far ahead is replaced by one a week away', () => {
    const later = { checkIn: '2026-12-23', checkOut: '2026-12-25' };
    assert.deepEqual(usableStay('2026-12-15', '2026-12-18', TODAY), later);
    assert.deepEqual(usableStay('2027-01-01', '2027-02-15', TODAY), later);
    assert.deepEqual(usableStay('2028-06-01', '2028-06-02', TODAY), later);
    assert.deepEqual(usableStay('2027-01-03', '2027-01-03', TODAY), later);
    assert.deepEqual(usableStay(TODAY, '2026-12-17', TODAY), { checkIn: TODAY, checkOut: '2026-12-17' });
  });
  test('the calendar starts each month under the right weekday', () => {
    const jan = monthCells(2027, 0); // 1 Jan 2027 is a Friday
    assert.equal(jan.filter((x) => x === null).length, 5);
    assert.equal(jan[5], '2027-01-01');
    assert.equal(jan.length, 5 + 31);
    assert.equal(monthCells(2028, 1).filter(Boolean).length, 29);
  });
  test('tapping dates: check-in, then check-out; an earlier tap starts again; 30 nights at most', () => {
    const a = pickDay({ checkIn: null, checkOut: null }, '2027-01-10');
    assert.deepEqual(a, { checkIn: '2027-01-10', checkOut: null });
    assert.deepEqual(pickDay(a, '2027-01-12'), { checkIn: '2027-01-10', checkOut: '2027-01-12' });
    assert.deepEqual(pickDay(a, '2027-01-10'), { checkIn: '2027-01-10', checkOut: null });
    assert.deepEqual(pickDay(a, '2027-01-08'), { checkIn: '2027-01-08', checkOut: null });
    assert.deepEqual(pickDay({ checkIn: '2027-01-10', checkOut: '2027-01-12' }, '2027-01-20'), { checkIn: '2027-01-20', checkOut: null });
    assert.deepEqual(pickDay(a, '2027-03-30'), { checkIn: '2027-01-10', checkOut: '2027-02-09' });
  });
});

describe('the search', () => {
  const rooms = [{ adults: 2, childAges: [5, 7] }, { adults: 1, childAges: [] }];
  test('rooms go into the link and come back the same', () => {
    assert.equal(roomsParam(rooms), '2,5:7|1');
    assert.deepEqual(parseRooms('2,5:7|1'), rooms);
    assert.deepEqual(parseRooms('2,0'), [{ adults: 2, childAges: [0] }]);
  });
  test('nonsense rooms become something the server accepts', () => {
    assert.deepEqual(parseRooms(''), [{ adults: 2, childAges: [] }]);
    assert.deepEqual(parseRooms('99,44'), [{ adults: 8, childAges: [12] }]);
    assert.equal(parseRooms('1|1|1|1|1|1|1|1').length, 6);
  });
  test('guests in words', () => {
    assert.equal(guestsLabel(rooms), '3 adults, 2 children · 2 rooms');
    assert.equal(guestsLabel([{ adults: 1, childAges: [3] }]), '1 adult, 1 child · 1 room');
  });
  test('a search survives the trip through route params', () => {
    const q = { cityCode: '126388', cityName: 'Manali', place: 'Mall Road', near: '32.24,77.19', checkIn: '2027-01-20', checkOut: '2027-01-22', rooms };
    assert.deepEqual(parseQuery(queryParams(q), TODAY), q);
    assert.equal(queryKey(parseQuery(queryParams(q), TODAY)), queryKey(q));
  });
  test('a bad city code or location is dropped, an old date moved on', () => {
    const q = parseQuery({ city: 'abc', name: ' Srinagar ', place: 'Dal Lake', near: 'here', in: '2025-01-01', out: '2025-01-02' }, TODAY);
    assert.equal(q.cityCode, '');
    assert.equal(q.cityName, 'Srinagar');
    assert.equal(q.near, null);
    assert.equal(q.place, null);
    assert.equal(q.checkIn, '2026-12-23');
  });
  test("partner hotels are looked up by the place's everyday name", () => {
    assert.equal(placeName('New Delhi / Delhi'), 'Delhi');
    assert.equal(placeName('Mumbai/Bombay'), 'Mumbai');
    assert.equal(placeName('Manali, Himachal Pradesh'), 'Manali');
  });
});

describe('rooms and distances in words', () => {
  test('combos count repeated rooms', () => {
    assert.equal(comboTitle(['Deluxe Room', 'Deluxe Room']), '2 × Deluxe Room');
    assert.equal(comboTitle(['Deluxe Room', 'Suite']), 'Deluxe Room + Suite');
    assert.equal(comboTitle([]), 'Room');
  });
  test('distances', () => {
    assert.equal(distanceLabel(0.35), '350 m');
    assert.equal(distanceLabel(0.01), '50 m');
    assert.equal(distanceLabel(2.44), '2.4 km');
    assert.equal(distanceLabel(12.6), '13 km');
    assert.equal(distanceLabel(null), '');
  });
  test('rates are grouped by room, cheapest room and cheapest rate first', () => {
    const opt = (name: string, total: number) => ({ id: `${name}${total}`, names: [name], price: { total, perNight: total } }) as any;
    const g = groupOptions([opt('Suite', 9000), opt('Deluxe', 5000), opt('Deluxe', 4000)]);
    assert.deepEqual(g.map((x) => [x.name, x.from, x.options.map((o) => o.price.total)]), [['Deluxe', 4000, [4000, 5000]], ['Suite', 9000, [9000]]]);
    assert.deepEqual(groupOptions(null), []);
  });
});

describe('filters and the mixed list', () => {
  const own = (id: string, perNight: number | null, more: any = {}) => ({ id, source: 'own', name: id, price: perNight ? { total: perNight * 2, perNight } : null, ...more }) as any;
  const tbo = (code: string, perNight: number, more: any = {}) => ({ code, name: code, price: { total: perNight * 2, perNight }, ...more }) as any;
  const ids = (list: any[]) => list.map((x) => x.hotel.id || x.hotel.code);

  test('no filters send no parameters', () => {
    const sent = Object.values(filterParams(emptyFilters())).filter((v) => v !== undefined);
    assert.deepEqual(sent, []);
    assert.equal(activeFilters(emptyFilters()), 0);
  });
  test('a price band and stars are sent as the server reads them', () => {
    const f = { ...emptyFilters(), price: '2000-5000', stars: [4, 5], breakfast: true, sort: 'price' };
    const p = filterParams(f, 2);
    assert.equal(p.minPrice, 2000);
    assert.equal(p.maxPrice, 5000);
    assert.deepEqual(p.stars, [4, 5]);
    assert.equal(p.meal, 'breakfast');
    assert.equal(p.sort, 'price');
    assert.equal(p.page, 2);
    assert.equal(activeFilters(f), 3);
  });
  test('a partner hotel with no price for the dates is never listed', () => {
    assert.equal(ownPasses(own('a', null), emptyFilters()), false);
    assert.equal(ownPasses(own('a', 3000), emptyFilters()), true);
  });
  test('partner hotels follow the filters; ones we know nothing about are left out', () => {
    const h = own('a', 3000, { starRating: 4, mealPlans: ['EP', 'CP'] });
    assert.equal(ownPasses(h, { ...emptyFilters(), stars: [4] }), true);
    assert.equal(ownPasses(h, { ...emptyFilters(), stars: [5] }), false);
    assert.equal(ownPasses(h, { ...emptyFilters(), price: '5000-10000' }), false);
    assert.equal(ownPasses(h, { ...emptyFilters(), breakfast: true }), true);
    assert.equal(ownPasses(own('b', 3000, { mealPlans: ['EP'] }), { ...emptyFilters(), breakfast: true }), false);
    assert.equal(ownPasses(h, { ...emptyFilters(), refundable: true }), false);
  });
  test('recommended: a partner hotel first, then one in every three', () => {
    const list = mixHotels([1, 2, 3, 4, 5].map((n) => tbo(`t${n}`, n)), [own('p1', 1), own('p2', 1), own('p3', 1)], 'recommended');
    assert.deepEqual(ids(list), ['p1', 't1', 't2', 'p2', 't3', 't4', 'p3', 't5']);
  });
  test('by price: partner hotels slot in, and one past the last page waits', () => {
    const t = [tbo('t1', 1000), tbo('t2', 3000)];
    const o = [own('p9', 9000), own('p2', 2000)];
    assert.deepEqual(ids(mixHotels(t, o, 'price')), ['t1', 'p2', 't2']);
    assert.deepEqual(ids(mixHotels(t, o, 'price', { complete: true })), ['t1', 'p2', 't2', 'p9']);
  });
  test('partner hotels alone are all shown, cheapest first when asked', () => {
    const o = [own('b', 2000), own('a', 1000)];
    assert.deepEqual(ids(mixHotels([], o, 'recommended', { complete: true })), ['b', 'a']);
    assert.deepEqual(ids(mixHotels([], o, 'price', { complete: true })), ['a', 'b']);
  });
});

describe('what the public app shows', () => {
  test("TBO's test prices stay out of public builds", () => {
    assert.equal(showsTbo('live', false), true);
    assert.equal(showsTbo('sandbox', false), false);
    assert.equal(showsTbo('sandbox', true), true);
    assert.equal(showsTbo('off', true), false);
    assert.equal(showsTbo(undefined, true), false);
  });
  test('without them, only places with partner hotels are offered', () => {
    assert.ok(startPlaces(false).every((p) => p.own));
    assert.ok(!startPlaces(false).some((p) => p.name === 'Goa'));
    assert.equal(startPlaces(true).length, START_PLACES.length);
    assert.equal(new Set(START_PLACES.map((p) => p.name)).size, START_PLACES.length);
  });
  test("errors: the server's sentence, or ours", () => {
    assert.equal(errorText({ status: 409, message: 'This rate is sold out.' }), 'This rate is sold out.');
    assert.equal(errorText(new Error('Network request failed')), 'Check your connection and try again.');
    assert.equal(errorText({ status: 500, message: 'HTTP error! status: 500' }, 'Try again.'), 'Try again.');
  });
});

describe('guests', () => {
  const fill = (g: any, firstName: string, lastName = 'Rao', more: any = {}) => ({ ...g, title: g.type === 'child' ? 'Mstr' : 'Mr', firstName, lastName, ...more });

  test('one form per guest, each room led by its first adult', () => {
    const g = blankGuests([{ adults: 2, childAges: [6] }, { adults: 1, childAges: [] }]);
    assert.deepEqual(g.map(guestLabel), ['Lead guest', 'Adult 2', 'Child 1 · 6 years', 'Lead guest']);
    assert.ok(sameShape(g, blankGuests([{ adults: 2, childAges: [6] }, { adults: 1, childAges: [] }])));
    assert.ok(!sameShape(g, blankGuests([{ adults: 2, childAges: [7] }, { adults: 1, childAges: [] }])));
  });
  test('names: needed, letters only, no spaces unless the rate allows them', () => {
    const [g] = blankGuests([{ adults: 1, childAges: [] }]);
    assert.deepEqual(Object.keys(guestErrors([g])[0]).sort(), ['firstName', 'lastName', 'title']);
    assert.deepEqual(guestErrors([fill(g, 'Ravi')])[0], {});
    assert.ok(guestErrors([fill(g, 'Ravi Kumar')])[0].firstName);
    assert.deepEqual(guestErrors([fill(g, 'Ravi Kumar')], { spaceAllowed: true })[0], {});
    assert.ok(guestErrors([fill(g, "D'Souza")])[0].firstName);
  });
  test('PAN is asked of the lead guests first, and must differ', () => {
    const g = blankGuests([{ adults: 2, childAges: [] }, { adults: 1, childAges: [] }]);
    assert.deepEqual([...panRequiredSet(g, { panMandatory: true, panCount: 2 })].sort(), [0, 2]);
    assert.equal(panRequiredSet(g, {}).size, 0);
    const req = { panMandatory: true, panCount: 2 };
    const same = [fill(g[0], 'Ravi', 'Rao', { pan: 'abcde1234f' }), fill(g[1], 'Asha'), fill(g[2], 'Mohan', 'Das', { pan: 'ABCDE1234F' })];
    const e = guestErrors(same, req);
    assert.equal(e[0].pan, undefined);
    assert.ok(e[2].pan);
    assert.equal(guestPayload(same[0], { panShown: true, req }).pan, 'ABCDE1234F');
    assert.equal(guestPayload(same[0], { panShown: false, req }).pan, undefined);
  });
  test('a passport must outlast the stay', () => {
    const [g] = blankGuests([{ adults: 1, childAges: [] }]);
    const p = { passportNo: 'z1234567', passportIssueDate: '2020-01-01', passportExpiry: '2027-01-22' };
    const req = { passportMandatory: true };
    assert.ok(guestErrors([fill(g, 'Ravi', 'Rao', p)], req, { checkOut: '2027-01-22' })[0].passportExpiry);
    assert.deepEqual(guestErrors([fill(g, 'Ravi', 'Rao', { ...p, passportExpiry: '2030-01-01' })], req, { checkOut: '2027-01-22' })[0], {});
  });
  test('phone, email and GSTIN', () => {
    assert.equal(normalizePhone('+91 98765 43210'), '9876543210');
    assert.equal(normalizePhone('098765 43210'), '9876543210');
    assert.ok(PHONE.test('9876543210') && !PHONE.test('1234567890'));
    assert.ok(EMAIL.test('a@b.co') && !EMAIL.test('a@b'));
    assert.ok(GSTIN.test('29ABCDE1234F1Z5') && !GSTIN.test('29ABCDE1234F1X5'));
  });
  test('arrival details only when the rate asks, on sensible days', () => {
    assert.equal(clockTime('9:30'), '09:30');
    assert.equal(clockTime('930'), '09:30');
    assert.equal(clockTime('25:00'), null);
    const stay = { checkIn: '2027-01-20', checkOut: '2027-01-22' };
    assert.equal(travelPayload(blankTravel(), {}), undefined);
    const t = blankTravel();
    assert.ok(travelErrors(t, { arrivalDetails: true }, stay).arrival);
    t.arrival = { type: 'flight', number: '6E 2134', date: '2027-01-20', clock: '1:30' };
    assert.deepEqual(travelErrors(t, { arrivalDetails: true }, stay), {});
    const sent = travelPayload(t, { arrivalDetails: true }) as any;
    assert.deepEqual(sent, { arrival: { type: 'flight', number: '6E 2134', time: '2027-01-20T01:30' } });
    assert.equal(legLine(sent.arrival), 'Flight 6E 2134 · Wed, 20 Jan, 01:30');
    t.arrival.date = '2027-02-20';
    assert.ok(travelErrors(t, { arrivalDetails: true }, stay).arrival?.time);
  });
});

describe('My Bookings, legal documents and links', () => {
  const b = (status: string, checkOut = '2027-01-22') => ({ id: status, status, stay: { checkIn: '2027-01-20', checkOut } });
  test('each booking sits under the right tabs', () => {
    assert.deepEqual(hotelBookingTabs(b('confirmed'), TODAY), ['upcoming', 'confirmed']);
    assert.deepEqual(hotelBookingTabs(b('confirmed', '2026-12-15'), TODAY), ['completed']);
    assert.deepEqual(hotelBookingTabs(b('confirmed', TODAY), TODAY), ['upcoming', 'confirmed']);
    assert.deepEqual(hotelBookingTabs(b('booking'), TODAY), ['upcoming']);
    for (const s of ['failed', 'cancelling', 'cancelled', 'expired']) assert.deepEqual(hotelBookingTabs(b(s), TODAY), ['cancelled']);
    const all = [b('confirmed'), b('failed'), b('something-new')];
    assert.equal(filterHotelBookings(all, 'all', TODAY).length, 3);
    assert.deepEqual(filterHotelBookings(all, 'cancelled', TODAY).map((x) => x.id), ['failed']);
  });
  test('hotel checkout asks for the booking documents', () => {
    const ids = requiredDocsFor('booking:hotel').map((d: any) => d.docId || d.id || d.slug);
    assert.equal(ids.length, 4);
  });
  test('booking emails and shared partner hotels open in the app', () => {
    assert.equal(mapWebPath('/hotels/booking/abc'), '/hotels/booking/abc');
    assert.equal(mapWebPath('/hotels/partner/abc'), '/hotels/partner/abc');
    assert.equal(mapWebPath('/hotels/booking'), null);
    assert.equal(resolveDeepLink('https://prayanaai.com/hotels/booking/abc?x=1'), '/hotels/booking/abc');
  });
});
