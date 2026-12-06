// Rich-colour photos for the home "Sea, sand, savings" deals rail, bundled with
// the app so they show instantly, even offline. AI-generated (Flux, via
// pollinations.ai), with the generator's corner mark cropped off.
//
// They show the PLACE, never the operator's own trip. Each card gets a scene on
// its own route (a Port Blair-only trip never shows Havelock), and no two cards
// share a photo: four of the six deals are usually Andaman.

const ART = {
  'andaman-corbyns-cove': require('../../assets/sea-sand/andaman-corbyns-cove.jpg'),
  'andaman-north-bay': require('../../assets/sea-sand/andaman-north-bay.jpg'),
  'andaman-radhanagar': require('../../assets/sea-sand/andaman-radhanagar.jpg'),
  'andaman-elephant-beach': require('../../assets/sea-sand/andaman-elephant-beach.jpg'),
  'thailand-koh-larn': require('../../assets/sea-sand/thailand-koh-larn.jpg'),
  'bali-kuta': require('../../assets/sea-sand/bali-kuta.jpg'),
} as const;

type Slug = keyof typeof ART;

const PORT_BLAIR: Slug[] = ['andaman-corbyns-cove', 'andaman-north-bay'];
const HAVELOCK: Slug[] = ['andaman-radhanagar', 'andaman-elephant-beach'];

/** Scenes that fit a trip, best first. */
function poolFor(pkg: any): Slug[] {
  const stops = (pkg.destinations || []).map((d: any) => String(d?.name || '').toLowerCase());
  switch (pkg.dealDestination) {
    case 'Andaman & Nicobar Islands':
      return stops.some((s: string) => s.includes('havelock') || s.includes('swaraj'))
        ? [...HAVELOCK, ...PORT_BLAIR]
        : [...PORT_BLAIR, ...HAVELOCK];
    case 'Thailand':
      return ['thailand-koh-larn'];
    case 'Indonesia':
      return ['bali-kuta'];
    default:
      return [];
  }
}

/**
 * A photo per deal card, never the same one twice. A card whose scenes are all
 * taken keeps its usual photo. Returns `{ [packageId]: require() number }`.
 */
export function assignDealArt(deals: any[] = []): Record<string, number> {
  const taken = new Set<Slug>();
  const art: Record<string, number> = {};
  deals.forEach((pkg) => {
    const slug = poolFor(pkg).find((s) => !taken.has(s));
    if (slug) {
      taken.add(slug);
      art[pkg._id] = ART[slug];
    }
  });
  return art;
}
