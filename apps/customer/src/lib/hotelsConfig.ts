// Whether TBO's hotels are on sale (asked once a launch, again if that failed),
// and the searches made on this phone. Partner hotels show either way.
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { hotelBookingAPI } from '@prayana/shared-services';
import { parseRooms, queryKey, roomsParam, showsTbo, todayIST, usableStay, type HotelQuery } from './hotels';

const TEST_BUILD = __DEV__ || process.env.EXPO_PUBLIC_HOTELS_SANDBOX === '1';

let mode: string | null = null;
let asking: Promise<string> | null = null;
function askMode(): Promise<string> {
  if (mode) return Promise.resolve(mode);
  asking = asking
    || hotelBookingAPI
      .config()
      .then((r: any) => {
        mode = String(r?.data?.mode || r?.mode || 'off');
        return mode;
      })
      .catch(() => 'off') // partner hotels still work; the next screen asks again
      .finally(() => { asking = null; });
  return asking as Promise<string>;
}

/**
 * tboOn: TBO's hotels are offered. sandbox: they're at test prices (our testers
 * can reach one from a partner hotel's page even in a public build).
 */
export function useHotelsConfig() {
  const [m, setM] = useState<string | null>(mode);
  useEffect(() => {
    let alive = true;
    askMode().then((v) => { if (alive) setM(v); });
    return () => { alive = false; };
  }, []);
  const tboOn = showsTbo(m, TEST_BUILD);
  return { ready: m != null, tboOn, sandbox: m === 'sandbox' };
}

// ---- recent searches -------------------------------------------------------

const RECENT_KEY = '@prayana/hotels-recent';

/** The last few searches whose dates are still ahead, newest first. */
export async function readRecent(): Promise<HotelQuery[]> {
  try {
    const list = JSON.parse((await AsyncStorage.getItem(RECENT_KEY)) || '[]');
    if (!Array.isArray(list)) return [];
    const today = todayIST();
    return list
      .filter((r) => r?.cityName && r.checkIn >= today && usableStay(r.checkIn, r.checkOut, today).checkIn === r.checkIn)
      .map((r) => ({ ...r, cityCode: String(r.cityCode || ''), rooms: parseRooms(r.rooms) }))
      .slice(0, 4);
  } catch {
    return [];
  }
}

export async function saveRecent(q: HotelQuery): Promise<void> {
  try {
    const next = [q, ...(await readRecent()).filter((r) => queryKey(r) !== queryKey(q))].slice(0, 4);
    await AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next.map((r) => ({ ...r, rooms: roomsParam(r.rooms) }))));
  } catch {
    /* a nicety: searching works without it */
  }
}
