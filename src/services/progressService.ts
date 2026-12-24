import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { track } from './analyticsService';
import { getDailyGoal } from './dailyGoalService';

/**
 * Streak, XP, daily quests and achievements — the habit layer, after Duolingo's.
 *
 * Everything here is derived from a small per-account record on the device:
 * which days had study in them, XP per day, and running counts. Kept local for
 * now (like the daily limit and reminder); moving it to Supabase would let it
 * follow the learner across phones.
 *
 * What counts as study for the streak (agreed 2026-12-03): finishing a practice
 * round, reviewing a flashcard, or listening to a lesson clip. Adding a word
 * earns XP and can complete a quest, but doesn't by itself keep a streak alive.
 */

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

/** Local calendar day as YYYY-MM-DD. */
export function dayKey(time: number = Date.now()): string {
  const d = new Date(time);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function addDays(key: string, delta: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + delta).getTime());
}

// ---------------------------------------------------------------------------
// Stored record
// ---------------------------------------------------------------------------

interface DayCounts {
  xp: number;
  practices: number;
  listeningPractices: number;
  /** Rounds finished with at least 90% first-try accuracy. */
  sharpPractices: number;
  reviews: number;
  clips: number;
  wordsAdded: number;
  bestCombo: number;
}

interface ProgressRecord {
  version: 1;
  /** Days with study in them (streak days), oldest first. */
  activeDays: string[];
  /** Per-day counts; trimmed to the last few weeks. */
  days: Record<string, DayCounts>;
  totalXp: number;
  bestStreak: number;
  totals: {
    practices: number;
    perfectPractices: number;
    reviews: number;
    clips: number;
    wordsAdded: number;
    bestCombo: number;
  };
  /** Achievement ids already earned, so each is announced once. */
  achievements: string[];
  /** Quest ids already announced as done, per day. */
  questsAnnounced: Record<string, string[]>;
}

const emptyDay = (): DayCounts => ({
  xp: 0,
  practices: 0,
  listeningPractices: 0,
  sharpPractices: 0,
  reviews: 0,
  clips: 0,
  wordsAdded: 0,
  bestCombo: 0,
});

const emptyRecord = (): ProgressRecord => ({
  version: 1,
  activeDays: [],
  days: {},
  totalXp: 0,
  bestStreak: 0,
  totals: { practices: 0, perfectPractices: 0, reviews: 0, clips: 0, wordsAdded: 0, bestCombo: 0 },
  achievements: [],
  questsAnnounced: {},
});

const storageKey = (userId?: string | null) => `progress:${userId ?? 'anonymous'}`;
const KEEP_DAYS = 42;

async function load(userId?: string | null): Promise<ProgressRecord> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    if (!raw) return emptyRecord();
    const parsed = JSON.parse(raw) as ProgressRecord;
    return { ...emptyRecord(), ...parsed, totals: { ...emptyRecord().totals, ...parsed.totals } };
  } catch {
    return emptyRecord();
  }
}

async function save(userId: string | null | undefined, record: ProgressRecord): Promise<void> {
  const cutoff = addDays(dayKey(), -KEEP_DAYS);
  for (const key of Object.keys(record.days)) if (key < cutoff) delete record.days[key];
  for (const key of Object.keys(record.questsAnnounced)) if (key < cutoff) delete record.questsAnnounced[key];
  // Keep a year of streak days: more than any streak we'd need to count.
  record.activeDays = record.activeDays.filter((d) => d >= addDays(dayKey(), -400));
  await AsyncStorage.setItem(storageKey(userId), JSON.stringify(record));
}

/** Writes run one at a time so two quick events don't overwrite each other. */
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work);
  queue = next.catch(() => {});
  return next;
}

// ---------------------------------------------------------------------------
// Streak
// ---------------------------------------------------------------------------

/** Consecutive study days ending today, or ending yesterday if today is still open. */
export function streakFrom(activeDays: string[], today: string = dayKey()): number {
  const set = new Set(activeDays);
  let cursor = set.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (set.has(cursor)) {
    count++;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export interface WeekDay {
  key: string;
  /** Single-letter weekday label. */
  label: string;
  active: boolean;
  isToday: boolean;
}

/** Monday-to-Sunday strip for the current week. */
export function weekStrip(activeDays: string[], today: string = dayKey()): WeekDay[] {
  const set = new Set(activeDays);
  const [y, m, d] = today.split('-').map(Number);
  const weekday = (new Date(y, m - 1, d).getDay() + 6) % 7; // Monday = 0
  const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  return labels.map((label, i) => {
    const key = addDays(today, i - weekday);
    return { key, label, active: set.has(key), isToday: key === today };
  });
}

// ---------------------------------------------------------------------------
// XP
// ---------------------------------------------------------------------------

export const XP = {
  correctAnswer: 1,
  practiceFinished: 5,
  /** Every answer right first time. */
  perfectBonus: 5,
  flashcardReview: 1,
  lessonClip: 1,
  wordAdded: 2,
} as const;

/** The daily goal in XP: 2 XP per minute the learner told Naani they could give. */
export function goalXpFor(minutes: number | null | undefined): number {
  return (minutes ?? 10) * 2;
}

// ---------------------------------------------------------------------------
// Daily quests
// ---------------------------------------------------------------------------

export interface QuestDef {
  id: string;
  title: string;
  target: number;
  /** Reads today's progress toward the target. */
  progress: (day: DayCounts) => number;
}

function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const QUEST_POOL: QuestDef[] = [
  { id: 'practice-1', title: 'Finish a practice round', target: 1, progress: (d) => d.practices },
  { id: 'practice-2', title: 'Finish 2 practice rounds', target: 2, progress: (d) => d.practices },
  { id: 'combo-5', title: 'Get 5 in a row', target: 5, progress: (d) => d.bestCombo },
  { id: 'reviews-10', title: 'Review 10 flashcards', target: 10, progress: (d) => d.reviews },
  { id: 'clips-5', title: 'Listen to 5 lesson clips', target: 5, progress: (d) => d.clips },
  { id: 'listening-1', title: 'Finish a listening round', target: 1, progress: (d) => d.listeningPractices },
  { id: 'sharp-1', title: 'Score 90% or more in a round', target: 1, progress: (d) => d.sharpPractices },
];

const WORD_QUEST: QuestDef = {
  id: 'words-2',
  title: 'Add 2 words to your glossary',
  target: 2,
  progress: (d) => d.wordsAdded,
};

/**
 * Today's three quests. The first is always the XP goal (as on Duolingo); the
 * other two are picked from the date, so everyone's phone agrees all day and
 * they change at midnight. Adding words shows up on roughly every other day —
 * encouraged, not a daily chore.
 */
export function questsFor(date: string, goalXp: number): QuestDef[] {
  const xpQuest: QuestDef = {
    id: `xp-${goalXp}`,
    title: `Earn ${goalXp} XP`,
    target: goalXp,
    progress: (d) => d.xp,
  };
  const seed = hashString(date);
  const pool = [...QUEST_POOL];
  const picked: QuestDef[] = [];
  if (seed % 2 === 0) picked.push(WORD_QUEST);
  let s = seed;
  while (picked.length < 2 && pool.length) {
    s = Math.imul(s ^ (s >>> 15), 2246822507) >>> 0;
    const [quest] = pool.splice(s % pool.length, 1);
    // Two practice-count quests on one day would be the same quest twice.
    if (quest.id.startsWith('practice-') && picked.some((q) => q.id.startsWith('practice-'))) continue;
    picked.push(quest);
  }
  return [xpQuest, ...picked];
}

export interface QuestStatus {
  id: string;
  title: string;
  target: number;
  current: number;
  done: boolean;
}

function questStatuses(day: DayCounts, quests: QuestDef[]): QuestStatus[] {
  return quests.map((q) => {
    const current = Math.min(q.target, q.progress(day));
    return { id: q.id, title: q.title, target: q.target, current, done: current >= q.target };
  });
}

/** Milliseconds until local midnight, when the quests refresh. */
export function msUntilMidnight(now: number = Date.now()): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - now;
}

// ---------------------------------------------------------------------------
// Achievements
// ---------------------------------------------------------------------------

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  /** Progress toward the threshold, for the profile list. */
  value: (r: ProgressRecord, streak: number) => number;
  target: number;
}

const tiered = (
  base: string,
  title: (n: number) => string,
  description: (n: number) => string,
  value: AchievementDef['value'],
  tiers: number[]
): AchievementDef[] =>
  tiers.map((n) => ({ id: `${base}-${n}`, title: title(n), description: description(n), value, target: n }));

export const ACHIEVEMENTS: AchievementDef[] = [
  ...tiered(
    'streak',
    (n) => `${n}-day streak`,
    (n) => `Study ${n} days in a row`,
    (r, streak) => Math.max(r.bestStreak, streak),
    [3, 7, 30]
  ),
  ...tiered(
    'words',
    (n) => `${n} words kept`,
    (n) => `Add ${n} words to your glossary`,
    (r) => r.totals.wordsAdded,
    [10, 50, 100]
  ),
  ...tiered(
    'practice',
    (n) => (n === 1 ? 'First practice' : `${n} practice rounds`),
    (n) => (n === 1 ? 'Finish your first practice round' : `Finish ${n} practice rounds`),
    (r) => r.totals.practices,
    [1, 10, 50]
  ),
  ...tiered(
    'clips',
    (n) => `${n} clips heard`,
    (n) => `Listen to ${n} lesson clips`,
    (r) => r.totals.clips,
    [25, 100]
  ),
  ...tiered(
    'reviews',
    (n) => `${n} cards reviewed`,
    (n) => `Review ${n} flashcards`,
    (r) => r.totals.reviews,
    [50, 250]
  ),
  {
    id: 'perfect-1',
    title: 'Flawless',
    description: 'Finish a practice round without a mistake',
    value: (r) => r.totals.perfectPractices,
    target: 1,
  },
];

export interface AchievementStatus {
  id: string;
  title: string;
  description: string;
  current: number;
  target: number;
  earned: boolean;
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export interface ProgressSnapshot {
  streak: number;
  bestStreak: number;
  studiedToday: boolean;
  week: WeekDay[];
  todayXp: number;
  goalXp: number;
  totalXp: number;
  quests: QuestStatus[];
  achievements: AchievementStatus[];
  totals: ProgressRecord['totals'];
}

function snapshotOf(record: ProgressRecord, goalXp: number): ProgressSnapshot {
  const today = dayKey();
  const day = record.days[today] ?? emptyDay();
  const streak = streakFrom(record.activeDays, today);
  return {
    streak,
    bestStreak: Math.max(record.bestStreak, streak),
    studiedToday: record.activeDays.includes(today),
    week: weekStrip(record.activeDays, today),
    todayXp: day.xp,
    goalXp,
    totalXp: record.totalXp,
    quests: questStatuses(day, questsFor(today, goalXp)),
    achievements: ACHIEVEMENTS.map((a) => {
      const current = Math.min(a.target, a.value(record, streak));
      return {
        id: a.id,
        title: a.title,
        description: a.description,
        current,
        target: a.target,
        earned: record.achievements.includes(a.id) || current >= a.target,
      };
    }),
    totals: record.totals,
  };
}

export async function getProgress(userId?: string | null): Promise<ProgressSnapshot> {
  const [record, goal] = await Promise.all([load(userId), getDailyGoal()]);
  return snapshotOf(record, goalXpFor(goal?.minutes));
}

// ---------------------------------------------------------------------------
// Recording
// ---------------------------------------------------------------------------

export type ActivityEvent =
  | {
      type: 'practice';
      correctFirstTry: number;
      total: number;
      bestCombo: number;
      listening: boolean;
      /**
       * False when the round was cut short (e.g. "Can't listen now" emptied a
       * Listening round). Correct answers still earn XP and keep the streak, but
       * there is no finish bonus and it doesn't count as a round for quests or
       * badges.
       */
      complete?: boolean;
    }
  | { type: 'review' }
  | { type: 'clip' }
  | { type: 'word' };

export interface ActivityResult {
  xpEarned: number;
  /** True when this event was the first study of the day (the streak grew or restarted). */
  streakExtended: boolean;
  streak: number;
  /** Quests this event finished. */
  questsCompleted: QuestStatus[];
  /** Achievements this event earned. */
  achievementsEarned: AchievementStatus[];
  /** Today's goal was met by this event. */
  goalReached: boolean;
  snapshot: ProgressSnapshot;
}

/** Rounds shorter than this (a couple of mistakes, say) can't be perfect or sharp. */
const MIN_SCORED_ROUND = 5;

function isPerfect(correctFirstTry: number, total: number): boolean {
  return total >= MIN_SCORED_ROUND && correctFirstTry === total;
}

export function xpForPractice(correctFirstTry: number, total: number, complete = true): number {
  if (!complete) return correctFirstTry * XP.correctAnswer;
  const perfect = isPerfect(correctFirstTry, total);
  return correctFirstTry * XP.correctAnswer + XP.practiceFinished + (perfect ? XP.perfectBonus : 0);
}

export function recordActivity(
  userId: string | null | undefined,
  event: ActivityEvent
): Promise<ActivityResult> {
  return serial(async () => {
    const [record, goal] = await Promise.all([load(userId), getDailyGoal()]);
    const goalXp = goalXpFor(goal?.minutes);
    const today = dayKey();
    const before = snapshotOf(record, goalXp);
    const day = (record.days[today] = { ...emptyDay(), ...record.days[today] });

    let xp = 0;
    let studies = false;
    switch (event.type) {
      case 'practice': {
        const complete = event.complete !== false;
        xp = xpForPractice(event.correctFirstTry, event.total, complete);
        studies = true;
        if (!complete) break;
        day.practices++;
        record.totals.practices++;
        if (event.listening) day.listeningPractices++;
        if (event.total >= MIN_SCORED_ROUND && event.correctFirstTry / event.total >= 0.9) day.sharpPractices++;
        if (isPerfect(event.correctFirstTry, event.total)) record.totals.perfectPractices++;
        day.bestCombo = Math.max(day.bestCombo, event.bestCombo);
        record.totals.bestCombo = Math.max(record.totals.bestCombo, event.bestCombo);
        break;
      }
      case 'review':
        xp = XP.flashcardReview;
        studies = true;
        day.reviews++;
        record.totals.reviews++;
        break;
      case 'clip':
        xp = XP.lessonClip;
        studies = true;
        day.clips++;
        record.totals.clips++;
        break;
      case 'word':
        xp = XP.wordAdded;
        day.wordsAdded++;
        record.totals.wordsAdded++;
        break;
    }

    trackStudy(event);

    day.xp += xp;
    record.totalXp += xp;

    const streakExtended = studies && !record.activeDays.includes(today);
    if (streakExtended) record.activeDays.push(today);
    const streak = streakFrom(record.activeDays, today);
    record.bestStreak = Math.max(record.bestStreak, streak);

    const after = snapshotOf(record, goalXp);

    const announced = new Set(record.questsAnnounced[today] ?? []);
    const questsCompleted = after.quests.filter((q) => q.done && !announced.has(q.id));
    record.questsAnnounced[today] = [...announced, ...questsCompleted.map((q) => q.id)];

    const owned = new Set(record.achievements);
    const achievementsEarned = after.achievements.filter((a) => a.earned && !owned.has(a.id));
    record.achievements = [...owned, ...achievementsEarned.map((a) => a.id)];

    await save(userId, record);
    useProgressStore.getState().bump();

    return {
      xpEarned: xp,
      streakExtended,
      streak,
      questsCompleted,
      achievementsEarned,
      goalReached: before.todayXp < goalXp && after.todayXp >= goalXp,
      snapshot: after,
    };
  });
}

/** Only that it happened: never which word, clip or answer. */
function trackStudy(event: ActivityEvent): void {
  if (event.type === 'review') track({ name: 'flashcard_reviewed' });
  if (event.type === 'clip') track({ name: 'lesson_clip_played' });
  if (event.type === 'practice' && event.complete !== false) track({ name: 'practice_finished' });
}

/** Fire-and-forget form for places that don't show the result. */
export function noteActivity(userId: string | null | undefined, event: ActivityEvent): void {
  recordActivity(userId, event).catch((error) => console.warn('Progress not saved:', error));
}

export async function clearProgress(userId?: string | null): Promise<void> {
  await AsyncStorage.removeItem(storageKey(userId));
}

// ---------------------------------------------------------------------------
// Live updates
// ---------------------------------------------------------------------------

/** Bumped whenever progress changes, so on-screen counters can re-read. */
export const useProgressStore = create<{ version: number; bump: () => void }>((set) => ({
  version: 0,
  bump: () => set((s) => ({ version: s.version + 1 })),
}));
