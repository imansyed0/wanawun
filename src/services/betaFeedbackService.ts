import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import { supabase } from '@/src/lib/supabase';

/** Matches the length check on beta_feedback.feedback (011). */
export const MAX_BETA_FEEDBACK_LENGTH = 2000;

// Which build the report came from. Read once: it can't change while the app is
// running, and a report without it is impossible to place against a TestFlight
// or Play build.
const APP_VERSION = Constants.expoConfig?.version ?? null;
// The store version above stays the same across builds; this is the iOS build
// number / Android version code that tells them apart. Null on web.
const APP_BUILD = Application.nativeBuildVersion ?? null;

async function currentUserId(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user.id ?? null;
  } catch {
    return null;
  }
}

/** A picked image, as expo-image-picker returns it. */
export interface FeedbackScreenshot {
  uri: string;
  mimeType?: string | null;
}

/** Private, insert-only bucket (migration 013). */
const SCREENSHOT_BUCKET = 'beta-feedback-screenshots';

const EXTENSION_FOR: Record<string, string> = {
  'image/png': 'png',
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
};

async function readBytes(uri: string): Promise<ArrayBuffer> {
  // On web the picker hands back a blob:/data: URL; on a phone, a file:// path.
  if (Platform.OS === 'web') return (await fetch(uri)).arrayBuffer();
  return new File(uri).arrayBuffer();
}

/** Uploads the image and returns its path in the bucket. */
async function uploadScreenshot(shot: FeedbackScreenshot): Promise<string> {
  const contentType = shot.mimeType && EXTENSION_FOR[shot.mimeType] ? shot.mimeType : 'image/jpeg';
  // A random name: the bucket's policy only accepts "<uuid>.<ext>", so one
  // upload can't overwrite another tester's file.
  const path = `${Crypto.randomUUID().toLowerCase()}.${EXTENSION_FOR[contentType]}`;
  const { error } = await supabase.storage
    .from(SCREENSHOT_BUCKET)
    .upload(path, await readBytes(shot.uri), { contentType, upsert: false });
  if (error) throw error;
  return path;
}

/**
 * Send one piece of beta-test feedback, with an optional screenshot. Throws on
 * failure so the caller can keep the typed text (and picked image) on screen
 * and offer a retry — losing someone's words is worse than making them press
 * send twice.
 *
 * TEMPORARY (beta only): delete this file when the beta ends.
 */
export async function submitBetaFeedback(
  feedback: string,
  screenshot?: FeedbackScreenshot | null,
): Promise<void> {
  const text = feedback.trim();
  if (!text) throw new Error('Feedback is empty');

  const row: Record<string, string | null> = {
    feedback: text,
    user_id: await currentUserId(),
    platform: Platform.OS,
    app_version: APP_VERSION,
    app_build: APP_BUILD,
  };
  // Only send the column when there is a screenshot, so plain feedback still
  // works against a database that doesn't have it yet.
  if (screenshot) row.screenshot_path = await uploadScreenshot(screenshot);

  const { error } = await supabase.from('beta_feedback').insert(row);
  if (error) throw error;
}
