import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/src/components/ui/Button';
import { Card } from '@/src/components/ui/Card';
import { Celebration } from '@/src/components/ui/Celebration';
import { Grandmother } from '@/src/components/onboarding/Grandmother';
import { StreakWeek } from '@/src/components/progress/StreakWeek';
import { BorderRadius, Colors, FontFamily, FontSize, LineHeight, Spacing } from '@/src/constants/theme';
import type { ActivityResult } from '@/src/services/progressService';
import type { PracticeWord } from '@/src/services/practiceService';

interface PracticeSummaryProps {
  result: ActivityResult | null;
  correct: number;
  total: number;
  seconds: number;
  missed: PracticeWord[];
  /** Dictionary words used to top up the round, not yet in the glossary. */
  topUps: PracticeWord[];
  canAddWords: boolean;
  onAddWord: (word: PracticeWord) => Promise<void>;
  onPractiseMistakes: () => void;
  onDone: () => void;
}

/** Counts a number up from zero, Duolingo's lesson-complete flourish. */
function useCountUp(target: number, duration = 700): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (target <= 0) {
      setValue(target);
      return;
    }
    const start = Date.now();
    const timer = setInterval(() => {
      const t = Math.min(1, (Date.now() - start) / duration);
      setValue(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t >= 1) clearInterval(timer);
    }, 30);
    return () => clearInterval(timer);
  }, [target, duration]);
  return value;
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function verdict(accuracy: number): string {
  if (accuracy === 100) return 'Flawless!';
  if (accuracy >= 90) return 'Shabash!';
  if (accuracy >= 70) return 'Good work';
  return 'Keep at it';
}

/** One stat in a coloured-header card, as on Duolingo's lesson-complete screen. */
function StatCard({ label, value, tint, delay }: { label: string; value: string; tint: string; delay: number }) {
  const appear = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(appear, {
      toValue: 1,
      duration: 320,
      delay,
      easing: Easing.out(Easing.back(1.6)),
      useNativeDriver: true,
    }).start();
  }, [appear, delay]);
  return (
    <Animated.View
      style={[
        styles.stat,
        { borderColor: tint, opacity: appear, transform: [{ scale: appear.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] },
      ]}
    >
      <View style={[styles.statHead, { backgroundColor: tint }]}>
        <Text style={styles.statLabel}>{label}</Text>
      </View>
      <Text style={[styles.statValue, { color: tint }]}>{value}</Text>
    </Animated.View>
  );
}

export function PracticeSummary({
  result,
  correct,
  total,
  seconds,
  missed,
  topUps,
  canAddWords,
  onAddWord,
  onPractiseMistakes,
  onDone,
}: PracticeSummaryProps) {
  const accuracy = total ? Math.round((correct / total) * 100) : 0;
  const xp = useCountUp(result?.xpEarned ?? 0);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState<string | null>(null);

  async function add(word: PracticeWord) {
    setAdding(word.key);
    try {
      await onAddWord(word);
      setAdded((prev) => new Set(prev).add(word.key));
    } catch {
      // Stays addable; the button is still there to try again.
    } finally {
      setAdding(null);
    }
  }

  const keepable = topUps.filter((w) => !w.inGlossary);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <Celebration trigger={1} id={`practice-summary-${result?.snapshot.totalXp ?? 0}`} />
        <Grandmother pose="cheer" size={140} />
        <Text style={styles.title}>{verdict(accuracy)}</Text>
        <Text style={styles.subtitle}>Practice complete</Text>
      </View>

      <View style={styles.stats}>
        <StatCard label="TOTAL XP" value={`+${xp}`} tint={Colors.secondary} delay={150} />
        <StatCard label="ACCURACY" value={`${accuracy}%`} tint={Colors.primary} delay={300} />
        <StatCard label="TIME" value={formatTime(seconds)} tint={Colors.accent} delay={450} />
      </View>

      {result?.streakExtended ? (
        <Card style={styles.card}>
          <View style={styles.streakTop}>
            <Text style={styles.streakNumber}>{result.streak}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>day streak</Text>
              <Text style={styles.cardBody}>
                {result.streak === 1
                  ? 'Day one. Come back tomorrow to keep it going.'
                  : 'Study every day so your streak doesn’t reset.'}
              </Text>
            </View>
          </View>
          <StreakWeek week={result.snapshot.week} />
        </Card>
      ) : null}

      {result?.goalReached ? (
        <Card style={styles.card}>
          <Text style={styles.cardTitle}>Daily goal reached</Text>
          <Text style={styles.cardBody}>
            {result.snapshot.todayXp} of {result.snapshot.goalXp} XP today. Naani is proud of you.
          </Text>
        </Card>
      ) : null}

      {result && (result.questsCompleted.length > 0 || result.achievementsEarned.length > 0) ? (
        <Card style={styles.card}>
          <Text style={styles.cardTitle}>
            {result.questsCompleted.length === 0
              ? result.achievementsEarned.length === 1
                ? 'New badge'
                : 'New badges'
              : result.snapshot.quests.every((q) => q.done)
                ? 'All daily quests complete!'
                : 'Quests complete'}
          </Text>
          {result.questsCompleted.map((q) => (
            <Text key={q.id} style={styles.listItem}>{'✓'}  {q.title}</Text>
          ))}
          {result.achievementsEarned.map((a) => (
            <Text key={a.id} style={styles.listItem}>{'★'}  {a.title}</Text>
          ))}
        </Card>
      ) : null}

      {canAddWords && keepable.length > 0 ? (
        <Card style={styles.card}>
          <Text style={styles.cardTitle}>Keep these words?</Text>
          <Text style={styles.cardBody}>
            Naani topped up your round from the dictionary. Add the ones you want to keep to your glossary.
          </Text>
          {keepable.map((word) => {
            const isAdded = added.has(word.key);
            return (
              <View key={word.key} style={styles.keepRow}>
                <Text style={styles.keepKashmiri}>{word.kashmiri}</Text>
                <Text style={styles.keepEnglish} numberOfLines={1}>{word.english}</Text>
                <Pressable
                  onPress={() => add(word)}
                  disabled={isAdded || adding === word.key}
                  accessibilityRole="button"
                  accessibilityLabel={isAdded ? `${word.kashmiri} added` : `Add ${word.kashmiri} to glossary`}
                  style={({ pressed }) => [styles.keepButton, isAdded && styles.keepButtonDone, pressed && { opacity: 0.7 }]}
                >
                  <Text style={[styles.keepButtonText, isAdded && styles.keepButtonTextDone]}>
                    {isAdded ? 'Added' : adding === word.key ? '…' : '+ Add'}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </Card>
      ) : null}

      <View style={styles.actions}>
        {missed.length > 0 ? (
          <Button title={`Practise ${missed.length} mistake${missed.length === 1 ? '' : 's'}`} variant="outline" onPress={onPractiseMistakes} />
        ) : null}
        <Button title="Continue" size="lg" onPress={onDone} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  hero: {
    alignItems: 'center',
    gap: Spacing.xs,
  },
  title: {
    fontFamily: FontFamily.headingBold,
    fontSize: FontSize.xxl,
    lineHeight: LineHeight.heading(FontSize.xxl),
    color: Colors.primaryDark,
  },
  subtitle: {
    fontFamily: FontFamily.bodySemi,
    fontSize: FontSize.md,
    color: Colors.textSecondary,
  },
  stats: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  stat: {
    flex: 1,
    borderWidth: 2,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
    backgroundColor: Colors.surface,
    alignItems: 'center',
  },
  statHead: {
    alignSelf: 'stretch',
    paddingVertical: 4,
    alignItems: 'center',
  },
  statLabel: {
    color: '#fff',
    fontFamily: FontFamily.bodyBold,
    fontSize: 11,
    letterSpacing: 0.6,
  },
  statValue: {
    fontFamily: FontFamily.bodyBold,
    fontSize: FontSize.xl,
    paddingVertical: Spacing.sm,
  },
  card: {
    gap: Spacing.sm,
    padding: Spacing.md,
  },
  cardTitle: {
    fontFamily: FontFamily.bodyBold,
    fontSize: FontSize.md,
    color: Colors.text,
  },
  cardBody: {
    fontSize: FontSize.sm,
    lineHeight: LineHeight.body(FontSize.sm),
    color: Colors.textSecondary,
  },
  streakTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  streakNumber: {
    fontFamily: FontFamily.headingBold,
    fontSize: 48,
    lineHeight: LineHeight.heading(48),
    color: Colors.secondary,
  },
  listItem: {
    fontSize: FontSize.sm,
    fontFamily: FontFamily.bodySemi,
    color: Colors.primaryDark,
  },
  keepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  keepKashmiri: {
    fontFamily: FontFamily.kashmiri,
    fontSize: FontSize.md,
    lineHeight: LineHeight.kashmiri(FontSize.md),
    color: Colors.accent,
  },
  keepEnglish: {
    flex: 1,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
  keepButton: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  keepButtonDone: {
    backgroundColor: Colors.primary,
  },
  keepButtonText: {
    fontFamily: FontFamily.bodyBold,
    fontSize: FontSize.xs,
    color: Colors.primaryDark,
  },
  keepButtonTextDone: {
    color: '#fff',
  },
  actions: {
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
});
