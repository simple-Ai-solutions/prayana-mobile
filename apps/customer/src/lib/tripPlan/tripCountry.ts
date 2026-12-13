// @ts-nocheck
// Ported from the website (prayana travel-ai-nextjs/utils/tripCountry.js, origin/main) — keep in step with it.
// utils/tripCountry.js - Which country a typed place is in, so the trip planner
// can tell a road trip from one that has to fly (Bangalore → Thailand).

import { COUNTRIES } from "./countries";
import { SUPPORTED_CITIES } from "./headoutSupportedCities";

const normalize = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9,\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();

// Country name (and common short forms) -> canonical country name
const COUNTRY_INDEX = (() => {
  const idx = new Map();
  for (const { name } of COUNTRIES) idx.set(normalize(name), name);
  const aliases = {
    usa: "United States", us: "United States", america: "United States",
    "united states of america": "United States",
    uk: "United Kingdom", england: "United Kingdom", scotland: "United Kingdom", britain: "United Kingdom",
    uae: "United Arab Emirates", "south korea": "Korea (South)", korea: "Korea (South)",
    bharat: "India", "viet nam": "Vietnam", "sri lanka": "Sri Lanka",
  };
  for (const [alias, name] of Object.entries(aliases)) idx.set(alias, name);
  return idx;
})();

// City (and its aliases) -> country
const CITY_INDEX = (() => {
  const idx = new Map();
  for (const city of SUPPORTED_CITIES) {
    for (const alias of city.aliases?.length ? city.aliases : [city.name]) {
      idx.set(normalize(alias), city.country);
    }
  }
  return idx;
})();

/**
 * The country a place is in, or null when it can't be told.
 * "Bangkok, Thailand" -> "Thailand", "Thailand" -> "Thailand",
 * "Phuket" -> "Thailand", "Bengaluru, Karnataka, India" -> "India".
 */
export function countryOfPlace(place) {
  const n = normalize(place);
  if (!n) return null;

  // Address text names its country last ("Ubud, Bali, Indonesia")
  const parts = n.split(",").map((p) => p.trim()).filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) {
    const country = COUNTRY_INDEX.get(parts[i]);
    if (country) return country;
  }
  for (const part of parts) {
    const country = CITY_INDEX.get(part);
    if (country) return country;
  }
  return null;
}

// Neighbours India shares an open road border with: driving or riding there
// is a real option (Bangalore → Kathmandu), unlike crossing the sea.
const ROAD_NEIGHBOURS = new Set(["Nepal", "Bhutan", "Bangladesh"]);

/**
 * True when no road connects the two places in practice, so the trip has to
 * fly. Places we can't place are taken to be in India, since that's where
 * almost every starting point on this site is.
 */
export function needsFlight(from, to) {
  if (!String(from || "").trim() || !String(to || "").trim()) return false;
  const a = countryOfPlace(from) || "India";
  const b = countryOfPlace(to) || "India";
  if (a === b) return false;
  if (a === "India" && ROAD_NEIGHBOURS.has(b)) return false;
  if (b === "India" && ROAD_NEIGHBOURS.has(a)) return false;
  return true;
}
