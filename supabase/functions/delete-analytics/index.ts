// Deletes the calling user's usage events from PostHog, and nothing else. The
// app calls it when someone turns off "Share how I use the app": taking back
// consent means what was collected with it has to go too.
//
// Like delete-account, it only ever acts on the person whose access token it
// was called with. Any failure is reported, and the app tries again next launch.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.99.3';
import { deletePostHogPerson, postHogConfig } from '../_shared/posthog.ts';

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
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const postHog = postHogConfig((name) => Deno.env.get(name));
  if (!supabaseUrl || !anonKey || !postHog) {
    console.error('delete-analytics is missing SUPABASE_URL/ANON_KEY or the PostHog secrets');
    return json({ error: 'Server is misconfigured' }, 500);
  }

  // The platform's own check also passes for a bare anon key, so find out which
  // user is asking.
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return json({ error: 'Not signed in' }, 401);
  const caller = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: userError } = await caller.auth.getUser();
  if (userError || !user) return json({ error: 'Not signed in' }, 401);

  try {
    await deletePostHogPerson(postHog, user.id);
  } catch (error) {
    console.error(`Could not delete usage events of ${user.id}`, error);
    return json({ error: 'Could not delete your usage data' }, 500);
  }
  return json({ success: true }, 200);
});
