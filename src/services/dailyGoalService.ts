import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Naani's second question: how many minutes a day the learner can give her.
 * It sets the starting Flashcards daily limit and shapes the daily reminder.
 *
 * Kept on the device, not per account: it is asked before an account exists,
 * and it describes this phone's routine, like the daily limit and reminder.
 */

export interface DailyGoal {
  minutes: number;
  /** The Flashcards daily limit it starts you on; one of DAILY_LIMIT_OPTIONS. */
  cards: number;
  title: string;
  description: string;
}

export const DAILY_GOALS: DailyGoal[] = [
  {
    minutes: 5,
    cards: 10,
    title: '5 minutes a day',
    description: 'A few words over chai. Easy to keep up.',
  },
  {
    minutes: 10,
    cards: 20,
    title: '10 minutes a day',
    description: 'A steady habit. Words start to stick within a couple of weeks.',
  },
  {
    minutes: 15,
    cards: 30,
    title: '15 minutes a day',
    description: 'You mean business. You’ll be answering back in no time.',
  },
];

const GOAL_KEY = 'dailyGoalMinutes';

export function goalFor(minutes: number | null): DailyGoal | null {
  return DAILY_GOALS.find((goal) => goal.minutes === minutes) ?? null;
}

export async function getDailyGoal(): Promise<DailyGoal | null> {
  try {
    return goalFor(Number(await AsyncStorage.getItem(GOAL_KEY)));
  } catch {
    return null;
  }
}

export async function saveDailyGoal(minutes: number): Promise<void> {
  await AsyncStorage.setItem(GOAL_KEY, String(minutes));
}
