import { useEffect, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, type Href } from 'expo-router';
import { Grandmother } from '@/src/components/onboarding/Grandmother';
import { Button } from '@/src/components/ui/Button';
import { Colors, FontFamily, FontSize, LineHeight, Spacing, BorderRadius } from '@/src/constants/theme';
import { useAuth } from '@/src/hooks/useAuth';
import { analyticsAvailable } from '@/src/services/analyticsService';
import { getDailyGoal, type DailyGoal } from '@/src/services/dailyGoalService';
import {
  DEFAULT_REMINDER,
  REMINDER_TIMES,
  enableReminder,
  formatReminderTime,
} from '@/src/services/reminderService';

/**
 * Naani's last welcome question, phones only: when to remind them each day.
 * Picking a time asks for notification permission; "Not now" leaves the
 * reminder off, and either way it can be changed from Profile.
 */
export default function ReminderScreen() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [goal, setGoal] = useState<DailyGoal | null>(null);
  const [time, setTime] = useState({ hour: DEFAULT_REMINDER.hour, minute: DEFAULT_REMINDER.minute });
  const [saving, setSaving] = useState(false);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    getDailyGoal().then(setGoal);
  }, []);

  function carryOn() {
    if (user) {
      router.replace('/');
    } else {
      router.push((analyticsAvailable ? '/welcome/usage' : '/auth/register') as Href);
    }
  }

  async function handleRemind() {
    if (saving || loading) return;
    setSaving(true);
    let result: Awaited<ReturnType<typeof enableReminder>> = 'unsupported';
    try {
      result = await enableReminder(time.hour, time.minute);
    } catch {
      // Treated like a no: they can switch it on from Profile later.
    }
    setSaving(false);
    if (result === 'denied') {
      // Say why nothing will arrive before moving on.
      setDenied(true);
      return;
    }
    carryOn();
  }

  const ask = goal
    ? `Shall I remind you each day for your ${goal.minutes} minutes? Pick a time that suits you.`
    : 'Shall I remind you each day? Pick a time that suits you.';

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.naaniRow}>
          <Grandmother pose="point" size={84} />
          <View style={styles.bubble}>
            <Text style={styles.bubbleText}>{ask}</Text>
          </View>
        </View>

        <View style={styles.timeRow} accessibilityRole="radiogroup">
          {REMINDER_TIMES.map((option) => {
            const isSelected = option.hour === time.hour && option.minute === time.minute;
            return (
              <Pressable
                key={`${option.hour}:${option.minute}`}
                onPress={() => setTime(option)}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                style={[styles.timePill, isSelected && styles.timePillSelected]}
              >
                <Text style={[styles.timePillText, isSelected && styles.timePillTextSelected]}>
                  {formatReminderTime(option.hour, option.minute)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {denied ? (
          <Text style={styles.denied}>
            Notifications are off for Wanwun, so I can’t remind you. You can turn them on in
            your phone’s Settings, then switch the reminder on from Profile.
          </Text>
        ) : (
          <Text style={styles.note}>You can change the time or turn it off on Profile.</Text>
        )}
      </ScrollView>

      <View style={styles.footer}>
        {denied ? (
          <Button title="Continue" size="lg" onPress={carryOn} />
        ) : (
          <>
            <Button
              title={saving ? 'Setting it up...' : `Remind me at ${formatReminderTime(time.hour, time.minute)}`}
              size="lg"
              onPress={handleRemind}
              disabled={saving || loading}
            />
            <Button title="Not now" variant="ghost" onPress={carryOn} disabled={saving} />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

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
  timeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    justifyContent: 'center',
  },
  timePill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  timePillSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary,
  },
  timePillText: {
    fontSize: FontSize.md,
    fontFamily: FontFamily.bodySemi,
    color: Colors.text,
  },
  timePillTextSelected: {
    color: '#fff',
  },
  note: {
    fontSize: FontSize.sm,
    lineHeight: LineHeight.body(FontSize.sm),
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  denied: {
    fontSize: FontSize.sm,
    lineHeight: LineHeight.body(FontSize.sm),
    color: Colors.textSecondary,
    backgroundColor: Colors.surfaceLight,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
  },
  footer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.lg,
    gap: Spacing.xs,
  },
});
