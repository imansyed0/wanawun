import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import { AppState, Platform } from 'react-native';
import { supabase } from '@/src/lib/supabase';

/**
 * Usage analytics (WAN-27): the only file that talks to PostHog.
 *
 * It exists to answer two questions: do people come back after their first
 * visit, and do they finish Naani's tour or leave partway? Adding an event means
 * adding it to AnalyticsEvent below, to the consent screen (app/welcome/usage)
 * and to site/privacy.html. Never add names, emails, words, recordings or
 * anything a person typed.
 *
 * Nothing is sent unless there is a key, the person is signed in, and they said
 * yes. Events carry the opaque Supabase user id, so everything about someone can
 * be found again and deleted when they change their mind or close their account.
 *
 * This posts to PostHog's capture API (posthog.com/docs/api/capture-v1) rather
 * than using their SDK, which adds device details to every event and fetches
 * settings that can turn on more collection remotely. Here, what is written
 * below is all that can ever be sent.
 */
export type AnalyticsEvent =
  /** Opened, or came back after a while away. */
  | { name: 'app_opened' }
  | { name: 'signed_in'; newAccount: boolean }
  | { name: 'tour_started'; replay: boolean }
  | { name: 'tour_step_reached'; step: string; position: number; replay: boolean }
  | { name: 'tour_finished'; replay: boolean }
  | { name: 'tour_skipped'; step: string; position: number; replay: boolean }
  /** The first time each clip is played. */
  | { name: 'lesson_clip_played' }
  | { name: 'practice_finished' }
  | { name: 'flashcard_reviewed' };

const KEY = process.env.EXPO_PUBLIC_POSTHOG_API_KEY?.trim() ?? '';
const HOST = (process.env.EXPO_PUBLIC_POSTHOG_HOST?.trim() || 'https://eu.i.posthog.com').replace(/\/+$/, '');

/** False when the app was built without a PostHog key: no question, no switch, no events. */
export const analyticsAvailable = KEY !== '';

const APP_VERSION = Constants.expoConfig?.version ?? null;
const APP_BUILD = Application.nativeBuildVersion ?? null;

/** Away for longer than this and coming back counts as opening the app again. */
const NEW_VISIT_AFTER_MS = 30 * 60 * 1000;
/** Events held in memory while offline; the oldest go first. */
const MAX_WAITING = 50;
const NEW_ACCOUNT_MS = 24 * 60 * 60 * 1000;

// The answer belongs to an account, so people sharing a phone don't answer for
// each other. New learners are asked before they have one: that answer waits
// here and moves to the account they then sign in with.
const ANSWER_BEFORE_ACCOUNT = 'analyticsAnswer:beforeAccount';
const answerKey = (userId: string) => `analyticsAnswer:${userId}`;
/** Set until the server confirms that what was collected is being deleted. */
const eraseKey = (userId: string) => `analyticsErase:${userId}`;

let currentUser: string | null = null;
let allowed = false;

// Sign-ins, answers and events are handled strictly in order, so an event never
// overtakes the lookup that decides whether it may be sent.
let chain: Promise<unknown> = Promise.resolve();
function inOrder<T>(work: () => Promise<T>): Promise<T> {
  const next = chain.then(work, work);
  chain = next.catch(() => {});
  return next;
}
/** For callers that must never wait for, or hear about, a problem in here. */
function quietly(work: () => Promise<unknown>): void {
  if (!analyticsAvailable) return;
  inOrder(work).catch((error) => console.warn('Analytics:', error));
}

// ---------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------

interface WaitingEvent {
  event: string;
  uuid: string;
  distinct_id: string;
  timestamp: string;
  properties: Record<string, string | number | boolean | null>;
}

let waiting: WaitingEvent[] = [];
let request: AbortController | null = null;

function send({ name, ...details }: AnalyticsEvent): void {
  if (!allowed || !currentUser) return;
  waiting.push({
    event: name,
    uuid: Crypto.randomUUID(),
    distinct_id: currentUser,
    timestamp: new Date().toISOString(),
    properties: {
      ...details,
      platform: Platform.OS,
      app_version: APP_VERSION,
      app_build: APP_BUILD,
      // Don't work out a location from the internet address.
      $geoip_disable: true,
    },
  });
  waiting = waiting.slice(-MAX_WAITING);
  void flush();
}

async function flush(): Promise<void> {
  if (request || waiting.length === 0) return;
  const mine = new AbortController();
  request = mine;
  const batch = waiting;
  waiting = [];
  let retryLater = false;
  try {
    const now = new Date().toISOString();
    const response = await fetch(`${HOST}/i/v1/analytics/events`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${KEY}`,
        'Content-Type': 'application/json',
        'PostHog-Sdk-Info': `wanwun-app/${APP_VERSION ?? '0'}`,
        'PostHog-Request-Id': Crypto.randomUUID(),
        'PostHog-Attempt': '1',
        'PostHog-Request-Timestamp': now,
      },
      body: JSON.stringify({ created_at: now, batch }),
      signal: mine.signal,
    });
    // A refusal (4xx) won't improve by asking again; a server problem might.
    retryLater = response.status >= 500 || response.status === 429;
  } catch {
    retryLater = !mine.signal.aborted;
  }
  // Stopped while this was in the air: stopSending() has already cleaned up.
  if (request !== mine) return;
  request = null;
  // Offline or down: keep them for the next event, rather than retry in a loop.
  if (retryLater) waiting = [...batch, ...waiting].slice(-MAX_WAITING);
  else void flush();
}

function stopSending(): void {
  allowed = false;
  waiting = [];
  request?.abort();
  request = null;
}

/** Records something that happened. Never throws and never makes the app wait. */
export function track(event: AnalyticsEvent): void {
  quietly(async () => send(event));
}

// ---------------------------------------------------------------------------
// Who is signed in
// ---------------------------------------------------------------------------

/** Called when someone signs in or a session is restored, and with null on sign-out. */
export function setAnalyticsUser(userId: string | null): void {
  quietly(async () => {
    if (userId === currentUser) return;
    stopSending();
    currentUser = userId;
    if (!userId) return;

    watchForReturns();
    const early = await AsyncStorage.getItem(ANSWER_BEFORE_ACCOUNT);
    if (early) {
      // Saying no here takes back a yes this account gave earlier.
      if (early === 'no' && (await AsyncStorage.getItem(answerKey(userId))) === 'yes') {
        await AsyncStorage.setItem(eraseKey(userId), '1');
      }
      await AsyncStorage.setItem(answerKey(userId), early);
      await AsyncStorage.removeItem(ANSWER_BEFORE_ACCOUNT);
    }
    allowed = (await AsyncStorage.getItem(answerKey(userId))) === 'yes';
    if (allowed) send({ name: 'app_opened' });
    else void eraseIfAsked(userId);
  });
}

/** `user` is Supabase's own record of the person who has just signed in. */
export function trackSignIn(user: {
  created_at: string;
  email_confirmed_at?: string;
  last_sign_in_at?: string;
}): void {
  const since = Math.max(Date.parse(user.created_at), Date.parse(user.email_confirmed_at ?? '') || 0);
  const now = Date.parse(user.last_sign_in_at ?? '') || Date.now();
  track({ name: 'signed_in', newAccount: now - since < NEW_ACCOUNT_MS });
}

let watching = false;
function watchForReturns(): void {
  if (watching) return;
  watching = true;
  // Phones keep an app open in the background for days, so a launch alone would
  // miss most of the times somebody comes back.
  let leftAt: number | null = null;
  AppState.addEventListener('change', (state) => {
    if (state === 'background') {
      leftAt = Date.now();
    } else if (state === 'active' && leftAt !== null) {
      if (Date.now() - leftAt > NEW_VISIT_AFTER_MS) track({ name: 'app_opened' });
      leftAt = null;
    }
  });
}

// ---------------------------------------------------------------------------
// The choice
// ---------------------------------------------------------------------------

/** What this account answered on this device: true, false, or null if never asked. */
export async function getAnalyticsAnswer(userId: string): Promise<boolean | null> {
  if (!analyticsAvailable) return null;
  return inOrder(async () => {
    const answer = await AsyncStorage.getItem(answerKey(userId));
    return answer === null ? null : answer === 'yes';
  });
}

/** Saves the answer and acts on it straight away. `userId` is null before sign-in. */
export async function setAnalyticsAnswer(userId: string | null, yes: boolean): Promise<void> {
  if (!analyticsAvailable) return;
  // Stop at once, ahead of anything still queued.
  if (!yes) stopSending();
  await inOrder(async () => {
    if (!yes) stopSending();
    const key = userId ? answerKey(userId) : ANSWER_BEFORE_ACCOUNT;
    const before = await AsyncStorage.getItem(key);
    await AsyncStorage.setItem(key, yes ? 'yes' : 'no');
    if (!userId || userId !== currentUser) return;

    if (yes) {
      await AsyncStorage.removeItem(eraseKey(userId));
      const wasAllowed = allowed;
      allowed = true;
      if (!wasAllowed) send({ name: 'app_opened' });
    } else if (before === 'yes') {
      await AsyncStorage.setItem(eraseKey(userId), '1');
      void eraseIfAsked(userId);
    }
  });
}

/**
 * Taking consent back also means deleting what was collected with it. PostHog
 * only accepts that from a server, so the delete-analytics function does it.
 * If it can't be reached, the next launch tries again.
 */
async function eraseIfAsked(userId: string): Promise<void> {
  try {
    if (!(await AsyncStorage.getItem(eraseKey(userId)))) return;
    const { error } = await supabase.functions.invoke('delete-analytics', { method: 'POST' });
    if (error) throw error;
    await AsyncStorage.removeItem(eraseKey(userId));
  } catch (error) {
    console.warn('Analytics not erased yet, will try again next launch:', error);
  }
}

/** The account is gone, and the server has deleted its events: forget it here too. */
export async function forgetAnalyticsUser(userId: string): Promise<void> {
  stopSending();
  await AsyncStorage.multiRemove([answerKey(userId), eraseKey(userId)]).catch(() => {});
}
