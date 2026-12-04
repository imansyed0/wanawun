import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/src/lib/supabase';
import { nativeGoogleSignIn, nativeGoogleSignOut } from '@/src/lib/googleSignIn';
import { nativeAppleSignIn } from '@/src/lib/appleSignIn';
import { emailConfirmationUrl } from '@/src/lib/authRedirect';
import { clearClipProgressCache } from '@/src/services/clipProgressService';
import { clearSrsCache } from '@/src/services/srsService';
import type { Session, User } from '@supabase/supabase-js';
import type { Profile } from '@/src/types';

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  /** The user whose profile is loaded (or loading), to tell a sign-in from a refresh. */
  const loadedUserId = useRef<string | null>(null);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        setSession(session);
        if (session?.user) {
          loadedUserId.current = session.user.id;
          setLoading(true);
          fetchProfile(session.user);
        } else {
          setLoading(false);
        }
      })
      .catch(async (error) => {
        const message = error?.message ?? '';
        if (/refresh token|jwt expired|not authenticated/i.test(message)) {
          await supabase.auth.signOut().catch(() => {});
        } else {
          console.warn('Failed to restore auth session', error);
        }
        setSession(null);
        setProfile(null);
        setLoading(false);
      });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session?.user) {
        // A token refresh, or another tab syncing the same sign-in, is not a new
        // sign-in: refresh the profile quietly. Flipping `loading` here made the
        // tab bar unmount and come back on the Glossary, losing the user's place.
        const sameUser = loadedUserId.current === session.user.id;
        loadedUserId.current = session.user.id;
        if (!sameUser) setLoading(true);
        fetchProfile(session.user, { quiet: sameUser });
      }
      else {
        loadedUserId.current = null;
        setProfile(null);
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  async function fetchProfile(user: User, { quiet = false }: { quiet?: boolean } = {}) {
    try {
      const { data: existingProfile, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (error) throw error;

      if (existingProfile) {
        setProfile(existingProfile);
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
        setProfile(retryProfile);
        return;
      }

      setProfile(insertedProfile);
    } catch (error) {
      console.error('Failed to load or create profile', error);
      // A failed background refresh keeps the profile already shown.
      if (!quiet) setProfile(null);
    } finally {
      setLoading(false);
    }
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
    await clearClipProgressCache();
    await clearSrsCache();
    await nativeGoogleSignOut();
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }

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
