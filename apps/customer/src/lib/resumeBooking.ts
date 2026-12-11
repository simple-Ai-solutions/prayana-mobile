// An unfinished holiday-package checkout, so home can offer "Continue booking".
// Kept on the phone for 7 days and cleared once the booking is paid.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

export type ResumeBooking = {
  packageId: string; title: string; image?: string;
  variant?: string; variantLabel?: string; adults?: number; date?: string; at: number;
};
const KEY = 'resume_package_booking_v1';
const TTL = 7 * 24 * 3600 * 1000;
let current: ResumeBooking | null = null;
let loaded = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

async function load() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as ResumeBooking) : null;
    current = v && Date.now() - v.at < TTL ? v : null;
    if (!current && raw) AsyncStorage.removeItem(KEY).catch(() => {});
  } catch { current = null; }
  emit();
}

export function saveResumeBooking(v: Omit<ResumeBooking, 'at'>) {
  current = { ...v, at: Date.now() };
  loaded = true;
  emit();
  AsyncStorage.setItem(KEY, JSON.stringify(current)).catch(() => {});
}

export function clearResumeBooking() {
  current = null;
  loaded = true;
  emit();
  AsyncStorage.removeItem(KEY).catch(() => {});
}

export function useResumeBooking(): ResumeBooking | null {
  useEffect(() => { load(); }, []);
  return useSyncExternalStore(
    (f) => { subs.add(f); return () => { subs.delete(f); }; },
    () => current,
  );
}

export function resumePath(v: ResumeBooking): string {
  const p = new URLSearchParams();
  if (v.variant) p.set('variant', v.variant);
  if (v.adults) p.set('adults', String(v.adults));
  if (v.date) p.set('date', v.date);
  return `/packages/checkout/${encodeURIComponent(v.packageId)}?${p.toString()}`;
}
