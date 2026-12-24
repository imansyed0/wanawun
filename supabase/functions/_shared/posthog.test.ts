// Run with: node --test supabase/functions/_shared/posthog.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deletePostHogPerson, postHogConfig } from './posthog.ts';

const USER = '11111111-1111-4111-8111-111111111111';
const config = { host: 'https://eu.posthog.com', projectId: '42', apiKey: 'phx_test' };

function fakePostHog(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return Response.json(body, { status });
  }) as unknown as typeof fetch;
  return { calls, fetcher };
}

test('asks for the person and their events to be deleted', async () => {
  const { calls, fetcher } = fakePostHog(202, { persons_found: 1, persons_queued_for_deletion: 1, deletion_errors: [] });
  await deletePostHogPerson(config, USER, fetcher);
  assert.equal(calls[0].url, 'https://eu.posthog.com/api/projects/42/persons/bulk_delete/');
  assert.equal(new Headers(calls[0].init.headers).get('Authorization'), 'Bearer phx_test');
  assert.deepEqual(JSON.parse(calls[0].init.body as string), {
    distinct_ids: [USER], delete_events: true, delete_recordings: true,
  });
});

test('someone who never shared usage is not an error', async () => {
  const { fetcher } = fakePostHog(202, { persons_found: 0, deletion_errors: [] });
  await deletePostHogPerson(config, USER, fetcher);
});

test('fails when refused, or when a 202 lists errors', async () => {
  await assert.rejects(deletePostHogPerson(config, USER, fakePostHog(403, { detail: 'scope' }).fetcher), /403/);
  await assert.rejects(
    deletePostHogPerson(config, USER, fakePostHog(202, { deletion_errors: [{ error: 'busy' }] }).fetcher),
    /busy/,
  );
});

test('is off without both secrets, and in the EU by default', () => {
  assert.equal(postHogConfig((name) => (name === 'POSTHOG_PROJECT_ID' ? '42' : undefined)), null);
  assert.deepEqual(
    postHogConfig((name) => ({ POSTHOG_PROJECT_ID: '42', POSTHOG_PERSONAL_API_KEY: 'phx_test' })[name]),
    config,
  );
});
