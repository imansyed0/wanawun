import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { useFonts } from 'expo-font';
import {
  SpaceGrotesk_400Regular,
  SpaceGrotesk_500Medium,
  SpaceGrotesk_700Bold,
} from '@expo-google-fonts/space-grotesk';
import { Fraunces_600SemiBold, Fraunces_700Bold } from '@expo-google-fonts/fraunces';
import { RozhaOne_400Regular } from '@expo-google-fonts/rozha-one';
import { Amiri_400Regular, Amiri_700Bold } from '@expo-google-fonts/amiri';
import { Stack, router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Platform, StatusBar, Text, TextInput, View } from 'react-native';
import 'react-native-reanimated';

import { useColorScheme } from '@/components/useColorScheme';
import { BetaFeedbackButton } from '@/src/components/feedback/BetaFeedbackButton';
import { QuickAddFab } from '@/src/components/glossary/QuickAddFab';
import { TutorialOverlay } from '@/src/components/tutorial/TutorialOverlay';
import { QuickAddGlossarySheet } from '@/src/components/glossary/QuickAddGlossarySheet';
import { listenForReminderTaps, refreshReminder } from '@/src/services/reminderService';
import { Colors } from '@/src/constants/theme';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  anchor: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

// Apply Space Grotesk as the default font for every Text / TextInput in the app.
// Done at module scope so the default is in place before the first render,
// instead of inside a useEffect (which fires after children already mounted).
// Individual styles can still override with Fraunces for headings/display.
const DEFAULT_FONT_STYLE = { fontFamily: 'SpaceGrotesk_400Regular' as const };
// @ts-expect-error - defaultProps exists at runtime on Text/TextInput
Text.defaultProps = Text.defaultProps || {};
// @ts-expect-error
Text.defaultProps.style = [DEFAULT_FONT_STYLE, Text.defaultProps.style];
// @ts-expect-error
TextInput.defaultProps = TextInput.defaultProps || {};
// @ts-expect-error
TextInput.defaultProps.style = [DEFAULT_FONT_STYLE, TextInput.defaultProps.style];

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
    SpaceGrotesk_400Regular,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_700Bold,
    Fraunces_600SemiBold,
    Fraunces_700Bold,
    RozhaOne_400Regular,
    Amiri_400Regular,
    Amiri_700Bold,
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  useEffect(() => {
    if (!loaded || Platform.OS !== 'web' || typeof document === 'undefined') {
      return;
    }

    document.documentElement.style.fontFamily = 'SpaceGrotesk_400Regular, system-ui, sans-serif';
    document.body.style.fontFamily = 'SpaceGrotesk_400Regular, system-ui, sans-serif';
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return <RootLayoutNav />;
}

// Solid header in the page colour. Without a background colour, iOS 26+ uses a
// see-through glass header and starts the page underneath it, so a lesson's audio
// player ended up behind the title and back button. The app only has a light
// design, so the header stays light when the phone is in dark mode.
const HEADER_OPTIONS = {
  headerBackButtonDisplayMode: 'minimal',
  headerStyle: { backgroundColor: Colors.background },
  headerShadowVisible: false,
  headerTintColor: Colors.primaryDark,
  headerUserInterfaceStyle: 'light',
} as const;

function RootLayoutNav() {
  const colorScheme = useColorScheme();

  // Naani's daily reminder: re-schedule it on launch (rotates the message,
  // drops it if permission was revoked) and open Flashcards when tapped.
  useEffect(() => {
    refreshReminder();
    return listenForReminderTaps((url) => router.push(url as never));
  }, []);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <View style={{ flex: 1 }}>
      {/* Dark clock and battery: every screen is light, even in dark mode. */}
      <StatusBar barStyle="dark-content" />
      {/* Back buttons are a plain arrow: otherwise iOS labels them with the
          previous screen's route name (e.g. "welcome/reminder"), since the
          welcome screens have no header title. */}
      <Stack screenOptions={HEADER_OPTIONS}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        {/* First launch: Naani's welcome, then her level, daily-minutes and (phones
            only) reminder questions, then an account
            (required). The welcome screen is the front door, so it can't be swiped away. */}
        <Stack.Screen name="welcome/index" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="welcome/level" options={{ headerShown: false }} />
        <Stack.Screen name="welcome/goal" options={{ headerShown: false }} />
        <Stack.Screen name="welcome/reminder" options={{ headerShown: false }} />
        {/* May we see how you use the app? Asked before an account is made, or once
            from the index route for people who already have one. */}
        <Stack.Screen name="welcome/usage" options={{ headerShown: false }} />
        <Stack.Screen name="auth/login" options={{ title: 'Sign In' }} />
        <Stack.Screen name="auth/register" options={{ title: 'Create Account' }} />
        <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
        <Stack.Screen name="game/lobby" options={{ title: 'Find a Game' }} />
        <Stack.Screen name="game/sync/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="game/async/list" options={{ title: 'My Games' }} />
        <Stack.Screen name="game/async/[id]" options={{ title: 'Koshur Messenger' }} />
        <Stack.Screen name="game/async/new" options={{ title: 'New Messenger Game', presentation: 'modal' }} />
        {/* Draws its own top bar: iOS 26+'s native bar sat over the player. */}
        <Stack.Screen name="lessons/[courseId]/[lessonId]" options={{ title: 'Lesson', headerShown: false }} />
        <Stack.Screen name="lessons/[id]" options={{ title: 'Lesson', headerShown: false }} />
        <Stack.Screen name="practice/[mode]" options={{ headerShown: false, gestureEnabled: false }} />
      </Stack>
      {/* WAN-40: always-present quick add to glossary. */}
      <QuickAddFab />
      {/* Feedback button (top right). Gated by BETA_FEEDBACK_ENABLED. */}
      <BetaFeedbackButton />
      {/* Mounted here, not in the tabs, so Naani can follow people into a
          lesson instead of vanishing when they open one. */}
      <TutorialOverlay />
      <QuickAddGlossarySheet />
      </View>
    </ThemeProvider>
  );
}
