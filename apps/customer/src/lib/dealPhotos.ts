// Hand-picked real photos (Google Places photos we host) for holiday-deal
// destinations whose clip poster is weak: Andaman's opens on plain blue
// water. Several per place, so a row of Andaman deals doesn't repeat one shot.
// Checked by eye 2026-12-07. Real photos only, never AI.
const PHOTOS: { test: RegExp; urls: string[] }[] = [
  {
    test: /andaman/i,
    urls: [
      'https://prayanaai.com/images/place-specific/ChIJk6pG0prTiDARvRqcSV6kYqU/img-1_google_places_02fc7066.jpg',
      'https://prayanaai.com/images/place-specific/ChIJieNQs0aViDARBI4jdJozQ2E/img-1_google_places_f5ce1fe9.jpg',
    ],
  },
];

/** The nth hand-picked photo for this destination, or null to use the deal's own. */
export function dealPhoto(destination = '', n = 0): string | null {
  const hit = PHOTOS.find((p) => p.test.test(destination));
  return hit ? hit.urls[n % hit.urls.length] : null;
}
