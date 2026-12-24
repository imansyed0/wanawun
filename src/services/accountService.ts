import { AppleSignInCancelledError, getAppleRevocationCode } from '@/src/lib/appleSignIn';
import { supabase } from '@/src/lib/supabase';
import { forgetAnalyticsUser } from '@/src/services/analyticsService';
import { FunctionsHttpError } from '@supabase/supabase-js';

/**
 * Permanently deletes the signed-in user's account.
 *
 * The actual deletion happens in the `delete-account` edge function, which
 * needs the service role key. It removes the user's recordings and data, so
 * there is nothing to clean up client-side beyond the local session.
 *
 * People who signed in with Apple confirm with Apple first, which lets the
 * server disconnect Wanwun from their Apple account. The result says whether
 * they still need to do that themselves.
 *
 * Throws with a user-presentable message on failure.
 */
export async function deleteAccount(): Promise<{ appleStillConnected: boolean }> {
  const { data: { session } } = await supabase.auth.getSession();

  if (!session) {
    throw new Error('You are not signed in.');
  }

  let appleAuthorizationCode: string | null = null;
  if (session.user.app_metadata?.providers?.includes('apple')) {
    try {
      appleAuthorizationCode = await getAppleRevocationCode();
    } catch (error) {
      if (error instanceof AppleSignInCancelledError) {
        throw new Error('Nothing was deleted. Confirm with Apple to delete your account.');
      }
      throw error;
    }
  }

  const { data, error } = await supabase.functions.invoke('delete-account', {
    method: 'POST',
    body: { appleAuthorizationCode },
  });

  if (error) {
    throw new Error(await readFunctionError(error));
  }

  await forgetAnalyticsUser(session.user.id);

  return { appleStillConnected: data?.appleStillConnected === true };
}

/**
 * supabase-js surfaces a non-2xx edge function response as an opaque
 * FunctionsHttpError; the body carrying our actual message has to be read off
 * the underlying Response.
 */
async function readFunctionError(error: unknown): Promise<string> {
  const fallback = 'Could not delete your account. Please try again.';

  if (error instanceof FunctionsHttpError) {
    try {
      const body = await error.context.json();
      if (typeof body?.error === 'string') return body.error;
    } catch {
      // Body was not JSON — fall through to the generic message.
    }
  }

  return fallback;
}
