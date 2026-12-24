export class AppleSignInCancelledError extends Error {
  readonly cancelled = true;
  constructor() {
    super('Apple sign-in was cancelled.');
    this.name = 'AppleSignInCancelledError';
  }
}

export interface AppleCredential {
  idToken: string;
  nonce: string;
  fullName: string | null;
}

export async function isAppleSignInAvailable(): Promise<boolean> {
  return false;
}

export async function nativeAppleSignIn(): Promise<AppleCredential> {
  throw new Error('Sign in with Apple is only available in the iPhone app.');
}

export async function getAppleRevocationCode(): Promise<string | null> {
  return null;
}
