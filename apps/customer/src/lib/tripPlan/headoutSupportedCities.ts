// @ts-nocheck
// Ported from the website (prayana travel-ai-nextjs/utils/headoutSupportedCities.js, origin/main) — keep in step with it.
// Headout city allowlists.
//
// FEATURED_CITIES: curated metros shown as filter chips on the homepage rail,
// Quick Plan, and /global-experiences. Keep this list short and marketable.
//
// SUPPORTED_CITIES: broader set used by matchHeadoutCity() — this is what the
// Day Planner checks when deciding whether to surface a "Verified Experiences"
// block for a given trip destination. Headout's catalog covers 100+ metros
// globally; we list the commonly-booked ones below and the matcher resolves
// aliases ("NYC", "New York City", "Roma") to the canonical name.

export const FEATURED_CITIES = [
  { code: "DUBAI",      name: "Dubai",      country: "United Arab Emirates", emoji: "🇦🇪" },
  { code: "PARIS",      name: "Paris",      country: "France",              emoji: "🇫🇷" },
  { code: "LONDON",     name: "London",     country: "United Kingdom",      emoji: "🇬🇧" },
  { code: "NEW_YORK",   name: "New York",   country: "United States",       emoji: "🇺🇸" },
  { code: "ROME",       name: "Rome",       country: "Italy",               emoji: "🇮🇹" },
  { code: "BARCELONA",  name: "Barcelona",  country: "Spain",               emoji: "🇪🇸" },
  { code: "SINGAPORE",  name: "Singapore",  country: "Singapore",           emoji: "🇸🇬" },
  { code: "BANGKOK",    name: "Bangkok",    country: "Thailand",            emoji: "🇹🇭" },
  { code: "ISTANBUL",   name: "Istanbul",   country: "Turkey",              emoji: "🇹🇷" },
  { code: "TOKYO",      name: "Tokyo",      country: "Japan",               emoji: "🇯🇵" },
  { code: "AMSTERDAM",  name: "Amsterdam",  country: "Netherlands",         emoji: "🇳🇱" },
  { code: "LAS_VEGAS",  name: "Las Vegas",  country: "United States",       emoji: "🇺🇸" },
];

export const SUPPORTED_CITIES = [
  ...FEATURED_CITIES,
  // Asia
  { code: "PATTAYA",      name: "Pattaya",       country: "Thailand",    emoji: "🇹🇭" },
  { code: "PHUKET",       name: "Phuket",        country: "Thailand",    emoji: "🇹🇭" },
  { code: "KRABI",        name: "Krabi",         country: "Thailand",    emoji: "🇹🇭" },
  { code: "CHIANG_MAI",   name: "Chiang Mai",    country: "Thailand",    emoji: "🇹🇭", aliases: ["chiang mai", "chiangmai"] },
  { code: "BALI",         name: "Bali",          country: "Indonesia",   emoji: "🇮🇩", aliases: ["bali", "denpasar", "ubud"] },
  { code: "JAKARTA",      name: "Jakarta",       country: "Indonesia",   emoji: "🇮🇩" },
  { code: "KUALA_LUMPUR", name: "Kuala Lumpur",  country: "Malaysia",    emoji: "🇲🇾", aliases: ["kuala lumpur", "kl"] },
  { code: "LANGKAWI",     name: "Langkawi",      country: "Malaysia",    emoji: "🇲🇾" },
  { code: "HONG_KONG",    name: "Hong Kong",     country: "Hong Kong",   emoji: "🇭🇰", aliases: ["hong kong", "hongkong"] },
  { code: "MACAU",        name: "Macau",         country: "Macau",       emoji: "🇲🇴", aliases: ["macau", "macao"] },
  { code: "SEOUL",        name: "Seoul",         country: "South Korea", emoji: "🇰🇷" },
  { code: "BUSAN",        name: "Busan",         country: "South Korea", emoji: "🇰🇷" },
  { code: "KYOTO",        name: "Kyoto",         country: "Japan",       emoji: "🇯🇵" },
  { code: "OSAKA",        name: "Osaka",         country: "Japan",       emoji: "🇯🇵" },
  { code: "HANOI",        name: "Hanoi",         country: "Vietnam",     emoji: "🇻🇳" },
  { code: "HO_CHI_MINH",  name: "Ho Chi Minh",   country: "Vietnam",     emoji: "🇻🇳", aliases: ["ho chi minh", "saigon", "hcmc"] },
  { code: "SIEM_REAP",    name: "Siem Reap",     country: "Cambodia",    emoji: "🇰🇭" },
  { code: "COLOMBO",      name: "Colombo",       country: "Sri Lanka",   emoji: "🇱🇰" },
  { code: "MALE",         name: "Maldives",      country: "Maldives",    emoji: "🇲🇻", aliases: ["maldives", "male", "malé"] },
  // India
  { code: "MUMBAI",       name: "Mumbai",        country: "India",       emoji: "🇮🇳", aliases: ["mumbai", "bombay"] },
  { code: "DELHI",        name: "Delhi",         country: "India",       emoji: "🇮🇳", aliases: ["delhi", "new delhi"] },
  { code: "BENGALURU",    name: "Bengaluru",     country: "India",       emoji: "🇮🇳", aliases: ["bengaluru", "bangalore"] },
  { code: "JAIPUR",       name: "Jaipur",        country: "India",       emoji: "🇮🇳" },
  { code: "AGRA",         name: "Agra",          country: "India",       emoji: "🇮🇳" },
  { code: "GOA",          name: "Goa",           country: "India",       emoji: "🇮🇳" },
  { code: "KOLKATA",      name: "Kolkata",       country: "India",       emoji: "🇮🇳", aliases: ["kolkata", "calcutta"] },
  { code: "CHENNAI",      name: "Chennai",       country: "India",       emoji: "🇮🇳", aliases: ["chennai", "madras"] },
  { code: "HYDERABAD",    name: "Hyderabad",     country: "India",       emoji: "🇮🇳" },
  { code: "UDAIPUR",      name: "Udaipur",       country: "India",       emoji: "🇮🇳" },
  { code: "JODHPUR",      name: "Jodhpur",       country: "India",       emoji: "🇮🇳" },
  { code: "KOCHI",        name: "Kochi",         country: "India",       emoji: "🇮🇳", aliases: ["kochi", "cochin"] },
  // Middle East
  { code: "ABU_DHABI",    name: "Abu Dhabi",     country: "United Arab Emirates", emoji: "🇦🇪", aliases: ["abu dhabi", "abudhabi"] },
  { code: "DOHA",         name: "Doha",          country: "Qatar",        emoji: "🇶🇦" },
  { code: "RIYADH",       name: "Riyadh",        country: "Saudi Arabia", emoji: "🇸🇦" },
  { code: "JERUSALEM",    name: "Jerusalem",     country: "Israel",       emoji: "🇮🇱" },
  // Europe
  { code: "PRAGUE",       name: "Prague",        country: "Czech Republic", emoji: "🇨🇿", aliases: ["prague", "praha"] },
  { code: "BERLIN",       name: "Berlin",        country: "Germany",      emoji: "🇩🇪" },
  { code: "MUNICH",       name: "Munich",        country: "Germany",      emoji: "🇩🇪", aliases: ["munich", "münchen"] },
  { code: "VIENNA",       name: "Vienna",        country: "Austria",      emoji: "🇦🇹", aliases: ["vienna", "wien"] },
  { code: "BUDAPEST",     name: "Budapest",      country: "Hungary",      emoji: "🇭🇺" },
  { code: "VENICE",       name: "Venice",        country: "Italy",        emoji: "🇮🇹", aliases: ["venice", "venezia"] },
  { code: "FLORENCE",     name: "Florence",      country: "Italy",        emoji: "🇮🇹", aliases: ["florence", "firenze"] },
  { code: "MILAN",        name: "Milan",         country: "Italy",        emoji: "🇮🇹", aliases: ["milan", "milano"] },
  { code: "NAPLES",       name: "Naples",        country: "Italy",        emoji: "🇮🇹", aliases: ["naples", "napoli"] },
  { code: "MADRID",       name: "Madrid",        country: "Spain",        emoji: "🇪🇸" },
  { code: "SEVILLE",      name: "Seville",       country: "Spain",        emoji: "🇪🇸", aliases: ["seville", "sevilla"] },
  { code: "LISBON",       name: "Lisbon",        country: "Portugal",     emoji: "🇵🇹", aliases: ["lisbon", "lisboa"] },
  { code: "PORTO",        name: "Porto",         country: "Portugal",     emoji: "🇵🇹" },
  { code: "ATHENS",       name: "Athens",        country: "Greece",       emoji: "🇬🇷" },
  { code: "SANTORINI",    name: "Santorini",     country: "Greece",       emoji: "🇬🇷" },
  { code: "MYKONOS",      name: "Mykonos",       country: "Greece",       emoji: "🇬🇷" },
  { code: "DUBLIN",       name: "Dublin",        country: "Ireland",      emoji: "🇮🇪" },
  { code: "EDINBURGH",    name: "Edinburgh",     country: "United Kingdom", emoji: "🇬🇧" },
  { code: "COPENHAGEN",   name: "Copenhagen",    country: "Denmark",      emoji: "🇩🇰" },
  { code: "STOCKHOLM",    name: "Stockholm",     country: "Sweden",       emoji: "🇸🇪" },
  { code: "REYKJAVIK",    name: "Reykjavik",     country: "Iceland",      emoji: "🇮🇸" },
  // Africa
  { code: "CAIRO",        name: "Cairo",         country: "Egypt",        emoji: "🇪🇬" },
  { code: "MARRAKECH",    name: "Marrakech",     country: "Morocco",      emoji: "🇲🇦", aliases: ["marrakech", "marrakesh"] },
  { code: "CAPETOWN",     name: "Cape Town",     country: "South Africa", emoji: "🇿🇦", aliases: ["cape town", "capetown"] },
  { code: "NAIROBI",      name: "Nairobi",       country: "Kenya",        emoji: "🇰🇪" },
  // Oceania
  { code: "SYDNEY",       name: "Sydney",        country: "Australia",    emoji: "🇦🇺" },
  { code: "MELBOURNE",    name: "Melbourne",     country: "Australia",    emoji: "🇦🇺" },
  { code: "AUCKLAND",     name: "Auckland",      country: "New Zealand",  emoji: "🇳🇿" },
  { code: "QUEENSTOWN",   name: "Queenstown",    country: "New Zealand",  emoji: "🇳🇿" },
  // Americas
  { code: "LOS_ANGELES",  name: "Los Angeles",   country: "United States", emoji: "🇺🇸", aliases: ["los angeles", "la"] },
  { code: "SAN_FRANCISCO",name: "San Francisco", country: "United States", emoji: "🇺🇸", aliases: ["san francisco", "sf"] },
  { code: "MIAMI",        name: "Miami",         country: "United States", emoji: "🇺🇸" },
  { code: "CHICAGO",      name: "Chicago",       country: "United States", emoji: "🇺🇸" },
  { code: "ORLANDO",      name: "Orlando",       country: "United States", emoji: "🇺🇸" },
  { code: "BOSTON",       name: "Boston",        country: "United States", emoji: "🇺🇸" },
  { code: "WASHINGTON",   name: "Washington DC", country: "United States", emoji: "🇺🇸", aliases: ["washington", "washington dc", "dc"] },
  { code: "TORONTO",      name: "Toronto",       country: "Canada",       emoji: "🇨🇦" },
  { code: "VANCOUVER",    name: "Vancouver",     country: "Canada",       emoji: "🇨🇦" },
  { code: "CANCUN",       name: "Cancun",        country: "Mexico",       emoji: "🇲🇽", aliases: ["cancun", "cancún"] },
  { code: "MEXICO_CITY",  name: "Mexico City",   country: "Mexico",       emoji: "🇲🇽", aliases: ["mexico city", "cdmx"] },
  { code: "RIO",          name: "Rio de Janeiro",country: "Brazil",       emoji: "🇧🇷", aliases: ["rio", "rio de janeiro"] },
  { code: "BUENOS_AIRES", name: "Buenos Aires",  country: "Brazil",       emoji: "🇦🇷" },
];

// Backwards-compatible export — older imports used HEADOUT_CITIES.
export const HEADOUT_CITIES = FEATURED_CITIES;

const normalize = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();

// Build a lookup from every alias to its canonical city.
const ALIAS_INDEX = (() => {
  const idx = new Map();
  for (const city of SUPPORTED_CITIES) {
    const aliases = city.aliases && city.aliases.length
      ? city.aliases
      : [city.name];
    for (const alias of aliases) {
      idx.set(normalize(alias), city);
    }
  }
  return idx;
})();

// Returns { code, name, emoji } if the destination matches any supported city,
// else null. Accepts forms like "Paris, France", "New York City", "NYC",
// "paris", "Cancún".
export function matchHeadoutCity(destinationName) {
  const n = normalize(destinationName);
  if (!n) return null;

  // Exact alias match
  const direct = ALIAS_INDEX.get(n);
  if (direct) return pick(direct);

  // Prefix match: "paris, france" -> "paris"
  for (const [alias, city] of ALIAS_INDEX) {
    if (n.startsWith(`${alias},`) || n.startsWith(`${alias} `)) {
      return pick(city);
    }
  }
  return null;
}

function pick({ code, name, emoji }) {
  return { code, name, emoji };
}
