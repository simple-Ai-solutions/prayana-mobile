// Home search: what we sell comes first, never with a ₹0 price.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clearSearchCache, esimCountryFor, pickEsimPlans, packageItems, activityItems, monumentItems, searchBookables, hasBookables } from '../lib/bookSearch';

const COUNTRIES = [
  { name: 'United Arab Emirates', iso: 'AE' },
  { name: 'Thailand', iso: 'TH' },
  { name: 'Indonesia', iso: 'ID' },
  { name: 'United States', iso: 'US' },
];

test('eSIM words plus a place find the country', () => {
  assert.equal(esimCountryFor('esim for dubai', COUNTRIES)?.iso, 'AE');
  assert.equal(esimCountryFor('eSIM Dubai', COUNTRIES)?.iso, 'AE');
  assert.equal(esimCountryFor('sim card thailand', COUNTRIES)?.iso, 'TH');
  assert.equal(esimCountryFor('data plan usa', COUNTRIES)?.iso, 'US');
});

test('a bare country name finds its eSIM; a city or activity alone does not', () => {
  assert.equal(esimCountryFor('thailand', COUNTRIES)?.iso, 'TH');
  assert.equal(esimCountryFor('goa', COUNTRIES), null);
  assert.equal(esimCountryFor('bali packages', COUNTRIES), null);
  assert.equal(esimCountryFor('bungee jumping', COUNTRIES), null);
});

test('eSIM plans: three cheapest with a real price, local plans first', () => {
  const plans = pickEsimPlans([
    { name: 'free', sellingPrice: 0, country: 'AE' },
    { name: 'b', sellingPrice: 660, dataAmountMB: 3000, durationDays: 30, country: 'AE' },
    { name: 'a', sellingPrice: 479, dataAmountMB: 1000, durationDays: 30, country: 'AE' },
    { name: 'c', sellingPrice: 799, dataAmountMB: 7000, durationDays: 10, country: 'AE' },
    { name: 'd', sellingPrice: 1199, isUnlimited: true, durationDays: 5, country: 'AE' },
  ] as any, 'AE');
  assert.deepEqual(plans.map((p) => [p.data, p.days, p.price]), [['1 GB', 30, 479], ['3 GB', 30, 660], ['7 GB', 10, 799]]);
  assert.equal(plans[0].href, '/esim/AE');
});

test('packages and activities without a price are left out, never ₹0', () => {
  const pk = packageItems({ data: [
    { _id: 'p1', title: 'Beaches of Bali', pricing: { startingFrom: 21940 }, images: [{ url: 'https://x/a.jpg', isPrimary: true }] },
    { _id: 'p2', title: 'No price', pricing: { startingFrom: 0 } },
  ] });
  assert.deepEqual(pk.map((p) => [p.title, p.price, p.href]), [['Beaches of Bali', 21940, '/packages/p1']]);
  const ac = activityItems({ data: [
    { _id: 'a1', title: 'KODACHADRI TREK', platformSellingPrice: 4499, location: { city: 'Bengaluru' }, duration: { label: '2 days' } },
    { _id: 'a2', title: 'Free walk', platformSellingPrice: 0, pricing: { basePrice: 0 } },
  ] });
  assert.deepEqual(ac.map((a) => [a.title, a.price, a.sub, a.href]), [['KODACHADRI TREK', 4499, 'Bengaluru · 2 days', '/activity/a1']]);
});

test('monuments match by name and open their own page', () => {
  const m = monumentItems('taj mahal');
  assert.ok(m.length >= 1);
  assert.equal(m[0].href, '/monuments/taj-mahal');
});

test('searchBookables: one failing search leaves the others standing', async () => {
  clearSearchCache();
  (globalThis as any).__packageSearch = async () => ({ data: [{ _id: 'p1', title: 'Beaches of Bali', pricing: { startingFrom: 21940 } }], pagination: { total: 5 } });
  (globalThis as any).__activitySearch = async () => { throw new Error('down'); };
  (globalThis as any).__esimCatalogue = async () => ({ data: { countries: COUNTRIES } });
  const r = await searchBookables('bali');
  assert.equal(r.packages.items.length, 1);
  assert.equal(r.packages.total, 1);
  assert.equal(r.packages.seeAll, '/packages?q=bali');
  assert.equal(r.activities.items.length, 0);
  assert.equal(r.esim, null);
  assert.ok(hasBookables(r));
});

test('searchBookables: "esim dubai" asks the catalogue for AE and skips the word esim elsewhere', async () => {
  const asked: any[] = [];
  (globalThis as any).__packageSearch = async (p: any) => { asked.push(p.q); return { data: [] }; };
  (globalThis as any).__activitySearch = async () => ({ data: [] });
  (globalThis as any).__esimCatalogue = async (p: any) => p?.country
    ? { data: { bundles: [{ name: 'x', sellingPrice: 479, dataAmountMB: 1000, durationDays: 30, country: 'AE' }] } }
    : { data: { countries: COUNTRIES } };
  const r = await searchBookables('esim dubai');
  assert.deepEqual(asked, ['dubai']);
  assert.equal(r.esim?.iso, 'AE');
  assert.equal(r.esim?.plans[0].price, 479);
});

test('"bali packages" searches Bali and keeps only packages that are about Bali', async () => {
  const asked: any[] = [];
  (globalThis as any).__packageSearch = async (p: any) => { asked.push(p.q); return { data: [
    { _id: 'c', title: 'Char Dham Yatra — 9N/10D', pricing: { startingFrom: 30000 }, destinations: [{ city: 'Barkot' }] },
    { _id: 'b', title: 'Beaches of Bali — 4N/5D', pricing: { startingFrom: 21940 }, destinations: [{ city: 'Kuta' }] },
  ] }; };
  (globalThis as any).__activitySearch = async () => ({ data: [] });
  (globalThis as any).__esimCatalogue = async () => ({ data: { countries: COUNTRIES } });
  const r = await searchBookables('bali packages');
  assert.deepEqual(asked, ['bali']);
  assert.deepEqual(r.packages.items.map((p) => p.id), ['b']);
});

test('"bungee jumping" falls back to "bungee" when the phrase finds nothing', async () => {
  const asked: any[] = [];
  (globalThis as any).__packageSearch = async () => ({ data: [] });
  (globalThis as any).__activitySearch = async (f: any) => { asked.push(f.query); return f.query === 'bungee'
    ? { data: [{ _id: 'a', title: 'Splash Bungy 109 m Water-Splash Bungee Jump', platformSellingPrice: 3999 }] }
    : { data: [] }; };
  const r = await searchBookables('bungee jumping');
  assert.deepEqual(asked.sort(), ['bungee', 'bungee jumping', 'jumping']);
  assert.equal(r.activities.items[0].title, 'Splash Bungy 109 m Water-Splash Bungee Jump');
  assert.equal(r.activities.seeAll, '/global-experiences?q=bungee');
});

test('monuments need every word: "bungee" is not Bhangarh Fort', () => {
  assert.deepEqual(monumentItems('bungee'), []);
  assert.ok(monumentItems('qutub minar').some((m) => m.title.startsWith('Qutub')));
});

test('the eSIM card goes first only when the search names eSIM or SIM', async () => {
  (globalThis as any).__packageSearch = async () => ({ data: [] });
  (globalThis as any).__activitySearch = async () => ({ data: [] });
  (globalThis as any).__esimCatalogue = async (p: any) => p?.country
    ? { data: { bundles: [{ name: 'x', sellingPrice: 479, dataAmountMB: 1000, durationDays: 7, country: 'TH' }] } }
    : { data: { countries: COUNTRIES } };
  assert.equal((await searchBookables('thailand')).esimAsked, false);
  assert.equal((await searchBookables('sim thailand')).esimAsked, true);
});

test('sections arrive one by one, and a repeat search comes from memory', async () => {
  clearSearchCache();
  let calls = 0;
  (globalThis as any).__packageSearch = async () => { calls++; return { data: [{ _id: 'p', title: 'Goa Beach Escape', pricing: { startingFrom: 9999 } }] }; };
  (globalThis as any).__activitySearch = async () => { calls++; await new Promise((res) => setTimeout(res, 30)); return { data: [{ _id: 'a', title: 'Goa Scuba', platformSellingPrice: 2999 }] }; };
  (globalThis as any).__esimCatalogue = async () => ({ data: { countries: COUNTRIES } });
  const seen: string[] = [];
  await searchBookables('goa', (r) => seen.push(`${r.packages.items.length}/${r.activities.items.length}`));
  // A Goa monument (from the built-in list) may show first; then packages, then activities.
  assert.deepEqual(seen.filter((x) => x !== '0/0'), ['1/0', '1/1']);
  const before = calls;
  const again = await searchBookables('Goa');
  assert.equal(calls, before);
  assert.equal(again.activities.items[0].title, 'Goa Scuba');
});
