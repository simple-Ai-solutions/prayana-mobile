// The forecast for each day of a 1-min plan, once it has a start date — from
// Open-Meteo, as the trip screens use (free, no key, 16 days ahead). Each day
// uses its own stops' position when the map has them (a road trip's Day 1 is
// not at the destination), else the destination's.
import { geocodePlace } from '../geocode';

export interface DayWeather {
  hi: number;
  lo: number;
  /** Chance of rain, 0–100, when given. */
  rain: number | null;
  icon: 'sunny' | 'partly-sunny' | 'cloudy' | 'rainy' | 'snow' | 'thunderstorm';
  label: string;
}

const FORECAST_DAYS = 16;

const CODES: [number[], DayWeather['icon'], string][] = [
  [[0], 'sunny', 'Clear'],
  [[1, 2], 'partly-sunny', 'Partly cloudy'],
  [[3, 45, 48], 'cloudy', 'Cloudy'],
  [[51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81], 'rainy', 'Rain'],
  [[71, 73, 75, 77, 85, 86], 'snow', 'Snow'],
  [[82, 95, 96, 99], 'thunderstorm', 'Storms'],
];
const look = (code: number) => CODES.find(([cs]) => cs.includes(code)) || CODES[1];

export const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Days from today to `d` (0 = today, negative = past). */
export const daysFromToday = (d: Date, now = new Date()) =>
  Math.round((startOfDay(d).getTime() - startOfDay(now).getTime()) / 86400000);

/** Which of a trip's days fall inside the forecast window. */
export function forecastableDays(start: Date, dayNumbers: number[], now = new Date()): number[] {
  return dayNumbers.filter((n) => {
    const off = daysFromToday(start, now) + (n - 1);
    return off >= 0 && off < FORECAST_DAYS;
  });
}

const memo = new Map<string, Promise<DayWeather | null>>();

async function one(lat: number, lng: number, date: string): Promise<DayWeather | null> {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}|${date}`;
  if (!memo.has(key)) {
    memo.set(
      key,
      (async () => {
        try {
          const res = await fetch(
            `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
              `&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max` +
              `&timezone=auto&start_date=${date}&end_date=${date}`,
          );
          const d = (await res.json())?.daily;
          if (!d || d.temperature_2m_max?.[0] == null) return null;
          const [, icon, label] = look(Number(d.weather_code?.[0]));
          const rain = d.precipitation_probability_max?.[0];
          return {
            hi: Math.round(d.temperature_2m_max[0]),
            lo: Math.round(d.temperature_2m_min[0]),
            rain: typeof rain === 'number' ? rain : null,
            icon,
            label,
          };
        } catch {
          memo.delete(key);
          return null;
        }
      })(),
    );
  }
  return memo.get(key)!;
}

/**
 * Forecasts by day number for the days inside the window. `points` gives a
 * day's own position (its first mapped stop) when known.
 */
export async function tripForecast(
  place: string,
  start: Date,
  dayNumbers: number[],
  points: Record<number, { lat: number; lng: number } | undefined>,
): Promise<Record<number, DayWeather>> {
  const days = forecastableDays(start, dayNumbers);
  if (!days.length) return {};
  const fallback = days.some((n) => !points[n]) ? await geocodePlace(place) : null;
  const out: Record<number, DayWeather> = {};
  await Promise.all(
    days.map(async (n) => {
      const p = points[n] || (fallback ? { lat: fallback.latitude, lng: fallback.longitude } : null);
      if (!p) return;
      const date = new Date(start);
      date.setDate(date.getDate() + n - 1);
      const w = await one(p.lat, p.lng, ymd(date));
      if (w) out[n] = w;
    }),
  );
  return out;
}
