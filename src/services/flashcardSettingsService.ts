import AsyncStorage from '@react-native-async-storage/async-storage';
import { SRS_CONFIG } from '@/src/lib/srs';
import { getDailyGoal } from '@/src/services/dailyGoalService';

/**
 * How many flashcards a learner wants to get through a day, and how many they
 * already have. Kept on the device like the rest of the flashcard state's
 * local cache: it's a preference of this phone's routine, not account data.
 */

/** null means no daily limit (the old behaviour). */
export type DailyLimit = number | null;

export const DAILY_LIMIT_OPTIONS: DailyLimit[] = [10, 20, 30, 50, 100, null];

const LIMIT_KEY = 'flashcardDailyLimit';
const DONE_KEY = 'flashcardDoneToday';

function scoped(base: string, userId?: string | null): string {
  return `${base}:${userId ?? 'anonymous'}`;
}

function todayStamp(now: number = Date.now()): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function dailyLimitLabel(limit: DailyLimit): string {
  return limit === null ? 'No limit' : `${limit} a day`;
}

/**
 * Brand-new cards allowed per day under a given total. A learner who only
 * wants ten cards a day can't be handed twelve new ones on top of reviews.
 */
export function newCardsCapFor(limit: DailyLimit): number {
  return limit === null
    ? SRS_CONFIG.newCardsPerDay
    : Math.min(SRS_CONFIG.newCardsPerDay, limit);
}

export async function getDailyLimit(userId?: string | null): Promise<DailyLimit> {
  try {
    const raw = await AsyncStorage.getItem(scoped(LIMIT_KEY, userId));
    // Never set by hand: start from the daily goal they gave Naani, if any.
    if (raw === null) return (await getDailyGoal())?.cards ?? null;
    if (raw === 'none') return null;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

export async function setDailyLimit(limit: DailyLimit, userId?: string | null): Promise<void> {
  await AsyncStorage.setItem(scoped(LIMIT_KEY, userId), limit === null ? 'none' : String(limit));
}

/** Cards answered today. Resets itself the first time it is read on a new day. */
export async function getDoneToday(
  userId?: string | null,
  now: number = Date.now()
): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(scoped(DONE_KEY, userId));
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { day?: string; count?: number };
    return parsed.day === todayStamp(now) && typeof parsed.count === 'number' ? parsed.count : 0;
  } catch {
    return 0;
  }
}

export async function setDoneToday(
  count: number,
  userId?: string | null,
  now: number = Date.now()
): Promise<void> {
  await AsyncStorage.setItem(
    scoped(DONE_KEY, userId),
    JSON.stringify({ day: todayStamp(now), count })
  );
}
