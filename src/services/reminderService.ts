import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getDailyGoal } from '@/src/services/dailyGoalService';

/**
 * A once-a-day local notification from Naani to bring people back to their
 * words. Local only (no push server): the phone schedules it itself, so it
 * works offline and needs no tokens. Native only; on web there is nothing to
 * schedule, and the Profile screen says so.
 */

export interface ReminderSettings {
  enabled: boolean;
  hour: number; // 0-23, the phone's local time
  minute: number;
}

const STORAGE_KEY = 'dailyReminder';
const CHANNEL_ID = 'daily-reminder';

export const DEFAULT_REMINDER: ReminderSettings = { enabled: false, hour: 19, minute: 0 };

/** Times offered on the Profile screen. */
export const REMINDER_TIMES: { hour: number; minute: number }[] = [
  { hour: 8, minute: 0 },
  { hour: 12, minute: 30 },
  { hour: 17, minute: 0 },
  { hour: 19, minute: 0 },
  { hour: 21, minute: 0 },
];

// Picked at schedule time. A repeating notification keeps the same text, so
// it changes whenever the reminder is rescheduled (each time the app opens).
const MESSAGES: { title: string; body: string }[] = [
  { title: 'Naani is waiting, jaanu', body: 'Five minutes with your words today?' },
  { title: 'Your words miss you', body: 'Come and say a few out loud with Naani.' },
  { title: 'Chai and Kashmiri?', body: 'Pour a cup and go over today’s cards with Naani.' },
  { title: 'Little and often, jaanu', body: 'A few cards a day is how the words stay.' },
];

export const remindersSupported = Platform.OS !== 'web';

export function formatReminderTime(hour: number, minute: number): string {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const suffix = hour < 12 ? 'am' : 'pm';
  return `${h12}:${String(minute).padStart(2, '0')} ${suffix}`;
}

export async function getReminderSettings(): Promise<ReminderSettings> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_REMINDER;
    const parsed = JSON.parse(raw) as Partial<ReminderSettings>;
    return {
      enabled: parsed.enabled === true,
      hour: typeof parsed.hour === 'number' ? parsed.hour : DEFAULT_REMINDER.hour,
      minute: typeof parsed.minute === 'number' ? parsed.minute : DEFAULT_REMINDER.minute,
    };
  } catch {
    return DEFAULT_REMINDER;
  }
}

async function saveReminderSettings(settings: ReminderSettings): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

// Loaded lazily so the web bundle never touches the native module.
function notifications() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-notifications') as typeof import('expo-notifications');
}

async function ensurePermission(): Promise<boolean> {
  const Notifications = notifications();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

async function scheduleDaily(hour: number, minute: number): Promise<void> {
  const Notifications = notifications();
  await Notifications.cancelAllScheduledNotificationsAsync();

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Daily reminder',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  // With a daily goal from the welcome questions, Naani holds them to it.
  const goal = await getDailyGoal();
  const pool = goal
    ? [
        ...MESSAGES,
        { title: `Your ${goal.minutes} minutes with Naani?`, body: 'Your words are waiting, jaanu.' },
        {
          title: `${goal.minutes} minutes, jaanu`,
          body: `That’s all I ask. ${goal.cards} cards and you’re done for today.`,
        },
      ]
    : MESSAGES;
  const message = pool[Math.floor(Math.random() * pool.length)];
  await Notifications.scheduleNotificationAsync({
    content: { title: message.title, body: message.body, data: { url: '/flashcards' } },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      channelId: CHANNEL_ID,
    },
  });
}

export type ReminderResult = 'on' | 'off' | 'denied' | 'unsupported';

/**
 * Turn the reminder on at the given time (or move it). Asks for permission
 * the first time; if the person says no, the setting stays off.
 */
export async function enableReminder(hour: number, minute: number): Promise<ReminderResult> {
  if (!remindersSupported) return 'unsupported';
  const granted = await ensurePermission();
  if (!granted) {
    await saveReminderSettings({ enabled: false, hour, minute });
    return 'denied';
  }
  await scheduleDaily(hour, minute);
  await saveReminderSettings({ enabled: true, hour, minute });
  return 'on';
}

export async function disableReminder(): Promise<ReminderResult> {
  const settings = await getReminderSettings();
  await saveReminderSettings({ ...settings, enabled: false });
  if (remindersSupported) {
    await notifications().cancelAllScheduledNotificationsAsync();
  }
  return 'off';
}

/**
 * Called once at app start: re-schedules a reminder that is switched on (so
 * the message rotates, and it survives an OS that dropped it), and cancels
 * it if permission has since been taken away in Settings.
 */
export async function refreshReminder(): Promise<void> {
  if (!remindersSupported) return;
  try {
    const settings = await getReminderSettings();
    if (!settings.enabled) return;
    const { granted } = await notifications().getPermissionsAsync();
    if (!granted) {
      await saveReminderSettings({ ...settings, enabled: false });
      return;
    }
    await scheduleDaily(settings.hour, settings.minute);
  } catch {
    // A failed refresh leaves yesterday's schedule in place, which is fine.
  }
}

/**
 * Tapping the reminder opens Flashcards. Returns an unsubscribe function.
 */
export function listenForReminderTaps(open: (url: string) => void): () => void {
  if (!remindersSupported) return () => {};
  const Notifications = notifications();
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const url = response.notification.request.content.data?.url;
    if (typeof url === 'string') open(url);
  });
  return () => sub.remove();
}
