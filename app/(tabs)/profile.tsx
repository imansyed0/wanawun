import { useCallback, useState } from 'react';
import { Alert, View, Text, StyleSheet, Modal, ActivityIndicator, ScrollView, Switch, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useFocusEffect } from 'expo-router';
import { useBottomTabBarHeight } from 'expo-router/tabs';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/src/components/ui/Button';
import { Card } from '@/src/components/ui/Card';
import { ScreenHeaderDecoration } from '@/src/components/ui/KashmiriPattern';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '@/src/constants/theme';
import { useAuth } from '@/src/hooks/useAuth';
import { useTutorialStore } from '@/src/stores/tutorialStore';
import { TourGlow } from '@/src/components/tutorial/TourGlow';
import { StreakWeek } from '@/src/components/progress/StreakWeek';
import { getProgress, useProgressStore, type ProgressSnapshot } from '@/src/services/progressService';
import { getGlossaryWords } from '@/src/services/wordService';
import { deleteAccount } from '@/src/services/accountService';
import {
  analyticsAvailable,
  getAnalyticsAnswer,
  setAnalyticsAnswer,
} from '@/src/services/analyticsService';
import {
  REMINDER_TIMES,
  disableReminder,
  enableReminder,
  formatReminderTime,
  getReminderSettings,
  remindersSupported,
  type ReminderSettings,
} from '@/src/services/reminderService';

export default function ProfileScreen() {
  const router = useRouter();
  const tabBarHeight = useBottomTabBarHeight();
  const { user, profile, loading, signOut } = useAuth();
  const progressVersion = useProgressStore((s) => s.version);
  // Null until the glossary has been counted, and if it can't be reached.
  const [wordCount, setWordCount] = useState<number | null>(null);
  // Streak, XP and achievements: the habit layer from the Practice tab.
  const [progress, setProgress] = useState<ProgressSnapshot | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [reminder, setReminder] = useState<ReminderSettings | null>(null);
  const [reminderNote, setReminderNote] = useState<string | null>(null);
  // Off until they have said yes; see app/welcome/usage.
  const [sharesUsage, setSharesUsage] = useState(false);

  async function updateReminder(enabled: boolean, hour: number, minute: number) {
    setReminderNote(null);
    // Show the change straight away; the permission prompt can take a moment.
    setReminder({ enabled, hour, minute });
    const result = enabled ? await enableReminder(hour, minute) : await disableReminder();
    if (result === 'denied') {
      setReminderNote('Notifications are off for Wanwun. Turn them on in your phone\u2019s Settings, then try again.');
    }
    setReminder(await getReminderSettings());
  }

  async function updateSharesUsage(yes: boolean) {
    if (!user) return;
    setSharesUsage(yes);
    try {
      await setAnalyticsAnswer(user.id, yes);
    } catch {
      setSharesUsage((await getAnalyticsAnswer(user.id).catch(() => null)) === true);
    }
  }

  async function handleDeleteAccount() {
    setDeleting(true);
    setDeleteError(null);

    let appleStillConnected = false;
    try {
      ({ appleStillConnected } = await deleteAccount());
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Something went wrong.');
      setDeleting(false);
      return;
    }

    // The account is gone, so the access token is dead and signOut may well
    // fail server-side. Clearing local state is what matters here.
    try {
      await signOut();
    } catch {
      // Ignored — the session is unusable either way.
    }

    setDeleting(false);
    setConfirmingDelete(false);
    router.replace('/');

    if (appleStillConnected) {
      Alert.alert(
        'Your account is deleted',
        'One last step: to disconnect Wanwun from Apple, open iPhone Settings, tap your name, then Sign in with Apple, and remove Wanwun.'
      );
    }
  }

  useFocusEffect(
    useCallback(() => {
      let active = true;

      async function loadProgressCounts() {
        if (!user?.id) {
          if (active) {
            setWordCount(null);
            setProgress(null);
          }
          return;
        }

        // Loaded apart: the streak and XP live on this phone, so losing the
        // connection must not take them down with the word count.
        const [words, snapshot] = await Promise.allSettled([
          getGlossaryWords(user.id),
          getProgress(user.id),
        ]);
        if (!active) return;
        if (words.status === 'fulfilled') setWordCount(words.value.length);
        if (snapshot.status === 'fulfilled') setProgress(snapshot.value);
      }

      loadProgressCounts();
      getReminderSettings().then((settings) => {
        if (active) setReminder(settings);
      });
      if (user?.id) {
        getAnalyticsAnswer(user.id)
          .then((answer) => {
            if (active) setSharesUsage(answer === true);
          })
          .catch(() => {});
      }

      return () => {
        active = false;
      };
    }, [user?.id, progressVersion])
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <Text style={styles.loadingText}>Loading...</Text>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.authPrompt}>
          <Text style={styles.title}>Join Wanwun</Text>
          <Text style={styles.subtitle}>
            Sign in to track your progress and play with friends
          </Text>
          <View style={styles.authButtons}>
            <View>
              <Button
                title="Sign In"
                onPress={() => router.push('/auth/login')}
                size="lg"
              />
              <TourGlow step="profile" radius={BorderRadius.md} />
            </View>
            <Button
              title="Create Account"
              onPress={() => router.push('/auth/register')}
              variant="outline"
              size="lg"
            />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Scrolls: on a short screen Sign Out was sliced by the tab bar and
          Delete Account was off the bottom entirely, with no way to reach
          either. Account deletion has to stay reachable on every phone. */}
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: tabBarHeight + Spacing.lg },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(profile?.display_name ?? 'P')[0].toUpperCase()}
            </Text>
          </View>
          <Text style={styles.displayName}>{profile?.display_name ?? 'Player'}</Text>
          <Text style={styles.email}>{user.email}</Text>
        </View>

        <ScreenHeaderDecoration variant="saffron" />

        {/* Rating and Games played were cut: both counted games that don't
            exist yet (Koshur Clash is hidden until it ships), so they always read
            1000 and 0. */}
        <View style={styles.statsGrid}>
          <Card style={styles.statCard}>
            <Text style={[styles.statValue, { color: Colors.secondary }]}>
              {'\u{1F525}'} {progress?.streak ?? 0}
            </Text>
            <Text style={styles.statLabel}>Day streak</Text>
          </Card>
          <Card style={styles.statCard}>
            <Text style={styles.statValue}>{progress?.totalXp ?? 0}</Text>
            <Text style={styles.statLabel}>Total XP</Text>
          </Card>
          <Card style={styles.statCard}>
            <Text style={styles.statValue}>{wordCount ?? '\u2013'}</Text>
            <Text style={styles.statLabel}>Words kept</Text>
          </Card>
        </View>

        {progress ? (
          <Card style={styles.reminderCard}>
            <View style={styles.reminderRow}>
              <Text style={[styles.reminderTitle, { flex: 1 }]}>This week</Text>
              <Text style={styles.reminderSubtitle}>Best streak: {progress.bestStreak}</Text>
            </View>
            <StreakWeek week={progress.week} size={26} />
          </Card>
        ) : null}

        {progress ? (
          <Card style={styles.reminderCard}>
            <View style={styles.reminderRow}>
              <Text style={[styles.reminderTitle, { flex: 1 }]}>Achievements</Text>
              <Text style={styles.reminderSubtitle}>
                {progress.achievements.filter((a) => a.earned).length} of {progress.achievements.length}
              </Text>
            </View>
            {progress.achievements.map((a) => (
              <View key={a.id} style={styles.achievement}>
                <View style={[styles.achievementBadge, a.earned && styles.achievementBadgeEarned]}>
                  <Text style={[styles.achievementStar, a.earned && styles.achievementStarEarned]}>{'★'}</Text>
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[styles.achievementTitle, !a.earned && styles.achievementTitleLocked]}>
                    {a.title}
                  </Text>
                  <Text style={styles.reminderSubtitle}>{a.description}</Text>
                  {!a.earned ? (
                    <View style={styles.achievementTrack}>
                      <View style={[styles.achievementFill, { width: `${Math.round((a.current / a.target) * 100)}%` }]} />
                    </View>
                  ) : null}
                </View>
                <Text style={styles.reminderSubtitle}>
                  {a.earned ? '✓' : `${a.current}/${a.target}`}
                </Text>
              </View>
            ))}
          </Card>
        ) : null}

        <Card style={styles.reminderCard}>
          <View style={styles.reminderRow}>
            <View style={styles.reminderText}>
              <Text style={styles.reminderTitle}>Daily reminder</Text>
              <Text style={styles.reminderSubtitle}>
                {remindersSupported
                  ? reminder?.enabled
                    ? `Naani will nudge you at ${formatReminderTime(reminder.hour, reminder.minute)}.`
                    : 'A gentle nudge from Naani to go over your words.'
                  : 'Reminders work in the Wanwun app on your phone.'}
              </Text>
            </View>
            {remindersSupported ? (
              <Switch
                value={reminder?.enabled ?? false}
                onValueChange={(on) =>
                  updateReminder(on, reminder?.hour ?? 19, reminder?.minute ?? 0)
                }
                trackColor={{ true: Colors.primary, false: Colors.border }}
                accessibilityLabel="Daily reminder"
              />
            ) : null}
          </View>

          {remindersSupported && reminder?.enabled ? (
            <View style={styles.timeRow}>
              {REMINDER_TIMES.map(({ hour, minute }) => {
                const selected = reminder.hour === hour && reminder.minute === minute;
                return (
                  <Pressable
                    key={`${hour}:${minute}`}
                    onPress={() => updateReminder(true, hour, minute)}
                    style={[styles.timePill, selected && styles.timePillSelected]}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <Text style={[styles.timePillText, selected && styles.timePillTextSelected]}>
                      {formatReminderTime(hour, minute)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {reminderNote ? <Text style={styles.reminderNote}>{reminderNote}</Text> : null}
        </Card>

        {analyticsAvailable ? (
          <Card style={styles.reminderCard}>
            <View style={styles.reminderRow}>
              <View style={styles.reminderText}>
                <Text style={styles.reminderTitle}>Share how I use the app</Text>
                <Text style={styles.reminderSubtitle}>
                  Shows us what to make better. Never your name, words or recordings. Turning this
                  off also deletes what was collected.
                </Text>
              </View>
              <Switch
                value={sharesUsage}
                onValueChange={updateSharesUsage}
                trackColor={{ true: Colors.primary, false: Colors.border }}
                accessibilityLabel="Share how I use the app"
              />
            </View>
          </Card>
        ) : null}

        <View>
          <Button
            title="Replay Naani's tour"
            onPress={() => {
              useTutorialStore.getState().start({ replay: true });
              router.push('/learn');
            }}
            variant="outline"
          />
          <TourGlow step="profile" radius={BorderRadius.md} />
        </View>
        <Button
          title="Sign Out"
          onPress={signOut}
          variant="ghost"
        />
        <Button
          title="Delete Account"
          onPress={() => {
            setDeleteError(null);
            setConfirmingDelete(true);
          }}
          variant="dangerGhost"
          size="sm"
        />
      </ScrollView>

      <Modal
        visible={confirmingDelete}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deleting) setConfirmingDelete(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Delete your account?</Text>
            <Text style={styles.modalBody}>
              This permanently removes your profile, saved words/phrases, voice recordings and
              lesson progress. It cannot be undone, and you will need to create a new
              account to use Wanwun again.
            </Text>

            {deleteError ? <Text style={styles.modalError}>{deleteError}</Text> : null}

            {deleting ? (
              <ActivityIndicator color={Colors.wrong} style={styles.modalSpinner} />
            ) : (
              <View style={styles.modalActions}>
                <Button
                  title="Delete Forever"
                  onPress={handleDeleteAccount}
                  variant="danger"
                />
                <Button
                  title="Cancel"
                  onPress={() => setConfirmingDelete(false)}
                  variant="ghost"
                />
              </View>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    padding: Spacing.lg,
    gap: Spacing.lg,
  },
  loadingText: {
    textAlign: 'center',
    marginTop: Spacing.xxl,
    color: Colors.textSecondary,
  },
  authPrompt: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  title: {
    fontSize: FontSize.xxl,
    fontFamily: FontFamily.headingBold,
    color: Colors.primaryDark,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
  authButtons: {
    gap: Spacing.sm,
    marginTop: Spacing.lg,
  },
  header: {
    alignItems: 'center',
    paddingVertical: Spacing.lg,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: Colors.secondaryLight,
  },
  avatarText: {
    fontSize: FontSize.xxl,
    fontFamily: FontFamily.bodyHeavy,
    color: '#fff',
  },
  displayName: {
    fontSize: FontSize.xl,
    fontFamily: FontFamily.heading,
    color: Colors.text,
    marginTop: Spacing.md,
  },
  email: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  statCard: {
    flex: 1,
    alignItems: 'center',
    padding: Spacing.md,
  },
  statValue: {
    fontSize: FontSize.xl,
    fontFamily: FontFamily.headingBold,
    color: Colors.primary,
  },
  statLabel: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },
  reminderCard: {
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  reminderText: {
    flex: 1,
  },
  reminderTitle: {
    fontSize: FontSize.md,
    fontFamily: FontFamily.bodyBold,
    color: Colors.text,
  },
  reminderSubtitle: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  timeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  timePill: {
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  timePillSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  timePillText: {
    fontSize: FontSize.sm,
    fontFamily: FontFamily.bodyBold,
    color: Colors.text,
  },
  timePillTextSelected: {
    color: '#fff',
  },
  achievement: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  achievementBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  achievementBadgeEarned: {
    backgroundColor: Colors.secondary,
  },
  achievementStar: {
    fontSize: 18,
    color: Colors.textLight,
  },
  achievementStarEarned: {
    color: '#fff',
  },
  achievementTitle: {
    fontSize: FontSize.sm,
    fontFamily: FontFamily.bodyBold,
    color: Colors.text,
  },
  achievementTitleLocked: {
    color: Colors.textSecondary,
  },
  achievementTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.surfaceWarm,
    overflow: 'hidden',
  },
  achievementFill: {
    height: '100%',
    backgroundColor: Colors.secondaryLight,
  },
  reminderNote: {
    fontSize: FontSize.sm,
    color: Colors.wrong,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(47, 58, 53, 0.55)',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  modalCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  modalTitle: {
    fontSize: FontSize.lg,
    fontFamily: FontFamily.headingBold,
    color: Colors.text,
  },
  modalBody: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 21,
  },
  modalError: {
    fontSize: FontSize.sm,
    color: Colors.wrong,
    fontFamily: FontFamily.bodyBold,
  },
  modalSpinner: {
    paddingVertical: Spacing.md,
  },
  modalActions: {
    gap: Spacing.xs,
  },
});
