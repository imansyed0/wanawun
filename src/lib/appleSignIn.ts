import { Platform } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';

/** Thrown when the user closes the Apple sheet. */
export class AppleSignInCancelledError extends Error {
  readonly cancelled = true;
  constructor() {
    super('Apple sign-in was cancelled.');
    this.name = 'AppleSignInCancelledError';
  }
}

export interface AppleCredential {
  idToken: string;
  /** The raw nonce; Apple only saw its SHA-256, Supabase checks the pair. */
  nonce: string;
  /** Apple sends the name only on the very first sign-in, so keep it then. */
  fullName: string | null;
}

/** Sign in with Apple is iPhone/iPad only here (Apple requires it there). */
export async function isAppleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

export async function nativeAppleSignIn(): Promise<AppleCredential> {
  const nonce = Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    nonce,
  );

  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });

    if (!credential.identityToken) {
      throw new Error('Apple returned no identity token. Please try again.');
    }

    const name = [credential.fullName?.givenName, credential.fullName?.familyName]
      .filter(Boolean)
      .join(' ')
      .trim();

    return { idToken: credential.identityToken, nonce, fullName: name || null };
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      (error as { code?: string }).code === 'ERR_REQUEST_CANCELED'
    ) {
      throw new AppleSignInCancelledError();
    }
    throw error;
  }
}
