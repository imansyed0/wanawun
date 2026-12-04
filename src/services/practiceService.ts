import AsyncStorage from '@react-native-async-storage/async-storage';
import { allCourses } from '@/src/data/courses';
import { resolveCourseAudioUrl } from '@/src/data/courseAudio';
import { getSpokenKashmiriChapterContent } from '@/src/data/spokenKashmiriContent';
import { dictionaryAudioUrls } from '@/src/lib/englishDictionary';
import { getStartedLessonIds } from '@/src/services/clipProgressService';
import { allStarterEntries, getGlossaryWordsWithStarters } from '@/src/services/starterGlossaryService';
import type { WordEntry } from '@/src/types';

/**
 * Builds Duolingo-style practice rounds out of what Wanwun actually has:
 * the learner's glossary (topped up with speaker-reviewed dictionary words when
 * it's small), native dictionary recordings, and the Spoken Kashmiri dialogues.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface PracticeWord {
  /** Stable identity across sessions: the content, not a row id. */
  key: string;
  kashmiri: string;
  english: string;
  audioUrl: string | null;
  /** False for top-up words from the dictionary the learner hasn't kept yet. */
  inGlossary: boolean;
}

interface BaseQuestion {
  id: string;
  /** Shown as a tag above the prompt, e.g. "New word" or "Previous mistake". */
  tag?: 'new' | 'mistake';
}

/** English prompt → pick the Kashmiri. */
export interface PickKashmiriQuestion extends BaseQuestion {
  kind: 'pick-kashmiri';
  word: PracticeWord;
  options: PracticeWord[];
}

/** Kashmiri prompt (playable when it has audio) → pick the English. */
export interface PickEnglishQuestion extends BaseQuestion {
  kind: 'pick-english';
  word: PracticeWord;
  options: string[];
}

/** Hear the native recording → pick the meaning. */
export interface ListenQuestion extends BaseQuestion {
  kind: 'listen';
  word: PracticeWord;
  options: string[];
}

/** Five Kashmiri–English pairs to match. */
export interface MatchQuestion extends BaseQuestion {
  kind: 'match';
  pairs: PracticeWord[];
}

/** A line from a Spoken Kashmiri conversation → pick what it means. */
export interface DialogueQuestion extends BaseQuestion {
  kind: 'dialogue';
  audioUrl: string;
  imageUrl: string | null;
  speaker: string | null;
  chapterTitle: string;
  answer: string;
  options: string[];
}

export type PracticeQuestion =
  | PickKashmiriQuestion
  | PickEnglishQuestion
  | ListenQuestion
  | MatchQuestion
  | DialogueQuestion;

export type PracticeMode = 'mixed' | 'listening' | 'dialogue' | 'mistakes';

export const PRACTICE_MODES: Record<
  PracticeMode,
  { title: string; description: string }
> = {
  mixed: {
    title: 'Quick practice',
    description: 'Your glossary words, every which way. About 3 minutes.',
  },
  listening: {
    title: 'Listening',
    description: 'Hear a native speaker, pick the meaning.',
  },
  dialogue: {
    title: 'Conversations',
    description: 'Lines from the Spoken Kashmiri conversations: what did they say?',
  },
  mistakes: {
    title: 'Mistakes',
    description: 'The words that tripped you up lately.',
  },
};

export const ROUND_LENGTH = 10;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function wordKey(kashmiri: string, english: string): string {
  return `${kashmiri.trim().toLowerCase()}::${english.trim().toLowerCase()}`;
}

export function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

let questionCounter = 0;
const nextId = (kind: string) => `${kind}-${Date.now()}-${questionCounter++}`;

/**
 * Glosses too close to tell apart as options: the same, or one inside the
 * other ("grandma" / "grandmother", "go" / "go out").
 */
function tooClose(a: string, b: string): boolean {
  const x = a.toLowerCase().trim();
  const y = b.toLowerCase().trim();
  return x === y || x.includes(y) || y.includes(x);
}

/** Options for "pick the English": the answer plus up to 3 different glosses. */
function englishOptions(answer: PracticeWord, pool: PracticeWord[], count = 4): string[] {
  const seen = new Set([answer.english.toLowerCase()]);
  const distractors: string[] = [];
  for (const w of shuffle(pool)) {
    const e = w.english.toLowerCase();
    if (seen.has(e)) continue;
    if ([answer.english, ...distractors].some((other) => tooClose(other, w.english))) continue;
    seen.add(e);
    distractors.push(w.english);
    if (distractors.length >= count - 1) break;
  }
  return shuffle([answer.english, ...distractors]);
}

function kashmiriOptions(answer: PracticeWord, pool: PracticeWord[], count = 3): PracticeWord[] {
  const seenK = new Set([answer.kashmiri.toLowerCase()]);
  const seenE = new Set([answer.english.toLowerCase()]);
  const distractors: PracticeWord[] = [];
  for (const w of shuffle(pool)) {
    // A distractor with the same meaning would also be right.
    if (seenK.has(w.kashmiri.toLowerCase()) || seenE.has(w.english.toLowerCase())) continue;
    if ([answer, ...distractors].some((other) => tooClose(other.english, w.english))) continue;
    seenK.add(w.kashmiri.toLowerCase());
    seenE.add(w.english.toLowerCase());
    distractors.push(w);
    if (distractors.length >= count - 1) break;
  }
  return shuffle([answer, ...distractors]);
}

// ---------------------------------------------------------------------------
// Word pool
// ---------------------------------------------------------------------------

function fromGlossary(word: WordEntry): PracticeWord {
  return {
    key: wordKey(word.kashmiri, word.english),
    kashmiri: word.kashmiri,
    english: word.english,
    audioUrl: word.audio_url ?? null,
    inGlossary: true,
  };
}

function starterPool(): PracticeWord[] {
  return allStarterEntries().map((entry) => ({
    key: wordKey(entry.kashmiri, entry.english),
    kashmiri: entry.kashmiri,
    english: entry.english,
    audioUrl: dictionaryAudioUrls(entry.audioId)[0] ?? null,
    inGlossary: false,
  }));
}

/** Words a practice round can use; glossary first. */
export const MIN_GLOSSARY_FOR_PRACTICE = 8;

export interface WordPool {
  glossary: PracticeWord[];
  /** Dictionary words not in the glossary — top-ups and distractors. */
  extras: PracticeWord[];
}

export async function loadWordPool(userId?: string | null): Promise<WordPool> {
  const words = await getGlossaryWordsWithStarters(userId ?? undefined).catch(() => [] as WordEntry[]);
  const glossary = dedupe(words.map(fromGlossary)).filter(
    // Very long entries (whole sentences) make poor quiz options.
    (w) => w.english.length <= 48 && w.kashmiri.length <= 48
  );
  const have = new Set(glossary.map((w) => w.key));
  const extras = starterPool().filter((w) => !have.has(w.key));
  return { glossary, extras };
}

function dedupe(words: PracticeWord[]): PracticeWord[] {
  const seen = new Set<string>();
  return words.filter((w) => (seen.has(w.key) ? false : (seen.add(w.key), true)));
}

// ---------------------------------------------------------------------------
// Seen words and mistakes (per account, on the device)
// ---------------------------------------------------------------------------

const seenKey = (userId?: string | null) => `practiceSeen:${userId ?? 'anonymous'}`;
const mistakesKey = (userId?: string | null) => `practiceMistakes:${userId ?? 'anonymous'}`;
const MAX_MISTAKES = 40;

export async function getSeenWordKeys(userId?: string | null): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(seenKey(userId));
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

export async function markWordsSeen(userId: string | null | undefined, keys: string[]): Promise<void> {
  const seen = await getSeenWordKeys(userId);
  keys.forEach((k) => seen.add(k));
  await AsyncStorage.setItem(seenKey(userId), JSON.stringify([...seen].slice(-2000)));
}

export async function getMistakes(userId?: string | null): Promise<PracticeWord[]> {
  try {
    const raw = await AsyncStorage.getItem(mistakesKey(userId));
    return raw ? (JSON.parse(raw) as PracticeWord[]) : [];
  } catch {
    return [];
  }
}

/**
 * Words missed this round go to the front of the mistakes list; words answered
 * right first time in a mistakes round come off it.
 */
export async function updateMistakes(
  userId: string | null | undefined,
  missed: PracticeWord[],
  cleared: string[]
): Promise<void> {
  const current = await getMistakes(userId);
  const clearedSet = new Set(cleared);
  const missedKeys = new Set(missed.map((w) => w.key));
  const next = [
    ...missed,
    ...current.filter((w) => !missedKeys.has(w.key) && !clearedSet.has(w.key)),
  ].slice(0, MAX_MISTAKES);
  await AsyncStorage.setItem(mistakesKey(userId), JSON.stringify(next));
}

// ---------------------------------------------------------------------------
// Dialogue lines
// ---------------------------------------------------------------------------

interface DialogueLine {
  audioUrl: string;
  imageUrl: string | null;
  speaker: string | null;
  english: string;
}

const spokenCourse = allCourses.find((c) => c.id === 'spoken-kashmiri');

function chapterLines(chapter: number): { title: string; lines: DialogueLine[] } | null {
  const content = getSpokenKashmiriChapterContent(chapter);
  const lesson = spokenCourse?.lessons.find((l) => l.number === chapter);
  if (!content || !lesson) return null;
  const seen = new Set<string>();
  const lines = content.exchanges
    .filter((e) => {
      const text = e.english.trim();
      // Skip one-word captions and paragraph-long narration.
      if (text.length < 6 || text.length > 110) return false;
      if (seen.has(text.toLowerCase())) return false;
      seen.add(text.toLowerCase());
      return true;
    })
    .map((e) => ({
      audioUrl: resolveCourseAudioUrl(`${lesson.audioBaseUrl}${e.audio}`),
      imageUrl: lesson.imageBaseUrl && e.image ? `${lesson.imageBaseUrl}${e.image}` : null,
      speaker: e.speaker,
      english: e.english.trim(),
    }));
  return { title: lesson.title, lines };
}

/**
 * Chapters to draw conversation lines from: the ones the learner has worked
 * through, or the first few conversations if they haven't started the course.
 */
export async function dialogueChapters(userId?: string | null): Promise<number[]> {
  if (!spokenCourse) return [];
  let done: string[] = [];
  try {
    done = await getStartedLessonIds(userId, spokenCourse.id, spokenCourse.lessons);
  } catch {
    // fall through to the opening chapters
  }
  const chapters = spokenCourse.lessons
    .filter((l) => done.includes(l.id))
    .map((l) => l.number)
    // Conversations only: the later chapters are narratives and poems.
    .filter((n) => n <= 31);
  return chapters.length ? chapters : [1, 2, 3];
}

function dialogueQuestions(chapters: number[], count: number): DialogueQuestion[] {
  const questions: DialogueQuestion[] = [];
  const pools = chapters
    .map((n) => chapterLines(n))
    .filter((c): c is { title: string; lines: DialogueLine[] } => !!c && c.lines.length >= 4);
  if (!pools.length) return questions;

  const picks = shuffle(pools.flatMap((pool) => pool.lines.map((line) => ({ pool, line }))));
  for (const { pool, line } of picks.slice(0, count)) {
    // Distractors from the same conversation: plausible, so you have to listen.
    const others = shuffle(pool.lines.filter((l) => l.english !== line.english))
      .slice(0, 3)
      .map((l) => l.english);
    questions.push({
      id: nextId('dialogue'),
      kind: 'dialogue',
      audioUrl: line.audioUrl,
      imageUrl: line.imageUrl,
      speaker: line.speaker,
      chapterTitle: pool.title,
      answer: line.english,
      options: shuffle([line.english, ...others]),
    });
  }
  return questions;
}

// ---------------------------------------------------------------------------
// Building a round
// ---------------------------------------------------------------------------

export interface PracticeRound {
  mode: PracticeMode;
  questions: PracticeQuestion[];
  /** Top-up words used this round, so the learner can be offered to keep them. */
  topUps: PracticeWord[];
}

export interface BuildOptions {
  userId?: string | null;
  mode: PracticeMode;
  /** For 'dialogue': a single chapter (from a lesson's "Practise" button). */
  chapter?: number;
}

export async function buildRound({ userId, mode, chapter }: BuildOptions): Promise<PracticeRound> {
  if (mode === 'dialogue') {
    const chapters = chapter ? [chapter] : await dialogueChapters(userId);
    return { mode, questions: dialogueQuestions(chapters, ROUND_LENGTH), topUps: [] };
  }

  const [pool, seen] = await Promise.all([loadWordPool(userId), getSeenWordKeys(userId)]);
  const everyone = [...pool.glossary, ...pool.extras];

  let targets: PracticeWord[];
  let topUps: PracticeWord[] = [];
  if (mode === 'mistakes') {
    targets = shuffle(await getMistakes(userId)).slice(0, ROUND_LENGTH);
  } else {
    const source = mode === 'listening' ? pool.glossary.filter((w) => w.audioUrl) : pool.glossary;
    targets = shuffle(source).slice(0, ROUND_LENGTH);
    if (targets.length < MIN_GLOSSARY_FOR_PRACTICE) {
      const extras = mode === 'listening' ? pool.extras.filter((w) => w.audioUrl) : pool.extras;
      topUps = shuffle(extras).slice(0, ROUND_LENGTH - targets.length);
      targets = shuffle([...targets, ...topUps]);
    }
  }

  const tagFor = (w: PracticeWord): BaseQuestion['tag'] =>
    mode === 'mistakes' ? 'mistake' : seen.has(w.key) ? undefined : 'new';

  const questions: PracticeQuestion[] = [];
  targets.forEach((word, i) => {
    const base = { tag: tagFor(word) };
    if (mode === 'listening' && word.audioUrl) {
      questions.push({ ...base, id: nextId('listen'), kind: 'listen', word, options: englishOptions(word, everyone) });
      return;
    }
    // A new word is met by recognising it, from either side (pick its meaning,
    // or pick it out given the meaning), never by ear alone. After that, any of
    // the three. A whole glossary can be "new" at first, so a round of only one
    // kind would be dull.
    const roll = base.tag === 'new' ? (i % 2 === 0 ? 0 : 1) : (i + Math.floor(Math.random() * 3)) % 3;
    if (roll === 2 && word.audioUrl) {
      questions.push({ ...base, id: nextId('listen'), kind: 'listen', word, options: englishOptions(word, everyone) });
    } else if (roll === 1) {
      questions.push({ ...base, id: nextId('pick-k'), kind: 'pick-kashmiri', word, options: kashmiriOptions(word, everyone) });
    } else {
      questions.push({ ...base, id: nextId('pick-e'), kind: 'pick-english', word, options: englishOptions(word, everyone) });
    }
  });

  // One match-the-pairs in a mixed round, once there are enough words for it.
  if (mode === 'mixed' && targets.length >= 5) {
    const pairs = kashmiriOptions(targets[0], targets, 5);
    if (pairs.length === 5) {
      questions.splice(Math.min(5, questions.length), 0, { id: nextId('match'), kind: 'match', pairs });
    }
  }

  return { mode, questions, topUps };
}

/** Whether each mode has enough material to run, for the Practice hub. */
export async function modeAvailability(userId?: string | null): Promise<Record<PracticeMode, boolean>> {
  const [mistakes] = await Promise.all([getMistakes(userId)]);
  return { mixed: true, listening: true, dialogue: !!spokenCourse, mistakes: mistakes.length > 0 };
}
