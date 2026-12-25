import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { supabase } from '@/src/lib/supabase';
import { nativeGoogleSignIn, nativeGoogleSignOut } from '@/src/lib/googleSignIn';
import { nativeAppleSignIn } from '@/src/lib/appleSignIn';
import { emailConfirmationUrl } from '@/src/lib/authRedirect';
import { clearClipProgressCache } from '@/src/services/clipProgressService';
import { clearSrsCache } from '@/src/services/srsService';
import { setAnalyticsUser, trackSignIn } from '@/src/services/analyticsService';
import type { Session, User } from '@supabase/supabase-js';
import type { Profile } from '@/src/types';

// Sign-in state is shared by the whole app: one session listener and one
// profile fetch, however many screens call useAuth(). Each call used to keep its
// own copy, so opening the app fetched the same profile ~10 times (twice per
// mounted screen), and the requests a screen actually needed queued behind them.
interface AuthState {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
}

let state: AuthState = { session: null, profile: null, loading: true };
const listeners = new Set<() => void>();
let started = false;
/** The user whose profile is loaded (or loading), to tell a sign-in from a refresh. */
let loadedUserId: string | null = null;
/** The profile fetch in flight, so a burst of auth events shares one request. */
let profileInFlight: { userId: string; promise: Promise<void> } | null = null;

function setState(patch: Partial<AuthState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

// The last profile seen on this device, so a returning learner's app opens
// straight away instead of waiting a round trip for it (the tab bar shows
// nothing while `loading`). It is refreshed in the background every launch.
const PROFILE_CACHE_PREFIX = 'auth_profile';
const profileCacheKey = (userId: string) => `${PROFILE_CACHE_PREFIX}:${userId}`;

async function readCachedProfile(userId: string): Promise<Profile | null> {
  try {
    const raw = await AsyncStorage.getItem(profileCacheKey(userId));
    const cached = raw ? (JSON.parse(raw) as Profile) : null;
    return cached?.id === userId ? cached : null;
  } catch {
    return null;
  }
}

function setProfile(profile: Profile) {
  setState({ profile });
  AsyncStorage.setItem(profileCacheKey(profile.id), JSON.stringify(profile)).catch(() => {});
}

async function clearProfileCache() {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const stale = keys.filter((key) => key.startsWith(`${PROFILE_CACHE_PREFIX}:`));
    if (stale.length > 0) await AsyncStorage.multiRemove(stale);
  } catch {
    // Best effort: a leftover cache is replaced at the next sign-in anyway.
  }
}

/**
 * A session for `user` has arrived. A different user from the one loaded is a
 * sign-in: hold `loading` until their profile is known — from this device's
 * cache if they've been here before (then refresh it quietly), otherwise from
 * the server, which also creates it for a brand-new account before any screen
 * can write rows that point at it. The same user again is a token refresh, or
 * another tab syncing the same sign-in: refresh quietly. Flipping `loading`
 * there made the tab bar unmount and come back on the Glossary, losing the
 * user's place.
 */
async function beginUser(user: User) {
  if (loadedUserId === user.id) {
    fetchProfile(user, { quiet: true });
    return;
  }
  loadedUserId = user.id;
  setAnalyticsUser(user.id);
  setState({ loading: true });
  const cached = await readCachedProfile(user.id);
  if (loadedUserId !== user.id) return;
  if (cached) {
    setState({ profile: cached, loading: false });
    fetchProfile(user, { quiet: true });
  } else {
    fetchProfile(user);
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  startAuth();
  return () => {
    listeners.delete(listener);
  };
}

const getState = () => state;

/** Runs once for the life of the app; the listener is never removed. */
function startAuth() {
  if (started) return;
  started = true;

  supabase.auth
    .getSession()
    .then(({ data: { session } }) => {
      setState({ session });
      if (session?.user) {
        beginUser(session.user);
      } else {
        setState({ loading: false });
      }
    })
    .catch(async (error) => {
      const message = error?.message ?? '';
      if (/refresh token|jwt expired|not authenticated/i.test(message)) {
        await supabase.auth.signOut().catch(() => {});
      } else {
        console.warn('Failed to restore auth session', error);
      }
      setState({ session: null, profile: null, loading: false });
    });

  supabase.auth.onAuthStateChange((_event, session) => {
    setState({ session });
    if (session?.user) {
      beginUser(session.user);
    } else {
      loadedUserId = null;
      setAnalyticsUser(null);
      setState({ profile: null, loading: false });
    }
  });
}

function fetchProfile(user: User, options: { quiet?: boolean } = {}): Promise<void> {
  // getSession() and the INITIAL_SESSION event both arrive at start-up for the
  // same user: share the request instead of sending it twice.
  if (profileInFlight?.userId === user.id) return profileInFlight.promise;
  const promise = loadProfile(user, options).finally(() => {
    if (profileInFlight?.promise === promise) profileInFlight = null;
  });
  profileInFlight = { userId: user.id, promise };
  return promise;
}

async function loadProfile(user: User, { quiet = false }: { quiet?: boolean } = {}) {
  // Signed out (or switched user) while this was loading: drop the answer.
  const stillCurrent = () => loadedUserId === user.id;
  try {
    const { data: existingProfile, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (error) throw error;

    if (existingProfile) {
      if (stillCurrent()) setProfile(existingProfile);
      return;
    }

    const displayName =
      typeof user.user_metadata?.display_name === 'string' && user.user_metadata.display_name.trim()
        ? user.user_metadata.display_name.trim()
        : user.email?.split('@')[0] ?? 'Player';

    const { data: insertedProfile, error: insertError } = await supabase
      .from('profiles')
      .insert({
        id: user.id,
        display_name: displayName,
      })
      .select('*')
      .single();

    if (insertError) {
      const { data: retryProfile, error: retryError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (retryError) throw retryError;
      if (!retryProfile) throw insertError;
      if (stillCurrent()) setProfile(retryProfile);
      return;
    }

    if (stillCurrent()) setProfile(insertedProfile);
  } catch (error) {
    console.error('Failed to load or create profile', error);
    // A failed background refresh keeps the profile already shown.
    if (!quiet && stillCurrent()) setState({ profile: null });
  } finally {
    if (stillCurrent()) setState({ loading: false });
  }
}

export function useAuth() {
  const { session, profile, loading } = useSyncExternalStore(subscribe, getState, getState);
  return {
    session,
    user: session?.user ?? null,
    profile,
    loading,
    signUp,
    resendSignUpEmail,
    signIn,
    signInWithGoogle,
    signInWithApple,
    signOut,
  };
}

async function signUp(email: string, password: string, displayName: string) {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      data: { display_name: displayName.trim() },
      emailRedirectTo: emailConfirmationUrl(),
    },
  });
  if (error) throw error;
  if (data.session) trackSignIn(data.session.user);
  return {
    ...data,
    // With email confirmation on, Supabase hides "already registered" to stop
    // email enumeration: it returns a user with no identities, no session and
    // no error, and sends no email. Surface it so the screen can say so
    // instead of "check your email" for a message that never arrives.
    alreadyRegistered:
      !data.session && Array.isArray(data.user?.identities) && data.user.identities.length === 0,
  };
}

async function resendSignUpEmail(email: string) {
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: email.trim().toLowerCase(),
    options: { emailRedirectTo: emailConfirmationUrl() },
  });
  if (error) throw error;
}

async function signIn(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  trackSignIn(data.user);
  return data;
}

async function signInWithGoogle() {
  const idToken = await nativeGoogleSignIn();
  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: 'google',
    token: idToken,
  });
  if (error) {
    // Typical causes: token `aud` (the web client ID on Android, the iOS client
    // ID on iOS) not in Supabase's Google "Client IDs" list, or a nonce mismatch.
    console.error('[GoogleSignIn] Supabase signInWithIdToken failed', {
      status: error.status,
      code: error.code,
      message: error.message,
    });
    await nativeGoogleSignOut();
    throw new Error(`Google sign-in was rejected by the server: ${error.message}`);
  }
  trackSignIn(data.user);
  return data;
}

async function signInWithApple() {
  const { idToken, nonce, fullName } = await nativeAppleSignIn();
  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: 'apple',
    token: idToken,
    nonce,
  });
  if (error) {
    // Typical cause: the Apple provider isn't enabled in Supabase, or the
    // bundle ID (org.koshur.wanawun) isn't in its Client IDs list.
    console.error('[AppleSignIn] Supabase signInWithIdToken failed', {
      status: error.status,
      code: error.code,
      message: error.message,
    });
    throw new Error(`Apple sign-in was rejected by the server: ${error.message}`);
  }
  trackSignIn(data.user);

  // Apple shares the name only the first time, and not in the token, so
  // save it now. Only replace the placeholder; never a name they chose.
  const userId = data.user?.id;
  if (fullName && userId) {
    try {
      await supabase.auth.updateUser({ data: { display_name: fullName } });
      const { data: updated } = await supabase
        .from('profiles')
        .update({ display_name: fullName })
        .eq('id', userId)
        .eq('display_name', 'Player')
        .select('*')
        .maybeSingle();
      if (updated) setProfile(updated);
    } catch {
      // The account works without a name; they'll show as "Player".
    }
  }
  return data;
}

async function signOut() {
  await clearProfileCache();
  await clearClipProgressCache();
  await clearSrsCache();
  await nativeGoogleSignOut();
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}
