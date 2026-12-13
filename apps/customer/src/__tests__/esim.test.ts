// eSIM logic: prices shown on plan cards and charged at checkout, plan sorting,
// the "how much data do I need?" helper, and the order screens' status/usage.
// Pure functions only; fixed inputs, no date or network.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EsimBundle,
  FEATURED_ISO,
  bundleKey,
  capabilityFor,
  coverageCountFor,
  coverageLabel,
  dataLabelFor,
  flagUrl,
  formatData,
  formatEsimPrice,
  formatInrPrice,
  isRegionalBundle,
  isSingleCountryPlan,
  orderCountries,
  perDayPrice,
  popularPlanNames,
  recommendPlan,
  sortBundles,
  speedLabelFor,
  splitByScope,
} from '../lib/esim';
import { EsimOrder, STATUS_STYLES, resolveEsim, statusStyle, usageOf } from '../lib/esimOrder';
import { ESIM_REGIONS } from '../lib/esimRegions';

// ---------------------------------------------------------------------------
// Fixtures: shaped like GET /esim/catalogue -> data.bundles[] for Japan.
// ---------------------------------------------------------------------------

const jp1GB: EsimBundle = {
  name: 'JP_1GB_7D', country: 'JP', countryName: 'Japan', provider: 'matrix', providerBundleId: 'mx-jp-1-7',
  dataAmountMB: 1000, durationDays: 7, sellingPrice: 299, originalPrice: 349, discountPercent: 14, sellingCurrency: 'INR',
};
const jp3GB: EsimBundle = {
  name: 'JP_3GB_7D', country: 'JP', countryName: 'Japan', provider: 'matrix', providerBundleId: 'mx-jp-3-7',
  dataAmountMB: 3000, durationDays: 7, sellingPrice: 499, sellingCurrency: 'INR',
};
const jp5GB: EsimBundle = {
  name: 'JP_5GB_15D', country: 'JP', countryName: 'Japan', provider: 'matrix', providerBundleId: 'mx-jp-5-15',
  dataAmountMB: 5000, durationDays: 15, sellingPrice: 799, discountPercent: 5, sellingCurrency: 'INR',
};
const jp10GB: EsimBundle = {
  name: 'JP_10GB_30D', country: 'JP', countryName: 'Japan', provider: 'matrix', providerBundleId: 'mx-jp-10-30',
  dataAmountMB: 10000, durationDays: 30, sellingPrice: 1299, sellingCurrency: 'INR',
};
const jpUnl: EsimBundle = {
  name: 'JP_UNL_7D', country: 'JP', countryName: 'Japan', provider: 'matrix', providerBundleId: 'mx-jp-unl-7',
  isUnlimited: true, durationDays: 7, sellingPrice: 999, sellingCurrency: 'INR',
};
/** Unpriced (sellingPrice 0) — must never be recommended. */
const jpUnpriced: EsimBundle = {
  name: 'JP_50GB_30D', country: 'JP', countryName: 'Japan', provider: 'matrix',
  dataAmountMB: 50000, durationDays: 30, sellingPrice: 0,
};
/** A 60-country global plan; backend leaves countryName as the first coverage country. */
const global60: EsimBundle = {
  name: 'GLOBAL_3GB_30D', countryName: 'Albania', country: 'AL', region: 'Global', provider: 'esimgo',
  isRegional: true, coverageCount: 60, dataAmountMB: 3000, durationDays: 30, sellingPrice: 546,
};
const europe: EsimBundle = {
  name: 'EU_5GB_15D', region: 'Europe', provider: 'esimgo', coverages: ['FR', 'DE', 'IT'],
  dataAmountMB: 5000, durationDays: 15, sellingPrice: 899,
};

const JAPAN = [jp1GB, jp3GB, jp5GB, jp10GB, jpUnl];
const names = (list: EsimBundle[]) => list.map((b) => b.name);

// ---------------------------------------------------------------------------

describe('orderCountries', () => {
  test('featured ISO codes first in FEATURED_ISO order, then the rest A-Z', () => {
    const input = [
      { name: 'Brazil', iso: 'BR' },
      { name: 'Japan', iso: 'JP' },
      { name: 'Albania', iso: 'AL' },
      { name: 'Thailand', iso: 'TH' },
      { name: 'France', iso: 'FR' },
    ];
    assert.deepEqual(orderCountries(input).map((c) => c.iso), ['FR', 'TH', 'JP', 'AL', 'BR']);
    // input untouched
    assert.deepEqual(input.map((c) => c.iso), ['BR', 'JP', 'AL', 'TH', 'FR']);
  });

  test('never invents a featured country the catalogue does not sell', () => {
    assert.deepEqual(orderCountries([{ name: 'Zambia', iso: 'ZM' }]), [{ name: 'Zambia', iso: 'ZM' }]);
    assert.deepEqual(orderCountries([]), []);
  });

  test('FEATURED_ISO is 16 unique two-letter codes', () => {
    assert.equal(FEATURED_ISO.length, 16);
    assert.equal(new Set(FEATURED_ISO).size, 16);
    for (const iso of FEATURED_ISO) assert.match(iso, /^[A-Z]{2}$/);
  });
});

describe('formatEsimPrice (USD amount -> display currency)', () => {
  test('missing or zero price shows symbol + 0', () => {
    assert.equal(formatEsimPrice(undefined, { INR: 83 }), '₹0');
    assert.equal(formatEsimPrice(0, { INR: 83 }), '₹0');
    assert.equal(formatEsimPrice(0, null, 'USD', '$'), '$0');
  });

  test('INR is always rounded to whole rupees, no decimals', () => {
    assert.equal(formatEsimPrice(10, { INR: 83 }), '₹830');
    assert.equal(formatEsimPrice(5.99, { INR: 83.5 }), '₹500'); // 500.165
    assert.equal(formatEsimPrice(0.5, { INR: 83 }), '₹42'); // 41.5 rounds up
    assert.equal(formatEsimPrice(0.01, { INR: 83 }), '₹1'); // 0.83, still whole rupees
  });

  test('INR thousands get a comma', () => {
    assert.equal(formatEsimPrice(15, { INR: 83 }), '₹1,245');
    assert.equal(formatEsimPrice(148.73, { INR: 83 }), '₹12,345'); // 12344.59
  });

  test('no rates: defaults to 85 INR per USD', () => {
    assert.equal(formatEsimPrice(10, null), '₹850');
    assert.equal(formatEsimPrice(10, undefined), '₹850');
    assert.equal(formatEsimPrice(10, {}), '₹850');
  });

  test('other currencies: < 100 keeps two decimals, >= 100 rounds', () => {
    const rates = { INR: 83, USD: 1, EUR: 0.92 };
    assert.equal(formatEsimPrice(5, rates, 'USD', '$'), '$5.00');
    assert.equal(formatEsimPrice(9.99, rates, 'USD', '$'), '$9.99');
    assert.equal(formatEsimPrice(10, rates, 'EUR', '€'), '€9.20');
    assert.equal(formatEsimPrice(150.4, rates, 'USD', '$'), '$150');
    assert.equal(formatEsimPrice(1234.6, rates, 'USD', '$'), '$1,235');
  });

  test('zero-decimal currencies (JPY) and round-list currencies (THB) never show decimals', () => {
    assert.equal(formatEsimPrice(10, { JPY: 149.5 }, 'JPY', '¥'), '¥1,495');
    assert.equal(formatEsimPrice(0.2, { JPY: 149.5 }, 'JPY', '¥'), '¥30'); // 29.9
    assert.equal(formatEsimPrice(2, { THB: 35.7 }, 'THB', '฿'), '฿71'); // 71.4
  });
});

describe('formatInrPrice (server INR price -> display currency)', () => {
  test('INR in, INR out: the server price, unchanged, whole rupees', () => {
    assert.equal(formatInrPrice(499, { INR: 83 }), '₹499');
    assert.equal(formatInrPrice(1299, { INR: 83.17 }), '₹1,299');
    assert.equal(formatInrPrice(1299, null), '₹1,299');
    assert.equal(formatInrPrice(546, undefined), '₹546');
    assert.equal(formatInrPrice(24999, { INR: 84.2 }), '₹24,999');
  });

  test('paise round to the nearest rupee', () => {
    assert.equal(formatInrPrice(849.6, { INR: 83 }), '₹850');
    assert.equal(formatInrPrice(849.4, { INR: 83 }), '₹849');
  });

  test('missing or zero price shows ₹0', () => {
    assert.equal(formatInrPrice(undefined, { INR: 83 }), '₹0');
    assert.equal(formatInrPrice(0, { INR: 83 }), '₹0');
  });

  test('converts INR -> USD using the INR rate, not treating rupees as dollars', () => {
    const rates = { INR: 83, USD: 1 };
    assert.equal(formatInrPrice(830, rates, 'USD', '$'), '$10.00');
    assert.equal(formatInrPrice(16600, rates, 'USD', '$'), '$200');
    assert.equal(formatInrPrice(499, rates, 'USD', '$'), '$6.01');
  });
});

describe('formatData / dataLabelFor (MB -> label, 1 GB = 1000 MB)', () => {
  test('under 1000 MB stays in MB', () => {
    assert.equal(formatData(500), '500 MB');
    assert.equal(formatData(999), '999 MB');
  });

  test('whole GB has no decimal, otherwise one decimal', () => {
    assert.equal(formatData(1000), '1 GB');
    assert.equal(formatData(3000), '3 GB');
    assert.equal(formatData(20000), '20 GB');
    assert.equal(formatData(1500), '1.5 GB');
    assert.equal(formatData(2560), '2.6 GB');
  });

  test('no data amount means an unlimited plan; a real 0 is 0 MB', () => {
    assert.equal(formatData(undefined), 'Unlimited');
    assert.equal(formatData(0), '0 MB');
  });

  test('dataLabelFor prefers the isUnlimited flag over any MB figure', () => {
    assert.equal(dataLabelFor(jpUnl), 'Unlimited');
    assert.equal(dataLabelFor({ name: 'x', isUnlimited: true, dataAmountMB: 5000 }), 'Unlimited');
    assert.equal(dataLabelFor(jp5GB), '5 GB');
    assert.equal(dataLabelFor({ name: 'x', dataAmountMB: 500 }), '500 MB');
  });

  // BUG (not fixed here): the order/usage screens pass usage.remainingMB and
  // usage.usedMB to formatData(). A used-up eSIM (0 MB left) then reads
  // "Unlimited left", and a fresh one (0 MB used) reads "Unlimited used".
  // See EsimUsageMeter.tsx:91/94, order/[orderId].tsx:329, my-orders/index.tsx:223.
  test('a used-up eSIM shows "0 MB left", not "Unlimited left"', () => {
    const u = usageOf({ bundleState: 'depleted', remainingDataMB: 0 }, 5000)!;
    assert.equal(`${formatData(u.remainingMB)} left`, '0 MB left');
  });
});

describe('speedLabelFor', () => {
  test('passes real network labels through', () => {
    assert.equal(speedLabelFor({ name: 'x', speed: '5G' }), '5G');
    assert.equal(speedLabelFor({ name: 'x', speed: '4G/LTE' }), '4G/LTE');
    assert.equal(speedLabelFor({ name: 'x', speed: ['', 'LTE', '5G'] }), 'LTE');
  });

  test('missing or unrecognised speed falls back to 4G/5G', () => {
    assert.equal(speedLabelFor({ name: 'x' }), '4G/5G');
    assert.equal(speedLabelFor({ name: 'x', speed: null }), '4G/5G');
    assert.equal(speedLabelFor({ name: 'x', speed: [] }), '4G/5G');
    assert.equal(speedLabelFor({ name: 'x', speed: '3G' }), '4G/5G');
  });
});

describe('capabilityFor (voice/SMS only from real provider counts)', () => {
  const cap = (b: Partial<EsimBundle>) => capabilityFor({ name: 'x', ...b });
  test('data only when nothing is reported or counts are zero', () => {
    assert.deepEqual(cap({}), { label: 'Data only', voice: false });
    assert.deepEqual(cap({ voiceMinutes: 0, smsCapacity: 0, localCallingCapacity: 0 }), { label: 'Data only', voice: false });
  });
  test('SMS only', () => {
    assert.deepEqual(cap({ smsCapacity: 50 }), { label: 'Data + SMS', voice: true });
  });
  test('call minutes from voiceMinutes or localCallingCapacity', () => {
    assert.deepEqual(cap({ voiceMinutes: 100 }), { label: 'Calls included', voice: true });
    assert.deepEqual(cap({ localCallingCapacity: 30, smsCapacity: 10 }), { label: 'Calls + SMS', voice: true });
  });
  test('unlimited calls via flag or voiceMinutes -1', () => {
    assert.deepEqual(cap({ voiceMinutes: -1 }), { label: 'Unlimited calls', voice: true });
    assert.deepEqual(cap({ isUnlimitedCalls: true, smsCapacity: 5 }), { label: 'Unlimited calls + SMS', voice: true });
  });
});

describe('coverage: count, regional vs single-country, label', () => {
  test('coverageCountFor prefers coverageCount, then coverages length, else null', () => {
    assert.equal(coverageCountFor({ name: 'x', coverageCount: 3, coverages: ['FR'] }), 3);
    assert.equal(coverageCountFor(europe), 3);
    assert.equal(coverageCountFor(jp1GB), null);
    assert.equal(coverageCountFor({ name: 'x', coverageCount: 0 }), 0);
  });

  test('isRegionalBundle: flag or more than one country', () => {
    assert.equal(isRegionalBundle(global60), true);
    assert.equal(isRegionalBundle(europe), true);
    assert.equal(isRegionalBundle({ name: 'x', isRegional: true, coverageCount: 1 }), true);
    assert.equal(isRegionalBundle({ name: 'x', coverageCount: 1 }), false);
    assert.equal(isRegionalBundle(jp1GB), false);
  });

  test('isSingleCountryPlan', () => {
    assert.equal(isSingleCountryPlan(jp1GB), true);
    assert.equal(isSingleCountryPlan({ name: 'x', coverages: ['JP'] }), true);
    assert.equal(isSingleCountryPlan({ name: 'x', isRegional: true, coverageCount: 1 }), false);
    assert.equal(isSingleCountryPlan(global60), false);
    assert.equal(isSingleCountryPlan(europe), false);
  });

  test('splitByScope keeps local and regional/global plans apart', () => {
    // Japan's cheapest bundle is the 60-country global one — it must not sit in the local list.
    const { country, global } = splitByScope([global60, jp3GB, europe, jp1GB]);
    assert.deepEqual(names(country), ['JP_3GB_7D', 'JP_1GB_7D']);
    assert.deepEqual(names(global), ['GLOBAL_3GB_30D', 'EU_5GB_15D']);
    assert.deepEqual(splitByScope([]), { country: [], global: [] });
  });

  test('coverageLabel never shows the first coverage country for a regional plan', () => {
    assert.equal(coverageLabel(global60), '60 countries');
    assert.equal(coverageLabel(europe), '3 countries');
    assert.equal(coverageLabel({ name: 'x', isRegional: true, region: 'Europe', countryName: 'Albania' }), 'Europe');
    assert.equal(coverageLabel({ name: 'x', isRegional: true }), 'Regional');
  });

  test('coverageLabel for a country plan: name, then code, then Global', () => {
    assert.equal(coverageLabel(jp1GB), 'Japan');
    assert.equal(coverageLabel({ name: 'x', country: 'JP' }), 'JP');
    assert.equal(coverageLabel({ name: 'x' }), 'Global');
  });
});

describe('bundleKey', () => {
  test('provider + provider bundle id, falling back to x and name', () => {
    assert.equal(bundleKey(jp1GB), 'matrix:mx-jp-1-7');
    assert.equal(bundleKey({ name: 'esim_1GB_7D_JP' }), 'x:esim_1GB_7D_JP');
    assert.equal(bundleKey(jpUnpriced), 'matrix:JP_50GB_30D');
  });
  test('same plan name from two providers gets different keys', () => {
    assert.notEqual(bundleKey({ name: 'JP_1GB', provider: 'matrix' }), bundleKey({ name: 'JP_1GB', provider: 'esimgo' }));
  });
});

describe('popularPlanNames', () => {
  test('fewer than 2 plans: none popular', () => {
    assert.equal(popularPlanNames([]).size, 0);
    assert.equal(popularPlanNames([jp1GB]).size, 0);
  });

  test('2-3 plans: one popular; score = discount*2 + 10 for 3-10 GB', () => {
    // jp1GB: 14*2 = 28; jp3GB: 10; jp10GB: 10
    assert.deepEqual([...popularPlanNames([jp3GB, jp1GB, jp10GB])], ['JP_1GB_7D']);
    assert.deepEqual([...popularPlanNames([jp3GB, { name: 'big', dataAmountMB: 20000 }])], ['JP_3GB_7D']);
  });

  test('4+ plans: two popular', () => {
    // jp1GB 28, jp5GB 5*2+10 = 20, jp3GB 10, jp10GB 10, jpUnl 0
    assert.deepEqual(new Set(popularPlanNames(JAPAN)), new Set(['JP_1GB_7D', 'JP_5GB_15D']));
  });

  test('sweet spot is 3000..10000 MB inclusive', () => {
    const set = popularPlanNames([
      { name: 'a', dataAmountMB: 2999 },
      { name: 'b', dataAmountMB: 10001 },
      { name: 'c', dataAmountMB: 10000 },
    ]);
    assert.deepEqual([...set], ['c']);
  });
});

describe('sortBundles', () => {
  test('price-low / price-high by sellingPrice', () => {
    assert.deepEqual(names(sortBundles(JAPAN, 'price-low')), ['JP_1GB_7D', 'JP_3GB_7D', 'JP_5GB_15D', 'JP_UNL_7D', 'JP_10GB_30D']);
    assert.deepEqual(names(sortBundles(JAPAN, 'price-high')), ['JP_10GB_30D', 'JP_UNL_7D', 'JP_5GB_15D', 'JP_3GB_7D', 'JP_1GB_7D']);
  });

  test('data: most MB first', () => {
    assert.deepEqual(names(sortBundles([jp1GB, jp10GB, jp3GB, jp5GB], 'data')), ['JP_10GB_30D', 'JP_5GB_15D', 'JP_3GB_7D', 'JP_1GB_7D']);
  });

  test('duration: longest validity first', () => {
    assert.deepEqual(names(sortBundles([jp1GB, jp10GB, jp5GB], 'duration')), ['JP_10GB_30D', 'JP_5GB_15D', 'JP_1GB_7D']);
  });

  test('value: biggest discount first, then cheapest', () => {
    // jp1GB 14%, jp5GB 5%, then the 0% plans by price: 3GB 499, UNL 999, 10GB 1299
    assert.deepEqual(names(sortBundles(JAPAN, 'value')), ['JP_1GB_7D', 'JP_5GB_15D', 'JP_3GB_7D', 'JP_UNL_7D', 'JP_10GB_30D']);
  });

  test('unknown key behaves like value', () => {
    assert.deepEqual(names(sortBundles(JAPAN, 'nope' as any)), names(sortBundles(JAPAN, 'value')));
  });

  test('does not mutate the input list', () => {
    const input = [jp10GB, jp1GB];
    sortBundles(input, 'price-low');
    assert.deepEqual(names(input), ['JP_10GB_30D', 'JP_1GB_7D']);
  });
});

describe('flagUrl', () => {
  test('two-letter code -> lowercase flagcdn URL, default width 160', () => {
    assert.equal(flagUrl('JP'), 'https://flagcdn.com/w160/jp.png');
    assert.equal(flagUrl('gb', 40), 'https://flagcdn.com/w40/gb.png');
    assert.equal(flagUrl('US', 320), 'https://flagcdn.com/w320/us.png');
  });
  test('missing or non-ISO2 code -> null', () => {
    assert.equal(flagUrl(undefined), null);
    assert.equal(flagUrl(''), null);
    assert.equal(flagUrl('USA'), null);
    assert.equal(flagUrl('J'), null);
  });
});

describe('recommendPlan', () => {
  const all = [...JAPAN, jpUnpriced];

  test('cheapest plan that lasts the trip and has enough data', () => {
    // 7 days x 0.25 GB = 1.75 GB -> 3 GB / 7 days at 499
    const r = recommendPlan(all, 7, 0.25)!;
    assert.equal(r.plan.name, 'JP_3GB_7D');
    assert.equal(r.needGB, 1.75);
    assert.equal(r.short, false);
  });

  test('unlimited always carries enough data', () => {
    // 7 x 1.5 = 10.5 GB: 10 GB is not enough, unlimited 999 is
    assert.equal(recommendPlan(all, 7, 1.5)!.plan.name, 'JP_UNL_7D');
  });

  test('a plan must last the whole trip', () => {
    // 15 x 0.6 = 9 GB, >= 15 days: only the 10 GB / 30 day plan
    assert.equal(recommendPlan(all, 15, 0.6)!.plan.name, 'JP_10GB_30D');
  });

  test('exactly-enough data counts (MB / 1000)', () => {
    const exact: EsimBundle = { name: 'exact', dataAmountMB: 1750, durationDays: 7, sellingPrice: 350 };
    assert.equal(recommendPlan([jp3GB, exact], 7, 0.25)!.plan.name, 'exact');
  });

  test('unpriced or no-duration plans are never recommended', () => {
    assert.equal(recommendPlan([jpUnpriced], 7, 0.25), null);
    assert.equal(recommendPlan([{ name: 'nodays', dataAmountMB: 50000, sellingPrice: 100 }], 7, 0.25), null);
  });

  test('nothing lasts the trip: longest plan whose data covers its own days, short: true', () => {
    // 45-day trip, light: longest is 30 days; 10 GB >= 0.25 x 30
    const r = recommendPlan(all, 45, 0.25)!;
    assert.equal(r.plan.name, 'JP_10GB_30D');
    assert.equal(r.short, true);
    assert.equal(r.needGB, 11.25);
  });

  test('nothing fits at all -> null', () => {
    // 30 days heavy = 45 GB; the only 30-day priced plan has 10 GB
    assert.equal(recommendPlan(all, 30, 1.5), null);
    assert.equal(recommendPlan([], 7, 0.25), null);
  });
});

describe('perDayPrice', () => {
  test('price spread over trip days, whole rupees', () => {
    assert.equal(perDayPrice(jp5GB, 15), 53); // 799/15 = 53.27
    assert.equal(perDayPrice(jp1GB, 7), 43); // 299/7 = 42.71
  });
  test('plan longer than trip: divide by trip days', () => {
    assert.equal(perDayPrice(jp5GB, 7), 114); // 799/7
  });
  test('plan shorter than trip: divide by the plan days it covers', () => {
    assert.equal(perDayPrice(jp1GB, 30), 43); // 299/7
  });
  test('edge inputs never divide by zero', () => {
    assert.equal(perDayPrice({ name: 'x', sellingPrice: 1000 }, 10), 100);
    assert.equal(perDayPrice({ name: 'x', sellingPrice: 500, durationDays: 7 }, 0), 500);
    assert.equal(perDayPrice({ name: 'x' }, 7), 0);
  });
});

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

const baseOrder: EsimOrder = { _id: 'o1', status: 'active' };

describe('resolveEsim', () => {
  test('current provider (fulfillment, two Ls)', () => {
    const r = resolveEsim({
      ...baseOrder,
      provider: 'Matrix',
      fulfillment: {
        iccid: '8991000000000000001', smdpAddress: 'smdp.example', activationCode: 'LPA:1$smdp.example$ABC',
        installUrl: 'https://install.example/1', base64QRCode: 'data:image/png;base64,AAA', mobileNumber: '+81900000000',
      },
    });
    assert.deepEqual(r, {
      iccid: '8991000000000000001',
      simNumber: '8991000000000000001',
      installUrl: 'https://install.example/1',
      smdpAddress: 'smdp.example',
      activationCode: 'LPA:1$smdp.example$ABC',
      base64QRCode: 'data:image/png;base64,AAA',
      mobileNumber: '+81900000000',
      isMatrix: true,
    });
  });

  test('simNumber prefers its own field over iccid', () => {
    assert.equal(resolveEsim({ ...baseOrder, fulfillment: { iccid: 'I1', simNumber: 'S1' } }).simNumber, 'S1');
  });

  test('legacy eSIM Go orders resolve from esimGo', () => {
    const r = resolveEsim({
      ...baseOrder,
      provider: 'esimgo',
      esimGo: { iccid: 'G1', smdpAddress: 'rsp.esim-go', activationCode: 'XYZ', installUrl: 'https://go/1', qrCodeUrl: 'https://go/qr.png' },
    });
    assert.equal(r.iccid, 'G1');
    assert.equal(r.simNumber, 'G1');
    assert.equal(r.smdpAddress, 'rsp.esim-go');
    assert.equal(r.activationCode, 'XYZ');
    assert.equal(r.installUrl, 'https://go/1');
    assert.equal(r.base64QRCode, null);
    assert.equal(r.isMatrix, false);
  });

  test('fulfillment wins over legacy when both exist', () => {
    const r = resolveEsim({ ...baseOrder, fulfillment: { iccid: 'NEW' }, esimGo: { iccid: 'OLD', activationCode: 'A' } });
    assert.equal(r.iccid, 'NEW');
    assert.equal(r.activationCode, 'A');
  });

  test('nothing fulfilled yet -> all null', () => {
    assert.deepEqual(resolveEsim({ _id: 'o2', status: 'processing' }), {
      iccid: null, simNumber: null, installUrl: null, smdpAddress: null,
      activationCode: null, base64QRCode: null, mobileNumber: null, isMatrix: false,
    });
  });
});

describe('statusStyle', () => {
  test('all eight server statuses have their own label', () => {
    const expected: Record<string, string> = {
      pending_payment: 'Payment pending', pending_kyc: 'KYC required', pending_validation: 'Validating',
      processing: 'Processing', active: 'Active', completed: 'Completed', failed: 'Failed', refunded: 'Refunded',
    };
    assert.equal(Object.keys(STATUS_STYLES).length, 8);
    for (const [status, label] of Object.entries(expected)) assert.equal(statusStyle(status).label, label);
  });

  test('KYC and validation are not hidden under Processing', () => {
    assert.notEqual(statusStyle('pending_kyc').label, statusStyle('processing').label);
    assert.notEqual(statusStyle('pending_validation').label, statusStyle('processing').label);
  });

  test('unknown or missing status falls back to Processing', () => {
    assert.deepEqual(statusStyle(undefined), STATUS_STYLES.processing);
    assert.deepEqual(statusStyle('cancelled'), STATUS_STYLES.processing);
    assert.deepEqual(statusStyle(''), STATUS_STYLES.processing);
  });
});

describe('usageOf', () => {
  test('never connected (absent/unknown state) -> null, not a 0% bar', () => {
    assert.equal(usageOf(undefined, 5000), null);
    assert.equal(usageOf({ remainingDataMB: 5000 }, 5000), null);
    assert.equal(usageOf({ bundleState: 'unknown', remainingDataMB: 5000 }, 5000), null);
    assert.equal(usageOf({ bundleState: null, remainingDataMB: 5000 }, 5000), null);
  });

  test('no total or no remaining figure -> null', () => {
    assert.equal(usageOf({ bundleState: 'in_use', remainingDataMB: 100 }, undefined), null);
    assert.equal(usageOf({ bundleState: 'in_use', remainingDataMB: 100 }, 0), null);
    assert.equal(usageOf({ bundleState: 'in_use', remainingDataMB: null }, 5000), null);
  });

  test('used / remaining / percent', () => {
    assert.deepEqual(usageOf({ bundleState: 'in_use', remainingDataMB: 3750 }, 5000), {
      state: 'in_use', usedMB: 1250, remainingMB: 3750, totalMB: 5000, percent: 25,
    });
    assert.equal(usageOf({ bundleState: 'in_use', remainingDataMB: 1000 }, 3000)!.percent, 67);
    assert.equal(usageOf({ bundleState: 'available', remainingDataMB: 5000 }, 5000)!.percent, 0);
  });

  test('used up -> 100%', () => {
    const u = usageOf({ bundleState: 'depleted', remainingDataMB: 0 }, 5000)!;
    assert.equal(u.usedMB, 5000);
    assert.equal(u.remainingMB, 0);
    assert.equal(u.percent, 100);
  });

  test('provider reports more than the plan (e.g. a top-up) -> used never negative', () => {
    const u = usageOf({ bundleState: 'in_use', remainingDataMB: 6000 }, 5000)!;
    assert.equal(u.usedMB, 0);
    assert.equal(u.percent, 0);
  });
});

describe('ESIM_REGIONS', () => {
  test('every region samples real two-letter codes (so flags and live prices resolve)', () => {
    assert.ok(ESIM_REGIONS.length >= 3);
    for (const r of ESIM_REGIONS) {
      assert.ok(r.sampleCodes.length > 0, r.name);
      for (const iso of r.sampleCodes) assert.ok(flagUrl(iso), `${r.name}: ${iso}`);
      assert.ok(r.plansCount <= r.totalCountries, `${r.name} plansCount is a country count`);
    }
  });
});

describe('rupee prices group the Indian way', () => {
  test('₹1,00,000 and above read like checkout', () => {
    assert.equal(formatEsimPrice(100000 / 85, { INR: 85 } as any, 'INR', '₹'), '₹1,00,000');
    assert.equal(formatEsimPrice(1234567 / 85, { INR: 85 } as any, 'INR', '₹'), '₹12,34,567');
    assert.equal(formatEsimPrice(999 / 85, { INR: 85 } as any, 'INR', '₹'), '₹999');
  });
});
