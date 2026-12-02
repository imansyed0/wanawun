interface AppleSignInButtonProps {
  mode: 'signIn' | 'signUp';
  onSignedIn: () => void;
  onError: (message: string) => void;
}

/** Sign in with Apple is iPhone-only in Wanwun; nothing to show on web. */
export function AppleSignInButton(_props: AppleSignInButtonProps) {
  return null;
}
