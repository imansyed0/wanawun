import { useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Grandmother } from '@/src/components/onboarding/Grandmother';
import { Button } from '@/src/components/ui/Button';
import { Colors, FontFamily, FontSize, LineHeight, Spacing, BorderRadius } from '@/src/constants/theme';
import { useAuth } from '@/src/hooks/useAuth';
import { setAnalyticsAnswer } from '@/src/services/analyticsService';

const POINTS = [
  {
    title: 'What we’d see',
    body: 'When you open the app or sign in, whether your account is new, how far you get in my tour, and when you play a lesson clip, finish a practice round or review a flashcard. Also your app version, and whether you’re on iPhone, Android or web.',
  },
  {
    title: 'What we’d never see this way',
    body: 'Your name, email, saved words, recordings, or anything you type.',
  },
  {
    title: 'Where it goes',
    body: 'To PostHog, a company that stores it for us in the EU under your account’s ID number. No ads, and we never sell your data.',
  },
];

/**
 * Asks before any usage data is collected (WAN-27). New learners see it just
 * before making an account; everyone else once, from the index route. The two
 * answers are deliberately equal: same look, same size, nothing preselected.
 */
export default function UsageScreen() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [saving, setSaving] = useState(false);

  async function answer(yes: boolean) {
    if (saving || loading) return;
    setSaving(true);
    try {
      await setAnalyticsAnswer(user?.id ?? null, yes);
    } catch {
      // Not saved means not agreed: nothing is sent, and they're asked another time.
    }
    setSaving(false);
    if (user) {
      router.replace('/');
    } else {
      router.push('/auth/register');
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.naaniRow}>
          <Grandmother pose="point" size={84} />
          <View style={styles.bubble}>
            <Text style={styles.bubbleText}>
              May we see how you use the app, jaanu? It shows us what to make better.
            </Text>
          </View>
        </View>

        {POINTS.map((point) => (
          <View key={point.title} style={styles.point}>
            <Text style={styles.pointTitle}>{point.title}</Text>
            <Text style={styles.pointBody}>{point.body}</Text>
          </View>
        ))}

        <Text style={styles.note}>
          Everything works the same either way. You can change your answer any time on Profile, and
          saying no there also deletes what we’d collected.{' '}
          <Text
            style={styles.link}
            accessibilityRole="link"
            onPress={() => Linking.openURL('https://wanwun.org/privacy.html').catch(() => {})}
          >
            Privacy policy
          </Text>
        </Text>
      </ScrollView>

      <View style={styles.footer}>
        <Button
          title="Yes, that’s fine"
          variant="outline"
          size="lg"
          onPress={() => answer(true)}
          disabled={saving || loading}
        />
        <Button
          title="No, thank you"
          variant="outline"
          size="lg"
          onPress={() => answer(false)}
          disabled={saving || loading}
        />
      </View>
    </SafeAreaView>
  );
}

// Same look as the questions before it.
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.lg,
    gap: Spacing.lg,
  },
  naaniRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  bubble: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  bubbleText: {
    fontSize: FontSize.md,
    lineHeight: LineHeight.body(FontSize.md),
    color: Colors.text,
    fontFamily: FontFamily.bodySemi,
  },
  point: {
    gap: 2,
  },
  pointTitle: {
    fontFamily: FontFamily.bodyBold,
    fontSize: FontSize.md,
    lineHeight: LineHeight.body(FontSize.md),
    color: Colors.text,
  },
  pointBody: {
    fontSize: FontSize.sm,
    lineHeight: LineHeight.body(FontSize.sm),
    color: Colors.textSecondary,
  },
  note: {
    fontSize: FontSize.sm,
    lineHeight: LineHeight.body(FontSize.sm),
    color: Colors.textSecondary,
  },
  link: {
    color: Colors.primary,
    textDecorationLine: 'underline',
  },
  footer: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.lg,
  },
});
