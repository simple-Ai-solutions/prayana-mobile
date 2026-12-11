// Package photos hidden in the app. Picked by reviewing every package photo
// (1,509) by eye on 2026-12-10. Fix them at the source (vendor dashboard)
// and drop the entries here.

// Adverts (other businesses' promo banners with phone numbers) and junk
// (screenshots, collages, office interiors, personal snapshots): hidden on
// every package.
const BLOCKED: string[] = [
  '/images/destination-galleries/havelock-island/aquatic-scuba/gallery-1_google_places_da46daa9.png',
  '/images/place-names/bangladesh/prayagraj/img-1_google_places_f6eb175c.jpg',
  '/images/place-specific/ChIJ-9GGxii-QjkRMhUw6FvxFEk/img-1_google_places_25fe6343.jpg',
  '/images/place-specific/ChIJ3VQyL0WHBDkR4Uml16nJto8/img-1_google_places_f7b9e96b.jpg',
  '/images/place-specific/ChIJA9goNZu_UTARCZyY3Wm_CVQ/img-1_google_places_81fd67d6.jpg',
  '/images/place-specific/ChIJEe6_ub-JBDkRfC8y6aslWLs/img-1_google_places_d3caac60.jpg',
  '/images/place-specific/ChIJU8ZgdE50YzkRo6Y_3OTmS5k/img-1_google_places_7f5383b9.jpg',
  '/images/place-specific/ChIJVVWF6ukujjkRwVp9ZoFBIwM/img-1_google_places_29336464.jpg',
  '/images/place-specific/ChIJWZcUulIvjjkRfoSY1cmYX_A/img-1_google_places_6c31948e.jpg',
  '/images/place-specific/EjZWaWthc25hZ2FyIC0gQmFya290IFJkLCBWaWthc25hZ2FyLCBVdHRhcmFraGFuZCwgSW5kaWEiLiosChQKEgmVdCfTlC0PORE_RO913lNbIBIUChIJUYr-AbkvDzkR_vVHLlYxpR8/img-1_google_places_b48f2d50.jpg',
];

// Per package: photos of a different place, and repeats of a photo already
// in the same trip. Fine elsewhere, so only hidden on that package.
const BLOCKED_FOR_PACKAGE: Record<string, string[]> = {
  '6a844ef64d8a64d7325ff271': [
    '/images/place-specific/ChIJmeQggC_L4zkRHS2dZkWQTIY/img-1_google_places_7c3c34ee.jpg',
  ],
  '6a844ef64d8a64d7325ff2a3': [
    '/images/destination-galleries/paro-district/taktshang-tigers-nest/gallery-1_google_places_a4f7f5a9.jpg',
    '/images/place-specific/ChIJmeQggC_L4zkRHS2dZkWQTIY/img-1_google_places_7c3c34ee.jpg',
  ],
  '6a85bf88d65dacd20ee27b4f': [
    '/images/destination-galleries/krabi/klong-thom-hot-springs-emerald-pool/gallery-1_google_places_8fe2dd4e.jpg',
  ],
  '6a85f2a2a2a07fc81df9f3c7': [
    '/images/place-specific/ChIJmeQggC_L4zkRHS2dZkWQTIY/img-1_google_places_7c3c34ee.jpg',
  ],
  '6a85f2a2a2a07fc81df9f414': [
    '/images/place-specific/ChIJmeQggC_L4zkRHS2dZkWQTIY/img-1_google_places_7c3c34ee.jpg',
  ],
  '6a85f2a2a2a07fc81df9f461': [
    '/images/place-names/paro/chele-la-pass/img-1_google_places_17b95184.jpg',
    '/images/place-specific/ChIJmeQggC_L4zkRHS2dZkWQTIY/img-1_google_places_7c3c34ee.jpg',
  ],
  '6a85f4a9b3b563da7dc9906e': [
    '/images/destination-galleries/krabi/klong-thom-hot-springs-emerald-pool/gallery-1_google_places_8fe2dd4e.jpg',
  ],
  '6a85f4a9b3b563da7dc9909a': [
    '/images/destination-galleries/krabi/emerald-pool-sa-morakot/gallery-1_google_places_8fe2dd4e.jpg',
    '/images/destination-galleries/krabi/klong-thom-hot-springs-emerald-pool/gallery-1_google_places_8fe2dd4e.jpg',
  ],
  '6a8c3e5a49f0bbaa649f6412': [
    '/images/destination-galleries/havelock-island/dive-india/gallery-1_google_places_111e62f4.jpg',
    '/images/place-specific/ChIJc7dLFhLSiDARs2Vymn1jFZc/img-1_google_places_5f46b438.jpg',
  ],
  '6a8c3e5a49f0bbaa649f643c': [
    '/images/destination-galleries/havelock-island/dive-india/gallery-1_google_places_111e62f4.jpg',
  ],
  '6a8c3e5a49f0bbaa649f6464': [
    '/images/destination-galleries/havelock-island/dive-india/gallery-1_google_places_111e62f4.jpg',
  ],
  '6a8c3e5a49f0bbaa649f648a': [
    '/images/destination-galleries/havelock-island/dive-india/gallery-1_google_places_111e62f4.jpg',
  ],
  '6a8c3e5a49f0bbaa649f64b2': [
    '/images/destination-galleries/havelock-island/dive-india/gallery-1_google_places_111e62f4.jpg',
  ],
  '6a8c3e5a49f0bbaa649f64d7': [
    '/images/destination-galleries/havelock-island/dive-india/gallery-1_google_places_111e62f4.jpg',
  ],
  '6a8c3e5b49f0bbaa649f64fd': [
    '/images/destination-galleries/havelock-island/dive-india/gallery-1_google_places_111e62f4.jpg',
  ],
  '6a8c4239cf51f02f579a87f6': [
    '/images/destination-galleries/havelock-island/dive-india/gallery-1_google_places_111e62f4.jpg',
    '/images/place-specific/ChIJMx8PR33SiDAR-gWRWyf8lr4/img-1_google_places_2aa21056.jpg',
  ],
  '6a8c423acf51f02f579a8867': [
    '/images/destination-galleries/havelock-island/dive-india/gallery-1_google_places_111e62f4.jpg',
  ],
  '6a8c423acf51f02f579a88da': [
    '/images/destination-galleries/havelock-island/dive-india/gallery-1_google_places_111e62f4.jpg',
  ],
  '6a8c423bcf51f02f579a89af': [
    '/images/destination-galleries/havelock-island/dive-india/gallery-1_google_places_111e62f4.jpg',
  ],
  '6a8c4266a431fabf4e156292': [
    '/images/destination-galleries/krabi/klong-thom-hot-springs-emerald-pool/gallery-1_google_places_8fe2dd4e.jpg',
  ],
  '6a8c4877237e5035c701947d': [
    '/images/destination-galleries/havelock-island/dive-india/gallery-1_google_places_111e62f4.jpg',
  ],
  '6a8c4878237e5035c70194a0': [
    '/images/destination-galleries/havelock-island/dive-india/gallery-1_google_places_111e62f4.jpg',
  ],
  '6a8c4878237e5035c70194c8': [
    '/images/destination-galleries/havelock-island/swaraj-dweep-scuba/gallery-1_google_places_93fbdb3e.jpg',
  ],
  '6a8d1ff1041b17122a01fd32': [
    '/images/destination-galleries/manali/ancient-hadimba-devi-temple-mystical-tour-manali/gallery-1_google_places_ffc7ed02.jpg',
    '/images/destination-galleries/manali/ancient-temple-heritage-walk-manali/gallery-1_google_places_f9271fa5.jpg',
  ],
  '6a8d1ff2041b17122a01fd90': [
    '/images/destination-galleries/khajjiar/khajjiar-tourist-information-centre/gallery-5_google_places_cb29119f.jpg',
  ],
  '6a8d1ff2041b17122a01fda9': [
    '/images/destination-galleries/hampta-pass-trek-himachal-pradesh-kullu-lahaul-tre/solang-valley/gallery-6_google_places_9656b1d3.jpg',
  ],
  '6a8d1ff2041b17122a01fdc4': [
    '/images/destination-galleries/khajjiar/khajjiar-nature-park/gallery-5_google_places_4ff86d57.jpg',
  ],
  '6a8d1ff2041b17122a01fdde': [
    '/images/destination-galleries/hampta-pass-trek-himachal-pradesh-kullu-lahaul-tre/solang-valley/gallery-6_google_places_9656b1d3.jpg',
  ],
  '6a8d1ff2041b17122a01fe16': [
    '/images/destination-galleries/khajjiar/khajjiar-tourist-information-centre/gallery-5_google_places_cb29119f.jpg',
  ],
  '6a8d1ff3041b17122a01fe50': [
    '/images/destination-galleries/hampta-pass-trek-himachal-pradesh-kullu-lahaul-tre/solang-valley/gallery-6_google_places_9656b1d3.jpg',
  ],
  '6a8d1ff3041b17122a01fe8e': [
    '/images/destination-galleries/hampta-pass-trek-himachal-pradesh-kullu-lahaul-tre/solang-valley/gallery-6_google_places_9656b1d3.jpg',
  ],
  '6a8d1ff3041b17122a01feb1': [
    '/images/destination-galleries/hampta-pass-trek-himachal-pradesh-kullu-lahaul-tre/solang-valley/gallery-6_google_places_9656b1d3.jpg',
  ],
  '6a8d1ff3041b17122a01fed4': [
    '/images/destination-galleries/hampta-pass-trek-himachal-pradesh-kullu-lahaul-tre/solang-valley/gallery-6_google_places_9656b1d3.jpg',
  ],
  '6a8d1ff3041b17122a01fef8': [
    '/images/destination-galleries/hampta-pass-trek-himachal-pradesh-kullu-lahaul-tre/solang-valley/gallery-6_google_places_9656b1d3.jpg',
  ],
  '6a8d1ff3041b17122a01ff1e': [
    '/images/destination-galleries/hampta-pass-trek-himachal-pradesh-kullu-lahaul-tre/solang-valley/gallery-6_google_places_9656b1d3.jpg',
  ],
  '6a8d5b81b9b54815cd9ead56': [
    '/images/place-specific/ChIJ2XbvbjiYAjER6kGuw32dsxI/img-1_google_places_05f72891.jpg',
    '/images/place-specific/ChIJWa852g-WAjERWOjkU9j3pSo/img-1_google_places_b5b7c7a6.jpg',
    '/images/place-specific/ChIJWaoiBdmY4jAReVIX1maq_-I/img-1_google_places_6221cff3.jpg',
  ],
  '6a8d5b9ab9b54815cd9ead57': [
    '/images/place-specific/ChIJA8yQDZnZiDARCvxwdDa0hIM/img-1_google_places_75b3dba2.jpg',
    '/images/place-specific/ChIJMx8PR33SiDAR-gWRWyf8lr4/img-1_google_places_ab2e48f5.jpg',
    '/images/place-specific/ChIJc7dLFhLSiDARs2Vymn1jFZc/img-1_google_places_48d58c03.jpg',
  ],
  '6a90218bc4e8da5713be3fee': [
    '/images/place-names/varanasi/bhelwa-ghat/img-1_google_places_c23968d6.jpg',
  ],
  '6a9175df18962dabd920f082': [
    '/images/place-specific/ChIJ5ag2xx-MpzkR75QOCiSXnLE/img-1_google_places_292a2689.jpg',
    '/images/place-specific/ChIJQ9_20yJyCDkRi-VZ5Zjr05Q/img-1_google_places_a20f78b8.jpg',
    '/images/place-specific/ChIJQTWd8RlHCTkR47b9MveMQ4c/img-1_google_places_d5a3799d.jpg',
    '/images/place-specific/ChIJtbCmiuA-CDkRAu4Clouuvds/img-1_google_places_ac225757.jpg',
  ],
  '6a9f55b9d2cb4d9df124a91e': [
    '/images/place-specific/ChIJh-6MUZZXSjER23hUyLywxlU/img-1_google_places_2451bf2d.jpg',
  ],
  '6ac115082ac047c8c6f3dde0': [
    '/package-images/6ac115082ac047c8c6f3dde0-1791038728858-11.jpg',
    '/package-images/6ac115082ac047c8c6f3dde0-1791038728858-13.jpg',
    '/package-images/6ac115082ac047c8c6f3dde0-1791038728858-14.jpg',
    '/package-images/6ac115082ac047c8c6f3dde0-1791038728858-9.jpg',
  ],
};

const keyOf = (url: string) => {
  // Match on the path so prayanaai.com, CloudFront and resized variants agree.
  const path = url.replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  return path.replace(/^\/(?:fit-in\/)?\d+x\d+\//, '/');
};
const BLOCKED_KEYS = new Set(BLOCKED.map(keyOf));
const PACKAGE_KEYS = new Map(Object.entries(BLOCKED_FOR_PACKAGE).map(([id, urls]) => [id, new Set(urls.map(keyOf))]));

export function isBlockedPhoto(url?: string | null, packageId?: string): boolean {
  if (!url) return false;
  const k = keyOf(url);
  return BLOCKED_KEYS.has(k) || (!!packageId && !!PACKAGE_KEYS.get(packageId)?.has(k));
}
