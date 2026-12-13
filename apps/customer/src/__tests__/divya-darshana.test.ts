// Divya Darshana (pilgrimage yatras): the plain rules behind the yatra cards,
// circuits, covers and prices in lib/darshana.ts, plus a few packageTrip
// helpers seen from the yatra side. Every date is fixed: the clock is frozen
// with mock.timers wherever the code reads "now".
import { test, describe, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  upcomingDepartures, departureStatus, seatNote, priceOf, mrpOf, inclusionsOf, isWeakCover, photoKey,
  photosOf, assignCovers, assignExclusiveFrames, groupPosterNames, groupStrapOf, archPosterNames, inr,
  DARSHANA_CIRCUITS, circuitHay, startCityOf, shortTitle, isGroupTour, nightsDays, fromPriceOf, routeOf,
  MONTH, type Departure,
} from '../lib/darshana';
import { isSellableDeparture, seatsLeft, hasGroupDates, closedDate } from '../lib/packageTrip';

// ─── Fixtures ────────────────────────────────────────────────────────────
const NOW = Date.parse('2027-03-01T06:00:00Z');
const freeze = (ms = NOW) => mock.timers.enable({ apis: ['Date'], now: ms });
afterEach(() => mock.timers.reset());

const IMG = 'https://prayanaai.com/images/place-names/';
const VNS = `${IMG}varanasi/`;
const img = (url: string, isPrimary = false) => ({ url, isPrimary });

function dep(startDate: string, o: Partial<Departure> & { endDate?: string } = {}): Departure & { endDate?: string } {
  return { _id: `d-${startDate}`, startDate, status: 'open', availableSlots: 30, bookedSlots: 0, ...o };
}
const priced = (pricePerPerson: number, mrpPerPerson?: number) => ({
  variantOverrides: { prices: { Standard: { pricePerPerson, ...(mrpPerPerson ? { mrpPerPerson } : {}) } } },
});

/** A Char Dham group yatra from Haridwar with a mix of past, open, full and closed dates. */
const charDham = () => ({
  _id: 'pkg-chardham',
  title: 'Char Dham Yatra — 9N/10D from Haridwar',
  primaryDestination: 'Uttarakhand',
  destinations: [{ name: 'Yamunotri' }, { name: 'Gangotri' }, { name: 'Kedarnath' }, { name: 'Badrinath' }],
  startPoint: 'Haridwar Railway Station, Uttarakhand',
  packageType: 'fixed',
  tags: ['pilgrimage', 'fixeddeparture'],
  duration: { days: 10, nights: 9 },
  variants: [{ name: 'Standard', pricing: { basePrice: 45999 } }],
  inclusions: ['Accommodation in hotels and camps', 'Daily breakfast and dinner', 'Tempo Traveller for all transfers', 'Tour manager throughout'],
  departures: [
    dep('2026-10-10T00:00:00Z', { ...priced(39999) }), // past
    dep('2027-05-20T00:00:00Z', { ...priced(47999, 52999), availableSlots: 20, bookedSlots: 17 }),
    dep('2027-05-05T00:00:00Z', { ...priced(44999, 49999), availableSlots: 20, bookedSlots: 0 }),
    dep('2027-06-01T00:00:00Z', { ...priced(42999), status: 'sold_out' }),
    dep('2027-06-15T00:00:00Z', { ...priced(43999), status: 'cancelled' }),
    dep('2027-07-01T00:00:00Z', { ...priced(46999), status: 'filling_fast', availableSlots: 20, bookedSlots: 12 }),
  ],
  images: [img(`${IMG}kedarnath/img-1_google_places_aaaa0001.jpg`, true), img(`${IMG}badrinath/img-1_google_places_aaaa0002.jpg`)],
});

// ─── Departures ──────────────────────────────────────────────────────────
describe('upcomingDepartures', () => {
  test('keeps only future open / filling-fast dates, soonest first', () => {
    freeze();
    const got = upcomingDepartures(charDham()).map((d) => d.startDate.slice(0, 10));
    assert.deepEqual(got, ['2027-05-05', '2027-05-20', '2027-07-01']);
  });

  test('a date that has already started is dropped', () => {
    freeze(Date.parse('2027-05-05T00:00:00Z'));
    assert.equal(upcomingDepartures(charDham())[0].startDate.slice(0, 10), '2027-05-20');
  });

  test('no departures, missing package, or a departure with no status: nothing', () => {
    freeze();
    assert.deepEqual(upcomingDepartures(undefined), []);
    assert.deepEqual(upcomingDepartures({}), []);
    assert.deepEqual(upcomingDepartures({ departures: [{ startDate: '2027-09-01T00:00:00Z' }] }), []);
  });
});

describe('departureStatus', () => {
  const now = new Date('2027-03-01T00:00:00Z');
  const far = '2027-06-01T00:00:00Z';

  test('a closed status is sold out whatever the seats say', () => {
    for (const status of ['sold_out', 'cancelled', 'closed']) {
      const st = departureStatus(dep(far, { status }), now);
      assert.equal(st.label, 'Sold out');
      assert.equal(st.tone, 'gone');
    }
  });

  test('no seats left is sold out', () => {
    assert.deepEqual(departureStatus(dep(far, { availableSlots: 20, bookedSlots: 20 }), now), { label: 'Sold out', tone: 'gone', left: 0 });
    assert.equal(departureStatus(dep(far, { availableSlots: 20, bookedSlots: 22 }), now).tone, 'gone');
  });

  test('four or fewer seats: "Only N seats left", singular for one', () => {
    assert.equal(departureStatus(dep(far, { availableSlots: 20, bookedSlots: 16 }), now).label, 'Only 4 seats left');
    assert.equal(departureStatus(dep(far, { availableSlots: 20, bookedSlots: 19 }), now).label, 'Only 1 seat left');
    assert.equal(departureStatus(dep(far, { availableSlots: 20, bookedSlots: 19 }), now).tone, 'urgent');
  });

  test('"Filling fast" only when seats have really sold', () => {
    const sold = departureStatus(dep(far, { availableSlots: 20, bookedSlots: 12 }), now);
    assert.deepEqual(sold, { label: 'Filling fast', tone: 'urgent', left: 8 });
    // A small group nobody has booked yet is not "filling fast".
    const fresh = departureStatus(dep(far, { availableSlots: 8, bookedSlots: 0 }), now);
    assert.deepEqual(fresh, { label: 'Small group · confirmed', tone: 'calm', left: 8 });
  });

  test('"Closing soon" within a week of the start, otherwise calm', () => {
    assert.equal(departureStatus(dep('2027-03-08T00:00:00Z'), now).label, 'Closing soon');
    assert.equal(departureStatus(dep('2027-03-09T00:00:00Z'), now).label, 'Small group · confirmed');
  });

  test('a departure with no status counts as open', () => {
    const d = { startDate: far, availableSlots: 30, bookedSlots: 0 };
    assert.equal(departureStatus(d, now).tone, 'calm');
  });
});

describe('seatNote', () => {
  test('sold out and real scarcity get a badge; calm and "Closing soon" do not', () => {
    freeze(Date.parse('2027-03-01T00:00:00Z'));
    assert.deepEqual(seatNote(dep('2027-06-01T00:00:00Z', { status: 'sold_out' })), { text: 'Sold out', tone: 'gone' });
    assert.deepEqual(seatNote(dep('2027-06-01T00:00:00Z', { availableSlots: 20, bookedSlots: 18 })), { text: 'Only 2 seats left', tone: 'urgent' });
    assert.deepEqual(seatNote(dep('2027-06-01T00:00:00Z', { availableSlots: 20, bookedSlots: 11 })), { text: 'Filling fast', tone: 'urgent' });
    assert.equal(seatNote(dep('2027-06-01T00:00:00Z')), null);
    assert.equal(seatNote(dep('2027-03-04T00:00:00Z')), null); // 3 days out: calendar, not scarcity
  });
});

// ─── Prices ──────────────────────────────────────────────────────────────
describe('priceOf / mrpOf', () => {
  const pkg = charDham();
  test('a departure override wins over the package base price', () => {
    assert.equal(priceOf(dep('2027-05-05T00:00:00Z', priced(44999)), pkg), 44999);
  });
  test('no override, or no departure: the first variant base price', () => {
    assert.equal(priceOf(dep('2027-05-05T00:00:00Z'), pkg), 45999);
    assert.equal(priceOf(undefined, pkg), 45999);
    assert.equal(priceOf(undefined, {}), undefined);
  });
  test('list price only where one is set', () => {
    assert.equal(mrpOf(dep('2027-05-05T00:00:00Z', priced(44999, 49999))), 49999);
    assert.equal(mrpOf(dep('2027-05-05T00:00:00Z', priced(44999))), null);
    assert.equal(mrpOf(undefined), null);
  });
});

describe('fromPriceOf', () => {
  test('the cheapest open future departure, ignoring past, sold-out and cancelled dates', () => {
    freeze();
    // Past 39,999, sold-out 42,999 and cancelled 43,999 are all cheaper but not sellable.
    assert.equal(fromPriceOf(charDham()), 44999);
  });
  test('no open dates: the package "starting from", then the variant base', () => {
    freeze();
    assert.equal(fromPriceOf({ departures: [], pricing: { startingFrom: 12999 }, variants: [{ pricing: { basePrice: 15999 } }] }), 12999);
    assert.equal(fromPriceOf({ variants: [{ pricing: { basePrice: 15999 } }] }), 15999);
    assert.equal(fromPriceOf({ pricing: { startingFrom: 0 } }), undefined);
    assert.equal(fromPriceOf({}), undefined);
  });
  test('open dates without their own price fall back to the variant base', () => {
    freeze();
    assert.equal(fromPriceOf({ variants: [{ pricing: { basePrice: 9999 } }], departures: [dep('2027-04-01T00:00:00Z')] }), 9999);
  });
});

test('inr: rupees, rounded, Indian digit grouping', () => {
  assert.equal(inr(12345.6), '₹12,346');
  assert.equal(inr(1234567), '₹12,34,567');
  assert.equal(inr(999), '₹999');
});

// ─── Inclusions ──────────────────────────────────────────────────────────
describe('inclusionsOf', () => {
  test('reads the inclusions list, in a traveller\'s order, at most four', () => {
    const pkg = { inclusions: ['Sightseeing as per itinerary', 'Tour manager throughout', 'AC vehicle for all transfers', 'Daily breakfast and dinner', 'Accommodation in 3-star hotels'] };
    assert.deepEqual(inclusionsOf(pkg), ['Stay', 'Meals', 'Transfers', 'Guide']);
  });
  test('camping replaces stay when a trip has both', () => {
    assert.deepEqual(inclusionsOf({ inclusions: ['2 nights in tents at Kedarnath base', '3 nights in hotel', 'All meals'] }), ['Camping', 'Meals']);
  });
  test('whole words only', () => {
    assert.deepEqual(inclusionsOf({ inclusions: ['Guidebook to the temples', 'Staying power'] }), []);
  });
  test('no inclusions: nothing', () => {
    assert.deepEqual(inclusionsOf({}), []);
    assert.deepEqual(inclusionsOf({ inclusions: [] }), []);
  });
});

// ─── Photos ──────────────────────────────────────────────────────────────
const WEAK = `${IMG}ayodhya/img-1_google_places_0fab6b8c.jpg`;
const NOT_COVER = `${IMG}ayodhya/img-1_google_places_6c31948e.jpg`;
const GHATS_A = `${IMG}varanasi/x/img-1_google_places_c23968d6.jpg`;
const GHATS_B = 'https://prayanaai.com/images/places/varanasi/dashashwamedh-ghat/google_places_60181a2b.jpg';

describe('isWeakCover / photoKey', () => {
  test('weak covers are known by file name, whatever the folder or query', () => {
    assert.equal(isWeakCover(WEAK), true);
    assert.equal(isWeakCover(`${WEAK}?w=400`), true);
    assert.equal(isWeakCover(`${IMG}kedarnath/img-1_google_places_aaaa0001.jpg`), false);
    assert.equal(isWeakCover(), false);
  });
  test('the same picture under two names has one key', () => {
    assert.equal(photoKey(GHATS_A), photoKey(GHATS_B));
    assert.equal(photoKey(`${IMG}a/img-1_google_places_9644389c.jpg`), photoKey(`${IMG}b/img-1_google_places_540e3231.jpg`));
    assert.equal(photoKey(`${IMG}a/same.jpg?x=1`), photoKey(`${IMG}b/same.jpg`));
    assert.notEqual(photoKey(`${IMG}a/one.jpg`), photoKey(`${IMG}a/two.jpg`));
  });
});

describe('photosOf', () => {
  test('primary first, then the rest; repeats, non-covers and dead Google links dropped; weak last', () => {
    const p = {
      _id: 'x',
      images: [
        img(WEAK),
        img(`${IMG}ayodhya/ram-mandir.jpg`),
        img(`${IMG}ayodhya/saryu.jpg`, true),
        img(NOT_COVER),
        img('https://maps.googleapis.com/maps/api/place/photo?photoreference=abc'),
        img(`${IMG}ayodhya/saryu.jpg`),
      ],
    };
    assert.deepEqual(photosOf(p), [`${IMG}ayodhya/saryu.jpg`, `${IMG}ayodhya/ram-mandir.jpg`, WEAK]);
  });
  test('two names for one picture count once', () => {
    assert.deepEqual(photosOf({ images: [img(GHATS_A), img(GHATS_B)] }), [GHATS_A]);
  });
  test('a Varanasi yatra gains the spare Varanasi photos, before its weak ones', () => {
    const p = { _id: 'v', primaryDestination: 'Varanasi', images: [img(WEAK), img(`${VNS}ghat.jpg`)] };
    const list = photosOf(p);
    assert.equal(list[0], `${VNS}ghat.jpg`);
    assert.equal(list[list.length - 1], WEAK);
    assert.ok(list.some((u) => u.includes('/nepali-temple/')));
    assert.equal(list.length, 2 + 5);
  });
  test('a city stop listed under destinations counts too', () => {
    assert.ok(photosOf({ destinations: [{ city: 'Varanasi' }], images: [] }).length >= 5);
    assert.deepEqual(photosOf({ destinations: [{ name: 'Puri' }], images: [] }), []);
  });
  test('named yatras get their own extra cover', () => {
    const list = photosOf({ _id: '6a90218bc4e8da5713be406c', images: [] });
    assert.ok(list[0].includes('kaal-bhairav-temple'));
  });
  test('no images: empty', () => {
    assert.deepEqual(photosOf({}), []);
  });
});

/** Every cover different, compared by what the photo shows. */
function assertUnique(covers: Record<string, string>) {
  const keys = Object.values(covers).map(photoKey);
  assert.equal(new Set(keys).size, keys.length, `repeated cover: ${keys.join(', ')}`);
}

describe('assignCovers', () => {
  test('no two cards share a cover when yatras share photos', () => {
    const shared = [`${IMG}ayodhya/ram-mandir.jpg`, `${IMG}ayodhya/hanuman-garhi.jpg`, `${IMG}ayodhya/saryu.jpg`];
    const pkgs = [
      { _id: 'a', images: shared.map((u, i) => img(u, i === 0)) },
      { _id: 'b', images: shared.map((u, i) => img(u, i === 0)) },
      { _id: 'c', images: shared.map((u, i) => img(u, i === 0)) },
    ];
    const covers = assignCovers(pkgs);
    assert.equal(Object.keys(covers).length, 3);
    assertUnique(covers);
  });

  test('earlier packages get first pick', () => {
    const pkgs = [
      { _id: 'a', images: [img(`${IMG}x/1.jpg`), img(`${IMG}x/2.jpg`)] },
      { _id: 'b', images: [img(`${IMG}x/1.jpg`), img(`${IMG}x/2.jpg`)] },
    ];
    assert.deepEqual(assignCovers(pkgs), { a: `${IMG}x/1.jpg`, b: `${IMG}x/2.jpg` });
  });

  test('a matching, not greedy: a yatra holding another\'s only photo moves to its next choice', () => {
    const pkgs = [
      { _id: 'a', images: [img(`${IMG}x/1.jpg`), img(`${IMG}x/2.jpg`)] },
      { _id: 'b', images: [img(`${IMG}x/1.jpg`)] },
    ];
    assert.deepEqual(assignCovers(pkgs), { a: `${IMG}x/2.jpg`, b: `${IMG}x/1.jpg` });
  });

  test('good photos are shared out before grey ones', () => {
    // a's good photo is b's only photo: a takes its grey one so both have a cover.
    const pkgs = [
      { _id: 'a', images: [img(`${IMG}x/good.jpg`), img(WEAK)] },
      { _id: 'b', images: [img(`${IMG}x/good.jpg`)] },
      { _id: 'c', images: [img(`${IMG}x/c-good.jpg`), img(`${IMG}x/c-alt.jpg`)] },
    ];
    const covers = assignCovers(pkgs);
    assert.deepEqual(covers, { a: WEAK, b: `${IMG}x/good.jpg`, c: `${IMG}x/c-good.jpg` });
  });

  test('a grey photo is still a cover when it is all a yatra has', () => {
    assert.deepEqual(assignCovers([{ _id: 'a', images: [img(WEAK)] }]), { a: WEAK });
  });

  test('the same picture under two file names never lands on two cards', () => {
    const covers = assignCovers([
      { _id: 'a', images: [img(GHATS_A)] },
      { _id: 'b', images: [img(GHATS_B)] },
    ]);
    assert.equal(Object.keys(covers).length, 1);
    assertUnique(covers);
  });

  test('more yatras than photos: the rest go without, never with a repeat', () => {
    const one = [img(`${IMG}x/only.jpg`)];
    const covers = assignCovers([{ _id: 'a', images: one }, { _id: 'b', images: one }, { _id: 'c', images: [] }]);
    assert.deepEqual(covers, { a: `${IMG}x/only.jpg` });
  });

  test('a whole catalogue (60 yatras drawing on 45 shared photos) has unique covers, all filled when it can be', () => {
    // Fixed pseudo-random draw so the test is the same every run.
    let seed = 7;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const pool = Array.from({ length: 45 }, (_, i) => `${IMG}pool/photo-${i}.jpg`);
    pool.push(WEAK, `${IMG}pool/google_places_e0376882.jpg`); // two grey shots
    const pkgs = Array.from({ length: 60 }, (_, i) => ({
      _id: `p${i}`,
      images: Array.from({ length: 1 + Math.floor(rnd() * 4) }, () => img(pool[Math.floor(rnd() * pool.length)])),
    }));
    const covers = assignCovers(pkgs);
    assertUnique(covers);
    // Each cover comes from the yatra's own photos.
    for (const [id, u] of Object.entries(covers)) assert.ok(photosOf(pkgs.find((p) => p._id === id)).includes(u));
    // Never more covers than distinct pictures.
    const distinct = new Set(pkgs.flatMap((p) => photosOf(p).map(photoKey))).size;
    assert.ok(Object.keys(covers).length <= distinct);

    // With as many photos as yatras and each yatra owning one, every card is filled.
    const fair = Array.from({ length: 40 }, (_, i) => ({
      _id: `f${i}`,
      images: [img(`${IMG}pool/photo-${i % 10}.jpg`), img(`${IMG}own/f${i}.jpg`)],
    }));
    const fc = assignCovers(fair);
    assert.equal(Object.keys(fc).length, 40);
    assertUnique(fc);
  });

  test('empty input', () => {
    assert.deepEqual(assignCovers(), {});
    assert.deepEqual(assignCovers([]), {});
  });
});

describe('assignExclusiveFrames', () => {
  const shared = (n: number) => Array.from({ length: n }, (_, i) => img(`${IMG}s/${i}.jpg`));
  test('every card gets a lead photo first, and no photo appears on two cards', () => {
    const pkgs = [
      { _id: 'a', images: shared(6) },
      { _id: 'b', images: shared(6) },
      { _id: 'c', images: [img(`${IMG}s/0.jpg`)] },
    ];
    const out = assignExclusiveFrames(pkgs);
    // Round 1: a=0, b=1, c finds 0 taken and has nothing else.
    assert.deepEqual(out.a[0], `${IMG}s/0.jpg`);
    assert.deepEqual(out.b[0], `${IMG}s/1.jpg`);
    assert.deepEqual(out.c, []);
    const all = Object.values(out).flat().map(photoKey);
    assert.equal(new Set(all).size, all.length);
    assert.deepEqual(out.a, [0, 2, 4].map((i) => `${IMG}s/${i}.jpg`));
    assert.deepEqual(out.b, [1, 3, 5].map((i) => `${IMG}s/${i}.jpg`));
  });
  test('at most `max` frames each', () => {
    const out = assignExclusiveFrames([{ _id: 'a', images: shared(10) }], 3);
    assert.equal(out.a.length, 3);
    assert.equal(assignExclusiveFrames([{ _id: 'a', images: shared(10) }]).a.length, 4);
  });
});

// ─── Poster lettering & titles ───────────────────────────────────────────
describe('groupPosterNames / groupStrapOf', () => {
  test('the first place big, the rest on the small line', () => {
    assert.deepEqual(groupPosterNames('Varanasi, Prayagraj & Ayodhya — Group Tour, 3N/4D'), { name: 'Varanasi', rest: 'Prayagraj · Ayodhya' });
  });
  test('a single place drops "journey"', () => {
    assert.deepEqual(groupPosterNames('Kashi Soul Journey — Group Tour, 2N/3D'), { name: 'Kashi', rest: null });
    assert.deepEqual(groupPosterNames('Ujjain Journey'), { name: 'Ujjain', rest: null });
    assert.deepEqual(groupPosterNames(''), { name: '', rest: null });
  });
  test('strap: "Group tour · 3N/4D", else "Sacred journey"', () => {
    assert.equal(groupStrapOf('Varanasi, Prayagraj & Ayodhya — Group Tour, 3N/4D'), 'Group tour · 3N/4D');
    assert.equal(groupStrapOf('Kashi Vishwanath Darshan'), 'Sacred journey');
    assert.equal(groupStrapOf(), 'Sacred journey');
  });
});

describe('archPosterNames', () => {
  test('Do Dham: the dhams after the dash make the strap', () => {
    assert.deepEqual(archPosterNames({ title: 'Do Dham Yatra — Kedarnath & Badrinath, 5N/6D from Haridwar' }), { name: 'Do Dham', rest: 'Kedarnath · Badrinath' });
  });
  test('durations and "from …" after the dash are not a strap', () => {
    assert.deepEqual(archPosterNames({ title: 'Char Dham Yatra — 9N/10D from Haridwar' }), { name: 'Char Dham', rest: null });
    assert.deepEqual(archPosterNames({ title: 'Kashi Darshan — from Varanasi, 2N/3D' }), { name: 'Kashi', rest: null });
  });
  test('several places in the head: first big, rest small; "with …" dropped', () => {
    assert.deepEqual(archPosterNames({ title: 'Varanasi & Ayodhya — Group Tour' }), { name: 'Varanasi', rest: 'Ayodhya' });
    assert.deepEqual(archPosterNames({ title: 'Ayodhya with Naimisharanya — 2N/3D' }), { name: 'Ayodhya', rest: null });
  });
  test('a name too long for the arch gives way to the main place', () => {
    assert.equal(archPosterNames({ title: 'Shri Mata Vaishno Devi Darshan', primaryDestination: 'Katra' }).name, 'Katra');
    assert.equal(archPosterNames({ title: 'Shri Mata Vaishno Devi Darshan' }).name, 'Shri Mata Vaishno Devi');
  });
});

test('shortTitle drops the tail after the dash and any trailing duration', () => {
  assert.equal(shortTitle('Varanasi, Prayagraj & Ayodhya — Group Tour, 3N/4D'), 'Varanasi, Prayagraj & Ayodhya');
  assert.equal(shortTitle('Char Dham Yatra 9N/10D ex Haridwar'), 'Char Dham Yatra');
  assert.equal(shortTitle('Ujjain – Omkareshwar'), 'Ujjain');
  assert.equal(shortTitle(''), '');
});

describe('routeOf', () => {
  test('a bracketed night split tells look-alike yatras apart', () => {
    assert.equal(routeOf({ title: 'Varanasi Pilgrimage — 4N/5D (2N Varanasi · 2N Ayodhya)' }), '2N Varanasi · 2N Ayodhya');
  });
  test('"from Haridwar" after the duration, capitalised', () => {
    assert.equal(routeOf({ title: 'Char Dham Yatra — 9N/10D from Haridwar' }), 'From Haridwar');
  });
  test('"Group Tour" and durations alone leave the main place', () => {
    assert.equal(routeOf({ title: 'Varanasi, Prayagraj & Ayodhya — Group Tour, 3N/4D', primaryDestination: 'Varanasi' }), 'Varanasi');
    assert.equal(routeOf({ title: 'Kashi Darshan', primaryDestination: 'Varanasi' }), 'Varanasi');
    assert.equal(routeOf({}), '');
  });
});

test('startCityOf: the city only', () => {
  assert.equal(startCityOf({ startPoint: 'Srinagar International Airport (SXR)' }), 'Srinagar');
  assert.equal(startCityOf({ startPoint: 'Dehradun Airport (DED)' }), 'Dehradun');
  assert.equal(startCityOf({ startPoint: 'Haridwar Railway Station, Uttarakhand' }), 'Haridwar');
  assert.equal(startCityOf({ startPoint: 'Varanasi Junction' }), 'Varanasi');
  assert.equal(startCityOf({ startPoint: 'Varanasi' }), 'Varanasi');
  assert.equal(startCityOf({ startPoint: '  ' }), '');
  assert.equal(startCityOf({}), '');
});

// ─── Circuits ────────────────────────────────────────────────────────────
describe('DARSHANA_CIRCUITS / circuitHay', () => {
  const circuitsOf = (pkg: any) => DARSHANA_CIRCUITS.filter((c) => c.re.test(circuitHay(pkg))).map((c) => c.key);

  test('the six circuits, Kashi first', () => {
    assert.deepEqual(DARSHANA_CIRCUITS.map((c) => c.key), ['kashi', 'ayodhya', 'chardham', 'braj', 'jyotirlinga', 'buddhist']);
    assert.deepEqual(DARSHANA_CIRCUITS.map((c) => c.label), ['Kashi', 'Ayodhya', 'Char Dham', 'Braj', 'Jyotirlinga', 'Buddhist']);
  });

  test('titles land in the right circuits', () => {
    const cases: [string, string[]][] = [
      ['Char Dham Yatra — 9N/10D from Haridwar', ['chardham']],
      ['Do Dham Yatra — Kedarnath & Badrinath, 5N/6D', ['chardham']],
      ['Gangotri & Yamunotri Yatra', ['chardham']],
      ['Varanasi, Prayagraj & Ayodhya — Group Tour, 3N/4D', ['kashi', 'ayodhya']],
      ['Kashi Vishwanath Darshan', ['kashi']],
      ['Mathura Vrindavan Holi Yatra', ['braj']],
      ['Braj 84 Kos Parikrama', ['braj']],
      ['Ujjain Mahakal & Omkareshwar', ['jyotirlinga']],
      ['Somnath & Dwarka', ['jyotirlinga']],
      ['12 Jyotirlinga Darshan', ['jyotirlinga']],
      ['Rameshwaram & Madurai', ['jyotirlinga']],
      ['Baidyanath Dham, Deoghar', ['jyotirlinga']],
      ['Bodh Gaya & Rajgir', ['buddhist']],
      ['Varanasi & Sarnath', ['kashi', 'buddhist']],
      ['Tirupati Balaji Darshan', []],
    ];
    for (const [title, keys] of cases) assert.deepEqual(circuitsOf({ title }), keys, title);
  });

  test('destinations and the main place count, not just the title', () => {
    assert.deepEqual(circuitsOf({ title: 'Sacred Uttarakhand', destinations: [{ name: 'Kedarnath' }] }), ['chardham']);
    assert.deepEqual(circuitsOf({ title: 'Temple Trail', destinations: [{ city: 'Ayodhya' }] }), ['ayodhya']);
    assert.deepEqual(circuitsOf({ title: 'Divine North', primaryDestination: 'Vrindavan' }), ['braj']);
  });

  test('circuitHay joins title, main place and stops', () => {
    assert.equal(circuitHay({ title: 'T', primaryDestination: 'P', destinations: [{ name: 'A' }, { city: 'B' }] }), 'T P A B');
    assert.equal(circuitHay(undefined).trim(), '');
  });
});

// ─── Card lines ──────────────────────────────────────────────────────────
test('isGroupTour reads the group/fixed-departure tags', () => {
  assert.equal(isGroupTour({ tags: ['pilgrimage', 'GroupTour'] }), true);
  assert.equal(isGroupTour({ tags: 'pilgrimage,fixedDeparture' }), true);
  assert.equal(isGroupTour({ tags: ['Group Departure'] }), true);
  assert.equal(isGroupTour({ tags: ['pilgrimage', 'helicopter'] }), false);
  assert.equal(isGroupTour({}), false);
  assert.equal(isGroupTour(undefined), false);
});

test('nightsDays: "3N · 4D", nights from days when missing', () => {
  assert.equal(nightsDays({ duration: { days: 4, nights: 3 } }), '3N · 4D');
  assert.equal(nightsDays({ duration: { days: 10 } }), '9N · 10D');
  assert.equal(nightsDays({ duration: { days: 1, nights: 0 } }), '0N · 1D');
  assert.equal(nightsDays({}), '');
});

test('MONTH has twelve short names', () => {
  assert.equal(MONTH.length, 12);
  assert.equal(MONTH[0], 'Jan');
  assert.equal(MONTH[11], 'Dec');
});

// ─── From the yatra side: packageTrip rules checkout uses ────────────────
describe('packageTrip for group yatras', () => {
  test('seats left and what checkout will sell', () => {
    assert.equal(seatsLeft({ availableSlots: 20, bookedSlots: 17 }), 3);
    assert.equal(seatsLeft({}), 0);
    assert.equal(isSellableDeparture(dep('2027-05-05T00:00:00Z', { status: 'filling_fast', availableSlots: 20, bookedSlots: 19 })), true);
    assert.equal(isSellableDeparture(dep('2027-05-05T00:00:00Z', { availableSlots: 20, bookedSlots: 20 })), false);
    assert.equal(isSellableDeparture(dep('2027-05-05T00:00:00Z', { status: 'sold_out' })), false);
  });

  test('a Char Dham group yatra with open dates has group dates; one with only past or full dates books any day', () => {
    freeze();
    assert.equal(hasGroupDates(charDham()), true);
    const onlyPast = { ...charDham(), departures: [dep('2026-10-10T00:00:00Z')] };
    assert.equal(hasGroupDates(onlyPast), false);
    const onlyFull = { ...charDham(), departures: [dep('2027-05-05T00:00:00Z', { availableSlots: 10, bookedSlots: 10 })] };
    assert.equal(hasGroupDates(onlyFull), false);
    assert.equal(hasGroupDates({ ...charDham(), packageType: 'flexible' }), false);
  });

  test('notice period hides dates too close to today', () => {
    freeze(Date.parse('2027-04-28T06:00:00Z'));
    const pkg = { ...charDham(), availability: { advanceBookingDays: 30 }, departures: [dep('2027-05-05T00:00:00Z')] };
    assert.equal(hasGroupDates(pkg), false);
  });

  test('winter closure: a start inside the shrine blackout is refused, with the reopening day offered', () => {
    const pkg = { pricing: { blackoutDates: [{ startDate: '2026-11-15T00:00:00Z', endDate: '2027-04-30T00:00:00Z', reason: 'Kedarnath is closed for winter' }] } };
    assert.deepEqual(closedDate(pkg, '2027-01-10'), { reason: 'Kedarnath is closed for winter', nextOpen: '2027-05-01' });
    assert.equal(closedDate(pkg, '2027-05-01'), null);
  });
});

// Doubtful, not a test: upcomingDepartures (darshana.ts:20) keeps an "open"
// date with no seats left (bookedSlots >= availableSlots), while checkout's
// isSellableDeparture drops it. So fromPriceOf can quote a full date's price
// and the yatra cards can show a date chip checkout will not offer.
test.skip('upcomingDepartures should drop a full date, as checkout does (doubtful behaviour, see report)', () => {
  freeze();
  const full = dep('2027-05-05T00:00:00Z', { availableSlots: 20, bookedSlots: 20 });
  assert.deepEqual(upcomingDepartures({ departures: [full] }), []);
});
