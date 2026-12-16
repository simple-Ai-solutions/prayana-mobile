// @ts-nocheck
// Ported from the website (prayana travel-ai-nextjs/utils/countryEssentials.js, origin/main dd7ec0f2) — keep in step with it.
// Fixed facts about a destination country for the guide's "Before you go"
// list: plug types and voltage, the time zone, and a few words of the local
// language. Keyed by ISO country code (emergencyContacts.countryCode). These
// are reference tables, not AI output — a country that isn't listed simply
// gets no row.

// IEC plug types and mains voltage.
const PLUGS = {
  IN: ["CDM", 230], NP: ["CDM", 230], BT: ["DFG", 230], LK: ["DG", 230], MV: ["DG", 230], BD: ["CDGK", 220], PK: ["CD", 230],
  FR: ["CE", 230], BE: ["CE", 230], DE: ["CF", 230], AT: ["CF", 230], NL: ["CF", 230], ES: ["CF", 230], PT: ["CF", 230],
  IT: ["CFL", 230], CH: ["CJ", 230], GR: ["CF", 230], HU: ["CF", 230], CZ: ["CE", 230], SK: ["CE", 230], PL: ["CE", 230],
  HR: ["CF", 230], SI: ["CF", 230], SE: ["CF", 230], NO: ["CF", 230], FI: ["CF", 230], DK: ["CEFK", 230], IS: ["CF", 230],
  RO: ["CF", 230], BG: ["CF", 230], TR: ["CF", 230], RU: ["CF", 220], GE: ["CF", 220], AM: ["CF", 230], AZ: ["CF", 220],
  UZ: ["CF", 220], KZ: ["CF", 220], GB: ["G", 230], IE: ["G", 230], MT: ["G", 230], CY: ["G", 240],
  AE: ["G", 230], QA: ["G", 240], SA: ["G", 230], OM: ["G", 240], BH: ["G", 230], KW: ["G", 240], JO: ["BCDFGJ", 230],
  IL: ["CHM", 230], EG: ["CF", 220], MA: ["CE", 220], KE: ["G", 240], TZ: ["DG", 230], ZA: ["CDMN", 230], MU: ["CG", 230],
  SC: ["G", 240], SG: ["G", 230], MY: ["G", 240], HK: ["G", 220], TH: ["ABCO", 230], VN: ["AC", 220], KH: ["ACG", 230],
  LA: ["ABCEF", 230], MM: ["CDFG", 230], ID: ["CF", 230], PH: ["ABC", 220], JP: ["AB", 100], KR: ["CF", 220],
  CN: ["ACI", 220], TW: ["AB", 110], US: ["AB", 120], CA: ["AB", 120], MX: ["AB", 127], BR: ["CN", 127],
  AU: ["I", 230], NZ: ["I", 230], FJ: ["I", 240],
};

// The main tourist time zone; for countries spanning several, the city wins.
const ZONES = {
  IN: "Asia/Kolkata", NP: "Asia/Kathmandu", BT: "Asia/Thimphu", LK: "Asia/Colombo", MV: "Indian/Maldives", BD: "Asia/Dhaka",
  PK: "Asia/Karachi", FR: "Europe/Paris", BE: "Europe/Brussels", DE: "Europe/Berlin", AT: "Europe/Vienna",
  NL: "Europe/Amsterdam", ES: "Europe/Madrid", PT: "Europe/Lisbon", IT: "Europe/Rome", CH: "Europe/Zurich",
  GR: "Europe/Athens", HU: "Europe/Budapest", CZ: "Europe/Prague", SK: "Europe/Bratislava", PL: "Europe/Warsaw",
  HR: "Europe/Zagreb", SI: "Europe/Ljubljana", SE: "Europe/Stockholm", NO: "Europe/Oslo", FI: "Europe/Helsinki",
  DK: "Europe/Copenhagen", IS: "Atlantic/Reykjavik", RO: "Europe/Bucharest", BG: "Europe/Sofia", TR: "Europe/Istanbul",
  RU: "Europe/Moscow", GE: "Asia/Tbilisi", AM: "Asia/Yerevan", AZ: "Asia/Baku", UZ: "Asia/Tashkent", KZ: "Asia/Almaty",
  GB: "Europe/London", IE: "Europe/Dublin", MT: "Europe/Malta", CY: "Asia/Nicosia", AE: "Asia/Dubai", QA: "Asia/Qatar",
  SA: "Asia/Riyadh", OM: "Asia/Muscat", BH: "Asia/Bahrain", KW: "Asia/Kuwait", JO: "Asia/Amman", IL: "Asia/Jerusalem",
  EG: "Africa/Cairo", MA: "Africa/Casablanca", KE: "Africa/Nairobi", TZ: "Africa/Dar_es_Salaam", ZA: "Africa/Johannesburg",
  MU: "Indian/Mauritius", SC: "Indian/Mahe", SG: "Asia/Singapore", MY: "Asia/Kuala_Lumpur", HK: "Asia/Hong_Kong",
  TH: "Asia/Bangkok", VN: "Asia/Ho_Chi_Minh", KH: "Asia/Phnom_Penh", LA: "Asia/Vientiane", MM: "Asia/Yangon",
  ID: "Asia/Jakarta", PH: "Asia/Manila", JP: "Asia/Tokyo", KR: "Asia/Seoul", CN: "Asia/Shanghai", TW: "Asia/Taipei",
  NZ: "Pacific/Auckland", FJ: "Pacific/Fiji", MX: "America/Mexico_City", BR: "America/Sao_Paulo", AU: "Australia/Sydney",
};
const CITY_ZONES = [
  [/bali|lombok|ubud|seminyak|kuta|nusa/i, "Asia/Makassar"],
  [/perth/i, "Australia/Perth"], [/adelaide/i, "Australia/Adelaide"], [/brisbane|gold coast|cairns/i, "Australia/Brisbane"],
  [/melbourne/i, "Australia/Melbourne"], [/darwin/i, "Australia/Darwin"],
  [/new york|boston|washington|miami|orlando|atlanta|philadelphia/i, "America/New_York"],
  [/chicago|new orleans|dallas|houston|austin/i, "America/Chicago"], [/denver/i, "America/Denver"],
  [/los angeles|san francisco|las vegas|seattle|san diego/i, "America/Los_Angeles"], [/honolulu|hawaii/i, "Pacific/Honolulu"],
  [/toronto|montreal|ottawa|quebec/i, "America/Toronto"], [/vancouver|victoria|whistler/i, "America/Vancouver"],
  [/cancun|tulum|playa del carmen/i, "America/Cancun"],
];

// Hello, thank you, please — the three that buy the most goodwill.
const PHRASES = {
  fr: [["Bonjour", "bohn-ZHOOR", "Hello"], ["Merci", "mehr-SEE", "Thank you"], ["S'il vous plaît", "seel voo PLEH", "Please"]],
  es: [["Hola", "OH-lah", "Hello"], ["Gracias", "GRAH-syahs", "Thank you"], ["Por favor", "por fah-VOR", "Please"]],
  it: [["Buongiorno", "bwon-JOR-noh", "Hello"], ["Grazie", "GRAHT-see-eh", "Thank you"], ["Per favore", "pehr fah-VOH-reh", "Please"]],
  de: [["Hallo", "HAH-loh", "Hello"], ["Danke", "DAHN-keh", "Thank you"], ["Bitte", "BIT-teh", "Please"]],
  pt: [["Olá", "oh-LAH", "Hello"], ["Obrigado / Obrigada", "oh-bree-GAH-doo", "Thank you"], ["Por favor", "poor fah-VOR", "Please"]],
  nl: [["Hallo", "HAH-loh", "Hello"], ["Dank je wel", "DAHNK yuh vel", "Thank you"], ["Alstublieft", "ahl-stoo-BLEEFT", "Please"]],
  hu: [["Szia", "SEE-yah", "Hi"], ["Köszönöm", "KUH-suh-nuhm", "Thank you"], ["Kérem", "KAY-rem", "Please"]],
  cs: [["Dobrý den", "DOH-bree den", "Hello"], ["Děkuji", "DYEH-koo-yee", "Thank you"], ["Prosím", "PROH-seem", "Please"]],
  sk: [["Dobrý deň", "DOH-bree dyen", "Hello"], ["Ďakujem", "DYAH-koo-yem", "Thank you"], ["Prosím", "PROH-seem", "Please"]],
  pl: [["Dzień dobry", "jen DOB-ry", "Hello"], ["Dziękuję", "jen-KOO-yeh", "Thank you"], ["Proszę", "PRO-sheh", "Please"]],
  hr: [["Bok", "bohk", "Hi"], ["Hvala", "HVAH-lah", "Thank you"], ["Molim", "MOH-leem", "Please"]],
  el: [["Yia sas", "YAH-sas", "Hello"], ["Efcharistó", "ef-ha-ree-STO", "Thank you"], ["Parakaló", "pa-ra-ka-LO", "Please"]],
  tr: [["Merhaba", "MEHR-hah-bah", "Hello"], ["Teşekkürler", "teh-shek-kur-LER", "Thank you"], ["Lütfen", "LUT-fen", "Please"]],
  ru: [["Zdravstvuyte", "ZDRAST-vooy-tyeh", "Hello"], ["Spasibo", "spah-SEE-bah", "Thank you"], ["Pozhaluysta", "pah-ZHAH-loo-stah", "Please"]],
  ka: [["Gamarjoba", "gah-mar-JOH-bah", "Hello"], ["Madloba", "mahd-LOH-bah", "Thank you"], ["Tu sheidzleba", "too shey-dzleh-bah", "Please"]],
  sv: [["Hej", "hey", "Hello"], ["Tack", "tahk", "Thank you"], ["Snälla", "SNEL-lah", "Please"]],
  da: [["Hej", "hai", "Hello"], ["Tak", "tahk", "Thank you"], ["Vær så venlig", "vair so VEN-lee", "Please"]],
  no: [["Hei", "hai", "Hello"], ["Takk", "tahk", "Thank you"], ["Vær så snill", "vair so SNIL", "Please"]],
  fi: [["Moi", "moy", "Hi"], ["Kiitos", "KEE-tos", "Thank you"], ["Ole hyvä", "OH-leh HÜ-vah", "Please"]],
  is: [["Halló", "HAHL-loh", "Hello"], ["Takk", "tahk", "Thank you"], ["Gjörðu svo vel", "GYUR-thoo svoh vel", "Please"]],
  ar: [["Marhaba", "MAR-ha-ba", "Hello"], ["Shukran", "SHOOK-ran", "Thank you"], ["Min fadlak", "min FAD-lak", "Please"]],
  he: [["Shalom", "shah-LOHM", "Hello"], ["Toda", "toh-DAH", "Thank you"], ["Bevakasha", "beh-vah-kah-SHAH", "Please"]],
  ja: [["Konnichiwa", "kon-NEE-chee-wah", "Hello"], ["Arigatō", "ah-ree-GAH-toh", "Thank you"], ["Sumimasen", "soo-mee-mah-sen", "Excuse me"]],
  ko: [["Annyeonghaseyo", "ahn-nyong-ha-SAY-yo", "Hello"], ["Gamsahamnida", "gahm-sah-HAHM-nee-dah", "Thank you"], ["Jeogiyo", "JUH-gee-yo", "Excuse me"]],
  zh: [["Nǐ hǎo", "nee how", "Hello"], ["Xièxie", "shyeh-shyeh", "Thank you"], ["Qǐng", "ching", "Please"]],
  th: [["Sawasdee krub / ka", "sah-wah-DEE", "Hello"], ["Khob khun krub / ka", "kop KOON", "Thank you"], ["Mai pen rai", "my pen RYE", "No worries"]],
  vi: [["Xin chào", "sin chow", "Hello"], ["Cảm ơn", "gahm uhn", "Thank you"], ["Xin lỗi", "sin loy", "Sorry"]],
  id: [["Halo", "HAH-loh", "Hello"], ["Terima kasih", "teh-REE-mah KAH-see", "Thank you"], ["Tolong", "TOH-long", "Please"]],
  ms: [["Helo", "HEH-loh", "Hello"], ["Terima kasih", "teh-REE-mah KAH-see", "Thank you"], ["Tolong", "TOH-long", "Please"]],
  km: [["Suostei", "SUOS-day", "Hello"], ["Arkoun", "ar-KOON", "Thank you"], ["Som", "sohm", "Please"]],
  ne: [["Namaste", "nah-mah-STAY", "Hello"], ["Dhanyabad", "dhun-yuh-BAHD", "Thank you"], ["Kripaya", "kri-pah-YAH", "Please"]],
  si: [["Ayubowan", "ah-yu-BOH-wahn", "Hello"], ["Istuti", "is-TOO-tee", "Thank you"], ["Karunakara", "kah-ru-nah-KAH-rah", "Please"]],
};
const LANGUAGE = {
  FR: "fr", BE: "fr", MA: "fr", ES: "es", MX: "es", AR: "es", CL: "es", PE: "es", CO: "es", IT: "it", DE: "de", AT: "de", CH: "de",
  PT: "pt", BR: "pt", NL: "nl", HU: "hu", CZ: "cs", SK: "sk", PL: "pl", HR: "hr", GR: "el", CY: "el", TR: "tr", RU: "ru",
  GE: "ka", SE: "sv", DK: "da", NO: "no", FI: "fi", IS: "is", AE: "ar", SA: "ar", QA: "ar", OM: "ar", BH: "ar", KW: "ar",
  JO: "ar", EG: "ar", IL: "he", JP: "ja", KR: "ko", CN: "zh", TW: "zh", TH: "th", VN: "vi", ID: "id", MY: "ms", KH: "km",
  NP: "ne", LK: "si",
};

/** { types: ["C","E"], volts: 230 } or null */
export function plugsFor(countryCode) {
  const p = PLUGS[String(countryCode || "").toUpperCase()];
  return p ? { types: p[0].split(""), volts: p[1] } : null;
}

/** The plug row's advice for an Indian traveller (home plugs C/D/M, 230V). */
export function plugAdvice(countryCode, fromIndia = true) {
  const p = plugsFor(countryCode);
  if (!p) return null;
  const types = `Type ${p.types.join("/")} · ${p.volts}V`;
  if (!fromIndia) return { title: types, detail: null };
  if (String(countryCode).toUpperCase() === "IN") return null;
  const lowVolt = p.volts < 200 ? " Check chargers say 100–240V." : "";
  if (p.types.includes("C")) return { title: types, detail: `Your 2-pin plugs fit; 3-pin ones need an adapter.${lowVolt}` };
  if (p.types.includes("D") || p.types.includes("M")) return { title: types, detail: `Indian 3-pin plugs fit some sockets; carry a universal adapter.${lowVolt}` };
  return { title: types, detail: `Bring a type ${p.types[0]} adapter.${lowVolt}` };
}

export function timeZoneFor(countryCode, destination = "") {
  const city = CITY_ZONES.find(([re]) => re.test(destination || ""));
  return city ? city[1] : ZONES[String(countryCode || "").toUpperCase()] || null;
}

// Minutes east of UTC for a time zone, right now (so summer time counts).
function offsetMinutes(timeZone, at = new Date()) {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
      .formatToParts(at)
      .find((x) => x.type === "timeZoneName")?.value;
    const m = String(part || "").match(/GMT([+-])(\d{2}):?(\d{2})?/);
    if (!m) return 0; // "GMT" alone is UTC
    return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] || 0));
  } catch {
    return null;
  }
}

/**
 * The destination's clock against the viewer's: { label: "3 h 30 min behind
 * you", localTime: "9:41 AM" } — or null without a known zone.
 */
export function timeDifference(countryCode, destination, homeZone) {
  const zone = timeZoneFor(countryCode, destination);
  if (!zone) return null;
  let home = homeZone;
  try {
    home = home || Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return null;
  }
  const there = offsetMinutes(zone);
  const here = offsetMinutes(home);
  if (there == null || here == null) return null;
  const diff = there - here;
  const abs = Math.abs(diff);
  const span = `${Math.floor(abs / 60) ? `${Math.floor(abs / 60)} h` : ""}${abs % 60 ? ` ${abs % 60} min` : ""}`.trim();
  let localTime = null;
  try {
    localTime = new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(new Date());
  } catch {}
  return { label: diff === 0 ? "Same time as you" : `${span} ${diff < 0 ? "behind" : "ahead of"} you`, localTime };
}

/** [[phrase, say it, meaning]] for the country's language, or null. */
export function phrasesFor(countryCode) {
  return PHRASES[LANGUAGE[String(countryCode || "").toUpperCase()]] || null;
}
