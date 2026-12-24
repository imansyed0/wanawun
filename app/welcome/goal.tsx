import { useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, type Href } from 'expo-router';
import { Grandmother } from '@/src/components/onboarding/Grandmother';
import { Button } from '@/src/components/ui/Button';
import { Colors, FontFamily, FontSize, LineHeight, Spacing, BorderRadius } from '@/src/constants/theme';
import { useAuth } from '@/src/hooks/useAuth';
import { analyticsAvailable } from '@/src/services/analyticsService';
import { DAILY_GOALS, saveDailyGoal } from '@/src/services/dailyGoalService';
import { remindersSupported } from '@/src/services/reminderService';

/**
 * Naani's second question, after the level one: how many minutes a day. The
 * answer starts the Flashcards daily limit, and on a phone leads into the
 * reminder question.
 */
export default function GoalScreen() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [selected, setSelected] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleContinue() {
    if (selected === null || saving || loading) return;
    setSaving(true);
    try {
      await saveDailyGoal(selected);
    } catch {
      // Not fatal: Flashcards simply starts with no daily limit.
    }
    setSaving(false);

    if (remindersSupported) {
      router.push('/welcome/reminder' as Href);
    } else if (user) {
      router.replace('/');
    } else {
      router.push((analyticsAvailable ? '/welcome/usage' : '/auth/register') as Href);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.naaniRow}>
          <Grandmother pose="kangri" size={84} />
          <View style={styles.bubble}>
            <Text style={styles.bubbleText}>
              And how much time can you give me each day, jaanu?
            </Text>
          </View>
        </View>

        <View style={styles.options} accessibilityRole="radiogroup">
          {DAILY_GOALS.map((goal) => {
            const isSelected = selected === goal.minutes;
            return (
              <Pressable
                key={goal.minutes}
                onPress={() => setSelected(goal.minutes)}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                style={({ pressed }) => [
                  styles.option,
                  isSelected && styles.optionSelected,
                  pressed && styles.optionPressed,
                ]}
              >
                <View style={[styles.radio, isSelected && styles.radioSelected]}>
                  {isSelected ? <View style={styles.radioDot} /> : null}
                </View>
                <View style={styles.optionText}>
                  <Text style={styles.optionTitle}>{goal.title}</Text>
                  <Text style={styles.optionDescription}>{goal.description}</Text>
                  <Text style={styles.optionCards}>{`About ${goal.cards} flashcards`}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.note}>
          You can change this any time from the daily limit on Flashcards.
        </Text>
      </ScrollView>

      <View style={styles.footer}>
        <Button
          title={saving ? 'Saving...' : 'Continue'}
          size="lg"
          onPress={handleContinue}
          disabled={selected === null || saving || loading}
        />
      </View>
    </SafeAreaView>
  );
}

// Same look as the level question before it.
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
  options: {
    gap: Spacing.sm,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    borderColor: Colors.border,
    padding: Spacing.md,
  },
  optionSelected: {
    borderColor: Colors.primary,
    backgroundColor: '#F3F7F5',
  },
  optionPressed: {
    opacity: 0.85,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  radioSelected: {
    borderColor: Colors.primary,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.primary,
  },
  optionText: {
    flex: 1,
    gap: 2,
  },
  optionTitle: {
    fontFamily: FontFamily.bodyBold,
    fontSize: FontSize.md,
    lineHeight: LineHeight.body(FontSize.md),
    color: Colors.text,
  },
  optionDescription: {
    fontSize: FontSize.sm,
    lineHeight: LineHeight.body(FontSize.sm),
    color: Colors.textSecondary,
  },
  optionCards: {
    fontSize: FontSize.xs,
    fontFamily: FontFamily.bodySemi,
    color: Colors.primary,
    marginTop: 2,
  },
  note: {
    fontSize: FontSize.sm,
    lineHeight: LineHeight.body(FontSize.sm),
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  footer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.lg,
  },
});
