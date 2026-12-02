import AsyncStorage from '@react-native-async-storage/async-storage';
import { wordContentKey } from '@/src/services/srsService';
import type { WordEntry } from '@/src/types';

/**
 * Learner-made folders ("themes") for flashcards: Food, Family, the words from
 * last week's lesson. A folder holds words, not cards, so both directions of a
 * word come along together, and it keys them by content the same way the SRS
 * cache does, so a word that is deleted and added back stays in its folder.
 */

export interface FlashcardFolder {
  id: string;
  name: string;
  /** `wordContentKey`s of the words in the folder. */
  wordKeys: string[];
}

const STORAGE_KEY = 'flashcardFolders';

function storageKey(userId?: string | null): string {
  return `${STORAGE_KEY}:${userId ?? 'anonymous'}`;
}

export async function getFolders(userId?: string | null): Promise<FlashcardFolder[]> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (f): f is FlashcardFolder =>
        f && typeof f.id === 'string' && typeof f.name === 'string' && Array.isArray(f.wordKeys)
    );
  } catch {
    return [];
  }
}

export async function saveFolders(
  folders: FlashcardFolder[],
  userId?: string | null
): Promise<void> {
  await AsyncStorage.setItem(storageKey(userId), JSON.stringify(folders));
}

export function newFolderId(): string {
  return `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function folderHasWord(folder: FlashcardFolder, word: WordEntry): boolean {
  return folder.wordKeys.includes(wordContentKey(word));
}

/** Words of the glossary that are in the folder, in glossary order. */
export function wordsInFolder(folder: FlashcardFolder, words: WordEntry[]): WordEntry[] {
  const keys = new Set(folder.wordKeys);
  return words.filter((word) => keys.has(wordContentKey(word)));
}
