import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/src/components/ui/Button';
import { Card } from '@/src/components/ui/Card';
import { Loader } from '@/src/components/ui/Loader';
import { PlayButton } from '@/src/components/ui/RecordControls';
import { Grandmother } from '@/src/components/onboarding/Grandmother';
import { MatchPairs } from '@/src/components/practice/MatchPairs';
import { PracticeSummary } from '@/src/components/practice/PracticeSummary';
import { BorderRadius, Colors, FontFamily, FontSize, LineHeight, Spacing } from '@/src/constants/theme';
import { useAuth } from '@/src/hooks/useAuth';
import { playAudio, stopAudio, linkAudioToWord } from '@/src/services/audioService';
import { addGlossaryWord, invalidateWordCache } from '@/src/services/wordService';
import { submitBetaFeedback } from '@/src/services/betaFeedbackService';
import { useQuickAddStore } from '@/src/stores/quickAddStore';
import {
  buildRound,
  shuffle,
  markWordsSeen,
  updateMistakes,
  PRACTICE_MODES,
  type PracticeMode,
  type PracticeQuestion,
  type PracticeWord,
} from '@/src/services/practiceService';
import { noteActivity, recordActivity, type ActivityResult } from '@/src/services/progressService';

type Phase = 'loading' | 'empty' | 'playing' | 'review-intro' | 'summary';

/** What the learner picked: an option index, or for match questions, done. */
type Answer = { index: number } | { matchMistakes: number };

const PRAISE = ['Nice!', 'Shabash!', 'Correct!', 'Wah!', 'Great!', 'Exactly!'];
const COMBO_LINES: Record<number, string> = {
  5: 'Five in a row, jaanu!',
  10: 'Ten in a row! Naani is impressed.',
};

function isListening(q: PracticeQuestion): boolean {
  return q.kind === 'listen' || q.kind === 'dialogue';
}

function audioOf(q: PracticeQuestion): string | null {
  if (q.kind === 'dialogue') return q.audioUrl;
  if (q.kind === 'listen' || q.kind === 'pick-english') return q.word.audioUrl;
  return null;
}

/** The recording of an answer option, when the options are Kashmiri words. */
function optionAudioOf(q: PracticeQuestion, index: number): string | null {
  return q.kind === 'pick-kashmiri' ? (q.options[index]?.audioUrl ?? null) : null;
}

function correctIndex(q: PracticeQuestion): number {
  switch (q.kind) {
    case 'pick-kashmiri':
      return q.options.findIndex((o) => o.key === q.word.key);
    case 'pick-english':
    case 'listen':
      return q.options.indexOf(q.word.english);
    case 'dialogue':
      return q.options.indexOf(q.answer);
    default:
      return -1;
  }
}

/** A new order for a re-asked question's options: never the same as before. */
function reorder<T>(options: T[]): T[] {
  const next = shuffle([...options]);
  if (options.length > 1 && next.every((o, i) => o === options[i])) next.push(next.shift()!);
  return next;
}

/** The word a question is about, for mistakes and "add to glossary". */
function wordOf(q: PracticeQuestion): PracticeWord | null {
  return q.kind === 'pick-kashmiri' || q.kind === 'pick-english' || q.kind === 'listen' ? q.word : null;
}

export default function PracticeSessionScreen() {
  const { mode: rawMode, chapter } = useLocalSearchParams<{ mode: string; chapter?: string }>();
  const mode = (rawMode in PRACTICE_MODES ? rawMode : 'mixed') as PracticeMode;
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [phase, setPhase] = useState<Phase>('loading');
  const [queue, setQueue] = useState<PracticeQuestion[]>([]);
  const [position, setPosition] = useState(0);
  /** Questions in the round before any re-asks: what the progress bar counts. */
  const [originalCount, setOriginalCount] = useState(0);
  const [topUps, setTopUps] = useState<PracticeWord[]>([]);

  const [selected, setSelected] = useState<number | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [correctFirstTry, setCorrectFirstTry] = useState(0);
  const [completed, setCompleted] = useState(0);
  const [missed, setMissed] = useState<Map<string, PracticeQuestion>>(new Map());
  const [noListening, setNoListening] = useState(false);
  const [quitting, setQuitting] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [reported, setReported] = useState(false);
  const [addedKeys, setAddedKeys] = useState<Set<string>>(new Set());
  const [result, setResult] = useState<ActivityResult | null>(null);
  const startedAt = useRef(Date.now());
  const [seconds, setSeconds] = useState(0);
  /** Re-asks start here; questions at or past it don't count toward accuracy. */
  const reviewStart = useRef<number | null>(null);
  /** Questions the round started with, before any were skipped. */
  const roundLength = useRef(0);

  const question = queue[position] ?? null;
  const isCorrect = useMemo(() => {
    if (!answer || !question) return null;
    // A match is never failed, as on Duolingo: slips only cost first-try credit.
    if ('matchMistakes' in answer) return true;
    return answer.index === correctIndex(question);
  }, [answer, question]);

  /** Back to wherever the round was opened from, or the Practice tab. */
  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/play');
  }, [router]);

  // ---- Load -------------------------------------------------------------
  const load = useCallback(
    async (loadMode: PracticeMode) => {
      setPhase('loading');
      const round = await buildRound({
        userId: user?.id,
        mode: loadMode,
        chapter: chapter ? Number(chapter) : undefined,
      });
      setQueue(round.questions);
      setOriginalCount(round.questions.length);
      roundLength.current = round.questions.length;
      setTopUps(round.topUps);
      setPosition(0);
      setSelected(null);
      setAnswer(null);
      setCombo(0);
      setBestCombo(0);
      setCorrectFirstTry(0);
      setCompleted(0);
      setMissed(new Map());
      setResult(null);
      reviewStart.current = null;
      startedAt.current = Date.now();
      setPhase(round.questions.length ? 'playing' : 'empty');
    },
    [user?.id, chapter]
  );

  // Load once per account/mode/chapter. Auth can flip its loading flag again
  // mid-round (a token refresh), which must not reshuffle the round.
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    if (authLoading) return;
    const key = `${user?.id ?? ''}|${mode}|${chapter ?? ''}`;
    if (loadedFor.current === key) return;
    loadedFor.current = key;
    load(mode);
  }, [authLoading, load, mode, user?.id, chapter]);

  useEffect(() => () => void stopAudio(), []);

  // ---- Audio ------------------------------------------------------------
  const play = useCallback(async (url: string | null) => {
    if (!url) return;
    setPlaying(true);
    try {
      await playAudio(url, { onFinish: () => setPlaying(false), tag: 'practice' });
    } catch {
      setPlaying(false);
    }
  }, []);

  // Listening questions speak as they appear, as Duolingo's do.
  useEffect(() => {
    if (phase !== 'playing' || !question) return;
    setReported(false);
    if (isListening(question)) play(audioOf(question));
    else void stopAudio().then(() => setPlaying(false));
  }, [phase, question, play]);

  // Picking a Kashmiri option says it aloud, so the learner hears each word.
  const choose = useCallback(
    (index: number) => {
      setSelected(index);
      if (question) play(optionAudioOf(question, index));
    },
    [question, play],
  );

  // ---- Progress bar -----------------------------------------------------
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const fraction = originalCount ? Math.min(1, completed / originalCount) : 0;
    Animated.timing(progress, {
      toValue: fraction,
      duration: 350,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [completed, originalCount, progress]);

  // ---- Feedback footer slide -------------------------------------------
  const scroller = useRef<ScrollView>(null);
  // The feedback panel covers the bottom of a tall question: lift the options
  // above it. Back to the top for the next question.
  useEffect(() => {
    if (answer) scroller.current?.scrollToEnd({ animated: true });
    else scroller.current?.scrollTo({ y: 0, animated: false });
  }, [answer]);
  const footer = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    footer.setValue(0);
    if (answer) {
      Animated.spring(footer, { toValue: 1, useNativeDriver: true, friction: 8, tension: 80 }).start();
    }
  }, [answer, footer]);

  // ---- Answering --------------------------------------------------------
  const finishAnswer = useCallback(
    (picked: Answer) => {
      if (!question || answer) return;
      const isMatch = 'matchMistakes' in picked;
      const right = isMatch || picked.index === correctIndex(question);
      const clean = isMatch ? picked.matchMistakes === 0 : right;
      setAnswer(picked);
      const inReview = reviewStart.current !== null && position >= reviewStart.current;
      // The bar fills on Check, as Duolingo's does.
      if (!inReview) setCompleted((c) => c + 1);
      if (right) {
        const next = combo + 1;
        setCombo(next);
        setBestCombo((b) => Math.max(b, next));
        if (!inReview && clean) setCorrectFirstTry((c) => c + 1);
      } else {
        setCombo(0);
        if (!inReview) setMissed((prev) => new Map(prev).set(question.id, question));
      }
    },
    [question, answer, combo, position]
  );

  const check = useCallback(() => {
    if (selected === null || answer) return;
    finishAnswer({ index: selected });
  }, [selected, answer, finishAnswer]);

  const finishRound = useCallback(async () => {
    setPhase('summary');
    setSeconds(Math.round((Date.now() - startedAt.current) / 1000));
    const total = reviewStart.current ?? queue.length;
    const missedWords = [...missed.values()].map(wordOf).filter((w): w is PracticeWord => !!w);
    const askedWords = queue
      .slice(0, total)
      .flatMap((q) => (q.kind === 'match' ? q.pairs : [wordOf(q)]))
      .filter((w): w is PracticeWord => !!w);
    const missedKeys = new Set(missedWords.map((w) => w.key));
    try {
      await Promise.all([
        markWordsSeen(user?.id, askedWords.map((w) => w.key)),
        updateMistakes(
          user?.id,
          missedWords,
          // A mistakes round clears what was answered right first time.
          mode === 'mistakes' ? askedWords.filter((w) => !missedKeys.has(w.key)).map((w) => w.key) : []
        ),
      ]);
      const outcome = await recordActivity(user?.id, {
        type: 'practice',
        correctFirstTry,
        total,
        bestCombo,
        listening: mode === 'listening' || mode === 'dialogue',
        // A round counts once most of it was played; skipping listening can
        // otherwise end one after a single question.
        complete: total >= Math.min(5, roundLength.current),
      });
      setResult(outcome);
    } catch (error) {
      console.warn('Practice result not saved:', error);
    }
  }, [queue, missed, user?.id, mode, correctFirstTry, bestCombo]);

  const advance = useCallback(() => {
    if (!answer) return;
    setSelected(null);
    setAnswer(null);
    const nextPosition = position + 1;
    if (nextPosition < queue.length) {
      setPosition(nextPosition);
      return;
    }
    // End of the round: re-ask what was missed, once, before the summary.
    if (reviewStart.current === null && missed.size > 0) {
      // Same question, options in a new order, so it can't be answered by position.
      const reAsk = [...missed.values()].map(
        (q): PracticeQuestion => ({
          ...q,
          ...('options' in q ? { options: reorder<string | PracticeWord>(q.options) } : {}),
          id: `${q.id}-again`,
          tag: 'mistake',
        }) as PracticeQuestion
      );
      reviewStart.current = queue.length;
      setQueue((prev) => [...prev, ...reAsk]);
      setPosition(nextPosition);
      setPhase('review-intro');
      return;
    }
    finishRound();
  }, [answer, position, queue.length, missed, finishRound]);

  const skipListening = useCallback(() => {
    // "Can't listen now": drop this and every later listening question.
    setNoListening(true);
    void stopAudio();
    setQueue((prev) => {
      const kept = [...prev.slice(0, position), ...prev.slice(position).filter((q) => !isListening(q))];
      const removed = prev.length - kept.length;
      setOriginalCount((n) => Math.max(1, n - removed));
      return kept;
    });
    setSelected(null);
  }, [position]);

  // When skipping listening empties the rest of the round, wrap up what was
  // done, or leave if nothing was (a Listening round is all listening).
  useEffect(() => {
    if (phase !== 'playing' || !noListening || position < queue.length) return;
    if (position === 0) leave();
    else finishRound();
  }, [phase, noListening, position, queue.length, finishRound, leave]);

  // ---- Keyboard (web): 1–4 choose, Enter checks / continues ------------
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (event: KeyboardEvent) => {
      if (quitting) return;
      if (phase === 'review-intro' && event.key === 'Enter') {
        event.preventDefault();
        setPhase('playing');
        return;
      }
      if (phase !== 'playing' || !question) return;
      if (event.key === 'Enter') {
        // Stop a focused button also taking the Enter and acting twice.
        event.preventDefault();
        if (answer) advance();
        else check();
        return;
      }
      const n = Number(event.key);
      if (!answer && n >= 1 && question.kind !== 'match' && n <= question.options.length) {
        choose(n - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, question, answer, advance, check, choose, quitting]);

  // ---- Adding words -----------------------------------------------------
  const addWord = useCallback(
    async (word: PracticeWord) => {
      if (!user?.id) return;
      const saved = await addGlossaryWord(user.id, word.kashmiri, word.english);
      if (!saved.audio_url && word.audioUrl && !saved.id.startsWith('lesson-vocab:')) {
        await linkAudioToWord(saved.id, word.audioUrl).catch(() => {});
        saved.audio_url = word.audioUrl;
      }
      invalidateWordCache();
      useQuickAddStore.getState().wordAdded(saved);
      noteActivity(user.id, { type: 'word' });
      setAddedKeys((prev) => new Set(prev).add(word.key));
    },
    [user?.id]
  );

  const report = useCallback(async () => {
    if (!question || reported) return;
    const word = wordOf(question);
    const what =
      question.kind === 'dialogue'
        ? `dialogue line "${question.answer}" (${question.chapterTitle}) ${question.audioUrl}`
        : question.kind === 'match'
          ? `match pairs: ${question.pairs.map((p) => `${p.kashmiri}=${p.english}`).join(', ')}`
          : word
            ? `"${word.kashmiri}" = "${word.english}" ${word.audioUrl ?? ''}`
            : question.kind;
    setReported(true);
    submitBetaFeedback(`[Practice report] Something looks wrong with ${what}`).catch(() => setReported(false));
  }, [question, reported]);

  // ---- Render -----------------------------------------------------------
  if (phase === 'loading') {
    return (
      <SafeAreaView style={styles.container}>
        <Loader />
      </SafeAreaView>
    );
  }

  if (phase === 'empty') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <Grandmother pose="kangri" size={140} />
          <Text style={styles.emptyTitle}>
            {mode === 'mistakes' ? 'No mistakes to go over' : 'Nothing to practise yet'}
          </Text>
          <Text style={styles.emptyBody}>
            {mode === 'mistakes'
              ? 'Words you miss in practice will wait for you here.'
              : 'Add a few words to your glossary from a lesson and come back.'}
          </Text>
          <Button title="Back" onPress={() => leave()} />
        </View>
      </SafeAreaView>
    );
  }

  if (phase === 'summary') {
    const total = reviewStart.current ?? queue.length;
    return (
      <SafeAreaView style={styles.container}>
        <PracticeSummary
          result={result}
          correct={correctFirstTry}
          total={total}
          seconds={seconds}
          missed={[...missed.values()].map(wordOf).filter((w): w is PracticeWord => !!w)}
          topUps={topUps.filter((w) => !addedKeys.has(w.key))}
          canAddWords={!!user?.id}
          onAddWord={addWord}
          onPractiseMistakes={() => load('mistakes')}
          onDone={() => leave()}
        />
      </SafeAreaView>
    );
  }

  const barWidth = progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  const onFire = combo >= 5;
  const praise = PRAISE[position % PRAISE.length];
  const comboLine = COMBO_LINES[combo];
  const word = question ? wordOf(question) : null;
  const showAdd = !!(answer && word && !word.inGlossary && user?.id);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => setQuitting(true)}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Quit practice"
          style={styles.close}
        >
          <Text style={styles.closeText}>{'✕'}</Text>
        </Pressable>
        <View style={styles.track}>
          <Animated.View style={[styles.fill, onFire && styles.fillOnFire, { width: barWidth }]} />
        </View>
        {combo >= 2 ? (
          <Text style={[styles.combo, onFire && styles.comboOnFire]}>{combo} in a row</Text>
        ) : null}
      </View>

      {phase === 'review-intro' ? (
        <View style={styles.centered}>
          <Grandmother pose="point" size={140} />
          <View style={styles.bubble}>
            <Text style={styles.bubbleText}>Let&apos;s go over the ones you missed.</Text>
          </View>
          <Button title="Continue" size="lg" onPress={() => setPhase('playing')} style={styles.wide} />
        </View>
      ) : question ? (
        <>
          <ScrollView ref={scroller} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {question.tag === 'new' ? <Text style={[styles.tag, styles.tagNew]}>NEW WORD</Text> : null}
            {question.tag === 'mistake' ? <Text style={[styles.tag, styles.tagMistake]}>PREVIOUS MISTAKE</Text> : null}
            <QuestionBody
              question={question}
              selected={selected}
              answer={answer}
              playing={playing}
              onSelect={(i) => !answer && choose(i)}
              onPlay={() => play(audioOf(question))}
              onMatched={(mistakes) => finishAnswer({ matchMistakes: mistakes })}
            />
          </ScrollView>

          {answer ? (
            <Animated.View
              style={[
                styles.feedback,
                isCorrect ? styles.feedbackRight : styles.feedbackWrong,
                { transform: [{ translateY: footer.interpolate({ inputRange: [0, 1], outputRange: [80, 0] }) }] },
              ]}
            >
              <Text style={[styles.feedbackTitle, { color: isCorrect ? Colors.primaryDark : Colors.wrong }]}>
                {isCorrect
                  ? answer && 'matchMistakes' in answer && answer.matchMistakes > 0
                    ? 'All matched!'
                    : comboLine ?? praise
                  : 'Correct answer:'}
              </Text>
              {!isCorrect && question.kind !== 'match' ? (
                <Text style={styles.feedbackAnswer}>{answerText(question)}</Text>
              ) : null}
              {/* Listening never showed the word written down: reveal it. */}
              {word && question.kind === 'listen' ? (
                <Text style={styles.feedbackMeaning}>
                  {word.kashmiri} — {word.english}
                </Text>
              ) : null}
              <View style={styles.feedbackLinks}>
                {showAdd ? (
                  <Pressable
                    onPress={() => word && addWord(word).catch(() => {})}
                    disabled={addedKeys.has(word!.key)}
                    accessibilityRole="button"
                  >
                    <Text style={styles.feedbackLink}>
                      {addedKeys.has(word!.key) ? '✓ In your glossary' : '+ Add to glossary'}
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable onPress={report} disabled={reported} accessibilityRole="button">
                  <Text style={styles.feedbackLinkMuted}>{reported ? 'Reported, thank you' : 'Report a problem'}</Text>
                </Pressable>
              </View>
              <Button
                title="Continue"
                variant={isCorrect ? 'primary' : 'danger'}
                size="lg"
                onPress={advance}
              />
            </Animated.View>
          ) : question.kind !== 'match' ? (
            <View style={styles.footer}>
              {isListening(question) && mode !== 'dialogue' && !noListening ? (
                <Button title="Can't listen now" variant="ghost" size="sm" onPress={skipListening} />
              ) : null}
              <Button title="Check" size="lg" onPress={check} disabled={selected === null} />
            </View>
          ) : null}
        </>
      ) : null}

      <Modal visible={quitting} transparent animationType="fade" onRequestClose={() => setQuitting(false)}>
        <View style={styles.modalBackdrop}>
          <Card style={styles.modalCard}>
            <Grandmother pose="wave" size={110} />
            <Text style={styles.modalTitle}>Wait, jaanu! You&apos;ll lose this round if you go now.</Text>
            <Button title="Keep practising" onPress={() => setQuitting(false)} style={styles.wide} />
            <Button
              title="End session"
              variant="dangerGhost"
              size="sm"
              onPress={() => {
                setQuitting(false);
                leave();
              }}
            />
          </Card>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function answerText(q: PracticeQuestion): string {
  switch (q.kind) {
    case 'pick-kashmiri':
      return q.word.kashmiri;
    case 'pick-english':
    case 'listen':
      return q.word.english;
    case 'dialogue':
      return q.answer;
    default:
      return '';
  }
}

// ---------------------------------------------------------------------------
// Question bodies
// ---------------------------------------------------------------------------

interface QuestionBodyProps {
  question: PracticeQuestion;
  selected: number | null;
  answer: Answer | null;
  playing: boolean;
  onSelect: (index: number) => void;
  onPlay: () => void;
  onMatched: (mistakes: number) => void;
}

function QuestionBody({ question, selected, answer, playing, onSelect, onPlay, onMatched }: QuestionBodyProps) {
  if (question.kind === 'match') {
    return (
      <>
        <Text style={styles.prompt}>Match the pairs</Text>
        <MatchPairs key={question.id} pairs={question.pairs} onDone={onMatched} />
      </>
    );
  }

  const right = correctIndex(question);
  const picked = answer && 'index' in answer ? answer.index : null;
  const optionState = (i: number) =>
    answer ? (i === right ? 'right' : i === picked ? 'wrong' : 'idle') : i === selected ? 'selected' : 'idle';

  let header: React.ReactNode = null;
  let options: { label: string; kashmiri: boolean }[] = [];

  switch (question.kind) {
    case 'pick-kashmiri':
      header = <Text style={styles.prompt}>Which one is “{question.word.english}”?</Text>;
      options = question.options.map((o) => ({ label: o.kashmiri, kashmiri: true }));
      break;
    case 'pick-english':
      header = (
        <>
          <Text style={styles.prompt}>Select the correct meaning</Text>
          <View style={styles.speechRow}>
            <Grandmother pose="kangri" size={70} />
            <View style={styles.speech}>
              {question.word.audioUrl ? <PlayButton playing={playing} onPress={onPlay} size={30} /> : null}
              <Text style={styles.speechKashmiri}>{question.word.kashmiri}</Text>
            </View>
          </View>
        </>
      );
      options = question.options.map((o) => ({ label: o, kashmiri: false }));
      break;
    case 'listen':
      header = (
        <>
          <Text style={styles.prompt}>What does this mean?</Text>
          <View style={styles.bigPlayWrap}>
            <PlayButton playing={playing} onPress={onPlay} size={84} accessibilityLabel="Play the word again" />
            <Text style={styles.hint}>
              {answer ? question.word.kashmiri : 'Tap to hear it again'}
            </Text>
          </View>
        </>
      );
      options = question.options.map((o) => ({ label: o, kashmiri: false }));
      break;
    case 'dialogue':
      header = (
        <>
          <Text style={styles.prompt}>What did {question.speaker ?? 'they'} say?</Text>
          <Text style={styles.context}>{question.chapterTitle}</Text>
          <View style={styles.dialogueRow}>
            {question.imageUrl ? (
              <Image source={{ uri: question.imageUrl }} style={styles.dialogueImage} resizeMode="contain" />
            ) : null}
            <PlayButton playing={playing} onPress={onPlay} size={64} accessibilityLabel="Play the line again" />
          </View>
        </>
      );
      options = question.options.map((o) => ({ label: o, kashmiri: false }));
      break;
  }

  return (
    <>
      {header}
      <View style={styles.options}>
        {options.map((option, i) => {
          const state = optionState(i);
          return (
            <Pressable
              key={`${question.id}-${i}`}
              onPress={() => onSelect(i)}
              disabled={!!answer}
              accessibilityRole="radio"
              accessibilityState={{ selected: state === 'selected', disabled: !!answer }}
              style={({ pressed }) => [
                styles.option,
                state === 'selected' && styles.optionSelected,
                state === 'right' && styles.optionRight,
                state === 'wrong' && styles.optionWrong,
                pressed && !answer && styles.optionPressed,
              ]}
            >
              <Text style={styles.optionNumber}>{i + 1}</Text>
              <Text
                style={[option.kashmiri ? styles.optionKashmiri : styles.optionEnglish]}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  wide: { alignSelf: 'stretch' },
  emptyTitle: {
    fontFamily: FontFamily.headingBold,
    fontSize: FontSize.xl,
    color: Colors.primaryDark,
    textAlign: 'center',
  },
  emptyBody: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: LineHeight.body(FontSize.md),
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  close: { padding: 4 },
  closeText: { fontSize: 22, color: Colors.textLight, fontFamily: FontFamily.bodyBold },
  track: {
    flex: 1,
    height: 14,
    borderRadius: 7,
    backgroundColor: Colors.surfaceWarm,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 7,
    backgroundColor: Colors.primary,
  },
  fillOnFire: { backgroundColor: Colors.secondary },
  combo: {
    fontFamily: FontFamily.bodyBold,
    fontSize: FontSize.xs,
    color: Colors.primaryDark,
  },
  comboOnFire: { color: Colors.secondary },
  body: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: 220,
  },
  tag: {
    alignSelf: 'flex-start',
    fontFamily: FontFamily.bodyBold,
    fontSize: 11,
    letterSpacing: 0.8,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: BorderRadius.sm,
    overflow: 'hidden',
  },
  tagNew: { color: Colors.accent, backgroundColor: '#EEF2F5' },
  tagMistake: { color: Colors.secondary, backgroundColor: '#F6EEE3' },
  prompt: {
    fontFamily: FontFamily.bodyBold,
    fontSize: FontSize.xl,
    lineHeight: LineHeight.body(FontSize.xl),
    color: Colors.text,
  },
  context: {
    fontSize: FontSize.sm,
    color: Colors.textLight,
    marginTop: -Spacing.sm,
  },
  hint: { fontSize: FontSize.sm, color: Colors.textLight, fontFamily: FontFamily.bodySemi },
  speechRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  speech: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderWidth: 2,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    backgroundColor: Colors.surface,
    flexShrink: 1,
  },
  speechKashmiri: {
    fontFamily: FontFamily.kashmiri,
    fontSize: FontSize.xl,
    lineHeight: LineHeight.kashmiri(FontSize.xl),
    color: Colors.text,
    flexShrink: 1,
  },
  bigPlayWrap: { alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.md },
  dialogueRow: { alignItems: 'center', gap: Spacing.md },
  dialogueImage: {
    width: '100%',
    height: 160,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surfaceLight,
  },
  options: { gap: Spacing.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 56,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  optionPressed: { transform: [{ translateY: 2 }], borderBottomWidth: 2 },
  optionSelected: { borderColor: Colors.accent, backgroundColor: '#EEF2F5' },
  optionRight: { borderColor: Colors.primary, backgroundColor: '#EAF1EE' },
  optionWrong: { borderColor: Colors.wrong, backgroundColor: '#F8ECEA' },
  optionNumber: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.border,
    textAlign: 'center',
    lineHeight: 22,
    fontSize: FontSize.xs,
    color: Colors.textLight,
    fontFamily: FontFamily.bodySemi,
  },
  optionKashmiri: {
    flex: 1,
    fontFamily: FontFamily.kashmiri,
    fontSize: FontSize.lg,
    lineHeight: LineHeight.kashmiri(FontSize.lg),
    color: Colors.text,
  },
  optionEnglish: {
    flex: 1,
    fontFamily: FontFamily.bodySemi,
    fontSize: FontSize.md,
    lineHeight: LineHeight.body(FontSize.md),
    color: Colors.text,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: Spacing.lg,
    gap: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
  feedback: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: Spacing.lg,
    gap: Spacing.xs,
    borderTopLeftRadius: BorderRadius.lg,
    borderTopRightRadius: BorderRadius.lg,
  },
  feedbackRight: { backgroundColor: '#E3EDE8' },
  feedbackWrong: { backgroundColor: '#F6E4E1' },
  feedbackTitle: { fontFamily: FontFamily.bodyBold, fontSize: FontSize.lg },
  feedbackAnswer: {
    fontFamily: FontFamily.bodySemi,
    fontSize: FontSize.md,
    color: Colors.text,
  },
  feedbackMeaning: { fontSize: FontSize.sm, color: Colors.textSecondary },
  feedbackLinks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
    marginBottom: Spacing.sm,
  },
  feedbackLink: { fontFamily: FontFamily.bodyBold, fontSize: FontSize.sm, color: Colors.primaryDark },
  feedbackLinkMuted: { fontFamily: FontFamily.bodySemi, fontSize: FontSize.sm, color: Colors.textLight },
  bubble: {
    borderWidth: 2,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    backgroundColor: Colors.surface,
  },
  bubbleText: { fontFamily: FontFamily.bodySemi, fontSize: FontSize.md, color: Colors.text, textAlign: 'center' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(8, 20, 24, 0.45)',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  modalCard: { alignItems: 'center', gap: Spacing.md },
  modalTitle: {
    fontFamily: FontFamily.bodyBold,
    fontSize: FontSize.lg,
    color: Colors.text,
    textAlign: 'center',
  },
});
