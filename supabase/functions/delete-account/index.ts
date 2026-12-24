// Deletes the calling user's own account.
//
// App Store Review guideline 5.1.1(v) requires any app that supports account
// creation to let users delete that account from inside the app. Removing a
// row from auth.users needs the service role key, which can never ship in the
// client, so the deletion happens here instead.
//
// The only account this function will ever delete is the one identified by the
// caller's own access token — there is no user id in the request body to
// tamper with.
//
// deleteUserData.ts removes what doesn't cascade (files, games) and then the
// user. apple.ts then disconnects Sign in with Apple, which needs the secrets
// APPLE_TEAM_ID, APPLE_KEY_ID and APPLE_PRIVATE_KEY. Without them, or if Apple is
// down, the account is still deleted and the app is told Apple is still connected.
//
// Usage events at PostHog go too (../_shared/posthog.ts lists its secrets). If that
// fails the account is still deleted, and the log line below says whose events to
// delete by hand in PostHog.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.99.3';
import { deletePostHogPerson, postHogConfig } from '../_shared/posthog.ts';
import { revokeApple } from './apple.ts';
import { deleteUserData } from './deleteUserData.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error('delete-account is missing one of SUPABASE_URL/ANON_KEY/SERVICE_ROLE_KEY');
    return json({ error: 'Server is misconfigured' }, 500);
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return json({ error: 'Not signed in' }, 401);
  }

  // Resolve the caller from their own token. The platform already rejects
  // requests without a syntactically valid JWT, but that check also passes for
  // a bare anon key, so establish which *user* is asking before deleting.
  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: { user }, error: userError } = await callerClient.auth.getUser();

  if (userError || !user) {
    return json({ error: 'Not signed in' }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Builds from before Apple was disconnected send no body.
  const body = await req.json().catch(() => null);
  const appleCode = typeof body?.appleAuthorizationCode === 'string' ? body.appleAuthorizationCode : null;
  const appleIdentity = user.identities?.find((identity) => identity.provider === 'apple');

  try {
    await deleteUserData(adminClient, user.id);
  } catch (error) {
    console.error(`Failed to delete user ${user.id}`, error);
    return json({ error: 'Could not delete your account. Please try again, or email hello@wanwun.org.' }, 500);
  }
  console.log(`Deleted user ${user.id}`);

  try {
    const postHog = postHogConfig((name) => Deno.env.get(name));
    if (postHog) await deletePostHogPerson(postHog, user.id);
    else console.log('PostHog secrets are not set, so no usage events were deleted');
  } catch (error) {
    console.error(`DELETE BY HAND in PostHog: person ${user.id}`, error);
  }

  // Last, so a failed deletion never leaves someone unable to sign in. The
  // account is already gone, so nothing here may turn this into a failure.
  let appleStillConnected = false;
  if (appleIdentity) {
    try {
      const teamId = Deno.env.get('APPLE_TEAM_ID');
      const keyId = Deno.env.get('APPLE_KEY_ID');
      const privateKey = Deno.env.get('APPLE_PRIVATE_KEY');
      if (!teamId || !keyId || !privateKey) throw new Error('Apple secrets are not set');
      if (!appleCode) throw new Error('The app sent no Apple authorization code');
      await revokeApple(
        { teamId, keyId, privateKey, clientId: 'org.koshur.wanawun' },
        appleCode,
        appleIdentity.identity_data?.sub ?? appleIdentity.id,
      );
    } catch (error) {
      console.error('Could not disconnect Sign in with Apple', error);
      appleStillConnected = true;
    }
  }

  return json({ success: true, appleStillConnected }, 200);
});
