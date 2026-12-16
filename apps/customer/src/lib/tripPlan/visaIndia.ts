// @ts-nocheck
// Ported from the website (prayana travel-ai-nextjs/utils/visaIndia.js, origin/main dd7ec0f2) — keep in step with it.
// Tourist-visa rules for Indian passport holders, by destination country code
// (emergencyContacts.countryCode). A hand-kept reference, not AI output: visa
// rules change, so every row links to the official site and the guide says to
// confirm there. A country that isn't listed gets no visa row rather than a
// guess. Review this table when a destination changes its policy.

const SCHENGEN_URL = "https://home-affairs.ec.europa.eu/policies/schengen-borders-and-visa/visa-policy_en";
const SCHENGEN = { need: "visa", title: "Schengen visa needed", detail: "Apply 3–6 weeks ahead; it covers the whole Schengen area.", url: SCHENGEN_URL };

// need: "none" | "on-arrival" | "online" (e-visa / ETA / pre-registration) | "visa"
const RULES = {
  FR: SCHENGEN, DE: SCHENGEN, IT: SCHENGEN, ES: SCHENGEN, PT: SCHENGEN, NL: SCHENGEN, BE: SCHENGEN, LU: SCHENGEN,
  AT: SCHENGEN, CH: SCHENGEN, LI: SCHENGEN, GR: SCHENGEN, HU: SCHENGEN, CZ: SCHENGEN, SK: SCHENGEN, SI: SCHENGEN,
  PL: SCHENGEN, HR: SCHENGEN, SE: SCHENGEN, NO: SCHENGEN, DK: SCHENGEN, FI: SCHENGEN, IS: SCHENGEN, MT: SCHENGEN,
  EE: SCHENGEN, LV: SCHENGEN, LT: SCHENGEN, RO: SCHENGEN, BG: SCHENGEN,
  GB: { need: "visa", title: "UK visitor visa needed", detail: "Apply about 3 weeks ahead.", url: "https://www.gov.uk/standard-visitor" },
  IE: { need: "visa", title: "Irish visa needed", detail: "A UK visa doesn't cover Ireland, except under the BIVS scheme.", url: "https://www.irishimmigration.ie/coming-to-visit-ireland/" },
  US: { need: "visa", title: "US B1/B2 visa needed", detail: "Interview waits can run months — apply early.", url: "https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visitor.html" },
  CA: { need: "visa", title: "Canadian visitor visa needed", detail: "Apply online; biometrics required.", url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/visit-canada.html" },
  AU: { need: "visa", title: "Australian visitor visa needed", detail: "Visitor visa (subclass 600), applied for online.", url: "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/visitor-600" },
  NZ: { need: "visa", title: "NZ visitor visa needed", detail: "Applied for online.", url: "https://www.immigration.govt.nz/new-zealand-visas/visas/visa/visitor-visa" },
  JP: { need: "visa", title: "Japan visa needed", detail: "An eVisa can be applied for online.", url: "https://www.mofa.go.jp/j_info/visit/visa/index.html" },
  KR: { need: "visa", title: "Korean visa needed", detail: "Apply through the Korean visa centre.", url: "https://www.visa.go.kr" },
  CN: { need: "visa", title: "Chinese visa needed", detail: "Apply through the Chinese visa centre.", url: "https://www.visaforchina.cn" },
  SG: { need: "visa", title: "Singapore visa needed", detail: "Apply through an authorised agent; e-visa issued.", url: "https://www.ica.gov.sg/enter-transit-depart/entering-singapore/visa_requirements" },
  TW: { need: "online", title: "Taiwan visa needed", detail: "An eVisa can be applied for online.", url: "https://visawebapp.boca.gov.tw" },
  HK: { need: "online", title: "No visa — pre-register online", detail: "Visa-free for 14 days after online Pre-arrival Registration.", url: "https://www.immd.gov.hk/eng/services/visas/pre-arrival_registration_for_indian_nationals.html" },
  MY: { need: "none", title: "Visa-free for 30 days", detail: "Fill the MDAC arrival card online within 3 days of arriving.", url: "https://imigresen-online.imi.gov.my/mdac/main" },
  TH: { need: "none", title: "Visa-free for short stays", detail: "Fill the TDAC arrival card online within 3 days of arriving.", url: "https://tdac.immigration.go.th" },
  VN: { need: "online", title: "E-visa needed", detail: "Apply online about a week ahead.", url: "https://evisa.gov.vn" },
  ID: { need: "on-arrival", title: "Visa on arrival (30 days)", detail: "Or buy the e-VOA online before you fly.", url: "https://evisa.imigrasi.go.id" },
  PH: { need: "none", title: "Visa-free for 14 days", detail: "Register on eTravel within 3 days of arriving.", url: "https://etravel.gov.ph" },
  KH: { need: "online", title: "E-visa or visa on arrival", detail: "The e-visa is applied for online.", url: "https://www.evisa.gov.kh" },
  LA: { need: "online", title: "E-visa or visa on arrival", detail: "The e-visa is applied for online.", url: "https://laoevisa.gov.la" },
  LK: { need: "online", title: "ETA needed", detail: "Apply for the Electronic Travel Authorisation online.", url: "https://www.eta.gov.lk" },
  MV: { need: "on-arrival", title: "Free visa on arrival (30 days)", detail: "File the IMUGA traveller declaration online before you fly.", url: "https://imuga.immigration.gov.mv" },
  NP: { need: "none", title: "No visa needed", detail: "Carry your passport or voter ID.", url: "https://www.immigration.gov.np" },
  BT: { need: "none", title: "No visa needed", detail: "An entry permit is issued at the border; the daily SDF applies.", url: "https://www.bhutan.travel" },
  AE: { need: "online", title: "UAE visa needed", detail: "E-visa through your airline or an agent; on arrival only with a valid US visa or UK/EU residence.", url: "https://u.ae/en/information-and-services/visa-and-emirates-id" },
  QA: { need: "none", title: "Visa-free for 30 days", detail: "With a confirmed hotel booking and return ticket.", url: "https://www.visitqatar.com/intl-en/practical-info/visas" },
  SA: { need: "visa", title: "Saudi visa needed", detail: "E-visa only if you hold a valid US, UK or Schengen visa.", url: "https://visa.visitsaudi.com" },
  TR: { need: "visa", title: "Turkish visa needed", detail: "E-visa only with a valid US, UK, Schengen or Irish visa; otherwise apply at the consulate.", url: "https://www.evisa.gov.tr" },
  GE: { need: "online", title: "E-visa needed", detail: "Visa-free instead if you hold a valid US, UK or Schengen visa.", url: "https://www.evisa.gov.ge" },
  AZ: { need: "online", title: "E-visa needed", detail: "Apply on the ASAN visa portal.", url: "https://evisa.gov.az" },
  KZ: { need: "none", title: "Visa-free for 14 days", detail: null, url: "https://www.gov.kz/memleket/entities/mfa" },
  RU: { need: "online", title: "E-visa needed", detail: "The unified e-visa is applied for online.", url: "https://evisa.kdmid.ru" },
  EG: { need: "online", title: "E-visa needed", detail: "Apply online before you fly.", url: "https://www.visa2egypt.gov.eg" },
  KE: { need: "online", title: "eTA needed", detail: "Apply for the Electronic Travel Authorisation online.", url: "https://www.etakenya.go.ke" },
  MU: { need: "none", title: "Visa-free on arrival", detail: "Stays up to 90 days.", url: "https://passport.govmu.org" },
  SC: { need: "online", title: "No visa — travel authorisation", detail: "Apply for the Seychelles Travel Authorisation online.", url: "https://seychelles.govtas.com" },
  ZA: { need: "visa", title: "South African visa needed", detail: "An e-visa can be applied for online.", url: "https://www.dha.gov.za" },
  MX: { need: "visa", title: "Mexican visa needed", detail: "Not needed with a valid US, UK, Schengen, Canadian or Japanese visa.", url: "https://consulmex.sre.gob.mx" },
  BR: { need: "visa", title: "Brazilian visa needed", detail: "Apply through the Brazilian visa centre.", url: "https://www.gov.br/mre/en" },
  FJ: { need: "on-arrival", title: "Free visa on arrival", detail: "Stays up to 4 months.", url: "https://www.immigration.gov.fj" },
};

/** The rule for an Indian passport holder visiting `countryCode`, or null. */
export function visaForIndians(countryCode) {
  return RULES[String(countryCode || "").toUpperCase()] || null;
}
