// Reminders for a 1-min plan once it has a start date, as local notifications
// on the phone (no server):
//   - 7:30 AM on each trip day: the day's title and its first stop;
//   - an hour before each timed stop that has partner tickets.
// Identifiers start "plan-<key>-", so turning reminders on again, or changing
// the date, replaces the old ones instead of adding more.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ExpoNotifications from 'expo-notifications';
import { Platform } from 'react-native';
import { ensureNotificationPermission } from '../notifications';

import { planReminderList, stopMinutes, type PlanReminder } from './reminderList';

export { planReminderList, stopMinutes, type PlanReminder };

const onKey = (key: string) => `prayana.planReminders.${key}`;

export async function planRemindersOn(key: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(onKey(key))) === '1';
  } catch {
    return false;
  }
}

/** Drop every reminder of this plan. */
export async function cancelPlanReminders(key: string, forget = true): Promise<void> {
  try {
    const all = await ExpoNotifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      all.filter((n) => n.identifier.startsWith(`plan-${key}-`)).map((n) => ExpoNotifications.cancelScheduledNotificationAsync(n.identifier)),
    );
  } catch {}
  if (forget) await AsyncStorage.removeItem(onKey(key)).catch(() => {});
}

/**
 * Replace the plan's reminders with this list. Asks for permission first;
 * false when it was refused. Returns how many were set otherwise.
 */
export async function schedulePlanReminders(key: string, list: PlanReminder[], route: string): Promise<number | false> {
  if (!(await ensureNotificationPermission())) return false;
  await cancelPlanReminders(key, false);
  const channel = Platform.OS === 'android' ? { channelId: 'trips' } : {};
  let n = 0;
  for (const r of list) {
    try {
      await ExpoNotifications.scheduleNotificationAsync({
        identifier: r.id,
        content: { title: r.title, body: r.body, data: { route }, ...channel } as any,
        trigger: { type: ExpoNotifications.SchedulableTriggerInputTypes.DATE, date: r.when } as any,
      });
      n++;
    } catch {}
  }
  await AsyncStorage.setItem(onKey(key), '1').catch(() => {});
  return n;
}
