// Deletes everything PostHog holds about one person.
//
// Needs two secrets:
//   POSTHOG_PROJECT_ID        the number in the project's settings
//   POSTHOG_PERSONAL_API_KEY  starts phx_, limited to this project and to the
//                             "person: write" scope. It can delete data, so it
//                             must never go in the app or in .env.
// POSTHOG_API_HOST is optional and defaults to PostHog's EU site.

export interface PostHogConfig {
  host: string;
  projectId: string;
  apiKey: string;
}

/** Null when PostHog isn't set up. */
export function postHogConfig(env: (name: string) => string | undefined): PostHogConfig | null {
  const projectId = env('POSTHOG_PROJECT_ID');
  const apiKey = env('POSTHOG_PERSONAL_API_KEY');
  if (!projectId || !apiKey) return null;
  return { host: env('POSTHOG_API_HOST') || 'https://eu.posthog.com', projectId, apiKey };
}

/**
 * The app sends events under the Supabase user id. Someone who never agreed to
 * share usage has no person there, which counts as done. Throws if PostHog
 * refuses or reports a problem; safe to repeat.
 */
export async function deletePostHogPerson(
  { host, projectId, apiKey }: PostHogConfig,
  userId: string,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const response = await fetcher(`${host}/api/projects/${projectId}/persons/bulk_delete/`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ distinct_ids: [userId], delete_events: true, delete_recordings: true }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`PostHog answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
  }
  // It answers 202 even when a deletion failed, and lists the failures.
  const result = await response.json();
  if (result.deletion_errors?.length) {
    throw new Error(`PostHog could not delete: ${JSON.stringify(result.deletion_errors).slice(0, 200)}`);
  }
}
