import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildGuide, parseMeta, parseTips, routeHref, directionsHref, icsFor, legText, stopNames } from '../lib/tripPlan/guide';
import {
  transportFor, missingField, buildRequest, picksFor, upcomingMonths, hintLines, monthNumber, PERSONA_DEFAULTS,
} from '../lib/tripPlan/form';
import { errorOutcome, generatePlan, fetchProgress, fetchStructuredPlan } from '../lib/tripPlan/api';

const plan = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'goaPlan.json'), 'utf8'));

test('header facts come from the plan header', () => {
  const m = parseMeta(plan.markdown);
  assert.equal(m.title, 'Goa Getaway: Beaches, Culture, and Coastal Delights');
  assert.equal(m.from, 'Mangalore');
  assert.equal(m.transport, 'Car / bus');
  assert.equal(m.bestTime, 'October to March');
  assert.match(m.budget || '', /₹6,300/);
  assert.match(m.tagline || '', /exploration of Goa/);
});

test('days parse into slots and stops; tips come from after the last day', () => {
  const g = buildGuide(plan.markdown);
  assert.ok(g.days.length >= 3);
  const d1 = g.days[0];
  assert.equal(d1.dayNumber, 1);
  assert.match(d1.title, /Mangalore to Palolem/);
  const names = stopNames(d1);
  assert.ok(names.includes('Panambur Beach'));
  assert.ok(names.includes('Udupi Sri Krishna Temple'));
  // markdown alone has no coordinates
  assert.equal(d1.route.length, 0);
  const tips = parseTips(plan.markdown);
  const titles = tips.map((t) => t.title);
  assert.ok(titles.includes('Getting Around'));
  assert.ok(titles.includes('Budget'));
  assert.ok(!titles.some((t) => /^Day /.test(t)));
});

test('the structured record adds pins and a route', () => {
  const g = buildGuide(plan.markdown, plan);
  const d1 = g.days[0];
  assert.ok(d1.route.length >= 2, 'day 1 has a route');
  const href = routeHref(d1.route)!;
  assert.match(href, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&origin=/);
  const pan = d1.slots.flatMap((s) => s.places).find((p) => p.name === 'Panambur Beach')!;
  assert.ok(pan.coordinates);
  assert.match(directionsHref(pan, 'Goa'), /destination=12\.93/);
  assert.match(directionsHref({ name: 'Somewhere' }, 'Goa'), /search\/\?api=1&query=Somewhere%2C%20Goa/);
});

test('calendar events need timed stops and a start date', () => {
  const g = buildGuide(plan.markdown, plan);
  assert.equal(icsFor(g.days, 'not a date', 'Goa trip'), null);
  const timed = [{ ...g.days[0], slots: [{ ...g.days[0].slots[0], places: [{ name: 'Fort', time: '09:30', duration: '2 hours' }] }] }];
  const ics = icsFor(timed as any, '2027-01-10', 'Goa trip')!;
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /DTSTART:20270110T093000/);
  assert.match(ics, /DTEND:20270110T113000/);
  assert.match(ics, /SUMMARY:Day 1: Fort/);
});

test('legText', () => {
  assert.equal(legText(40), '40 min');
  assert.equal(legText(135), '2h 15m');
  assert.equal(legText(120), '2h');
  assert.equal(legText(0), null);
});

test('the way there: road by default, flight only when abroad, the choice otherwise', () => {
  assert.deepEqual(transportFor('', '', ''), { mode: '', flightOnly: false });
  assert.deepEqual(transportFor('Bengaluru', 'Goa', ''), { mode: 'car_bus', flightOnly: false });
  assert.deepEqual(transportFor('Bengaluru', 'Goa', 'bike'), { mode: 'bike', flightOnly: false });
  const abroad = transportFor('Bengaluru', 'Bali', 'car_bus');
  assert.equal(abroad.mode, 'flight');
  assert.equal(abroad.flightOnly, true);
});

test('missing fields in order', () => {
  assert.equal(missingField('', 'Goa', 'car_bus'), 'from');
  assert.equal(missingField('Pune', ' ', 'car_bus'), 'to');
  assert.equal(missingField('Pune', 'Goa', ''), 'transport');
  assert.equal(missingField('Pune', 'Goa', 'flight'), null);
});

test('request body matches the website', () => {
  const base = { from: ' Pune ', to: 'Goa ', days: 5, month: 3, mode: 'car_bus' as const, ...PERSONA_DEFAULTS };
  const r = buildRequest(base);
  assert.deepEqual(r, {
    destination: 'Goa', duration: 5, startingPoint: 'Pune', transportMode: 'car_bus', travelMonth: '03',
    preferences: { groupType: 'general', budget: 'moderate', pace: 'balanced', travelStyle: 'balanced', vibes: [], diet: null, interests: [] },
  });
  const r2 = buildRequest({ ...base, month: null, vibe: 'food', diet: 'jain', days: 40 }, { forceRegenerate: true });
  assert.equal(r2.travelMonth, null);
  assert.equal(r2.duration, 14);
  assert.deepEqual(r2.preferences.vibes, ['food']);
  assert.equal(r2.preferences.diet, 'jain');
  assert.equal(r2.forceRegenerate, true);
  assert.equal(buildRequest(base, { skipSeason: true }).travelMonth, null);
});

test('months start this month and run twelve', () => {
  const m = upcomingMonths(new Date(2026, 11, 13));
  assert.equal(m.length, 12);
  assert.deepEqual(m[0], { month: 12, year: 2026, short: 'Dec' });
  assert.deepEqual(m[1], { month: 1, year: 2027, short: 'Jan' });
});

test('place picks follow the season calendar', () => {
  const plain = picksFor(null, null);
  assert.equal(plain.title, 'Popular picks');
  assert.equal(plain.picks[0].name, 'Goa');
  assert.match(plain.picks[0].image, /^https:\/\/prayanaai\.com\/images\//);
  const cal = { goa: { peak: [12], avoid: [7] }, kerala: { peak: [12], avoid: [] }, manali: { peak: [6], avoid: [12] } };
  const dec = picksFor(12, cal);
  assert.equal(dec.title, 'Good in December');
  assert.ok(dec.picks.some((p) => p.id === 'goa'));
  assert.ok(!dec.picks.some((p) => p.id === 'manali'), 'manali is avoided in December');
  assert.ok(dec.picks.length <= 8);
});

test('season hint lines', () => {
  assert.equal(hintLines(null, 5), null);
  const good = hintLines({ severity: 'ok', known: true, climate: { highC: 32.4, lowC: 21, rainMm: 2 }, festivals: [] }, 12)!;
  assert.equal(good.tone, 'good');
  assert.equal(good.title, 'December is a good time to go');
  assert.deepEqual(good.facts, ['21–32°C', 'Mostly dry']);
  const bad = hintLines({ severity: 'block', reason: 'Monsoon closes the beaches', known: true, climate: null, festivals: [{ name: 'Ganesh Chaturthi' }] }, 7)!;
  assert.equal(bad.tone, 'bad');
  assert.equal(bad.title, 'Monsoon closes the beaches');
  assert.deepEqual(bad.facts, ['Ganesh Chaturthi']);
  const unknown = hintLines({ severity: 'ok', known: false, climate: { highC: 30, lowC: 20, rainMm: 200 } }, 7)!;
  assert.equal(unknown.tone, 'plain');
  assert.deepEqual(unknown.facts, ['20–30°C', 'Heavy rain']);
});

test('monthNumber', () => {
  assert.equal(monthNumber('October'), 10);
  assert.equal(monthNumber('oct'), 10);
  assert.equal(monthNumber('nope'), null);
});

test('server errors become what the form shows', () => {
  const season = errorOutcome({ status: 422, data: { error: 'SEASON_INFEASIBLE', message: 'Monsoon', suggestedMonths: ['October'], travelMonth: '07' } });
  assert.equal(season.kind, 'season');
  assert.deepEqual((season as any).advice.suggestedMonths, ['October']);
  assert.equal(errorOutcome({ status: 402, data: { error: 'INSUFFICIENT_CREDITS', message: 'Need 5' } }).kind, 'noCredits');
  assert.equal(errorOutcome({ status: 500, data: null }).kind, 'error');
});

test('generatePlan: success, low quality, cancel', async () => {
  const calls: any[] = [];
  (globalThis as any).__api = async (endpoint: string, options: any) => {
    calls.push({ endpoint, body: JSON.parse(options.body) });
    return { success: true, data: { markdown: '# T\n## Day 1: A', title: 'T', aiCredits: { balance: 95 }, seasonAdvice: { severity: 'warn', reason: 'Hot' } } };
  };
  const req = buildRequest({ from: 'Pune', to: 'Goa', days: 3, month: null, mode: 'car_bus', ...PERSONA_DEFAULTS });
  const ok = await generatePlan(req, 'pid-1', new AbortController());
  assert.equal(ok.kind, 'ok');
  assert.equal((ok as any).creditsLeft, 95);
  assert.equal((ok as any).seasonAdvice.reason, 'Hot');
  assert.equal(calls[0].endpoint, '/itinerary/generate-markdown');
  assert.equal(calls[0].body.progressId, 'pid-1');

  (globalThis as any).__api = async () => ({ success: true, data: { isLowQuality: true, warnings: ['thin'] } });
  assert.equal((await generatePlan(req, 'p', new AbortController())).kind, 'lowQuality');

  const ctrl = new AbortController();
  (globalThis as any).__api = (_e: string, o: any) =>
    new Promise((_r, reject) => o.signal.addEventListener('abort', () => reject(Object.assign(new Error('x'), { name: 'AbortError' }))));
  const p = generatePlan(req, 'p', ctrl);
  ctrl.abort();
  assert.equal((await p).kind, 'cancelled');

  (globalThis as any).__api = async () => { throw { status: 422, data: { error: 'SEASON_INFEASIBLE', message: 'Monsoon' } }; };
  assert.equal((await generatePlan(req, 'p', new AbortController())).kind, 'season');
});

test('progress and structured plan', async () => {
  (globalThis as any).__api = async (e: string) =>
    e.startsWith('/itinerary/progress/') ? { success: true, data: { total: 3, days: [{ day: 1, title: 'Beaches' }], done: false } } : null;
  const pr = await fetchProgress('abc');
  assert.deepEqual(pr, { total: 3, days: [{ day: 1, title: 'Beaches' }], done: false });
  (globalThis as any).__api = async () => ({ success: true, data: null });
  assert.equal(await fetchProgress('abc'), null);

  let polls = 0;
  (globalThis as any).__api = async (e: string) => {
    if (e === '/itinerary/generate') return { success: true, pollUrl: '/api/itinerary/status/j1', pollInterval: 1 };
    polls++;
    return polls < 2 ? { status: 'processing' } : { status: 'completed', data: { itinerary: { slug: 's', days: [{ dayNumber: 1 }] } } };
  };
  const req = buildRequest({ from: 'Pune', to: 'Goa', days: 3, month: null, mode: 'car_bus', ...PERSONA_DEFAULTS });
  const it = await fetchStructuredPlan(req);
  assert.equal(it.slug, 's');
  assert.equal(polls, 2);
});

import { forecastableDays, daysFromToday, ymd } from '../lib/tripPlan/weather';
import { geocodePlaces, fetchPlaceImages } from '../lib/tripPlan/api';

test('forecast only for trip days inside the 16-day window', () => {
  const now = new Date(2026, 11, 13, 10);
  assert.deepEqual(forecastableDays(new Date(2026, 11, 20), [1, 2, 3], now), [1, 2, 3]);
  // starts in 14 days: days 1–2 are in the window (offsets 14, 15), day 3 is not
  assert.deepEqual(forecastableDays(new Date(2026, 11, 27), [1, 2, 3], now), [1, 2]);
  // started two days ago: only today and later
  assert.deepEqual(forecastableDays(new Date(2026, 11, 11), [1, 2, 3, 4], now), [3, 4]);
  assert.deepEqual(forecastableDays(new Date(2027, 1, 1), [1, 2], now), []);
  assert.equal(daysFromToday(new Date(2026, 11, 14), now), 1);
  assert.equal(ymd(new Date(2027, 0, 5)), '2027-01-05');
});

test('stop positions: one call, misses not asked again, order kept', async () => {
  const calls: any[] = [];
  (globalThis as any).__api = async (endpoint: string, opts: any) => {
    calls.push({ endpoint, body: JSON.parse(opts.body) });
    return { data: [{ lat: 15.49, lng: 73.77 }, null, { lat: 0, lng: 0 }] };
  };
  const out = await geocodePlaces(['Fort Aguada', 'Nowhere Cafe', 'Null Isle'], 'Goa-test');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].endpoint, '/destinations/geocode-batch');
  assert.deepEqual(calls[0].body.places.map((p: any) => p.name), ['Fort Aguada', 'Nowhere Cafe', 'Null Isle']);
  assert.deepEqual(out, { 'Fort Aguada': { lat: 15.49, lng: 73.77 } });
  const again = await geocodePlaces(['Fort Aguada', 'Nowhere Cafe'], 'Goa-test');
  assert.equal(calls.length, 1, 'all remembered, no second call');
  assert.deepEqual(again, { 'Fort Aguada': { lat: 15.49, lng: 73.77 } });
});

test('photos: batches of 8 sent together, remembered after', async () => {
  let calls = 0;
  (globalThis as any).__api = async (_e: string, opts: any) => {
    calls++;
    const places = JSON.parse(opts.body).places;
    return { data: places.map((p: any) => ({ ok: true, placeName: p.placeName, data: [{ url: `https://x/${p.placeName}.jpg` }] })) };
  };
  const names = Array.from({ length: 19 }, (_, i) => `Stop ${i}`);
  const out = await fetchPlaceImages(names, 'Photo-test');
  assert.equal(calls, 3);
  assert.equal(Object.keys(out).length, 19);
  await fetchPlaceImages(names.slice(0, 5), 'Photo-test');
  assert.equal(calls, 3);
});

import { friendlyMessage, fillMissingDays } from '../lib/tripPlan/api';

test('raw provider errors never reach people', () => {
  const fb = 'Isha is busy';
  assert.equal(friendlyMessage('Refinement model call failed: [GoogleGenerativeAI Error]: 429 quota https://x', fb), fb);
  assert.equal(friendlyMessage('Route not found x'.repeat(20), fb), fb);
  assert.equal(friendlyMessage(undefined, fb), fb);
  assert.equal(friendlyMessage('Sign in to add days to this plan.', fb), 'Sign in to add days to this plan.');
});

test('fill missing days: filled numbers back; 404 and 500 become a plain message', async () => {
  (globalThis as any).__api = async () => ({ success: true, data: { filled: [4, 'x'], summary: 'Added Day 4' } });
  assert.deepEqual(await fillMissingDays('goa-5'), { ok: true, filled: [4], message: '' });
  (globalThis as any).__api = async () => {
    throw Object.assign(new Error('nope'), { status: 404, data: { message: 'Cannot POST /x' } });
  };
  const r = await fillMissingDays('goa-5');
  assert.equal(r.ok, false);
  assert.match(r.message, /Isha is busy/);
  (globalThis as any).__api = async () => {
    throw Object.assign(new Error('nope'), { status: 500, data: { message: 'Refinement model call failed: 429' } });
  };
  assert.match((await fillMissingDays('goa-5')).message, /Isha is busy/);
});

import { dayOneFromPreview } from '../lib/tripPlan/preview';

test('Day 1 preview: title, stops and plain text', () => {
  const md = `# Goa Getaway\n\nIntro text.\n\n## Day 1: Beaches of the North\n\n### Morning (8:00 AM - 12:00 PM)\nStart early.\n\n**Must-see highlights:**\n- **Fort Aguada** - A 17th-century fort\n  Why: Sunrise views\n- Candolim Beach - Quiet sands\n\n> Best Time: Go before 9.\n\n---\n`;
  const p = dayOneFromPreview(md)!;
  assert.equal(p.title, 'Beaches of the North');
  assert.deepEqual(p.stops, ['Fort Aguada', 'Candolim Beach']);
  assert.match(p.text, /Morning/);
  assert.match(p.text, /• Fort Aguada - A 17th-century fort/);
  assert.doesNotMatch(p.text, /\*\*|Why:|Best Time/);
  assert.equal(dayOneFromPreview('no days here'), null);
  assert.equal(dayOneFromPreview(null), null);
});

import { fetchSavedPlans } from '../lib/tripPlan/api';

test('account plans: clean rows only, empty on a server without the list', async () => {
  (globalThis as any).__api = async () => ({
    success: true,
    data: [
      { slug: 'goa-5', title: 'Goa', destination: 'Goa', duration: 5, cover: '', savedAt: '2026-12-13T10:00:00Z' },
      { slug: '', destination: 'X' },
      null,
    ],
  });
  const list = await fetchSavedPlans();
  assert.equal(list.length, 1);
  assert.deepEqual(list[0], { slug: 'goa-5', title: 'Goa', destination: 'Goa', days: 5, cover: null, savedAt: Date.parse('2026-12-13T10:00:00Z') });
  (globalThis as any).__api = async () => {
    throw Object.assign(new Error('nope'), { status: 404 });
  };
  assert.deepEqual(await fetchSavedPlans(), []);
});

test('plan reminders: a morning note per day, ticketed stops an hour before, past ones dropped', async () => {
  const { planReminderList, stopMinutes } = await import('../lib/tripPlan/reminderList');
  assert.equal(stopMinutes('09:15'), 555);
  assert.equal(stopMinutes('2:30 PM'), 870);
  assert.equal(stopMinutes('12:05 am'), 5);
  assert.equal(stopMinutes('morning'), null);
  const place = (name: string, time: string | null) => ({ name, time, kind: 'place' }) as any;
  const days = [
    { dayNumber: 1, title: 'Old Goa', slots: [{ places: [place('Basilica of Bom Jesus', '10:00'), place('Fort Aguada', '4:00 PM')] }] },
    { dayNumber: 2, title: 'Beaches', slots: [{ places: [place('Sunrise point', '06:30')] }] },
  ] as any;
  const start = new Date(2026, 11, 20);
  const list = planReminderList('goa', days, start, 'Goa', new Set(['Fort Aguada']), new Date(2026, 11, 1));
  assert.deepEqual(list.map((r) => r.id), ['plan-goa-d1', 'plan-goa-d1-t1', 'plan-goa-d2']);
  assert.equal(list[0].when.getHours(), 7);
  assert.equal(list[0].when.getMinutes(), 30);
  assert.match(list[0].body, /First stop: Basilica of Bom Jesus at 10:00 AM\. 2 stops today\./);
  assert.equal(list[1].when.getHours(), 15); // an hour before 4 PM
  assert.equal(list[1].title, 'Fort Aguada at 4:00 PM');
  // A 6:30 start gets its note at 5:30, on Day 2's date.
  assert.equal(list[2].when.getDate(), 21);
  assert.equal(list[2].when.getHours(), 5);
  assert.equal(list[2].when.getMinutes(), 30);
  // Day 1 has begun: its morning note and anything before now is gone.
  const later = planReminderList('goa', days, start, 'Goa', new Set(['Fort Aguada']), new Date(2026, 11, 20, 12));
  assert.deepEqual(later.map((r) => r.id), ['plan-goa-d1-t1', 'plan-goa-d2']);
});

test('plan stops that are our monuments get our entry booking, only in the right place', async () => {
  const { monumentForStop, monumentBooking, monumentFrom } = await import('../lib/tripPlan/monumentMatch');
  const taj = monumentForStop('The Taj Mahal', { lat: 27.1751, lng: 78.0421 }, 'Agra');
  assert.equal(taj?.name, 'Taj Mahal');
  assert.match(monumentFrom(taj!) || '', /^from ₹\d+/);
  assert.deepEqual(monumentBooking(taj!, '2026-12-20'), {
    pathname: '/monuments/search',
    params: { name: taj!.query, city: taj!.searchCity || taj!.city, nationality: 'INDIAN', day: '2026-12-20' },
  });
  assert.equal(monumentForStop('Agra Fort (Red Fort of Agra)', { lat: 27.1795, lng: 78.0211 }, 'Agra')?.name, 'Agra Fort');
  assert.equal(monumentForStop('Qutb Minar', null, 'Delhi')?.name, 'Qutub Minar');
  assert.equal(monumentForStop('Red Fort (Lal Qila)', null, 'New Delhi')?.name, 'Red Fort');
  // Same name, other city: never Delhi's Red Fort from Agra.
  assert.equal(monumentForStop('Red Fort', null, 'Agra'), null);
  assert.equal(monumentForStop('Red Fort', { lat: 27.1795, lng: 78.0211 }, 'Delhi'), null);
  // Named after one of ours, but somewhere else.
  assert.equal(monumentForStop('Hauz Khas Village', null, 'Delhi'), null);
  assert.equal(monumentForStop('Red Fort Metro Station', null, 'Delhi'), null);
  assert.equal(monumentForStop('Light and Sound Show at Red Fort', null, 'Delhi'), null);
  // Not one of ours.
  assert.equal(monumentForStop('Basilica of Bom Jesus', null, 'Goa'), null);
  assert.equal(monumentForStop('Palolem Beach', { lat: 15.01, lng: 74.02 }, 'Goa'), null);
});

test('a lone far pin on a close-together day is dropped; a real long drive is kept', async () => {
  const { dropStrayPins } = await import('../lib/tripPlan/coordinateOutliers');
  const at = (name: string, lat: number, lng: number, leg?: any) => ({ name, coordinates: { lat, lng }, travelFromPrev: leg || null });
  const delhi = [at('Red Fort', 28.656, 77.241), at('Jama Masjid', 28.651, 77.233), at('Chandni Chowk', 26.91, 75.782), at('Sis Ganj', 28.656, 77.233)];
  assert.deepEqual(dropStrayPins(delhi).map((p: any) => p.name), ['Red Fort', 'Jama Masjid', 'Sis Ganj']);
  // Same far stop, but the leg says it's a 4-hour drive: a road trip, kept.
  const drive = [...delhi.slice(0, 2), at('Jaipur', 26.91, 75.782, { durationMinutes: 240 }), delhi[3]];
  assert.equal(dropStrayPins(drive).length, 4);
  // Stops spread along a route (Mangalore → Goa): nothing dropped.
  const coast = [at('Mangalore', 12.87, 74.84), at('Udupi', 13.34, 74.74), at('Murudeshwar', 14.09, 74.48), at('Gokarna', 14.55, 74.31), at('Palolem', 15.01, 74.02)];
  assert.equal(dropStrayPins(coast).length, 5);
});

// ── One-tap stop edits ──────────────────────────────────────────────
import { stopEditInstruction, moveTargets } from '../lib/tripPlan/stopEdits';

test('stop edits: each edit names the stop and day and keeps the rest', () => {
  const r = stopEditInstruction('Red Fort', 1, { kind: 'remove' });
  assert.match(r, /^Remove "Red Fort" from Day 1\./);
  assert.match(r, /Keep everything else/);
  assert.match(stopEditInstruction('Red Fort', 1, { kind: 'swap' }), /Swap "Red Fort" on Day 1 .*same kind nearby/);
  const m = stopEditInstruction('Red Fort', 1, { kind: 'move', toDay: 3 });
  assert.match(m, /Move "Red Fort" from Day 1 to Day 3/);
  assert.match(m, /remove it from Day 1 and add it to Day 3/);
});

test('stop edits: quotes in a name do not break the instruction', () => {
  assert.match(stopEditInstruction('The "Blue" Café ', 2, { kind: 'remove' }), /^Remove "The 'Blue' Café" from Day 2/);
});

test('stop edits: move targets are the other days, in order, once', () => {
  assert.deepEqual(moveTargets(2, [3, 1, 2, 3, 5]), [1, 3, 5]);
  assert.deepEqual(moveTargets(1, [1]), []);
});
