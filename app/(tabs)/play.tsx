import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card } from '@/src/components/ui/Card';
import { ComingSoonModal } from '@/src/components/ui/ComingSoonModal';
import { ScreenHeaderDecoration } from '@/src/components/ui/KashmiriPattern';
import { TourGlow } from '@/src/components/tutorial/TourGlow';
import { StreakWeek } from '@/src/components/progress/StreakWeek';
import { BorderRadius, Colors, FontFamily, FontSize, LineHeight, Spacing } from '@/src/constants/theme';
import { useAuth } from '@/src/hooks/useAuth';
import { logFeatureTap } from '@/src/services/featureInterestService';
import { getMistakes, PRACTICE_MODES, type PracticeMode } from '@/src/services/practiceService';
import {
  getProgress,
  msUntilMidnight,
  useProgressStore,
  type ProgressSnapshot,
} from '@/src/services/progressService';

const MODE_ORDER: PracticeMode[] = ['mixed', 'listening', 'dialogue', 'mistakes'];
const MODE_ICONS: Record<PracticeMode, string> = {
  mixed: '\u{1F4D6}', // open book
  listening: '\u{1F3A7}', // headphones
  dialogue: '\u{1F5E3}', // speaking head
  mistakes: '\u{1F501}', // repeat
};

function hoursLeft(): string {
  const ms = msUntilMidnight();
  const hours = Math.floor(ms / 3_600_000);
  return hours >= 1 ? `${hours} h` : `${Math.max(1, Math.round(ms / 60_000))} min`;
}

/** A thin rounded progress bar. */
function Bar({ fraction, color = Colors.secondary }: { fraction: number; color?: string }) {
  return (
    <View style={styles.barTrack}>
      <View style={[styles.barFill, { width: `${Math.round(Math.min(1, fraction) * 100)}%`, backgroundColor: color }]} />
    </View>
  );
}

/**
 * The Practice tab (route stays /play). Duolingo's habit loop in Wanwun's terms:
 * today's streak and goal, three daily quests, then practice rounds built from
 * the learner's own glossary and the Spoken Kashmiri conversations.
 */
export default function PracticeScreen() {
  const router = useRouter();
  const tabBarHeight = useBottomTabBarHeight();
  const { user, loading: authLoading } = useAuth();
  const version = useProgressStore((s) => s.version);
  const [progress, setProgress] = useState<ProgressSnapshot | null>(null);
  const [mistakeCount, setMistakeCount] = useState(0);
  const [isGamesModalOpen, setIsGamesModalOpen] = useState(false);

  const refresh = useCallback(async () => {
    if (authLoading) return;
    const [snapshot, mistakes] = await Promise.all([getProgress(user?.id), getMistakes(user?.id)]);
    setProgress(snapshot);
    setMistakeCount(mistakes.length);
  }, [authLoading, user?.id]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );
  useEffect(() => {
    refresh();
  }, [version, refresh]);

  function openGames() {
    logFeatureTap('games');
    setIsGamesModalOpen(true);
  }

  const start = (mode: PracticeMode) => router.push(`/practice/${mode}` as Href);
  const questsDone = progress?.quests.filter((q) => q.done).length ?? 0;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: tabBarHeight + Spacing.lg }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Practice</Text>
          {progress ? (
            <View style={styles.chips}>
              <View style={styles.chip} accessibilityLabel={`${progress.streak} day streak`}>
                <Text style={styles.chipIcon}>{'\u{1F525}'}</Text>
                <Text style={[styles.chipText, !progress.studiedToday && styles.chipTextIdle]}>
                  {progress.streak}
                </Text>
              </View>
              <View style={styles.chip} accessibilityLabel={`${progress.totalXp} total XP`}>
                <Text style={styles.chipIcon}>{'⚡'}</Text>
                <Text style={styles.chipText}>{progress.totalXp}</Text>
              </View>
            </View>
          ) : null}
        </View>

        <ScreenHeaderDecoration variant="saffron" />

        <View>
          <Text style={styles.sectionTitle}>Practise</Text>
          <View style={styles.modes}>
            {MODE_ORDER.map((mode, index) => {
              const info = PRACTICE_MODES[mode];
              const disabled = mode === 'mistakes' && mistakeCount === 0;
              return (
                <Pressable
                  key={mode}
                  onPress={() => start(mode)}
                  disabled={disabled}
                  accessibilityRole="button"
                  accessibilityState={{ disabled }}
                  accessibilityLabel={`${info.title}. ${info.description}`}
                  style={({ pressed }) => [pressed && styles.pressed, disabled && styles.disabled]}
                >
                  <Card style={[styles.modeCard, index === 0 && styles.modeCardMain]}>
                    <Text style={styles.modeIcon}>{MODE_ICONS[mode]}</Text>
                    <View style={styles.modeText}>
                      <Text style={styles.modeTitle}>
                        {info.title}
                        {mode === 'mistakes' && mistakeCount > 0 ? ` (${mistakeCount})` : ''}
                      </Text>
                      <Text style={styles.modeDescription}>
                        {disabled ? 'Nothing missed yet. Nice.' : info.description}
                      </Text>
                    </View>
                    <Text style={styles.modeArrow}>{'›'}</Text>
                    {index === 0 ? <TourGlow step="play" radius={BorderRadius.lg} /> : null}
                  </Card>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Practice first: it's what people open this tab for. Streak and
            quests sit underneath; the chips in the header keep the headline
            numbers in view. */}
        {progress ? (
          <View>
            <Text style={styles.sectionTitle}>Your progress</Text>
            <View style={styles.progressCards}>
              <Card style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>
                    {progress.streak > 0
                      ? `${progress.streak}-day streak`
                      : 'Start a streak today'}
                  </Text>
                  <Text style={styles.cardMeta}>
                    {progress.studiedToday ? 'Done today ✓' : 'Not yet today'}
                  </Text>
                </View>
                <StreakWeek week={progress.week} size={26} />
                <View style={styles.goalRow}>
                  <Text style={styles.goalLabel}>Daily goal</Text>
                  <Text style={styles.goalValue}>
                    {Math.min(progress.todayXp, progress.goalXp)} / {progress.goalXp} XP
                  </Text>
                </View>
                <Bar fraction={progress.todayXp / progress.goalXp} color={Colors.primary} />
              </Card>
              <Card style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>Daily quests</Text>
                  <Text style={styles.cardMeta}>
                    {questsDone === progress.quests.length ? 'All done ✓' : `New in ${hoursLeft()}`}
                  </Text>
                </View>
                {progress.quests.map((quest) => (
                  <View key={quest.id} style={styles.quest}>
                    <View style={styles.rowBetween}>
                      <Text style={[styles.questTitle, quest.done && styles.questDone]}>
                        {quest.done ? '✓ ' : ''}
                        {quest.title}
                      </Text>
                      <Text style={styles.questCount}>
                        {quest.current} / {quest.target}
                      </Text>
                    </View>
                    <Bar fraction={quest.current / quest.target} />
                  </View>
                ))}
              </Card>
            </View>
          </View>
        ) : null}

        {/* Fake door (WAN-48), moved below practice so the interest logging
            carries on while games are still being built. */}
        <Pressable onPress={openGames} style={({ pressed }) => [pressed && styles.pressed]}>
          <Card style={styles.clashCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>Koshur Clash</Text>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>COMING SOON</Text>
              </View>
            </View>
            <Text style={styles.modeDescription}>
              Race a cousin or friend: translate Kashmiri words faster than they can.
            </Text>
          </Card>
        </Pressable>
      </ScrollView>

      <ComingSoonModal
        visible={isGamesModalOpen}
        onClose={() => setIsGamesModalOpen(false)}
        featureKey="games"
        title="Games are coming soon"
        description="We're still building games. Tell us what you want from a game section or any ideas you have."
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.lg, gap: Spacing.md },
  // Chips sit beside the title, not at the far right: the beta feedback
  // button floats in the top-right corner of every tab.
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  title: { fontSize: FontSize.xxl, fontFamily: FontFamily.headingBold, color: Colors.primaryDark },
  chips: { flexDirection: 'row', gap: Spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipIcon: { fontSize: 14 },
  chipText: { fontFamily: FontFamily.bodyBold, fontSize: FontSize.sm, color: Colors.secondary },
  chipTextIdle: { color: Colors.textLight },
  card: { gap: Spacing.sm, padding: Spacing.md },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  cardTitle: { fontFamily: FontFamily.bodyBold, fontSize: FontSize.md, color: Colors.text },
  cardMeta: { fontFamily: FontFamily.bodySemi, fontSize: FontSize.xs, color: Colors.textLight },
  goalRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: Spacing.xs },
  goalLabel: { fontFamily: FontFamily.bodySemi, fontSize: FontSize.sm, color: Colors.textSecondary },
  goalValue: { fontFamily: FontFamily.bodyBold, fontSize: FontSize.sm, color: Colors.primaryDark },
  barTrack: {
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.surfaceWarm,
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 5 },
  quest: { gap: 6 },
  questTitle: { fontFamily: FontFamily.bodySemi, fontSize: FontSize.sm, color: Colors.text, flexShrink: 1 },
  questDone: { color: Colors.primaryDark },
  questCount: { fontFamily: FontFamily.bodySemi, fontSize: FontSize.xs, color: Colors.textLight },
  sectionTitle: {
    fontFamily: FontFamily.bodyBold,
    fontSize: FontSize.xs,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: Colors.textLight,
    marginBottom: Spacing.sm,
  },
  modes: { gap: Spacing.sm },
  progressCards: { gap: Spacing.md },
  modeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
  },
  modeCardMain: { borderColor: Colors.primary, borderWidth: 2 },
  modeIcon: { fontSize: 26 },
  modeText: { flex: 1, gap: 2 },
  modeTitle: { fontFamily: FontFamily.bodyBold, fontSize: FontSize.md, color: Colors.text },
  modeDescription: {
    fontSize: FontSize.sm,
    lineHeight: LineHeight.body(FontSize.sm),
    color: Colors.textSecondary,
  },
  modeArrow: { fontSize: 28, color: Colors.textLight },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.55 },
  clashCard: { gap: Spacing.sm, padding: Spacing.md, backgroundColor: Colors.surfaceLight },
  badge: {
    backgroundColor: Colors.secondary,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  badgeText: { fontSize: 10, fontFamily: FontFamily.bodyBold, color: '#fff', letterSpacing: 1 },
});
