// The best real photo from a listing's own gallery, used as its card photo
// when the first one is dull, dark or foggy. Picked by scoring every gallery
// photo for colour and exposure, then checked by eye (2026-12-07); a sideways
// photo, a duplicate and an off-topic one were left out. Real photos only.
// Listings not here use their first photo. Re-run the scoring when galleries change.
const COVERS: Record<string, string> = {
  // 2026-12-08: same scoring, for the trek list; replaces watermarked,
  // text-covered or grey first photos.
  "6a8046aa5a1dd21778203736": "https://prayanaai.com/activity-images/6a8046aa5a1dd21778203736-1786791596418-2.jpg",
  "6a8049ec5a1dd21778205c46": "https://prayanaai.com/activity-images/6a8049ec5a1dd21778205c46-1786792431535-2.jpg",
  "6a8172fc07da5b32aa5c7b4f": "https://prayanaai.com/activity-images/6a8172fc07da5b32aa5c7b4f-1786868478668-1.jpg",
  "6acf982ba0918ad6dc7cf15c": "https://prayanaai.com/activity-images/6acf982ba0918ad6dc7cf15c-1791989804733-1.webp",
  "6acfada4a0918ad6dc7cfdba": "https://prayanaai.com/activity-images/6acfada4a0918ad6dc7cfdba-1791995302105-2.jpg",
  "6acfb06aa0918ad6dc7d024b": "https://prayanaai.com/activity-images/6acfb06aa0918ad6dc7d024b-1791996015419-2.jpg",
  "6a64a77442eae882eba6275f": "https://prayanaai.com/activity-images/6a64a77442eae882eba6275f-1784981366345-1.png",
  "6acfb55ca0918ad6dc7d09fe": "https://prayanaai.com/activity-images/6acfb55ca0918ad6dc7d09fe-1791997278511-3.webp",
  "6b09a5f8efba74253b6f1a46": "https://prayanaai.com/activity-images/trekup/kumara-parvatha-1.jpg",
  "6b09a626efba74253b6f1aab": "https://prayanaai.com/activity-images/trekup/gokarna-beach-trek-3.jpg",
  "6b1545fdc75b5710f9dc05c2": "https://prayanaai.com/activity-images/trekup/uttari-betta-family-camp-1.jpg",
  "6acf84d6a0918ad6dc7c75be": "https://prayanaai.com/activity-images/6acf84d6a0918ad6dc7c75be-1791984951880-3.jpg",
  "6a81b46807da5b32aa5cb737": "https://prayanaai.com/activity-images/6a81b46807da5b32aa5cb737-1786885227627-1.jpg",
  "6a81642607da5b32aa5c75fc": "https://prayanaai.com/activity-images/6a81642607da5b32aa5c75fc-1786864679817-1.jpg",
  "6a81613407da5b32aa5c7282": "https://prayanaai.com/activity-images/6a81613407da5b32aa5c7282-1786863927753-1.jpg",
  "6a804e7b5a1dd217782090c7": "https://prayanaai.com/activity-images/6a804e7b5a1dd217782090c7-1786793598680-1.jpg",
  "6a6617b9c1169031f8301cd0": "https://prayanaai.com/activity-images/6a6617b9c1169031f8301cd0-1785075642540-2.jpg",
  "6a6428be44a57343b38c5b6c": "https://prayanaai.com/activity-images/6a6428be44a57343b38c5b6c-1784949165975-0.webp",
};

/** The chosen cover photo for this listing, or null to use its own first photo. */
export function coverPhotoFor(a: { _id?: string } | null | undefined): string | null {
  return (a?._id && COVERS[String(a._id)]) || null;
}
