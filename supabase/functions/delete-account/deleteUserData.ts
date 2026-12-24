// Deletes a user and everything that would otherwise block or outlive them.
// Every step can be repeated, so a failed deletion can simply be tried again.

const USER_BUCKETS = ['recordings', 'beta-feedback-screenshots'];
const BATCH = 500;

function check(step: string, error: unknown): void {
  if (error) {
    const message = (error as { message?: string }).message ?? String(error);
    throw new Error(`${step}: ${message}`);
  }
}

// deno-lint-ignore no-explicit-any
export async function deleteUserData(admin: any, userId: string): Promise<void> {
  // 1. Files. Supabase won't delete a user who still owns any.
  for (let round = 0; ; round++) {
    if (round === 50) throw new Error('files are still there after 50 rounds');
    const { data, error } = await admin.rpc('storage_files_of_user', { user_id_input: userId });
    check('list files', error);
    const files = ((data ?? []) as { bucket_id: string; name: string }[])
      .filter((file) => USER_BUCKETS.includes(file.bucket_id))
      .slice(0, BATCH);
    if (files.length === 0) break;

    for (const bucket of USER_BUCKETS) {
      const names = files.filter((file) => file.bucket_id === bucket).map((file) => file.name);
      if (names.length === 0) continue;
      const { data: removed, error: removeError } = await admin.storage.from(bucket).remove(names);
      check(`remove files from ${bucket}`, removeError);
      // The Storage API reports what it removed; removing nothing isn't an error.
      if (!removed?.length) throw new Error(`remove files from ${bucket}: nothing was removed`);
    }
  }

  // 2. Links to those files. Words are shared, so the row stays without audio.
  const { error: wordsError } = await admin
    .from('words').update({ audio_url: null }).like('audio_url', `%/recordings/${userId}/%`);
  check('clear word audio', wordsError);
  const { error: feedbackError } = await admin
    .from('beta_feedback').update({ screenshot_path: null }).eq('user_id', userId);
  check('clear feedback screenshots', feedbackError);

  // 3. Games point at profiles without a cascade, so they would block step 4.
  for (const table of ['sync_games', 'async_games']) {
    const { error } = await admin.from(table).delete().or(`player_a.eq.${userId},player_b.eq.${userId}`);
    check(`delete ${table}`, error);
  }

  // 4. The user. Profile, vocab, progress and reviews cascade from here.
  const { error } = await admin.auth.admin.deleteUser(userId);
  check('delete user', error);
}
