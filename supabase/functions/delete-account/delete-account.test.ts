// Run with: node --test supabase/functions/delete-account/delete-account.test.ts
import assert from 'node:assert/strict';
import { generateKeyPairSync, createPublicKey, verify } from 'node:crypto';
import { test } from 'node:test';
import { appleClientSecret, revokeApple } from './apple.ts';
import { deleteUserData } from './deleteUserData.ts';

const USER = '11111111-1111-4111-8111-111111111111';

/** Behaves like Supabase: the user can't go while they own files or games. */
function fakeAdmin(files: { bucket_id: string; name: string }[], opts: { removeError?: string } = {}) {
  const log: string[] = [];
  const state = { files: [...files], games: 2, userDeleted: false };
  const table = (name: string) => {
    const query = {
      update: () => query,
      delete: () => { state.games--; return query; },
      like: async () => { log.push(`clear ${name}`); return { error: null }; },
      eq: async () => { log.push(`clear ${name}`); return { error: null }; },
      or: async () => { log.push(`delete ${name}`); return { error: null }; },
    };
    return query;
  };
  const admin = {
    rpc: async () => ({ data: state.files.slice(0, 1000), error: null }),
    storage: {
      from: (bucket: string) => ({
        remove: async (names: string[]) => {
          if (opts.removeError) return { data: null, error: { message: opts.removeError } };
          const gone = state.files.filter((f) => f.bucket_id === bucket && names.includes(f.name));
          state.files = state.files.filter((f) => !gone.includes(f));
          log.push(`remove ${bucket} ${gone.length}`);
          return { data: gone, error: null };
        },
      }),
    },
    from: table,
    auth: {
      admin: {
        deleteUser: async () => {
          if (state.files.length || state.games) return { error: { message: 'Database error deleting user' } };
          state.userDeleted = true;
          return { error: null };
        },
      },
    },
  };
  return { admin, state, log };
}

test('removes recordings and feedback screenshots before the user', async () => {
  const { admin, state } = fakeAdmin([
    { bucket_id: 'recordings', name: `${USER}/a.m4a` },
    { bucket_id: 'beta-feedback-screenshots', name: 'x.png' },
  ]);
  await deleteUserData(admin, USER);
  assert.deepEqual(state.files, []);
  assert.equal(state.userDeleted, true);
});

test('handles more files than one batch', async () => {
  const { admin, state } = fakeAdmin(
    Array.from({ length: 1203 }, (_, i) => ({ bucket_id: 'recordings', name: `${USER}/${i}.m4a` })),
  );
  await deleteUserData(admin, USER);
  assert.equal(state.files.length, 0);
  assert.equal(state.userDeleted, true);
});

test('works for someone with no files', async () => {
  const { admin, state } = fakeAdmin([]);
  await deleteUserData(admin, USER);
  assert.equal(state.userDeleted, true);
});

test('keeps the user if their files cannot be removed', async () => {
  const { admin, state } = fakeAdmin([{ bucket_id: 'recordings', name: `${USER}/a.m4a` }], { removeError: 'down' });
  await assert.rejects(deleteUserData(admin, USER), /down/);
  assert.equal(state.userDeleted, false);
});

test('never touches files in other buckets', async () => {
  const { admin, state } = fakeAdmin([{ bucket_id: 'course-audio', name: 'lesson.mp3' }]);
  await assert.rejects(deleteUserData(admin, USER), /delete user/);
  assert.equal(state.files.length, 1);
});

const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const config = {
  teamId: 'TEAM', keyId: 'KEY', clientId: 'org.koshur.wanawun',
  privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }) as string,
};
const idToken = (sub: string) => `x.${Buffer.from(JSON.stringify({ sub })).toString('base64url')}.x`;

test('signs a valid Apple client secret, also from a one-line key', async () => {
  for (const key of [config.privateKey, config.privateKey.replace(/\n/g, '\\n')]) {
    const [head, body, signature] = (await appleClientSecret({ ...config, privateKey: key })).split('.');
    assert.ok(verify('sha256', Buffer.from(`${head}.${body}`),
      { key: createPublicKey(privateKey), dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString());
    assert.equal(claims.iss, 'TEAM');
    assert.equal(claims.sub, 'org.koshur.wanawun');
    assert.equal(claims.aud, 'https://appleid.apple.com');
  }
});

function fakeApple(sub: string, tokenStatus = 200) {
  const calls: { url: string; body: URLSearchParams }[] = [];
  const fetcher = (async (url: string, init: { body: URLSearchParams }) => {
    calls.push({ url, body: init.body });
    if (url.endsWith('/token')) {
      return Response.json(tokenStatus === 200 ? { refresh_token: 'r', id_token: idToken(sub) } : { error: 'invalid_grant' },
        { status: tokenStatus });
    }
    return new Response(null, { status: 200 });
  }) as unknown as typeof fetch;
  return { calls, fetcher };
}

test('swaps the code and revokes the refresh token', async () => {
  const { calls, fetcher } = fakeApple('me');
  await revokeApple(config, 'code', 'me', fetcher);
  assert.deepEqual(calls.map((c) => c.url), ['https://appleid.apple.com/auth/token', 'https://appleid.apple.com/auth/revoke']);
  assert.equal(calls[1].body.get('token'), 'r');
});

test('does not revoke a different Apple account, or after a refused code', async () => {
  const other = fakeApple('someone-else');
  await assert.rejects(revokeApple(config, 'code', 'me', other.fetcher), /does not match/);
  assert.equal(other.calls.length, 1);
  const refused = fakeApple('me', 400);
  await assert.rejects(revokeApple(config, 'code', 'me', refused.fetcher), /invalid_grant/);
});
