// Disconnects Sign in with Apple when an account is deleted (Apple TN3194).
//
// We don't keep Apple tokens, so the app asks Apple for a fresh authorization
// code just before deleting. That code is swapped for a refresh token here, and
// the refresh token is revoked.

export interface AppleConfig {
  teamId: string;
  keyId: string;
  /** Contents of the .p8 key from the Apple Developer site. */
  privateKey: string;
  /** The app's bundle ID. */
  clientId: string;
}

const encoder = new TextEncoder();

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The short-lived ES256 token Apple takes as client_secret. */
export async function appleClientSecret(config: AppleConfig, now = Date.now()): Promise<string> {
  // Secrets pasted on one line keep "\n" as two characters.
  const pem = config.privateKey.replace(/\\n/g, '\n').replace(/-----[^-]+-----/g, '').replace(/\s/g, '');
  const key = await crypto.subtle.importKey(
    'pkcs8',
    Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  const iat = Math.floor(now / 1000);
  const part = (value: unknown) => base64Url(encoder.encode(JSON.stringify(value)));
  const unsigned = `${part({ alg: 'ES256', kid: config.keyId })}.${part({
    iss: config.teamId,
    iat,
    exp: iat + 300,
    aud: 'https://appleid.apple.com',
    sub: config.clientId,
  })}`;
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, encoder.encode(unsigned));
  return `${unsigned}.${base64Url(new Uint8Array(signature))}`;
}

function subjectOf(idToken: string): string | null {
  try {
    const payload = idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)).sub ?? null;
  } catch {
    return null;
  }
}

/** Throws if Apple says no, or if the code is for someone else's Apple account. */
export async function revokeApple(
  config: AppleConfig,
  code: string,
  expectedSubject: string,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const clientSecret = await appleClientSecret(config);
  const post = (path: string, fields: Record<string, string>) =>
    fetcher(`https://appleid.apple.com/auth/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: config.clientId, client_secret: clientSecret, ...fields }),
      signal: AbortSignal.timeout(10_000),
    });

  const exchanged = await post('token', { grant_type: 'authorization_code', code });
  const tokens = await exchanged.json().catch(() => ({}));
  if (!exchanged.ok) throw new Error(`Apple token exchange failed: ${exchanged.status} ${tokens.error ?? ''}`);
  if (!tokens.refresh_token) throw new Error('Apple returned no refresh token');
  if (subjectOf(tokens.id_token ?? '') !== expectedSubject) {
    throw new Error('The Apple account does not match the account being deleted');
  }

  const revoked = await post('revoke', { token: tokens.refresh_token, token_type_hint: 'refresh_token' });
  if (!revoked.ok) throw new Error(`Apple revoke failed: ${revoked.status}`);
}
