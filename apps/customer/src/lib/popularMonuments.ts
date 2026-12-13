// Copied from the web (travel-ai-nextjs/components/monuments/popularMonuments.js
// on origin/main, 2026-12-08) so the app lists the same ASI monuments, prices
// and search cities. Keep the two in step when the web list changes.

export type Nationality = "INDIAN" | "FOREIGN";
export type Monument = {
  name: string;
  /** What to send ONDC as monumentName. */
  query: string;
  city: string;
  state: string;
  /** The city the seller answers searches in (defaults to `city`). */
  searchCity?: string;
  categories: string[];
  moods?: string[];
  image?: string;
  price?: { INDIAN?: number; FOREIGN?: number };
  tip?: string;
  facts?: { built?: string; unesco?: string };
  hours?: string;
  closed?: string;
  /** Google Maps has no listing for it and matches another place: don't ask Google. */
  noGooglePlace?: boolean;
};

// Landing-page content for /monuments. Search itself is live (ONDC); these
// tiles only seed it — tapping one searches for `query` in `searchCity`
// (default `city`).
//
// The tiles are what the sellers on the ONDC pre-production network list
// (ASI's pilot, Bino, Tocxi, OkGhumo, TripXOXO), taken from their on_search
// replies. Sellers answer by city: ASI lists its Karnataka monuments under
// Bengaluru, and some sellers answer only in cities other than where their
// tour runs, so `searchCity` is the city the seller answers in.
//
// `price` is the usual adult entry for Indian and foreign visitors, taken
// from the sellers' catalogs (Dec 2026) to show "from ₹…" before a search.
// The booking page always shows the seller's live price. `moods` and `tip`
// are ours, for the landing page's filters and cards. `facts` (year built,
// year UNESCO listed) go on the holographic ticket card; only dates we're sure of.
// `hours` / `closed`: when set they replace Google Maps' hours on the
// monument page (the seller's own times; Google's are often off for small museums).
//
// Photos are Wikimedia Commons thumbnails (500px for tiles, 1280px for the
// hero; Commons only serves a fixed set of widths). Tiles without one get a
// photo from our place-image library. The sellers' own photo links are dead.

const COMMONS = "https://upload.wikimedia.org/wikipedia/commons/thumb";
const commons = (path: string, width = 500) =>
  `${COMMONS}/${path}/${width}px-${path.split("/").pop()}`;

export const HERO_IMAGE = commons("1/1d/Taj_Mahal_%28Edited%29.jpeg", 1280);

// Filters on the landing page: moods first, then places. A mood matches a
// monument's `moods`, "budget" its Indian adult price, the rest `categories`.
export const MONUMENT_CATEGORIES = [
  { id: "all", label: "All", emoji: "✨" },
  { id: "insta", label: "Insta-worthy", emoji: "📸" },
  { id: "golden", label: "Golden hour", emoji: "🌅" },
  { id: "hidden", label: "Hidden gems", emoji: "💎" },
  { id: "night", label: "Nights & shows", emoji: "🌙" },
  { id: "budget", label: "₹20 & under", emoji: "🪙" },
  { id: "museums", label: "Museums", emoji: "🏛️" },
  { id: "experiences", label: "Walks & food", emoji: "🚶" },
  { id: "delhi", label: "Delhi", emoji: "📍" },
  { id: "agra", label: "Agra", emoji: "📍" },
  { id: "karnataka", label: "Karnataka", emoji: "📍" },
  { id: "maharashtra", label: "Maharashtra", emoji: "📍" },
  { id: "madhya-pradesh", label: "Madhya Pradesh", emoji: "📍" },
  { id: "rajasthan", label: "Rajasthan", emoji: "📍" },
  { id: "gujarat", label: "Gujarat", emoji: "📍" },
  { id: "uttar-pradesh", label: "Uttar Pradesh", emoji: "📍" },
  { id: "bihar", label: "Bihar", emoji: "📍" },
  { id: "odisha", label: "Odisha", emoji: "📍" },
  { id: "south", label: "Tamil Nadu & Telangana", emoji: "📍" },
  { id: "east", label: "Assam & Bengal", emoji: "📍" },
  { id: "north", label: "Himalayas & North", emoji: "📍" },
  { id: "goa", label: "Goa", emoji: "📍" },
];

/** Whether a monument belongs under a landing-page filter. */
export function inCategory(m: Monument, id: string) {
  if (id === "all") return true;
  if (id === "budget") { const p = fromPrice(m, "INDIAN"); return p != null && p <= 20; }
  return (m.moods || []).includes(id) || m.categories.includes(id);
}

/** The usual adult entry fee for this visitor type (ASI's rates, from sellers' catalogs; the live price shows when booking). */
// A ₹0 in the catalogue means we don't have the fee (the seller's live price
// shows when booking), so it is never shown as a price.
export const fromPrice = (m: Monument, nationality: Nationality = "INDIAN"): number | null => {
  const p = m.price?.[nationality];
  return typeof p === "number" && p > 0 ? p : null;
};

const DELHI = { city: "Delhi", state: "Delhi" };
const AGRA = { city: "Agra", state: "Uttar Pradesh" };
// ASI answers a search only in its regional cities, so each monument below
// carries the city its search goes to (`searchCity`), found by searching every
// city code on the network (Dec 2026).
const at = (city: string, state: string, searchCity: string, region: string) => ({ city, state, searchCity, categories: [region] });
const MH = (city: string, hub = "Mumbai") => at(city, "Maharashtra", hub, "maharashtra");
// A Madhya Pradesh town searches its own code and Bhopal's (the server sends
// both): ASI lists the state under Bhopal, MP Heritage under each town
const MP = (city: string, searchCity = city) => at(city, "Madhya Pradesh", searchCity, "madhya-pradesh");
const RJ = (city: string, hub = "Jodhpur") => at(city, "Rajasthan", hub, "rajasthan");
const GJ = (city: string) => at(city, "Gujarat", "Vadodara", "gujarat");
const UP = (city: string, hub = "Varanasi") => at(city, "Uttar Pradesh", hub, "uttar-pradesh");
const BR = (city: string) => at(city, "Bihar", "Patna", "bihar");
const OD = (city: string) => at(city, "Odisha", "Bhubaneswar", "odisha");
const TN = (city: string) => at(city, "Tamil Nadu", "Chennai", "south");
const TS = (city: string) => at(city, "Telangana", "Hyderabad", "south");
const AS = (city: string) => at(city, "Assam", "Guwahati", "east");
const ASI = (INDIAN: number, FOREIGN: number) => ({ price: { INDIAN, FOREIGN } });
const museum = <T extends { categories: string[] }>(m: T): T => ({ ...m, categories: [...m.categories, "museums"] });
// MP Heritage (tickets.mpheritage.com): the state's museums, one per town
// (Dec 2026 catalog). `query` is the seller's own name for the museum. Hours
// and closed days are from MP Heritage's ticketing sheet (Dec 2026): 10 AM to
// 5 PM, closed on Mondays, except the museums given their own below.
const MPH = (name: string, query: string, city: string, searchCity?: string): Monument =>
  museum({ name, query, ...MP(city, searchCity), price: { INDIAN: 20, FOREIGN: 400 }, hours: "10:00 AM – 5:00 PM", closed: "Monday" });

export const POPULAR_MONUMENTS: Monument[] = [
  // Agra — ASI
  { name: "Taj Mahal", query: "Taj Mahal", ...AGRA, categories: ["agra"], image: commons("1/1d/Taj_Mahal_%28Edited%29.jpeg"), price: { INDIAN: 45, FOREIGN: 1050 }, moods: ["insta", "golden"], tip: "Go at sunrise: the marble glows pink and the crowds are thin. Closed on Fridays.", hours: "30 min before sunrise to 30 min before sunset", closed: "Friday", facts: { built: "1653", unesco: "1983" } },
  { name: "Agra Fort", query: "Agra Fort", ...AGRA, categories: ["agra"], image: commons("8/8d/Agra_03-2016_16_Agra_Fort.jpg"), price: { INDIAN: 35, FOREIGN: 550 }, moods: ["insta"], tip: "Frame the Taj Mahal from the fort's riverside balconies.", facts: { built: "1573", unesco: "1983" } },
  { name: "Fatehpur Sikri", query: "Fatehpur Sikri", ...AGRA, categories: ["agra"], image: commons("b/b5/Fatehput_Sikiri_Buland_Darwaza_gate_2010.jpg"), price: { INDIAN: 35, FOREIGN: 550 }, moods: ["insta"], tip: "Shoot up at Buland Darwaza, one of the tallest gateways in the world.", facts: { built: "1571", unesco: "1986" } },
  { name: "Itimad-ud-Daulah Tomb", query: "Itimad-Ud-Daulah", ...AGRA, categories: ["agra"], price: { INDIAN: 20, FOREIGN: 250 }, moods: ["insta", "hidden"], tip: "The 'Baby Taj'. Zoom in on the inlay work: it's unreal up close.", facts: { built: "1628" } },
  { name: "Akbar's Tomb, Sikandra", query: "Akbar's Tomb", ...AGRA, categories: ["agra"], price: { INDIAN: 20, FOREIGN: 250 }, moods: ["hidden"], tip: "Keep an eye out for the deer that roam the lawns.", facts: { built: "1613" } },
  { name: "Mariam's Tomb, Sikandra", query: "Mariam's Tomb", ...AGRA, categories: ["agra"], price: { INDIAN: 20, FOREIGN: 250 }, moods: ["hidden"], tip: "Crowd-free and close to Akbar's Tomb: do both." },
  { name: "Mehtab Bagh", query: "Mehtab Bagh", ...AGRA, categories: ["agra"], price: { INDIAN: 20, FOREIGN: 250 }, moods: ["golden", "insta"], tip: "The sunset view of the Taj Mahal from across the Yamuna." },
  { name: "Ram Bagh", query: "Ram Bagh", ...AGRA, categories: ["agra"], price: { INDIAN: 20, FOREIGN: 250 }, moods: ["hidden"], tip: "Said to be the oldest Mughal garden in India. Slow-morning vibes." },

  // Delhi — ASI
  { name: "Red Fort", query: "Red Fort", ...DELHI, categories: ["delhi"], image: commons("2/2a/Delhi_fort.jpg"), price: { INDIAN: 35, FOREIGN: 550 }, moods: ["insta", "night"], tip: "Stay on for the evening light and sound show.", facts: { built: "1648", unesco: "2007" } },
  { name: "Qutub Minar", query: "Qutub Minar", ...DELHI, categories: ["delhi"], image: commons("3/3c/Qutb_Minar_2022.jpg"), price: { INDIAN: 35, FOREIGN: 550 }, moods: ["insta"], tip: "Shoot straight up from the base to get all 73 m in.", facts: { built: "1199", unesco: "1993" } },
  { name: "Humayun's Tomb", query: "Humayuns Tomb", ...DELHI, categories: ["delhi"], image: commons("d/d2/Tomb_of_Humayun%2C_Delhi.jpg"), price: { INDIAN: 35, FOREIGN: 550 }, moods: ["insta", "golden"], tip: "Symmetry heaven: line up your shot from the central pathway.", facts: { built: "1572", unesco: "1993" } },
  { name: "Purana Qila", query: "Purana Qila", ...DELHI, categories: ["delhi"], price: { INDIAN: 20, FOREIGN: 250 }, tip: "Hit the boating lake below the walls after the fort." },
  { name: "Purana Qila Lake", query: "Purana Qila Lake", ...DELHI, categories: ["delhi"], price: { INDIAN: 20, FOREIGN: 20 }, moods: ["golden"], tip: "Paddle right under the old fort walls." },
  { name: "Safdarjung Tomb", query: "Safdarjung Tomb", ...DELHI, categories: ["delhi"], price: { INDIAN: 20, FOREIGN: 250 }, moods: ["golden", "hidden"], tip: "Golden hour on the sandstone hits different.", facts: { built: "1754" } },
  { name: "Jantar Mantar", query: "Jantar Mantar", ...DELHI, categories: ["delhi"], price: { INDIAN: 20, FOREIGN: 250 }, moods: ["insta"], tip: "Giant 18th-century sundials: geometric shots for days.", facts: { built: "1724" } },
  { name: "Hauz Khas", query: "Hauzkhas", ...DELHI, categories: ["delhi"], price: { INDIAN: 20, FOREIGN: 250 }, moods: ["golden"], tip: "Lake views from the ruins, then caf\u00e9s in the village next door." },
  { name: "Tughlaqabad Fort", query: "Tughlaqabad Fort", ...DELHI, categories: ["delhi"], price: { INDIAN: 20, FOREIGN: 250 }, moods: ["hidden"], tip: "Huge ruined walls and barely anyone around.", facts: { built: "1321" } },
  { name: "Feroz Shah Kotla", query: "Kotla Firoz Shah", ...DELHI, categories: ["delhi"], price: { INDIAN: 20, FOREIGN: 250 }, moods: ["hidden"], tip: "Ruins topped by an Ashokan pillar over 2,000 years old." },
  { name: "Khan-i-Khana's Tomb", query: "Khan-I-Khana", ...DELHI, categories: ["delhi"], price: { INDIAN: 20, FOREIGN: 250 }, moods: ["hidden"], tip: "Close to Humayun's Tomb: pair them in one trip." },
  { name: "Sultan Ghari Tomb", query: "Sultangarhi Tomb", ...DELHI, categories: ["delhi"], price: { INDIAN: 20, FOREIGN: 250 }, moods: ["hidden"], tip: "Said to be the first Islamic tomb built in India." },
  { name: "Red Fort Museums", query: "Red Fort With Museums", ...DELHI, categories: ["delhi", "museums"], price: { INDIAN: 56, FOREIGN: 870 }, tip: "Every museum inside the fort on one ticket." },
  { name: "Archaeological Museum, Red Fort", query: "Archaeological Museum - Red Fort", ...DELHI, categories: ["delhi", "museums"], price: { INDIAN: 21, FOREIGN: 320 } },
  { name: "Purana Qila Museums", query: "Purana Qila With Museums", ...DELHI, categories: ["delhi", "museums"], price: { INDIAN: 25, FOREIGN: 255 }, tip: "Finds from the digs at the fort, on one ticket." },
  { name: "Archaeological Museum, Purana Qila", query: "Archaeological Museum - Purana Qila", ...DELHI, categories: ["delhi", "museums"], price: { INDIAN: 5, FOREIGN: 50 } },
  // Delhi — Bino
  { name: "National Museum", query: "National Museum", ...DELHI, categories: ["delhi", "museums"], price: { INDIAN: 20, FOREIGN: 650 }, tip: "From Harappan finds to Mughal art, all in one building." },

  // Karnataka — ASI lists these under Bengaluru
  { name: "Tipu Sultan's Palace", query: "Tipu Sultan Palace", city: "Bengaluru", state: "Karnataka", categories: ["karnataka"], price: { INDIAN: 20, FOREIGN: 250 }, moods: ["hidden"], tip: "A teak-wood palace hiding in Bengaluru's old city.", facts: { built: "1791" } },
  { name: "Daria Daulat Bagh", query: "Daria Daulat Bagh", city: "Srirangapatna", state: "Karnataka", searchCity: "Bengaluru", categories: ["karnataka"], price: { INDIAN: 20, FOREIGN: 250 }, moods: ["hidden"], tip: "Murals on every wall of Tipu Sultan's summer palace.", facts: { built: "1784" } },
  { name: "Keshava Temple, Somanathapura", query: "Keshav Temple, Somnathpur", city: "Somanathapura", state: "Karnataka", searchCity: "Bengaluru", categories: ["karnataka"], moods: ["insta", "hidden"], tip: "A star-shaped Hoysala temple with wild stone carving.", facts: { built: "1268", unesco: "2023" } },
  { name: "Chitradurga Fort", query: "Chitradurga Fort", city: "Chitradurga", state: "Karnataka", searchCity: "Bengaluru", categories: ["karnataka"], price: { INDIAN: 20, FOREIGN: 250 }, moods: ["golden"], tip: "Climb the boulders early for sunrise views." },
  { name: "Archaeological Museum, Halebidu", query: "Halebidu", city: "Halebidu", state: "Karnataka", searchCity: "Bengaluru", categories: ["karnataka", "museums"], price: { INDIAN: 5, FOREIGN: 5 }, tip: "Hoysala sculptures right by the Hoysaleswara temple." },

  // Karnataka: Hampi and Bellary Fort are listed under Hosapete's code
  { name: "Group of Monuments, Hampi", query: "Group Of Monuments, Hampi", city: "Hampi", state: "Karnataka", searchCity: "Hampi", categories: ["karnataka"], ...ASI(35, 550), moods: ["insta", "golden"], facts: { unesco: "1986" } },
  { name: "Bellary Fort", query: "Bellary Fort", city: "Ballari", state: "Karnataka", searchCity: "Hampi", categories: ["karnataka"], ...ASI(20, 250), moods: ["hidden"] },

  // Maharashtra
  { name: "Ajanta Caves", query: "Ajanta Caves", ...MH("Ajanta", "Aurangabad"), image: "https://prayanaai.com/images/place-names/manali/ajanta-caves/img-1_google_places_a53f5940.jpg", ...ASI(35, 550), moods: ["insta"], facts: { unesco: "1983" } },
  { name: "Ellora Caves", query: "Ellora Caves", ...MH("Ellora", "Aurangabad"), image: "https://prayanaai.com/images/place-specific/ChIJveSKE72T2zsRz4kLz4JkTFc/img-1_google_places_b06bd13a.jpg", ...ASI(35, 550), moods: ["insta"], facts: { unesco: "1983" } },
  { name: "Elephanta Caves", query: "Elephanta Caves", ...MH("Mumbai"), ...ASI(35, 550), moods: ["insta"], facts: { unesco: "1987" } },
  { name: "Bibi Ka Maqbara", query: "Bibi -ka -Maqbara", ...MH("Aurangabad", "Aurangabad"), ...ASI(20, 250), moods: ["insta", "golden"] },
  { name: "Daulatabad Fort", query: "Daulatabad Fort", ...MH("Daulatabad", "Aurangabad"), ...ASI(20, 250) },
  { name: "Aurangabad Caves", query: "Aurangabad Caves", ...MH("Aurangabad", "Aurangabad"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Buddhist Caves, Nashik", query: "Buddhist Caves, Nasik", ...MH("Nashik", "Aurangabad"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Kanheri Caves", query: "Buddhist Caves, Kanheri", ...MH("Mumbai"), ...ASI(20, 250) },
  { name: "Kondivite Caves", query: "Buddhist Caves, Kondivte", ...MH("Mumbai"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Karla Caves", query: "Buddhist Caves, Karle", ...MH("Lonavala"), ...ASI(20, 250) },
  { name: "Bhaja Caves", query: "Buddhist Caves, Bhaja", ...MH("Lonavala"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Junnar Caves", query: "Buddhist Caves, Junnar", ...MH("Junnar"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Lohagad Fort", query: "Lohgad Fort", ...MH("Lonavala"), ...ASI(20, 250) },
  { name: "Shaniwar Wada", query: "Shaniwarwada", ...MH("Pune"), ...ASI(20, 250), moods: ["night"] },
  { name: "Aga Khan Palace", query: "Aga Khan Palace Building, Pune", ...MH("Pune"), ...ASI(20, 250) },
  { name: "Raigad Fort", query: "Raigad Fort", ...MH("Raigad"), ...ASI(20, 250) },
  { name: "Janjira Fort", query: "Janjira Fort, Murd", ...MH("Murud"), ...ASI(20, 250), moods: ["insta"] },
  { name: "Kolaba Fort", query: "Kolaba Fort, Alibag", ...MH("Alibag"), ...ASI(20, 250), moods: ["golden"] },
  { name: "Solapur Fort", query: "Sholapur Fort", ...MH("Solapur"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Gawilgarh Fort", query: "Gawilgarh Fort", ...MH("Chikhaldara", "Nagpur"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Buddhist Remains, Mansar", query: "Buddhist Remains, Mansar", ...MH("Ramtek", "Nagpur"), ...ASI(20, 250), moods: ["hidden"] },

  // Madhya Pradesh: ASI lists the whole state under Bhopal, MP Heritage each town
  { name: "Sanchi Stupa", query: "Buddhist Monuments, Sanchi", ...MP("Sanchi"), ...ASI(35, 550), moods: ["insta"], facts: { unesco: "1989" } },
  { name: "Gwalior Fort", query: "Gwalior Fort ( Centrally Protected Monument )", ...MP("Gwalior"), ...ASI(20, 250), moods: ["insta"] },
  { name: "Group of Monuments, Mandu", query: "Group of Monuments, Mandu", ...MP("Mandu"), ...ASI(20, 250), moods: ["golden"] },
  { name: "Hoshang Shah's Tomb, Mandu", query: "Hoshang Shah's Tomb,Mandu", ...MP("Mandu"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Roopmati's Pavilion, Mandu", query: "Roopmati's Pavilion, Mandu", ...MP("Mandu"), ...ASI(20, 250), moods: ["golden"] },
  { name: "Udayagiri Caves, Vidisha", query: "Udaygiri Cave, Vidisha", ...MP("Vidisha"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Bir Singh Palace, Datia", query: "Bir Singh Palace Datia", ...MP("Datia"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Badal Mahal Gateway, Chanderi", query: "Badal Mahal Gateway, Chanderi", ...MP("Chanderi"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Burhanpur Fort Palace", query: "Palace within Burhanpur Fort", ...MP("Burhanpur"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Bagh Caves", query: "Buddhist Caves, Bagh", ...MP("Bagh"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Dhamnar Caves", query: "Buddhist Caves, Dhamnar", ...MP("Mandsaur"), ...ASI(20, 250), moods: ["hidden"] },
  museum({ name: "Archaeological Museum, Khajuraho", query: "Archaeological Site Museum, Khajuraho", ...MP("Khajuraho"), ...ASI(0, 0), hours: "9:00 AM – 5:00 PM", closed: "Friday" }),
  museum({ name: "Archaeological Museum, Sanchi", query: "Archaeological Site Museum, Sanchi", ...MP("Sanchi"), ...ASI(5, 5), hours: "9:00 AM – 5:00 PM", closed: "Friday" }),
  museum({ name: "Archaeological Museum, Gwalior", query: "Archaeological Site Museum, Gwalior", ...MP("Gwalior"), ...ASI(5, 5) }),
  museum({ name: "Archaeological Museum, Chanderi", query: "Archaeological Site Museum, Chanderi", ...MP("Chanderi"), ...ASI(5, 5) }),
  { ...MPH("State Museum, Bhopal", "State Museum, Bhopal", "Bhopal"), hours: "10:30 AM – 5:30 PM" },
  { ...MPH("Triveni Museum, Ujjain", "Triveni Museum, Ujjain", "Ujjain"), hours: "8:00 AM – 10:00 PM", closed: "Tuesday" },
  MPH("District Archaeological Museum, Rewa", "District Archaeological Museum, Rewa", "Rewa"),
  MPH("District Archaeological Museum, Panna", "District Archaeological Mueusm, Panna", "Panna"),
  MPH("District Archaeological Museum, Vidisha", "District Archaeological Museum, Vidisha", "Vidisha"),
  MPH("Tulsi Sangrahalaya Ramvan, Satna", "Tulsi Sangrahalaya Ramvan, Satna", "Satna"),
  MPH("District Archaeological Museum, Mandsaur", "District Archaeological Museum, Mandsaur", "Mandsaur"),
  MPH("Local Museum, Bhanpura", "Local Museum, Bhanpura (Mandsaur)", "Bhanpura", "Mandsaur"),
  MPH("District Archaeological Museum, Narmadapuram", "District Archaeological Museum, Narmadapuram", "Narmadapuram"),
  MPH("Maharaja Chhatrasal Museum, Dhubela", "Maharaja Chhatrasal Museum, Dhubela", "Dhubela", "Chhatarpur"),
  MPH("District Archaeological Museum, Mandla", "District Archaeological Museum, Mandla", "Mandla"),
  // Google Maps has no listing for these two: it finds Sayaji Gate and Mohanpura Dam
  { ...MPH("District Archaeological Museum, Dewas", "District Archaeological Museum, Dewas", "Dewas"), noGooglePlace: true },
  MPH("Shaheed Ramprasad Bismil Museum, Morena", "Saheed Ramprasad Bismil District Archaeological Museum, Morena", "Morena"),
  MPH("Tirthankar Mahavir Museum, Shahdol", "Tirthankar Mahavir District Archaeological Museum, Shahdol", "Shahdol"),
  MPH("Gujari Mahal Museum, Gwalior", "Gujri Mahal Museum, Gwalior", "Gwalior"),
  MPH("Chhappan Mahal Museum, Mandu", "Local Museum, Chhapan Mahal, Mandu, Dhar", "Mandu"),
  MPH("Central Museum, Indore", "Central Museum, Indore", "Indore"),
  MPH("Site Museum, Rajwada, Indore", "Site Museum, Rajwada, Indore", "Indore"),
  MPH("Local Museum, Ashapuri", "Local Museum Ashapuri, Raisen", "Ashapuri", "Raisen"),
  { ...MPH("District Archaeological Museum, Rajgarh", "District Archaeological Museum, Rajgarh", "Rajgarh"), noGooglePlace: true },
  MPH("Devi Ahilya Bai Museum, Maheshwar", "Devi Ahilya Bai Local Museum Maheshwar, Khargone", "Maheshwar", "Khargone"),

  // Rajasthan: Jaipur and Jodhpur
  { name: "Chittorgarh Fort", query: "Chittaurgarh Fort", ...RJ("Chittorgarh"), ...ASI(35, 550), moods: ["insta", "golden"], facts: { unesco: "2013" } },
  { name: "Kumbhalgarh Fort", query: "Kumbhalgarh Fort", ...RJ("Kumbhalgarh"), ...ASI(35, 550), moods: ["insta", "night"], facts: { unesco: "2013" } },
  { name: "Bhangarh Fort", query: "Ancient Site, Bhangarh", ...RJ("Bhangarh", "Jaipur"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Chand Baori, Abhaneri", query: "Step Well (Baori), Abhaneri", ...RJ("Abhaneri", "Jaipur"), ...ASI(20, 250), moods: ["insta"] },
  { name: "Deeg Palace", query: "Deeg Bhawan", ...RJ("Deeg", "Jaipur"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Marble Pavilion, Ana Sagar", query: "Marble Pavilion, Ana Sagar", ...RJ("Ajmer"), ...ASI(20, 250), moods: ["golden"] },
  museum({ name: "Archaeological Museum, Kalibangan", query: "Archaeological Site Museum, Kalibangan", ...RJ("Kalibangan"), ...ASI(5, 5) }),

  // Gujarat: listed under Vadodara
  { name: "Rani ki Vav", query: "Rani Ki-Vav,Patan", ...GJ("Patan"), ...ASI(35, 550), moods: ["insta"], facts: { unesco: "2014" } },
  { name: "Champaner-Pavagadh", query: "Group of Monuments, Champaner", ...GJ("Champaner"), ...ASI(35, 550), facts: { unesco: "2004" } },
  { name: "Sun Temple, Modhera", query: "Sun Temple, Modhera", ...GJ("Modhera"), ...ASI(20, 250), moods: ["insta", "golden"] },
  { name: "Adalaj Stepwell", query: "Rudabai Step Well, Adalaj", ...GJ("Adalaj"), ...ASI(20, 250), moods: ["insta"] },
  museum({ name: "Archaeological Museum, Lothal", query: "Archaeological Site Museum, Lothal", ...GJ("Lothal"), ...ASI(5, 5) }),

  // Uttar Pradesh: Varanasi and Lucknow
  { name: "Dhamek Stupa & Sarnath Ruins", query: "Excavated Remains, Sarnath", ...UP("Sarnath"), ...ASI(20, 250), moods: ["golden"] },
  { name: "Chaukhandi Stupa", query: "Chaukhandi Buddhist Stupa", ...UP("Sarnath"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Man Mahal Observatory", query: "Observatory of Man Singh (Man Mahal)", ...UP("Varanasi"), ...ASI(20, 250), moods: ["insta"] },
  { name: "Lal Khan's Tomb", query: "Tomb of Lal Khan", ...UP("Varanasi"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Jaunpur Fort", query: "Jaunpur Fort", ...UP("Jaunpur"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Lord Cornwallis's Tomb", query: "Lord Cornwallis Tomb", ...UP("Ghazipur"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "The Residency, Lucknow", query: "Residency Buildings", ...UP("Lucknow", "Lucknow"), ...ASI(20, 250), moods: ["golden"] },
  { name: "Sahet Mahet, Shravasti", query: "Site Of Sahet Mahet", ...UP("Shravasti", "Lucknow"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Piprahwa & Ganwaria", query: "Buddhist Remains, Piprahwa & Ganwaria", ...UP("Kapilvastu", "Lucknow"), ...ASI(20, 250), moods: ["hidden"] },
  museum({ name: "Archaeological Museum, Sarnath", query: "Archaeological Site Museum, Sarnath", ...UP("Sarnath"), ...ASI(5, 5) }),

  // Bihar: listed under Patna
  { name: "Nalanda University Ruins", query: "Excavated Site, Nalanda", ...BR("Nalanda"), ...ASI(35, 550), moods: ["insta"], facts: { unesco: "2016" } },
  { name: "Vikramshila Ruins", query: "Ancient Site, Vikramshila", ...BR("Bhagalpur"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Kolhua, Vaishali", query: "Ancient Site, Vaishali (Kolhua)", ...BR("Vaishali"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Sher Shah Suri's Tomb", query: "Sher Shah's Tomb, Sasaram", ...BR("Sasaram"), ...ASI(20, 250), moods: ["insta"] },
  { name: "Kumhrar Mauryan Palace", query: "Site of Mauryan Palace", ...BR("Patna"), ...ASI(20, 250), moods: ["hidden"] },
  museum({ name: "Archaeological Museum, Nalanda", query: "Archaeological Site Museum, Nalanda", ...BR("Nalanda"), ...ASI(5, 5) }),
  museum({ name: "Archaeological Museum, Bodhgaya", query: "Archaeological Site Museum, Bodhgaya", ...BR("Bodh Gaya"), ...ASI(10, 10) }),
  museum({ name: "Archaeological Museum, Vaishali", query: "Archaeological Site Museum, Vaishali", ...BR("Vaishali"), ...ASI(10, 10) }),
  museum({ name: "Archaeological Museum, Vikramshila", query: "Archaeological Site Museum, Vikramshila", ...BR("Bhagalpur") }),

  // Odisha: listed under Bhubaneswar
  { name: "Sun Temple, Konark", query: "Sun Temple, Konark", ...OD("Konark"), ...ASI(35, 550), moods: ["insta", "golden"], facts: { built: "1250", unesco: "1984" } },
  { name: "Udayagiri & Khandagiri Caves", query: "Udaigiri & Khandagiri Caves", ...OD("Bhubaneswar"), ...ASI(20, 250) },
  { name: "Rajarani Temple", query: "Rajarani Temple", ...OD("Bhubaneswar"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Ratnagiri Buddhist Site", query: "Buddhist Remains, Ratnagiri", ...OD("Jajpur"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Lalitgiri Buddhist Site", query: "Buddhist Remains, Lalitgiri", ...OD("Cuttack"), ...ASI(20, 250), moods: ["hidden"] },
  museum({ name: "Archaeological Museum, Konark", query: "Archaeological Site Museum, Konark", ...OD("Konark"), ...ASI(10, 10) }),
  museum({ name: "Archaeological Museum, Ratnagiri", query: "Archaeological Museum, Ratnagiri", ...OD("Jajpur"), ...ASI(5, 5) }),

  // Tamil Nadu and Telangana
  { name: "Mamallapuram Monuments", query: "Group Of Monuments, Mamallapuram", ...TN("Mamallapuram"), ...ASI(35, 550), moods: ["insta", "golden"], facts: { unesco: "1984" } },
  { name: "Tiger Cave, Saluvankuppam", query: "Tiger headed Rock-cut Temple, Saluvankuppam", ...TN("Mamallapuram"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Gingee Fort", query: "Gingee Fort", ...TN("Gingee"), ...ASI(20, 250) },
  { name: "Fort St. George", query: "Fort, St. George", ...TN("Chennai"), ...ASI(20, 250) },
  museum({ name: "Fort St. George Museum", query: "Fort, St. George Musuem", ...TN("Chennai") }),
  { name: "Charminar", query: "Charminar", ...TS("Hyderabad"), ...ASI(20, 250), moods: ["insta", "night"], facts: { built: "1591" } },
  { name: "Golconda Fort", query: "Golconda Fort", ...TS("Hyderabad"), ...ASI(20, 250), moods: ["golden", "night"] },
  { name: "Warangal Fort", query: "Warangal Fort", ...TS("Warangal"), ...ASI(20, 250) },
  museum({ name: "Archaeological Museum, Kondapur", query: "Archaeological Site Museum, Kondapur", ...TS("Kondapur"), ...ASI(5, 5) }),

  // East: Assam and West Bengal
  { name: "Charaideo Moidams", query: "Group of Four Maidans, Charaideo", ...AS("Charaideo"), ...ASI(20, 250), facts: { unesco: "2024" } },
  { name: "Rang Ghar", query: "Ranghar Ruins, Sibsagar", ...AS("Sivasagar"), ...ASI(20, 250) },
  { name: "Kareng Ghar", query: "Karenghar Of Ahom Kings", ...AS("Sivasagar"), ...ASI(20, 250) },
  { name: "Talatal Ghar (Ahom Palace)", query: "Ahom Raja's Palace", ...AS("Sivasagar"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Vishnu Dol, Sivasagar", query: "Bishnudol Temple, Sibsagar", ...AS("Sivasagar"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Bishnupur Temples", query: "Bishnupur Temples", ...at("Bishnupur", "West Bengal", "Kolkata", "east"), ...ASI(20, 250), moods: ["insta"] },
  { name: "Metcalfe Hall", query: "Metcalfe Hall", ...at("Kolkata", "West Bengal", "Kolkata", "east"), ...ASI(20, 250), moods: ["hidden"] },

  // Goa
  { name: "Fort Aguada", query: "Upper Fort Aguada", ...at("Candolim", "Goa", "Goa", "goa"), ...ASI(20, 250), moods: ["golden"] },
  museum({ name: "Archaeological Museum, Old Goa", query: "Archaeological Site Museum, Old Goa", ...at("Old Goa", "Goa", "Goa", "goa"), ...ASI(10, 10) }),

  // North: Himachal, Haryana, Punjab, J&K and Ladakh
  { name: "Kangra Fort", query: "Kangra Fort", ...at("Kangra", "Himachal Pradesh", "Shimla", "north"), ...ASI(20, 250), moods: ["golden"] },
  { name: "Masrur Rock-cut Temples", query: "Rock-cut Temples and Sculptures, Masrur", ...at("Masrur", "Himachal Pradesh", "Shimla", "north"), ...ASI(20, 250), moods: ["hidden", "insta"] },
  { name: "Leh Palace", query: "Ancient Palace Leh", ...at("Leh", "Ladakh", "Leh", "north"), ...ASI(20, 250), moods: ["insta", "golden"] },
  { name: "Avantiswami Temple", query: "Avantiswami Temple", ...at("Avantipora", "Jammu & Kashmir", "Srinagar", "north"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Kiramchi Temples", query: "Group of temples, Kiramchi", ...at("Udhampur", "Jammu & Kashmir", "Srinagar", "north"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Ramnagar Palaces", query: "Ancient Palaces Attributed to Raja Suchet Singh, Ramnagar", ...at("Ramnagar", "Jammu & Kashmir", "Srinagar", "north"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Sheikh Chilli's Tomb", query: "Sheikh Chilli's Tomb, Thanesar", ...at("Kurukshetra", "Haryana", "Chandigarh", "north"), ...ASI(20, 250), moods: ["hidden"] },
  { name: "Suraj Kund", query: "Suraj Kund", ...at("Faridabad", "Haryana", "Chandigarh", "north"), ...ASI(20, 250) },
  museum({ name: "Archaeological Museum, Ropar", query: "Archaeological Site Museum, Ropar", ...at("Rupnagar", "Punjab", "Chandigarh", "north"), ...ASI(5, 100) }),

  // Shows, tours and walks
  { name: "Bino Red Fort Experience", query: "Bino Red Fort Experience", ...DELHI, categories: ["delhi", "experiences"], price: { INDIAN: 25, FOREIGN: 550 }, moods: ["night"] },
  { name: "Old Delhi Heritage Walk", query: "Old Delhi Heritage Walk", ...DELHI, categories: ["delhi", "experiences"], price: { INDIAN: 200, FOREIGN: 200 }, tip: "Lanes, food and stories of Old Delhi." },
  { name: "Light and Sound Show, Bengaluru", query: "Light and Sound Show", city: "Bengaluru", state: "Karnataka", categories: ["karnataka", "experiences"], price: { INDIAN: 600 }, moods: ["night"] },
  { name: "Bino Art Live", query: "Bino Art Live", city: "Mumbai", state: "Maharashtra", categories: ["experiences"] },
  { name: "Jaipur Pink City Heritage Walk", query: "Jaipur Pink City Heritage Walk", city: "Jaipur", state: "Rajasthan", searchCity: "Delhi", categories: ["experiences"], price: { INDIAN: 250 } },
  { name: "Day Trip to the Sundarbans", query: "Sundarbans", city: "Kolkata", state: "West Bengal", searchCity: "Delhi", categories: ["experiences"] },
  { name: "Park Street Highlights Walk", query: "Park Street", city: "Kolkata", state: "West Bengal", searchCity: "Delhi", categories: ["experiences"] },
  { name: "Kolkata Food Crawl", query: "Kolkata Food Crawl", city: "Kolkata", state: "West Bengal", searchCity: "Delhi", categories: ["experiences"] },
  { name: "Pub Crawl Kolkata", query: "Pub Crawl Kolkata", city: "Kolkata", state: "West Bengal", searchCity: "Delhi", categories: ["experiences"], moods: ["night"] },
];

const norm = (s: unknown) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Our entry for a seller's monument name ("Taj Mahal - Main Mausoleum" → the
 * Taj Mahal), for its photo, facts and moods; null when it isn't one of ours.
 */
export function findMonument(name: string): Monument | null {
  const n = norm(name);
  if (!n) return null;
  return (
    POPULAR_MONUMENTS.find((m) => norm(m.name) === n || norm(m.query) === n) ||
    POPULAR_MONUMENTS.find((m) => n.includes(norm(m.query)) || n.includes(norm(m.name))) ||
    null
  );
}

/** The monument's page address: "Taj Mahal" → "taj-mahal" (/monuments/taj-mahal). */
export const monumentSlug = (m: Pick<Monument, "name"> | null | undefined) =>
  String(m?.name || "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

/** The monument for a page address, or null. */
export const findBySlug = (slug: string): Monument | null => POPULAR_MONUMENTS.find((m) => monumentSlug(m) === slug) || null;

/** "Agra, Uttar Pradesh"; just "Delhi" where the city and state share a name. */
export const placeLabel = (m: Monument) => (norm(m.city) === norm(m.state) ? m.city : [m.city, m.state].filter(Boolean).join(", "));

/**
 * The city of a popular monument the customer typed ("red fort" → "Delhi").
 * Sellers answer by city, and a search without one goes to the server's
 * default city, where most monuments aren't listed.
 */
export function cityForMonument(name: string): string | null {
  const n = norm(name);
  if (!n) return null;
  const hit = POPULAR_MONUMENTS.find((m) =>
    [m.name, m.query].map(norm).some((k) => n.includes(k) || k.includes(n))
  );
  return hit ? hit.searchCity || hit.city : null;
}

export const MONUMENT_FAQS = [
  {
    q: "Are these official ASI tickets?",
    a: "Yes. Tickets are issued by authorised sellers on the ONDC network for Archaeological Survey of India (ASI) protected monuments, and are valid for entry at the gate.",
  },
  {
    q: "How do I enter the monument with my ticket?",
    a: "After booking you get a QR ticket instantly. Show it on your phone at the entry gate — no printout needed. You can find it any time under My Tickets.",
  },
  {
    q: "Why are Indian and foreign visitor prices different?",
    a: "ASI sets separate entry fees for Indian citizens (and SAARC/BIMSTEC visitors at many sites) and for foreign nationals. Pick the right nationality before searching — you may be asked for ID at the gate.",
  },
  {
    q: "Can I cancel my ticket?",
    a: "Cancellation depends on the seller's policy for that monument. Open the ticket from My Tickets to see whether it can be cancelled and what refund applies.",
  },
  {
    q: "Do children need a ticket?",
    a: "At most ASI monuments, children below 15 years enter free. The ticket options shown on the booking page reflect what the seller offers for that monument.",
  },
];
