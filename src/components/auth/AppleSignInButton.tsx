import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useAuth } from '@/src/hooks/useAuth';
import { AppleSignInCancelledError, isAppleSignInAvailable } from '@/src/lib/appleSignIn';
import { BorderRadius } from '@/src/constants/theme';

interface AppleSignInButtonProps {
  mode: 'signIn' | 'signUp';
  onSignedIn: () => void;
  onError: (message: string) => void;
}

/**
 * Apple's own button (App Review expects it), shown only on iPhone/iPad where
 * Sign in with Apple is available. Renders nothing anywhere else.
 */
export function AppleSignInButton({ mode, onSignedIn, onError }: AppleSignInButtonProps) {
  const { signInWithApple } = useAuth();
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    isAppleSignInAvailable().then(setAvailable);
  }, []);

  if (!available) return null;

  async function handlePress() {
    if (busy) return;
    setBusy(true);
    onError('');
    try {
      await signInWithApple();
      onSignedIn();
    } catch (err) {
      if (err instanceof AppleSignInCancelledError) return;
      onError(err instanceof Error ? err.message : 'Apple sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppleAuthentication.AppleAuthenticationButton
      buttonType={
        mode === 'signUp'
          ? AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP
          : AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN
      }
      buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
      cornerRadius={BorderRadius.md}
      style={[styles.button, busy && styles.busy]}
      onPress={handlePress}
    />
  );
}

const styles = StyleSheet.create({
  button: {
    width: '100%',
    height: 50,
  },
  busy: {
    opacity: 0.5,
  },
});
