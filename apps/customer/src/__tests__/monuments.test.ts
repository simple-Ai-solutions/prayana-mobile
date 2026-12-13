// Monuments (ASI entry tickets): search, the monument catalogue and reading a ticket.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { loose, scoreMonument, searchMonuments, searchPlaces } from '../lib/monumentSearch';
import {
  POPULAR_MONUMENTS,
  type Monument,
  fromPrice,
  placeLabel,
  monumentSlug,
  findBySlug,
  findMonument,
  cityForMonument,
  inCategory,
} from '../lib/popularMonuments';
import {
  type MonumentTicket,
  nextVisit,
  visitDateOf,
  visitorCount,
  bookingRef,
  passesOf,
  passOf,
  visitorsLine,
  slotName,
} from '../lib/monumentTicket';

const byName = (name: string) => {
  const m = POPULAR_MONUMENTS.find((x) => x.name === name);
  if (!m) throw new Error(`no monument ${name}`);
  return m;
};
const names = (list: Monument[]) => list.map((m) => m.name);
const mon = (o: Partial<Monument> & { name: string }): Monument => ({ query: o.name, city: 'X', state: 'Y', categories: [], ...o });

describe('monumentSearch: loose', () => {
  test('folds common spelling variants', () => {
    assert.equal(loose('Qutub'), 'kutub');
    assert.equal(loose('Humayoon'), 'humayun');
    assert.equal(loose('Phool'), 'ful');
    assert.equal(loose('Bhopal'), 'bopal');
    assert.equal(loose('Weer'), 'vir');
    assert.equal(loose('Zaveri'), 'javeri');
  });
  test('collapses double letters, punctuation and case', () => {
    assert.equal(loose('Ellora'), 'elora');
    assert.equal(loose('  Taj  Mahal! '), 'taj mahal');
    assert.equal(loose("Humayun's Tomb"), 'humayun s tomb');
  });
  test('handles empty and non-string input', () => {
    assert.equal(loose(''), '');
    assert.equal(loose(null), '');
    assert.equal(loose(undefined), '');
  });
});

describe('monumentSearch: scoreMonument', () => {
  const taj = byName('Taj Mahal');
  test('0 for an empty or non-matching query', () => {
    assert.equal(scoreMonument(taj, ''), 0);
    assert.equal(scoreMonument(taj, '   '), 0);
    assert.equal(scoreMonument(taj, 'xyzzy'), 0);
  });
  test('name prefix scores higher than a place-only match', () => {
    const agraFort = byName('Agra Fort');
    assert.ok(scoreMonument(agraFort, 'agra') > scoreMonument(taj, 'agra'));
    assert.ok(scoreMonument(taj, 'agra') > 0, 'Taj Mahal still matches its city');
  });
  test('name typed without spaces still matches', () => {
    assert.ok(scoreMonument(taj, 'tajmahal') > 0);
    assert.ok(scoreMonument(byName('Red Fort'), 'redfort') > 0);
  });
  test('every word must match something', () => {
    assert.ok(scoreMonument(taj, 'taj') > 0);
    assert.equal(scoreMonument(taj, 'taj xyzzy'), 0);
  });
});

describe('monumentSearch: searchMonuments', () => {
  const first = (q: string) => searchMonuments(POPULAR_MONUMENTS, q)[0]?.name;
  test('is spelling-tolerant', () => {
    assert.equal(first('kutub'), 'Qutub Minar');
    assert.equal(first('tajmahal'), 'Taj Mahal');
    assert.equal(first('elora'), 'Ellora Caves');
    assert.equal(first('golkonda'), 'Golconda Fort');
    assert.equal(first('humayoon'), "Humayun's Tomb");
  });
  test('correct spellings find the monument first', () => {
    assert.equal(first('Taj Mahal'), 'Taj Mahal');
    assert.equal(first('qutub minar'), 'Qutub Minar');
    assert.equal(first('red fort'), 'Red Fort');
    assert.equal(first('CHARMINAR'), 'Charminar');
  });
  test('"agra": the name-prefix match ranks first, then the rest of Agra', () => {
    const r = searchMonuments(POPULAR_MONUMENTS, 'agra');
    assert.equal(r.length, 8);
    assert.equal(r[0].name, 'Agra Fort');
    assert.ok(r.every((m) => m.city === 'Agra'));
    assert.ok(names(r).includes('Taj Mahal'));
  });
  test('ties keep the list order', () => {
    const r = names(searchMonuments(POPULAR_MONUMENTS, 'agra')).slice(1);
    const listOrder = names(POPULAR_MONUMENTS.filter((m) => m.city === 'Agra' && m.name !== 'Agra Fort'));
    assert.deepEqual(r, listOrder);
  });
  test('searching by state finds that state', () => {
    const r = searchMonuments(POPULAR_MONUMENTS, 'gujarat');
    const gj = POPULAR_MONUMENTS.filter((m) => m.state === 'Gujarat');
    assert.ok(gj.length > 0);
    // all of Gujarat first (a near-spelling like "Gujari Mahal" may follow)
    assert.deepEqual(new Set(names(r.slice(0, gj.length))), new Set(names(gj)));
  });
  test('nonsense finds nothing', () => {
    assert.deepEqual(searchMonuments(POPULAR_MONUMENTS, 'xyzzy'), []);
  });
  test('empty or blank query returns the list unchanged', () => {
    assert.equal(searchMonuments(POPULAR_MONUMENTS, ''), POPULAR_MONUMENTS);
    assert.equal(searchMonuments(POPULAR_MONUMENTS, '  !! '), POPULAR_MONUMENTS);
  });
  test('works on an empty list', () => {
    assert.deepEqual(searchMonuments([], 'taj'), []);
  });
});

describe('monumentSearch: searchPlaces', () => {
  test('needs at least 2 characters', () => {
    assert.deepEqual(searchPlaces(POPULAR_MONUMENTS, ''), []);
    assert.deepEqual(searchPlaces(POPULAR_MONUMENTS, 'd'), []);
    assert.ok(searchPlaces(POPULAR_MONUMENTS, 'de').length > 0);
  });
  test('Delhi (city and state) appears once', () => {
    const r = searchPlaces(POPULAR_MONUMENTS, 'delhi', 5);
    assert.equal(r.length, 1);
    assert.equal(r[0].name, 'Delhi');
    assert.equal(r[0].count, POPULAR_MONUMENTS.filter((m) => m.city === 'Delhi').length);
  });
  test('same-name city and state: keeps the bigger', () => {
    const list = [
      mon({ name: 'A', city: 'Foo', state: 'Foo' }),
      mon({ name: 'B', city: 'Bar', state: 'Foo' }),
    ];
    const r = searchPlaces(list, 'foo', 5);
    assert.equal(r.length, 1);
    assert.deepEqual(r[0], { name: 'Foo', kind: 'state', state: undefined, count: 2 });
  });
  test('cities carry their state; biggest first', () => {
    const r = searchPlaces(POPULAR_MONUMENTS, 'ma', 5);
    assert.equal(r[0].name, 'Madhya Pradesh');
    assert.equal(r[0].kind, 'state');
    for (let i = 1; i < r.length; i++) assert.ok(r[i - 1].count >= r[i].count);
    const mandu = r.find((p) => p.name === 'Mandu');
    assert.equal(mandu?.kind, 'city');
    assert.equal(mandu?.state, 'Madhya Pradesh');
  });
  test('matches the start of any word of the place name', () => {
    const r = searchPlaces(POPULAR_MONUMENTS, 'bengal', 5);
    assert.ok(r.some((p) => p.name === 'West Bengal'));
  });
  test('respects max (default 2)', () => {
    assert.equal(searchPlaces(POPULAR_MONUMENTS, 'ma').length, 2);
    assert.equal(searchPlaces(POPULAR_MONUMENTS, 'ma', 1).length, 1);
    assert.equal(searchPlaces(POPULAR_MONUMENTS, 'ma', 3).length, 3);
  });
  test('nothing for nonsense', () => {
    assert.deepEqual(searchPlaces(POPULAR_MONUMENTS, 'xyzzy', 5), []);
  });
});

describe('popularMonuments: helpers', () => {
  test('fromPrice by nationality, Indian by default', () => {
    const taj = byName('Taj Mahal');
    assert.equal(fromPrice(taj), 45);
    assert.equal(fromPrice(taj, 'INDIAN'), 45);
    assert.equal(fromPrice(taj, 'FOREIGN'), 1050);
  });
  test('fromPrice is null when the price is missing', () => {
    assert.equal(fromPrice(byName('Bino Art Live')), null);
    assert.equal(fromPrice(byName('Light and Sound Show, Bengaluru'), 'FOREIGN'), null);
  });
  test('fromPrice never shows ₹0: a 0 in the catalogue means no known fee', () => {
    assert.equal(fromPrice(mon({ name: 'Free', price: { INDIAN: 0 } })), null);
    assert.equal(fromPrice(byName('Archaeological Museum, Khajuraho'), 'INDIAN'), null);
    assert.equal(fromPrice(byName('Archaeological Museum, Khajuraho'), 'FOREIGN'), null);
  });
  test('placeLabel: city, state; just the city where they share a name', () => {
    assert.equal(placeLabel(byName('Taj Mahal')), 'Agra, Uttar Pradesh');
    assert.equal(placeLabel(byName('Red Fort')), 'Delhi');
    assert.equal(placeLabel(byName('Fort Aguada')), 'Candolim, Goa');
  });
  test('monumentSlug', () => {
    assert.equal(monumentSlug(byName('Taj Mahal')), 'taj-mahal');
    assert.equal(monumentSlug(byName("Humayun's Tomb")), 'humayuns-tomb');
    assert.equal(monumentSlug(byName('Fort St. George')), 'fort-st-george');
    assert.equal(monumentSlug(byName('Talatal Ghar (Ahom Palace)')), 'talatal-ghar-ahom-palace');
    assert.equal(monumentSlug(null), '');
    assert.equal(monumentSlug(undefined), '');
  });
  test('monumentSlug / findBySlug round-trip for every monument', () => {
    for (const m of POPULAR_MONUMENTS) {
      const slug = monumentSlug(m);
      assert.match(slug, /^[a-z0-9]+(-[a-z0-9]+)*$/, m.name);
      assert.equal(findBySlug(slug), m, m.name);
    }
  });
  test('findBySlug: unknown or empty slug is null', () => {
    assert.equal(findBySlug('no-such-monument'), null);
    assert.equal(findBySlug(''), null);
  });
  test('findMonument: by name, by seller query, and by a longer seller name', () => {
    assert.equal(findMonument('Taj Mahal')?.name, 'Taj Mahal');
    assert.equal(findMonument('taj mahal')?.name, 'Taj Mahal');
    assert.equal(findMonument('Humayuns Tomb')?.name, "Humayun's Tomb");
    assert.equal(findMonument('Kotla Firoz Shah')?.name, 'Feroz Shah Kotla');
    assert.equal(findMonument('Taj Mahal - Main Mausoleum')?.name, 'Taj Mahal');
    // exact match wins over a shorter name inside it
    assert.equal(findMonument('Red Fort Museums')?.name, 'Red Fort Museums');
    assert.equal(findMonument('Purana Qila Lake')?.name, 'Purana Qila Lake');
  });
  test('findMonument: null for empty or unknown names', () => {
    assert.equal(findMonument(''), null);
    assert.equal(findMonument('Eiffel Tower'), null);
  });
  test('cityForMonument: the city sellers answer in', () => {
    assert.equal(cityForMonument('red fort'), 'Delhi');
    assert.equal(cityForMonument('Taj Mahal'), 'Agra');
    assert.equal(cityForMonument('ajanta'), 'Aurangabad');
    assert.equal(cityForMonument('Rani ki vav'), 'Vadodara');
    assert.equal(cityForMonument('Keshava Temple, Somanathapura'), 'Bengaluru');
    assert.equal(cityForMonument(''), null);
    assert.equal(cityForMonument('Eiffel Tower'), null);
  });
  test('inCategory', () => {
    const taj = byName('Taj Mahal');
    assert.equal(inCategory(taj, 'all'), true);
    assert.equal(inCategory(taj, 'agra'), true);
    assert.equal(inCategory(taj, 'insta'), true);
    assert.equal(inCategory(taj, 'delhi'), false);
    assert.equal(inCategory(taj, 'museums'), false);
    assert.equal(inCategory(taj, 'budget'), false);
    assert.equal(inCategory(byName('Purana Qila'), 'budget'), true); // ₹20
    assert.equal(inCategory(byName('Archaeological Museum, Khajuraho'), 'budget'), false); // no known fee
    assert.equal(inCategory(byName('Bino Art Live'), 'budget'), false); // no price
    assert.equal(inCategory(byName('National Museum'), 'museums'), true);
    assert.equal(inCategory(byName('State Museum, Bhopal'), 'museums'), true);
    assert.equal(inCategory(byName('Old Delhi Heritage Walk'), 'experiences'), true);
  });
});

describe('popularMonuments: data sanity', () => {
  test('every monument has name, query, city, state and categories', () => {
    for (const m of POPULAR_MONUMENTS) {
      for (const k of ['name', 'query', 'city', 'state'] as const) assert.ok(String(m[k] || '').trim(), `${m.name}: ${k}`);
      assert.ok(Array.isArray(m.categories) && m.categories.length, `${m.name}: categories`);
    }
  });
  test('names and slugs are unique', () => {
    const n = POPULAR_MONUMENTS.map((m) => m.name);
    const s = POPULAR_MONUMENTS.map(monumentSlug);
    assert.equal(new Set(n).size, n.length);
    assert.equal(new Set(s).size, s.length);
  });
  test('prices are whole rupees, never negative (0 = free entry)', () => {
    for (const m of POPULAR_MONUMENTS) {
      for (const v of [m.price?.INDIAN, m.price?.FOREIGN]) {
        if (v == null) continue;
        assert.ok(Number.isInteger(v) && v >= 0, `${m.name}: ${v}`);
      }
    }
  });
  test('foreign price is never below the Indian price', () => {
    for (const m of POPULAR_MONUMENTS) {
      const p = m.price;
      if (p?.INDIAN != null && p.FOREIGN != null) assert.ok(p.FOREIGN >= p.INDIAN, m.name);
    }
  });
  test('every landing-page filter shows at least one monument', async () => {
    const { MONUMENT_CATEGORIES } = await import('../lib/popularMonuments');
    for (const c of MONUMENT_CATEGORIES) assert.ok(POPULAR_MONUMENTS.some((m) => inCategory(m, c.id)), c.id);
  });
});

// ---- tickets ----

const ticket = (o: Partial<MonumentTicket> = {}): MonumentTicket => ({ transactionId: 'txn-0001-abcdefgh', ...o });
const onDay = (visitDate: string, ticketStatus = 'issued', id = visitDate) =>
  ticket({ transactionId: id, ticketStatus, selection: { visitDate } });

/** Runs fn with Date.now() fixed at `iso`. */
function at<T>(iso: string, fn: () => T): T {
  const real = Date.now;
  Date.now = () => new Date(iso).getTime();
  try {
    return fn();
  } finally {
    Date.now = real;
  }
}

describe('monumentTicket: visitDateOf', () => {
  test('reads the selected visit date', () => {
    assert.equal(visitDateOf(ticket({ selection: { visitDate: '2026-12-20' } }))?.toISOString(), '2026-12-20T00:00:00.000Z');
  });
  test('falls back to the order fulfillment time', () => {
    const t = ticket({ order: { fulfillments: [{ stops: [{ time: { timestamp: '2026-12-21T04:30:00.000Z' } }] }] } });
    assert.equal(visitDateOf(t)?.toISOString(), '2026-12-21T04:30:00.000Z');
  });
  test('null when missing or unreadable', () => {
    assert.equal(visitDateOf(ticket()), null);
    assert.equal(visitDateOf(ticket({ selection: { visitDate: 'not a date' } })), null);
  });
});

describe('monumentTicket: nextVisit', () => {
  const NOW = '2026-12-15T10:00:00.000Z'; // 15 Dec, 3:30 PM in India
  test('soonest issued ticket from today on', () => {
    const list = [onDay('2026-12-25'), onDay('2026-12-10'), onDay('2026-12-18'), onDay('2026-12-15')];
    assert.equal(at(NOW, () => nextVisit(list))?.transactionId, '2026-12-15');
  });
  test('skips past visits', () => {
    assert.equal(at(NOW, () => nextVisit([onDay('2026-12-14'), onDay('2026-12-01')])), null);
  });
  test('uses India days: a visit at 1:30 AM IST on 15 Dec counts as today', () => {
    const t = ticket({ transactionId: 'late', ticketStatus: 'issued', selection: { visitDate: '2026-12-14T20:00:00.000Z' } });
    assert.equal(at(NOW, () => nextVisit([t]))?.transactionId, 'late');
  });
  test('just after midnight IST, yesterday no longer counts', () => {
    // 16 Dec 00:10 IST
    assert.equal(at('2026-12-15T18:40:00.000Z', () => nextVisit([onDay('2026-12-15')])), null);
  });
  test('only issued or partially cancelled tickets', () => {
    const list = [
      onDay('2026-12-16', 'cancelled', 'c'),
      onDay('2026-12-17', 'pending', 'p'),
      onDay('2026-12-18', 'partially_cancelled', 'pc'),
      ticket({ transactionId: 'none', selection: { visitDate: '2026-12-16' } }),
    ];
    assert.equal(at(NOW, () => nextVisit(list))?.transactionId, 'pc');
  });
  test('skips tickets without a date; null for no tickets', () => {
    assert.equal(at(NOW, () => nextVisit([ticket({ ticketStatus: 'issued' })])), null);
    assert.equal(at(NOW, () => nextVisit([])), null);
  });
});

describe('monumentTicket: visitors', () => {
  const order = {
    items: [
      { id: 'A', descriptor: { name: 'Adult (Indian)' } },
      { id: 'C', descriptor: { name: 'Child below 15' } },
      { id: 'X', descriptor: { name: 'Entry' } },
    ],
  };
  const sel = (counts: Record<string, number>) => ({
    items: Object.entries(counts).map(([id, count]) => ({ id, quantity: { selected: { count } } })),
  });

  test('visitorCount adds every line', () => {
    assert.equal(visitorCount(ticket({ selection: sel({ A: 2, C: 1 }) })), 3);
    assert.equal(visitorCount(ticket({ selection: { items: [{ id: 'A' }] } })), 0);
    assert.equal(visitorCount(ticket()), 0);
  });
  test('visitorsLine names adults and children, with nationality', () => {
    const t = ticket({ order, selection: sel({ A: 2, C: 1 }), searchIntent: { nationality: 'indian' } });
    assert.equal(visitorsLine(t), '2 adults, 1 child · Indian');
  });
  test('visitorsLine singular / plural', () => {
    assert.equal(visitorsLine(ticket({ order, selection: sel({ A: 1, C: 2 }) })), '1 adult, 2 children');
  });
  test('visitorsLine falls back to a visitor count for unnamed lines', () => {
    assert.equal(visitorsLine(ticket({ order, selection: sel({ X: 3 }), searchIntent: { nationality: 'FOREIGN' } })), '3 visitors · Foreign');
    assert.equal(visitorsLine(ticket({ selection: sel({ Z: 1 }) })), '1 visitor');
  });
  test('visitorsLine skips zero lines and is null with nothing to say', () => {
    assert.equal(visitorsLine(ticket({ order, selection: sel({ A: 2, C: 0 }) })), '2 adults');
    assert.equal(visitorsLine(ticket()), null);
  });
});

describe('monumentTicket: bookingRef', () => {
  test('last 8 of the ONDC order id, upper-cased', () => {
    assert.equal(bookingRef(ticket({ ondcOrderId: 'order-2026-ab12cd34' })), 'AB12CD34');
  });
  test('falls back to the transaction id', () => {
    assert.equal(bookingRef(ticket({ transactionId: 'txn-0001-abcdefgh' })), 'ABCDEFGH');
  });
  test('drops leading separators', () => {
    assert.equal(bookingRef(ticket({ ondcOrderId: 'abc-1234567' })), '1234567');
  });
  test('short ids and empty ids', () => {
    assert.equal(bookingRef(ticket({ ondcOrderId: 'xy1' })), 'XY1');
    assert.equal(bookingRef(ticket({ transactionId: '' })), '');
  });
});

describe('monumentTicket: passes', () => {
  test('one pass per visitor, claimed ones marked used', () => {
    const t = ticket({
      ticketData: { passes: [{ token: 'QR-1', status: 'CLAIMED' }, { token: 'QR-2' }, { token: '' }] },
    });
    assert.deepEqual(passesOf(t), [
      { token: 'QR-1', kind: 'code', used: true },
      { token: 'QR-2', kind: 'code', used: false },
    ]);
  });
  test('recognises pictures, links and PDFs', () => {
    const t = ticket({
      ticketData: {
        passes: [
          { token: 'data:image/png;base64,AAA' },
          { token: 'iVBORw0KGgo' },
          { token: 'https://seller.example/t/1' },
          { token: 'JVBERi0xLjQ' },
          { token: 'data:application/pdf;base64,AAA' },
          { token: 'anything', type: 'PDF' },
        ],
      },
    });
    assert.deepEqual(passesOf(t).map((p) => p.kind), ['image', 'image', 'url', 'pdf', 'pdf', 'pdf']);
  });
  test('drops strings too long to be a QR code', () => {
    const t = ticket({ ticketData: { passes: [{ token: 'x'.repeat(2001) }, { token: 'y'.repeat(2000) }] } });
    assert.deepEqual(passesOf(t).map((p) => p.token.length), [2000]);
  });
  test('QRs read out of the ASI PDF win over the passes', () => {
    const t = ticket({
      ticketData: { pdfQrs: [{ page: 1, token: 'P1' }, { page: 2 }, { page: 3, token: 'P3' }], passes: [{ token: 'JVBERi0x', type: 'PDF' }] },
    });
    assert.deepEqual(passesOf(t), [
      { token: 'P1', kind: 'image', used: false },
      { token: 'P3', kind: 'image', used: false },
    ]);
  });
  test('falls back to the order qrCode', () => {
    assert.deepEqual(passesOf(ticket({ qrCode: 'ONE-QR' })), [{ token: 'ONE-QR', kind: 'code', used: false }]);
    assert.deepEqual(passesOf(ticket({ qrCode: 'ONE-QR', ticketData: { passes: [{ token: 'P' }] } })).map((p) => p.token), ['P']);
  });
  test('passOf: the first pass, or nothing', () => {
    assert.deepEqual(passOf(ticket({ ticketData: { passes: [{ token: 'https://a.b/c' }, { token: 'Z' }] } })), { token: 'https://a.b/c', kind: 'url' });
    assert.deepEqual(passOf(ticket()), { token: null, kind: null });
    assert.deepEqual(passesOf(ticket()), []);
  });
});

describe('monumentTicket: slotName', () => {
  const slot = (fulfillmentId?: string) => slotName(ticket({ selection: { fulfillmentId } }));
  test('names the slot', () => {
    assert.equal(slot('FORENOON_2026-12-10'), 'Forenoon');
    assert.equal(slot('afternoon_2026-12-10'), 'Afternoon');
    assert.equal(slot('EVENING'), 'Evening');
  });
  test('null without a named slot', () => {
    assert.equal(slot(undefined), null);
    assert.equal(slot(''), null);
    assert.equal(slot('2026-12-10'), null);
    assert.equal(slot('_2026-12-10'), null);
    assert.equal(slot('SOMEVERYLONGSLOTID_1'), null);
    assert.equal(slotName(ticket()), null);
  });
});

describe('search: vowel spellings', () => {
  test('qutb, qutab and kutb minar all find Qutub Minar', () => {
    for (const q of ['qutb', 'qutab', 'kutb minar']) {
      assert.equal(searchMonuments(POPULAR_MONUMENTS, q)[0]?.name, 'Qutub Minar', q);
    }
  });
  test('short words stay exact: agra still gives its 8', () => {
    assert.equal(searchMonuments(POPULAR_MONUMENTS, 'agra').length, 8);
  });
});
