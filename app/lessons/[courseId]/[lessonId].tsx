import { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Image,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Dimensions,
  PanResponder,
} from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import * as Linking from 'expo-linking';
import {
  useFocusEffect,
  useLocalSearchParams,
  useNavigation,
  usePreventRemove,
  useRouter,
} from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
  type AudioRecorder,
  type AudioStatus,
} from 'expo-audio';
import { WebView } from 'react-native-webview';
import { Colors, FontFamily, FontSize, LineHeight, Spacing, BorderRadius } from '@/src/constants/theme';
import { allCourses, type AudioClip } from '@/src/data/courses';
import { getSpokenKashmiriChapterContent } from '@/src/data/spokenKashmiriContent';
import { getLessonCourseContext } from '@/src/data/courseContext';
import { resolveCourseAudioUrl } from '@/src/data/courseAudio';
import {
  formatClipCount,
  getClipNoun,
  getKoulSectionClipNoun,
} from '@/src/data/clipLabels';
import { getKachruChapterVocabulary } from '@/src/data/kachruVocabulary';
import {
  KOUL_SECTION_LABELS,
  KOUL_SECTION_ORDER,
  type KoulSectionKey,
} from '@/src/data/koulContent';
import { ExternalLink } from '@/components/ExternalLink';
import { TappableKashmiriText } from '@/src/components/ui/TappableKashmiriText';
import { TappableEnglishText } from '@/src/components/ui/TappableEnglishText';
import { useQuickAddStore } from '@/src/stores/quickAddStore';
import { useTutorialStore } from '@/src/stores/tutorialStore';
import { TourGlow } from '@/src/components/tutorial/TourGlow';
import { useAuth } from '@/src/hooks/useAuth';
import {
  getLessonVocab,
  deleteLessonVocab,
  type LessonVocabEntry,
} from '@/src/services/lessonService';
import {
  playAudio,
  discardRecording,
  recordingStartMessage,
  stopAudio,
  onPauseAllAudio,
  startRecording as startAudioRecording,
  stopAndUploadRecording,
  linkAudioToWord,
  attachVerbosePlaybackLogging,
} from '@/src/services/audioService';
import { invalidateWordCache } from '@/src/services/wordService';
import { PlayButton, RecordButton, RecordingTimer } from '@/src/components/ui/RecordControls';
import { LeaveLessonModal } from '@/src/components/ui/LeaveLessonModal';
import { markClipListened, getListenedClips } from '@/src/services/clipProgressService';
import { useLessonCompletionStore } from '@/src/stores/lessonCompletionStore';

// Cap lesson images at a reasonable fraction of the screen so tall/portrait
// images don't dominate the viewport. Width is always 100% of the card;
// resizeMode="contain" ensures nothing is cropped when the cap kicks in.
const SCREEN_HEIGHT = Dimensions.get('window').height;
const MAX_IMAGE_HEIGHT = Math.round(SCREEN_HEIGHT * 0.55);

// The navigation action a guarded exit was about to run; replayed once the
// learner confirms they want to leave. Expo Router no longer re-exports React
// Navigation's NavigationAction type, so take it from usePreventRemove.
type PendingExitAction = Parameters<
  NonNullable<Parameters<typeof usePreventRemove>[1]>
>[0]['data']['action'];

export default function LessonPlayerScreen() {
  const { courseId, lessonId } = useLocalSearchParams<{
    courseId: string;
    lessonId: string;
  }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { user } = useAuth();

  const course = allCourses.find((c) => c.id === courseId);
  const lesson = course?.lessons.find((l) => l.id === lessonId);
  const isKoul = course?.id === 'kashmiri-koul';
  const spokenContent =
    course?.id === 'spoken-kashmiri' && lesson
      ? getSpokenKashmiriChapterContent(lesson.number)
      : null;
  const kachruVocab =
    course?.id === 'spoken-kashmiri' && lesson
      ? getKachruChapterVocabulary(lesson.number)
      : null;
  const hasKachruVocab = !!(
    kachruVocab && kachruVocab.groups.some((g) => g.items.length > 0)
  );
  const lessonContext =
    course && lesson ? getLessonCourseContext(course.id, lesson.id) : null;
  const hasLessonContext = !!(
    lessonContext &&
    (
      lessonContext.note ||
      lessonContext.intro ||
      lessonContext.htmlContent ||
      lessonContext.highlights.length > 0 ||
      (lessonContext.sections && lessonContext.sections.length > 0)
    )
  );
  const lessonImageBaseUrl = lesson?.imageBaseUrl;


  // Audio
  const soundRef = useRef<AudioPlayer | null>(null);
  const playbackSessionRef = useRef(0);
  const currentClipIdxRef = useRef(0);
  const [currentClipIdx, setCurrentClipIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'content' | 'vocab'>('content');
  const [imageAspectRatios, setImageAspectRatios] = useState<Record<string, number>>({});
  const [learnHtmlHeight, setLearnHtmlHeight] = useState(900);
  const [koulSection, setKoulSection] = useState<KoulSectionKey>('lesson');
  const [koulPickerOpen, setKoulPickerOpen] = useState(false);
  const [kachruVocabPlaying, setKachruVocabPlaying] = useState<string | null>(null);
  const scrollViewRef = useRef<ScrollViewInstance | null>(null);

  // Playback follow-along: keep the playing clip's chip left-most in the clip
  // strip, and scroll the lesson content to the text/image being played.
  const [hasStartedPlayback, setHasStartedPlayback] = useState(false);
  const clipScrollRef = useRef<ScrollViewInstance | null>(null);
  const clipChipXRef = useRef<Record<number, number>>({});
  const clipScrollWidthRef = useRef(0);
  const clipContentWidthRef = useRef(0);
  // Content rows are nested inside sections/groups, so each onLayout y is
  // stored relative to its parent and summed up when we need to scroll.
  const contentLayoutYRef = useRef<Record<string, number>>({});
  const contentLayoutParentsRef = useRef<Record<string, string[]>>({});
  const pendingContentScrollKeyRef = useRef<string | null>(null);

  // Seek bar scrubbing. While dragging, scrubPosition (ms) drives the UI and
  // the player is only seeked on release. The responder is created once, so it
  // calls through a ref that is refreshed on every render.
  const [scrubPosition, setScrubPosition] = useState<number | null>(null);
  const scrubTrackWidthRef = useRef(0);
  const scrubStartXRef = useRef<number | null>(null);
  const scrubHandlersRef = useRef({
    start: (_x: number) => {},
    move: (_dx: number) => {},
    end: (_dx: number) => {},
  });
  const scrubResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => scrubHandlersRef.current.start(e.nativeEvent.locationX),
      onPanResponderMove: (_e, g) => scrubHandlersRef.current.move(g.dx),
      onPanResponderRelease: (_e, g) => scrubHandlersRef.current.end(g.dx),
      onPanResponderTerminate: (_e, g) => scrubHandlersRef.current.end(g.dx),
    })
  ).current;

  // Vocab
  const [vocab, setVocab] = useState<LessonVocabEntry[]>([]);
  // Set when a word is saved during this visit, so the send-off only fires off
  // the back of something the learner just did — not on reopening a done lesson.
  const addedWordThisVisitRef = useRef(false);
  // The audio half, earned on this visit rather than read back from a previous
  // one — the same distinction addedWordThisVisitRef draws for the word.
  const listenedThisVisitRef = useRef(false);

  // Vocab recording
  const [vocabPlayingId, setVocabPlayingId] = useState<string | null>(null);
  const [vocabRecordingId, setVocabRecordingId] = useState<string | null>(null);
  // Why the last play, record or delete on the words tab didn't work.
  const [vocabError, setVocabError] = useState<string | null>(null);
  const [vocabSavingId, setVocabSavingId] = useState<string | null>(null);
  const vocabRecordingRef = useRef<AudioRecorder | null>(null);

  const [listenedClips, setListenedClips] = useState<Set<string>>(new Set());
  // The same set, readable from the playback callback without re-subscribing
  // the player every time a clip is ticked off.
  const listenedClipsRef = useRef<Set<string>>(listenedClips);

  useEffect(() => {
    if (!courseId || !lessonId) return;
    getListenedClips(user?.id, courseId, lessonId)
      .then((clips) => {
        listenedClipsRef.current = clips;
        setListenedClips(clips);
      })
      .catch(console.error);
  }, [courseId, lessonId, user?.id]);

  useEffect(() => {
    if (!user?.id || !lessonId) return;
    getLessonVocab(user.id, lessonId).then(setVocab).catch(console.error);
  }, [user?.id, lessonId]);

  // Leaving a lesson they listened to but saved nothing from: Naani asks for
  // one word before they go, because that's the half of the rule they're
  // missing. The exit is held (header back, swipe, hardware back) until they
  // choose. Not before any audio has played, not during the tour, and not when
  // signed out, where nothing can be saved.
  const tutorialActive = useTutorialStore((s) => s.active);
  const [pendingExit, setPendingExit] = useState<PendingExitAction | null>(null);
  const [leaveConfirmed, setLeaveConfirmed] = useState(false);
  const guardExit =
    !!user?.id &&
    vocab.length === 0 &&
    listenedClips.size > 0 &&
    !tutorialActive &&
    !leaveConfirmed;

  usePreventRemove(guardExit, ({ data }) => setPendingExit(data.action));

  // Dispatched from an effect, not from the button: the guard has to be off
  // (one render later) or the same action gets held again.
  useEffect(() => {
    if (!leaveConfirmed || !pendingExit) return;
    navigation.dispatch(pendingExit);
  }, [leaveConfirmed, pendingExit, navigation]);

  // How many words this lesson has, readable from the playback callback without
  // re-subscribing the player every time one is added.
  const vocabCountRef = useRef(0);
  useEffect(() => {
    vocabCountRef.current = vocab.length;
  }, [vocab.length]);

  // While this lesson is open, words added with the + button (or by tapping a
  // word) are saved to it, and show up in its Words tab straight away.
  useFocusEffect(
    useCallback(() => {
      if (!lessonId || !courseId) return;
      const context = { lessonId, courseId };
      useQuickAddStore.getState().setLessonContext(context);
      return () => {
        if (useQuickAddStore.getState().lessonContext === context) {
          useQuickAddStore.getState().setLessonContext(null);
        }
      };
    }, [lessonId, courseId])
  );

  const lastAddedLessonVocab = useQuickAddStore((s) => s.lastAddedLessonVocab);
  useEffect(() => {
    if (!lastAddedLessonVocab || lastAddedLessonVocab.lesson_id !== lessonId) return;
    addedWordThisVisitRef.current = true;
    setVocab((prev) =>
      prev.some((v) => v.id === lastAddedLessonVocab.id) ? prev : [lastAddedLessonVocab, ...prev]
    );
  }, [lastAddedLessonVocab, lessonId]);

  useEffect(() => {
    currentClipIdxRef.current = currentClipIdx;
  }, [currentClipIdx]);

  const stopLessonAudio = useCallback(async (resetProgress = false, invalidateSession = true) => {
    if (invalidateSession) {
      playbackSessionRef.current += 1;
    }
    const currentSound = soundRef.current;
    soundRef.current = null;

    if (currentSound) {
      try {
        currentSound.pause();
      } catch {}
      try {
        currentSound.remove();
      } catch {}
    }

    setIsPlaying(false);
    setIsLoading(false);

    if (resetProgress) {
      setPosition(0);
      setDuration(0);
    }
  }, []);

  // Pause (don't unload) the clip when something asks all audio to stop, e.g.
  // the add-to-glossary sheet or a word popup opening, so Play resumes in place.
  useEffect(
    () =>
      onPauseAllAudio(() => {
        const sound = soundRef.current;
        if (sound?.isLoaded && sound.playing) {
          try {
            sound.pause();
          } catch {}
        }
        setIsPlaying(false);
        setVocabPlayingId(null);
      }),
    []
  );

  useFocusEffect(
    useCallback(() => {
      return () => {
        void stopLessonAudio(true);
        void stopAudio();
        setVocabPlayingId(null);
        setKachruVocabPlaying(null);
        const recording = vocabRecordingRef.current;
        if (recording) {
          vocabRecordingRef.current = null;
          setVocabRecordingId(null);
          void discardRecording(recording);
        }
      };
    }, [stopLessonAudio])
  );

  useEffect(() => {
    return () => {
      void stopLessonAudio(true);
    };
  }, [stopLessonAudio]);


  useEffect(() => {
    return () => {
      void stopLessonAudio(true);
    };
  }, [stopLessonAudio]);

  useEffect(() => {
    if (!lessonImageBaseUrl && course?.id !== 'kashmiri-koul' && course?.id !== 'spoken-kashmiri') {
      return;
    }

    const pendingSpoken =
      spokenContent?.exchanges
        .filter((exchange) => imageAspectRatios[exchange.image] == null)
        .map((exchange) => ({
          filename: exchange.image,
          uri: (lessonImageBaseUrl ?? '') + exchange.image,
        })) ?? [];
    const pendingLessonImages =
      course?.id === 'learn-kashmiri' || course?.id === 'kashmiri-koul'
        ? (lesson?.images ?? [])
            .filter((img) => imageAspectRatios[img.filename] == null)
            .map((img) => ({
              filename: img.filename,
              uri: img.imageUrl ?? (lessonImageBaseUrl ?? '') + img.filename,
            }))
        : [];
    const pendingKachruVocab =
      kachruVocab && course?.id === 'spoken-kashmiri'
        ? kachruVocab.groups
            .flatMap((g) => g.items)
            .filter((it) => imageAspectRatios[it.image] == null)
            .map((it) => ({
              filename: it.image,
              uri: (lessonImageBaseUrl ?? '') + it.image,
            }))
        : [];
    const pending = [...pendingSpoken, ...pendingLessonImages, ...pendingKachruVocab];

    if (pending.length === 0) return;

    pending.forEach(({ filename, uri }) => {
      if (!uri) return;
      Image.getSize(
        uri,
        (width, height) => {
          if (!width || !height) return;
          setImageAspectRatios((current) => {
            if (current[filename] != null) return current;
            return { ...current, [filename]: width / height };
          });
        },
        () => {}
      );
    });
  }, [spokenContent, kachruVocab, lessonImageBaseUrl, imageAspectRatios, course?.id, lesson?.images]);

  if (!course || !lesson) {
    return (
      <SafeAreaView style={styles.container}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/lessons'))}
          style={styles.topBarBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Text style={styles.topBarBackText}>{'\u2190'}</Text>
        </Pressable>
        <Text style={styles.errorText}>Lesson not found</Text>
      </SafeAreaView>
    );
  }

  const clips = isKoul
    ? lesson.audioClips.filter((c) => c.section === koulSection)
    : lesson.audioClips;
  const displayImages = isKoul
    ? (lesson.images ?? []).filter((img) => img.section === koulSection)
    : lesson.images ?? [];
  // Guard against stale currentClipIdx during Koul section transitions.
  const safeCurrentClipIdx = Math.min(
    currentClipIdx,
    Math.max(clips.length - 1, 0)
  );
  const currentClip = clips[safeCurrentClipIdx];
  const currentClipNoun = getClipNoun(course.id, lesson, currentClip);

  // The content row that belongs to the playing clip. Koul images are paired
  // 1:1 with that section's clips; Spoken Kashmiri rows carry the audio file.
  const activeContentKey = !currentClip
    ? null
    : isKoul
      ? `item:koul:${safeCurrentClipIdx}`
      : currentClip.label?.startsWith('Vocab:')
        ? `item:kachru:${currentClip.filename}`
        : `item:spoken:${currentClip.filename}`;
  const getContentY = (key: string): number | null => {
    const own = contentLayoutYRef.current[key];
    if (own == null) return null;
    let y = own;
    for (const parent of contentLayoutParentsRef.current[key] ?? []) {
      const parentY = contentLayoutYRef.current[parent];
      if (parentY == null) return null;
      y += parentY;
    }
    return y;
  };

  const scrollContentTo = (key: string) => {
    const y = getContentY(key);
    if (y == null || !scrollViewRef.current) {
      // Not laid out yet (tab just switched, images loading); retry on layout.
      pendingContentScrollKeyRef.current = key;
      return;
    }
    pendingContentScrollKeyRef.current = null;
    scrollViewRef.current.scrollTo({ y: Math.max(0, y - Spacing.sm), animated: true });
  };

  const recordContentLayout = (key: string, y: number, parents: string[] = []) => {
    contentLayoutYRef.current[key] = y;
    contentLayoutParentsRef.current[key] = parents;
    const pending = pendingContentScrollKeyRef.current;
    if (pending) scrollContentTo(pending);
  };

  const scrollClipStripTo = (idx: number) => {
    const x = clipChipXRef.current[idx];
    if (x == null || !clipScrollRef.current) return;
    const maxX = Math.max(0, clipContentWidthRef.current - clipScrollWidthRef.current);
    clipScrollRef.current.scrollTo({ x: Math.min(x, maxX), animated: true });
  };

  const availableKoulSections = isKoul
    ? KOUL_SECTION_ORDER.filter((key) =>
        lesson.audioClips.some((c) => c.section === key)
      )
    : [];


  // The whole rule, and the same one the lesson list's tick reads: some of the
  // lesson's audio played, and one word kept from it. Whichever half lands last
  // earns the tick and the party — there is no third condition, and nothing
  // here waits for the rest of the audio.
  const celebratedRef = useRef(false);
  const markLessonDoneIfEarned = useCallback(() => {
    if (celebratedRef.current || !courseId || !lessonId) return;
    if (vocab.length === 0 || listenedClipsRef.current.size === 0) return;
    // Only for a half earned on this visit. Opening a lesson that was already
    // done would otherwise throw confetti for nothing new.
    if (!addedWordThisVisitRef.current && !listenedThisVisitRef.current) return;

    celebratedRef.current = true;
    useLessonCompletionStore.getState().lessonCompleted(courseId, lessonId);
  }, [courseId, lessonId, vocab.length]);

  // Either half can be the one that lands last: a word added after listening,
  // or a clip played on a lesson they'd already saved a word from.
  useEffect(() => {
    markLessonDoneIfEarned();
  }, [markLessonDoneIfEarned, listenedClips]);

  // Credit a clip towards the lesson, the first time it's heard.
  const creditClip = useCallback((filename: string) => {
    if (!courseId || !lessonId || listenedClipsRef.current.has(filename)) return;
    const updated = new Set(listenedClipsRef.current).add(filename);
    listenedClipsRef.current = updated;
    listenedThisVisitRef.current = true;
    setListenedClips(updated);
    markClipListened(user?.id, courseId, lessonId, filename).catch(console.error);
  }, [courseId, lessonId, user?.id]);

  const onPlaybackStatusUpdate = useCallback((status: AudioStatus, clipIdx: number, sound: AudioPlayer) => {
    if (!status.isLoaded) {
      // On web, expo-audio reports isLoaded:false only from the media
      // element's error event: the file is missing or refused (koshur.org
      // has no Chapter 2 v2.mp3, for one). Ignoring it left the button on
      // Pause with nothing loading (WAN-60). Native reports isLoaded:false
      // while a clip is still loading too, so this is web-only.
      if (Platform.OS === 'web' && !status.playing) {
        try {
          sound.remove();
        } catch {}
        if (soundRef.current === sound) soundRef.current = null;
        setIsPlaying(false);
        setIsLoading(false);
        setError(
          clipIdx < clips.length - 1
            ? "This recording isn't available. Tap next to carry on."
            : "This recording isn't available."
        );
      }
      return;
    }
    setPosition((status.currentTime || 0) * 1000);
    setDuration((status.duration || 0) * 1000);
    setIsPlaying(status.playing);

    if (status.didJustFinish) {
      try {
        sound.remove();
      } catch {}
      if (soundRef.current === sound) {
        soundRef.current = null;
      }
      setIsPlaying(false);

      // Normally already recorded when the clip started; this catches a clip
      // that began before that record could be written.
      if (clips[clipIdx]) creditClip(clips[clipIdx].filename);

      markLessonDoneIfEarned();

      if (clipIdx < clips.length - 1) {
        void playClip(clipIdx + 1);
        return;
      }

      // The lesson's audio has run out. With a word saved they've earned the
      // tick, so hand them back to the list where it lands; without one they
      // stay put, and Naani asks for the word when they head for the exit.
      // dismissTo, not back: it pops to the course's lesson list wherever the
      // player was opened from, and falls back to replacing this screen with
      // it when the list isn't in the stack at all (e.g. a deep link).
      if (courseId && vocabCountRef.current > 0) {
        router.dismissTo(`/lessons/${courseId}`);
      }
    }
  }, [clips, creditClip, markLessonDoneIfEarned, courseId, router]);

  const playClip = useCallback(async (idx: number) => {
    setError('');
    let sessionId = 0;

    try {
      await stopAudio();
      setVocabPlayingId(null);
      setKachruVocabPlaying(null);
      await stopLessonAudio(false, false);

      playbackSessionRef.current += 1;
      sessionId = playbackSessionRef.current;

      setCurrentClipIdx(idx);
      currentClipIdxRef.current = idx;
      setHasStartedPlayback(true);
      setIsLoading(true);
      setPosition(0);
      setDuration(0);

      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: false,
      });

      if (playbackSessionRef.current !== sessionId) {
        return;
      }

      const uri = resolveCourseAudioUrl(
        clips[idx].audioUrl ?? lesson.audioBaseUrl + clips[idx].filename
      );
      const logTag = `lesson:${courseId}:${lessonId}:clip${idx}`;
      console.log(`[audio:${logTag}] playClip`, {
        idx,
        filename: clips[idx]?.filename,
        uri,
        section: clips[idx]?.section,
      });

      let sound: AudioPlayer;
      try {
        sound = createAudioPlayer({ uri }, { updateInterval: 250 });
      } catch (err) {
        console.error(`[audio:${logTag}] createAudioPlayer threw`, { uri, err });
        throw err;
      }

      soundRef.current = sound;
      const detachVerbose = attachVerbosePlaybackLogging(sound, uri, logTag);

      // Credit the clip as soon as it starts, not when it plays out: the tick
      // on the lesson list is for having started, not for sitting to the end.
      if (clips[idx]) creditClip(clips[idx].filename);

      sound.addListener('playbackStatusUpdate', (status) => {
        if (playbackSessionRef.current !== sessionId || soundRef.current !== sound) {
          return;
        }
        onPlaybackStatusUpdate(status, idx, sound);
        if (status.didJustFinish) {
          detachVerbose();
        }
      });

      try {
        sound.play();
      } catch (err) {
        console.error(`[audio:${logTag}] sound.play() threw`, { uri, err });
        detachVerbose();
        throw err;
      }
    } catch (e: any) {
      if (playbackSessionRef.current === sessionId) {
        setError('Failed to load audio');
      }
      console.error('Audio error:', e);
    } finally {
      if (playbackSessionRef.current === sessionId) {
        setIsLoading(false);
      }
    }
  }, [clips, creditClip, lesson.audioBaseUrl, onPlaybackStatusUpdate, stopLessonAudio, courseId, lessonId]);

  const togglePlayPause = async () => {
    const sound = soundRef.current;

    // Do what the button says. It reads Pause whenever isPlaying is set, and
    // that can be true before the clip has finished loading (WAN-60). Asking
    // the player whether it's loaded first used to send a Pause press down the
    // "not loaded, so start it" path: the same clip was requested again and
    // the button stayed on Pause with no way to stop it.
    if (isPlaying) {
      if (sound?.isLoaded) {
        sound.pause();
        setIsPlaying(false);
      } else {
        // Still loading: cancel the load and show Play.
        await stopLessonAudio(false);
      }
      return;
    }

    // About to start or resume playback: remind them the + button is there.
    useQuickAddStore.getState().nudgeAddButton();
    if (!sound || !sound.isLoaded) {
      await playClip(currentClipIdxRef.current);
      return;
    }
    sound.play();
    setIsPlaying(true);
  };

  // Tapping a content card plays its clip; tapping the card that's already
  // loaded pauses or resumes it instead of restarting.
  const playCardClip = (idx: number) => {
    if (idx < 0 || idx >= clips.length) return;
    if (idx === currentClipIdxRef.current && soundRef.current?.isLoaded) {
      void togglePlayPause();
      return;
    }
    useQuickAddStore.getState().nudgeAddButton();
    void playClip(idx);
  };

  const seekBy = async (ms: number) => {
    if (!soundRef.current) return;
    if (!soundRef.current.isLoaded) return;
    const newPos = Math.max(
      0,
      Math.min(position + ms, duration || 0)
    );
    await soundRef.current.seekTo(newPos / 1000);
  };

  const canScrub = () =>
    duration > 0 && !!soundRef.current && soundRef.current.isLoaded;

  const seekToMs = async (ms: number) => {
    const sound = soundRef.current;
    if (!sound || !sound.isLoaded) return;
    const target = Math.max(0, Math.min(ms, duration || 0));
    setPosition(target);
    try {
      await sound.seekTo(target / 1000);
    } catch (e) {
      console.error('Seek error:', e);
    }
  };

  const scrubXToMs = (x: number) => {
    const width = scrubTrackWidthRef.current;
    if (width <= 0) return 0;
    return (Math.max(0, Math.min(x, width)) / width) * duration;
  };

  scrubHandlersRef.current = {
    start: (x) => {
      if (!canScrub()) {
        scrubStartXRef.current = null;
        return;
      }
      scrubStartXRef.current = x;
      setScrubPosition(scrubXToMs(x));
    },
    move: (dx) => {
      if (scrubStartXRef.current == null) return;
      setScrubPosition(scrubXToMs(scrubStartXRef.current + dx));
    },
    end: (dx) => {
      const startX = scrubStartXRef.current;
      scrubStartXRef.current = null;
      setScrubPosition(null);
      if (startX == null) return;
      void seekToMs(scrubXToMs(startX + dx));
    },
  };

  const formatTime = (ms: number) => {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
  };

  const renderPlayPauseIcon = () => {
    if (isLoading) {
      return <ActivityIndicator color="#fff" size="small" />;
    }

    if (isPlaying) {
      return (
        <View style={styles.pauseIcon} pointerEvents="none">
          <View style={styles.pauseBar} />
          <View style={styles.pauseBar} />
        </View>
      );
    }

    return <Text style={styles.playIcon}>{'\u25B6'}</Text>;
  };

  const handleKachruVocabPlay = async (audioFilename: string) => {
    if (!lesson.audioBaseUrl) return;
    if (kachruVocabPlaying === audioFilename) {
      await stopAudio();
      setKachruVocabPlaying(null);
      return;
    }
    try {
      await stopLessonAudio();
      setError('');
      setVocabPlayingId(null);
      setKachruVocabPlaying(audioFilename);
      useQuickAddStore.getState().nudgeAddButton();
      await playAudio(resolveCourseAudioUrl(lesson.audioBaseUrl + audioFilename), {
        onFinish: () => setKachruVocabPlaying(null),
        onError: () => setError("This recording isn't available."),
      });
      creditClip(audioFilename);
    } catch (e) {
      console.error('Kachru vocab playback error:', e);
      setKachruVocabPlaying(null);
    }
  };

  const handleVocabPlay = async (entry: LessonVocabEntry) => {
    if (!entry.audio_url) return;
    if (vocabPlayingId === entry.id) {
      await stopAudio();
      setVocabPlayingId(null);
      return;
    }
    const failed = () =>
      setVocabError("Couldn't play that recording. Check your connection and try again.");
    setVocabError(null);
    setKachruVocabPlaying(null);
    setVocabPlayingId(entry.id);
    try {
      await stopLessonAudio();
      await playAudio(entry.audio_url, {
        onFinish: () => setVocabPlayingId(null),
        onError: failed,
      });
    } catch (e) {
      console.error('Vocab playback error:', e);
      setVocabPlayingId(null);
      failed();
    }
  };

  const handleVocabRecord = async (entry: LessonVocabEntry) => {
    if (!user?.id || !entry.word_id) return;
    setVocabError(null);

    // If already recording this entry, stop and save
    if (vocabRecordingId === entry.id && vocabRecordingRef.current) {
      const finished = vocabRecordingRef.current;
      // Being saved now, so leaving the lesson must not throw it away.
      vocabRecordingRef.current = null;
      setVocabSavingId(entry.id);
      try {
        const url = await stopAndUploadRecording(finished, user.id, entry.word_id);
        // Update local vocab state with new audio URL
        setVocab((prev) =>
          prev.map((v) => (v.id === entry.id ? { ...v, audio_url: url } : v))
        );
        try {
          await linkAudioToWord(entry.word_id, url);
          invalidateWordCache();
        } catch (linkError) {
          console.error('Vocab recording link error:', linkError);
        }
      } catch (e: any) {
        console.error('Vocab recording save error:', e);
        setVocabError("Couldn't save that recording. Please try again.");
      } finally {
        setVocabRecordingId(null);
        setVocabSavingId(null);
      }
      return;
    }

    // Start recording
    try {
      await stopLessonAudio();
      await stopAudio();
      setVocabPlayingId(null);
      setKachruVocabPlaying(null);
      if (vocabRecordingRef.current) {
        const previous = vocabRecordingRef.current;
        vocabRecordingRef.current = null;
        await discardRecording(previous);
      }
      const recording = await startAudioRecording();
      vocabRecordingRef.current = recording;
      setVocabRecordingId(entry.id);
    } catch (e: any) {
      console.error('Vocab recording start error:', e);
      setVocabError(recordingStartMessage(e));
      setVocabRecordingId(null);
    }
  };

  // Naani's Lessons step waits for a lesson to be opened before moving on.
  useEffect(() => {
    useTutorialStore.getState().notify('lessonOpened');
  }, []);

  const handleDeleteVocab = async (entry: LessonVocabEntry) => {
    setVocabError(null);
    try {
      await deleteLessonVocab(entry.id);
      setVocab((prev) => prev.filter((v) => v.id !== entry.id));
    } catch (e) {
      console.error('Vocab delete error:', e);
      setVocabError("Couldn't delete that word. Check your connection and try again.");
    }
  };

  const displayPosition = scrubPosition ?? position;
  const progress = duration > 0 ? Math.min(1, displayPosition / duration) : 0;
  const spokenIntro =
    spokenContent?.intro && !spokenContent.intro.includes('.mp3')
      ? spokenContent.intro
      : '';
  const hasImages = displayImages.length > 0;
  const shouldRenderLearnHtml = !!(
    (course?.id === 'learn-kashmiri' || course?.id === 'ciil') &&
    lessonContext?.htmlContent
  );
  const learnHtmlDocument = shouldRenderLearnHtml
    ? `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
    <style>
      body {
        margin: 0;
        padding: 0 0 24px;
        background: #ffffff;
        color: #2f2a25;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        line-height: 1.5;
      }
      p {
        margin: 0 0 14px;
        font-size: 16px;
      }
      div {
        margin: 0 0 18px;
      }
      img {
        display: block;
        max-width: 100%;
        max-height: 60vh;
        height: auto;
        width: auto;
        background: #E7E4D8;
        border-radius: 12px;
        margin: 0 auto 10px;
      }
      a {
        color: #547568;
      }
    </style>
  </head>
  <body>
    ${lessonContext!.htmlContent!}
    <script>
      (function() {
        function sendHeight() {
          var height = Math.max(
            document.body.scrollHeight,
            document.documentElement.scrollHeight
          );
          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(String(height));
          }
        }
        window.addEventListener('load', function() {
          setTimeout(sendHeight, 80);
          setTimeout(sendHeight, 300);
          setTimeout(sendHeight, 700);
        });
      })();
    </script>
  </body>
</html>`
    : '';
  const shouldRenderLearnImageCaptions = !!(
    course?.id === 'learn-kashmiri' &&
    lessonContext &&
    hasImages &&
    !lessonContext.htmlContent &&
    lessonContext.sections?.some((section) => section.items.length > 0)
  );
  const hasContentTab = !!(
    (spokenContent && (spokenIntro || spokenContent.exchanges.length > 0)) ||
    hasLessonContext ||
    (hasImages && !spokenContent) ||
    hasKachruVocab ||
    (isKoul && availableKoulSections.length > 0)
  );

  useEffect(() => {
    if (!hasContentTab && activeTab !== 'vocab') {
      setActiveTab('vocab');
    }
  }, [activeTab, hasContentTab]);

  useEffect(() => {
    if (!isKoul) return;
    setCurrentClipIdx(0);
    currentClipIdxRef.current = 0;
    setHasStartedPlayback(false);
    clipChipXRef.current = {};
    pendingContentScrollKeyRef.current = null;
    void stopLessonAudio(true);
  }, [isKoul, koulSection, stopLessonAudio]);

  // Keep the playing clip left-most in the horizontal clip strip.
  useEffect(() => {
    scrollClipStripTo(safeCurrentClipIdx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeCurrentClipIdx, koulSection]);

  // Follow along in the lesson content as clips advance.
  useEffect(() => {
    if (!hasStartedPlayback || activeTab !== 'content' || !activeContentKey) {
      pendingContentScrollKeyRef.current = null;
      return;
    }
    scrollContentTo(activeContentKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeContentKey, activeTab, hasStartedPlayback]);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* The screen draws its own top bar instead of the native one: on recent
          iPhones the native bar floated over the player and squashed the
          back button, title and player together under the status bar. */}
      <View style={[styles.topBar, { paddingTop: insets.top + Spacing.sm }]}>
        <Pressable
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace(`/lessons/${courseId}`)
          }
          style={styles.topBarBack}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Text style={styles.topBarBackText}>{'\u2190'}</Text>
        </Pressable>
        <Text style={[styles.headerLinkText, styles.topBarTitle]} numberOfLines={1}>
          {lesson.title}
        </Text>
        {lesson.pageUrl ? (
          <ExternalLink href={lesson.pageUrl} style={styles.headerAction}>
            <Text style={styles.headerActionText}>koshur.org {'\u2197'}</Text>
          </ExternalLink>
        ) : null}
      </View>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        enabled={Platform.OS !== 'ios'}
      >
        {/* Pinned Audio Player */}
        <View style={styles.playerCard}>
          {/* Koul section picker */}
          {isKoul && availableKoulSections.length > 1 && (
            <View style={styles.koulPickerWrap}>
              <Pressable
                style={[
                  styles.koulPickerBtn,
                  koulPickerOpen && styles.koulPickerBtnOpen,
                ]}
                onPress={() => setKoulPickerOpen((v) => !v)}
                accessibilityRole="button"
                accessibilityLabel={`Section: ${KOUL_SECTION_LABELS[koulSection]}. Tap to change.`}
                accessibilityState={{ expanded: koulPickerOpen }}
              >
                <View style={styles.koulPickerTextBlock}>
                  <Text style={styles.koulPickerPrefix}>SECTION</Text>
                  <Text style={styles.koulPickerLabel} numberOfLines={1}>
                    {KOUL_SECTION_LABELS[koulSection]}
                  </Text>
                </View>
                <Text style={styles.koulPickerCount}>
                  {formatClipCount(clips.length, getKoulSectionClipNoun(koulSection))}
                </Text>
                <View
                  style={[
                    styles.koulPickerChevronBadge,
                    koulPickerOpen && styles.koulPickerChevronBadgeOpen,
                  ]}
                >
                  <Text
                    style={[
                      styles.koulPickerChevron,
                      koulPickerOpen && styles.koulPickerChevronOpen,
                    ]}
                  >
                    {koulPickerOpen ? '\u2303' : '\u2304'}
                  </Text>
                </View>
              </Pressable>
              {koulPickerOpen && (
                <View style={styles.koulPickerMenu}>
                  {availableKoulSections.map((key) => {
                    const count = lesson.audioClips.filter(
                      (c) => c.section === key
                    ).length;
                    const active = key === koulSection;
                    return (
                      <Pressable
                        key={key}
                        onPress={() => {
                          setKoulSection(key);
                          setKoulPickerOpen(false);
                        }}
                        style={[
                          styles.koulPickerItem,
                          active && styles.koulPickerItemActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.koulPickerItemCheck,
                            active && styles.koulPickerItemCheckActive,
                          ]}
                        >
                          {active ? '\u2713' : ''}
                        </Text>
                        <Text
                          style={[
                            styles.koulPickerItemText,
                            active && styles.koulPickerItemTextActive,
                          ]}
                        >
                          {KOUL_SECTION_LABELS[key]}
                        </Text>
                        <Text
                          style={[
                            styles.koulPickerItemCount,
                            active && styles.koulPickerItemCountActive,
                          ]}
                        >
                          {count}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
          )}

          {/* Clip selector for multi-clip lessons */}
          {clips.length > 1 && (
            <ScrollView
              ref={clipScrollRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.clipScroll}
              contentContainerStyle={styles.clipRow}
              onLayout={(e) => {
                clipScrollWidthRef.current = e.nativeEvent.layout.width;
              }}
              onContentSizeChange={(width) => {
                clipContentWidthRef.current = width;
              }}
            >
              {clips.map((clip, idx) => {
                const isListened = listenedClips.has(clip.filename);
                const isActive = idx === safeCurrentClipIdx;
                return (
                  <Pressable
                    key={`${clip.section ?? 'section'}-${clip.filename}-${idx}`}
                    style={[
                      styles.clipChip,
                      isActive && styles.clipChipActive,
                      isListened && !isActive && styles.clipChipListened,
                    ]}
                    onPress={() => {
                      useQuickAddStore.getState().nudgeAddButton();
                      void playClip(idx);
                    }}
                    onLayout={(e) => {
                      clipChipXRef.current[idx] = e.nativeEvent.layout.x;
                      if (isActive) scrollClipStripTo(idx);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Play ${currentClipNoun.toLowerCase()} ${idx + 1}`}
                    accessibilityState={{ selected: isActive }}
                  >
                    <Text
                      style={[
                        styles.clipChipText,
                        isActive && styles.clipChipTextActive,
                        isListened && !isActive && styles.clipChipTextListened,
                      ]}
                      numberOfLines={1}
                    >
                      {isListened ? '\u2713 ' : ''}{clip.label || clip.filename.replace('.mp3', '')}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {/* One row: play, then the scrub track with its times, then the
              clip navigation on the right. Everything condenses rather than
              wrapping so it still holds together at phone width. */}
          <View style={styles.playerBar}>
            <Pressable
              onPress={togglePlayPause}
              style={[styles.playBtn, isLoading && styles.playBtnLoading]}
              disabled={isLoading}
              accessibilityRole="button"
              accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
            >
              {renderPlayPauseIcon()}
              {/* Naani's "play a clip": point here until something plays. */}
              <TourGlow step="lessons" when={!isPlaying} radius={24} inset={4} />
            </Pressable>

            {/* Seek bar: tap or drag anywhere on the 44pt-tall track to scrub */}
            <View style={styles.scrubColumn}>
              <View
                style={styles.scrubber}
                onLayout={(e) => {
                  scrubTrackWidthRef.current = e.nativeEvent.layout.width;
                }}
                {...scrubResponder.panHandlers}
                accessible
                accessibilityRole="adjustable"
                accessibilityLabel="Seek"
                accessibilityValue={{
                  min: 0,
                  max: Math.round(duration / 1000),
                  now: Math.round(displayPosition / 1000),
                  text: `${formatTime(displayPosition)} of ${duration > 0 ? formatTime(duration) : 'unknown'}`,
                }}
                accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                onAccessibilityAction={(e) => {
                  if (e.nativeEvent.actionName === 'increment') void seekToMs(position + 5000);
                  if (e.nativeEvent.actionName === 'decrement') void seekToMs(position - 5000);
                }}
              >
                <View style={styles.progressBar} pointerEvents="none">
                  <View
                    style={[styles.progressFill, { width: `${progress * 100}%` }]}
                  />
                </View>
                {duration > 0 ? (
                  <View
                    pointerEvents="none"
                    style={[
                      styles.scrubThumb,
                      scrubPosition != null && styles.scrubThumbActive,
                      { left: `${progress * 100}%` },
                    ]}
                  />
                ) : null}
              </View>
              <View style={styles.timeRow}>
                <Text style={styles.timeText}>{formatTime(displayPosition)}</Text>
                <Text style={[styles.timeText, styles.timeClipText]} numberOfLines={1}>
                  {clips.length > 1
                    ? `${currentClipNoun} ${safeCurrentClipIdx + 1}/${clips.length}`
                    : ''}
                </Text>
                <Text style={styles.timeText}>
                  {duration > 0 ? formatTime(duration) : '--:--'}
                </Text>
              </View>
            </View>

            {clips.length > 1 ? (
              <>
                <Pressable
                  onPress={() => { if (safeCurrentClipIdx > 0) playClip(safeCurrentClipIdx - 1); }}
                  style={styles.navBtn}
                  disabled={safeCurrentClipIdx === 0}
                  accessibilityRole="button"
                  accessibilityLabel={`Previous ${currentClipNoun.toLowerCase()}`}
                >
                  <Text style={[styles.navIcon, safeCurrentClipIdx === 0 && styles.navDisabled]}>{'\u23EE'}</Text>
                </Pressable>
                <Pressable
                  onPress={() => { if (safeCurrentClipIdx < clips.length - 1) playClip(safeCurrentClipIdx + 1); }}
                  style={styles.navBtn}
                  disabled={safeCurrentClipIdx === clips.length - 1}
                  accessibilityRole="button"
                  accessibilityLabel={`Next ${currentClipNoun.toLowerCase()}`}
                >
                  <Text style={[styles.navIcon, safeCurrentClipIdx === clips.length - 1 && styles.navDisabled]}>{'\u23ED'}</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Pressable
                  onPress={() => seekBy(-15000)}
                  style={styles.navBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Back 15 seconds"
                >
                  <Text style={styles.navLabel}>-15s</Text>
                </Pressable>
                <Pressable
                  onPress={() => seekBy(15000)}
                  style={styles.navBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Forward 15 seconds"
                >
                  <Text style={styles.navLabel}>+15s</Text>
                </Pressable>
              </>
            )}
          </View>

          {/* People were listening straight through and leaving with nothing
              saved, so the rule for the tick is spelled out under the bar. */}
          <Text style={styles.playerHint}>Listen and add words as you go.</Text>
          {vocab.length === 0 ? (
            <Text style={styles.playerHintRule}>
              A lesson is done once you&rsquo;ve listened and added at least one
              word to your glossary.
            </Text>
          ) : null}
          {error ? <Text style={styles.audioError}>{error}</Text> : null}
        </View>

        {/* Pinned tab bar */}
        {hasContentTab ? (
          <View style={styles.tabBar}>
            <Pressable
              onPress={() => setActiveTab('content')}
              style={[styles.tabButton, activeTab === 'content' && styles.tabButtonActive]}
            >
              <Text
                style={[styles.tabButtonText, activeTab === 'content' && styles.tabButtonTextActive]}
              >
                Lesson
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setActiveTab('vocab')}
              style={[styles.tabButton, activeTab === 'vocab' && styles.tabButtonActive]}
            >
              <Text
                style={[styles.tabButtonText, activeTab === 'vocab' && styles.tabButtonTextActive]}
              >
                Words ({vocab.length})
              </Text>
            </Pressable>
          </View>
        ) : null}

        <ScrollView
          ref={scrollViewRef}
          style={{ flex: 1 }}
          contentContainerStyle={[
            styles.scrollContent,
            activeTab === 'vocab' && styles.vocabScrollContent,
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          contentInsetAdjustmentBehavior="automatic"
        >
          {hasContentTab && activeTab === 'content' ? (
            <>
              {/* Kachru vocabulary — rendered at the top of each lesson tab */}
              {hasKachruVocab && kachruVocab && (
                <View
                  style={styles.imagesSection}
                  onLayout={(e) => recordContentLayout('section:kachru', e.nativeEvent.layout.y)}
                >
                  <Text style={styles.sectionTitle}>Vocabulary</Text>
                  {kachruVocab.groups.map((group) => (
                    <View
                      key={group.title}
                      style={styles.kachruVocabGroup}
                      onLayout={(e) =>
                        recordContentLayout(`group:kachru:${group.title}`, e.nativeEvent.layout.y, [
                          'section:kachru',
                        ])
                      }
                    >
                      <Text style={styles.contextSectionTitle}>{group.title}</Text>
                      {group.items.map((item) => {
                        const imageUri = lesson.imageBaseUrl
                          ? lesson.imageBaseUrl + item.image
                          : undefined;
                        const aspect = imageAspectRatios[item.image];
                        const isPlaying = kachruVocabPlaying === item.audio;
                        const rowKey = `item:kachru:${item.audio}`;
                        return (
                          <Pressable
                            key={`${group.title}-${item.audio}`}
                            onPress={() => handleKachruVocabPlay(item.audio)}
                            style={styles.kachruVocabCard}
                            onLayout={(e) =>
                              recordContentLayout(rowKey, e.nativeEvent.layout.y, [
                                `group:kachru:${group.title}`,
                                'section:kachru',
                              ])
                            }
                          >
                            {imageUri ? (
                              <View
                                style={[
                                  styles.translationImageFrame,
                                  aspect
                                    ? { aspectRatio: aspect, height: undefined }
                                    : null,
                                ]}
                              >
                                <Image
                                  source={{ uri: imageUri }}
                                  style={styles.translationImage}
                                  resizeMode="contain"
                                />
                              </View>
                            ) : null}
                            <View style={styles.kachruVocabPlayRow}>
                              <View
                                style={[
                                  styles.kachruVocabPlayBtn,
                                  isPlaying && styles.kachruVocabPlayBtnActive,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.kachruVocabPlayIcon,
                                    isPlaying &&
                                      styles.kachruVocabPlayIconActive,
                                  ]}
                                >
                                  {isPlaying ? '\u23F9' : '\u25B6'}
                                </Text>
                              </View>
                              <Text style={styles.kachruVocabPlayLabel}>
                                {isPlaying ? 'Stop' : 'Play'}
                              </Text>
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>
                  ))}
                </View>
              )}

              {/* Structured page content for Spoken Kashmiri */}
              {spokenContent && (spokenIntro || spokenContent.exchanges.length > 0) && (
                <View
                  style={styles.imagesSection}
                  onLayout={(e) => recordContentLayout('section:spoken', e.nativeEvent.layout.y)}
                >
                  {spokenIntro ? (
                    <Text style={styles.translationIntro}>{spokenIntro}</Text>
                  ) : null}
                  {spokenContent.exchanges.map((exchange, exchangeIdx) => {
                    const imageUri = lesson.imageBaseUrl
                      ? lesson.imageBaseUrl + exchange.image
                      : undefined;
                    const imageAspectRatio = imageAspectRatios[exchange.image];
                    const rowKey = `item:spoken:${exchange.audio}`;
                    // Conversation lines come in a/b pairs (conv1a, conv1b);
                    // alternate the tint by that letter, else by position.
                    const pairLetter = exchange.audio.match(/([a-z])\.mp3$/i)?.[1];
                    const isAltRow = pairLetter
                      ? (pairLetter.toLowerCase().charCodeAt(0) - 97) % 2 === 1
                      : exchangeIdx % 2 === 1;
                    const cardClipIdx = clips.findIndex((c) => c.filename === exchange.audio);
                    const isCardPlaying =
                      cardClipIdx !== -1 && cardClipIdx === safeCurrentClipIdx && isPlaying;

                    return (
                      <Pressable
                        key={`${exchange.audio}-${exchange.image}`}
                        onPress={() => playCardClip(cardClipIdx)}
                        disabled={cardClipIdx === -1}
                        accessibilityRole="button"
                        accessibilityLabel={`${isCardPlaying ? 'Pause' : 'Play'} ${exchange.speaker ? `${exchange.speaker}: ` : ''}${exchange.english}`}
                        style={[
                          styles.translationCard,
                          styles.exchangeCard,
                          isAltRow ? styles.exchangeCardAlt : styles.exchangeCardBase,
                        ]}
                        onLayout={(e) =>
                          recordContentLayout(rowKey, e.nativeEvent.layout.y, ['section:spoken'])
                        }
                      >
                        {imageUri && imageAspectRatio ? (
                          <View
                            style={[
                              styles.translationImageFrame,
                              { aspectRatio: imageAspectRatio, height: undefined },
                            ]}
                          >
                            <Image
                              source={{ uri: imageUri }}
                              style={styles.translationImage}
                              resizeMode="contain"
                            />
                          </View>
                        ) : imageUri ? (
                          <View style={styles.translationImagePlaceholder}>
                            <ActivityIndicator size="small" color={Colors.primary} />
                          </View>
                        ) : null}
                        <View style={styles.translationCopy}>
                          {exchange.speaker ? (
                            <Text style={styles.translationSpeaker}>{exchange.speaker}</Text>
                          ) : null}
                          <TappableEnglishText text={exchange.english} style={styles.translationEnglish} />
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}

              {/* Image-only course content */}
              {hasLessonContext && lessonContext && (
                <View style={styles.contextSection}>
                  {!shouldRenderLearnHtml && lessonContext.note ? (
                    <Text style={styles.contextNote}>{lessonContext.note}</Text>
                  ) : null}
                  {!shouldRenderLearnHtml && lessonContext.intro ? (
                    <Text style={styles.contextIntro}>{lessonContext.intro}</Text>
                  ) : null}
                  {shouldRenderLearnHtml ? (
                    <>
                      {Platform.OS === 'web' ? (
                        <Text style={styles.contextIntro}>
                          Open this lesson in the mobile app to view the full
                          formatted content.
                        </Text>
                      ) : (
                        <View style={styles.learnWebViewFrame}>
                          <WebView
                            originWhitelist={['*']}
                            source={{
                              html: learnHtmlDocument,
                              baseUrl: lessonContext.pageUrl,
                            }}
                            style={[styles.learnWebView, { height: learnHtmlHeight }]}
                            scrollEnabled={false}
                            nestedScrollEnabled={false}
                            onMessage={(event) => {
                              const nextHeight = Number(event.nativeEvent.data);
                              if (Number.isFinite(nextHeight) && nextHeight > 0) {
                                setLearnHtmlHeight(nextHeight);
                              }
                            }}
                            onShouldStartLoadWithRequest={(request) => {
                              if (
                                request.url &&
                                request.url !== 'about:blank' &&
                                request.url !== lessonContext.pageUrl
                              ) {
                                Linking.openURL(request.url);
                                return false;
                              }
                              return true;
                            }}
                          />
                        </View>
                      )}
                    </>
                  ) : shouldRenderLearnImageCaptions ? (() => {
                    const sectionBlocks = lessonContext.sections?.map((section) => {
                      if (section.items.length === 0) return null;

                      return (
                        <View key={section.title} style={styles.contextSectionBlock}>
                          <Text style={styles.contextSectionTitle}>{section.title}</Text>
                          {section.items.map((item, idx) => {
                            const mappedFilename = section.images?.[idx];
                            const image = mappedFilename
                              ? lesson.images?.find((entry) => entry.filename === mappedFilename)
                              : lesson.images?.[idx];
                            const imageUri = image && lesson.imageBaseUrl
                              ? lesson.imageBaseUrl + image.filename
                              : undefined;
                            const imageAspectRatio = image
                              ? imageAspectRatios[image.filename]
                              : undefined;

                            return (
                              <View key={`${section.title}-${idx}`} style={styles.translationCard}>
                                {imageUri && imageAspectRatio ? (
                                  <View
                                    style={[
                                      styles.translationImageFrame,
                                      { aspectRatio: imageAspectRatio, height: undefined },
                                    ]}
                                  >
                                    <Image
                                      source={{ uri: imageUri }}
                                      style={styles.translationImage}
                                      resizeMode="contain"
                                    />
                                  </View>
                                ) : imageUri ? (
                                  <View style={styles.translationImagePlaceholder}>
                                    <ActivityIndicator size="small" color={Colors.primary} />
                                  </View>
                                ) : null}
                                <View style={styles.translationCopy}>
                                  <TappableEnglishText text={item} style={styles.translationEnglish} />
                                </View>
                              </View>
                            );
                          })}
                        </View>
                      );
                    }) ?? [];

                    const usedFilenames = new Set(
                      lessonContext.sections?.flatMap((section) => section.images ?? []) ?? []
                    );
                    const remainingImages = (lesson.images ?? []).filter(
                      (img) => !usedFilenames.has(img.filename)
                    );

                    return (
                      <>
                        {sectionBlocks}
                        {remainingImages.length > 0 ? (
                          <View style={styles.contextSectionBlock}>
                            <Text style={styles.contextSectionTitle}>More Examples</Text>
                            {remainingImages.map((img) => {
                              const imageUri = lesson.imageBaseUrl
                                ? lesson.imageBaseUrl + img.filename
                                : undefined;
                              const imageAspectRatio = imageAspectRatios[img.filename];

                              return (
                                <View key={img.filename} style={styles.translationCard}>
                                  {imageUri && imageAspectRatio ? (
                                    <View
                                      style={[
                                        styles.translationImageFrame,
                                        { aspectRatio: imageAspectRatio, height: undefined },
                                      ]}
                                    >
                                      <Image
                                        source={{ uri: imageUri }}
                                        style={styles.translationImage}
                                        resizeMode="contain"
                                      />
                                    </View>
                                  ) : imageUri ? (
                                    <View style={styles.translationImagePlaceholder}>
                                      <ActivityIndicator size="small" color={Colors.primary} />
                                    </View>
                                  ) : null}
                                </View>
                              );
                            })}
                          </View>
                        ) : null}
                      </>
                    );
                  })() : lessonContext.sections?.map((section) => {
                    // Detect section type from content patterns
                    const isTable = section.items.length > 0 && section.items.every((item) => item.includes(' - '));
                    const isDialogue = /dialogue|conversation/i.test(section.title);
                    const isNumbered = /practice|listen|repeat|drill/i.test(section.title);

                    return (
                      <View key={section.title} style={styles.contextSectionBlock}>
                        <Text style={styles.contextSectionTitle}>{section.title}</Text>

                        {isTable ? (
                          // Render as a 2-column table (vocabulary, numerals, etc.)
                          <View style={styles.contextTable}>
                            {section.items.map((item) => {
                              const parts = item.split(' - ');
                              const left = parts[0]?.trim() ?? '';
                              const right = parts.slice(1).join(' - ').trim();
                              return (
                                <View key={item} style={styles.contextTableRow}>
                                  <TappableKashmiriText
                                    text={left}
                                    style={styles.contextTableKashmiri}
                                  />
                                  <TappableEnglishText text={right} style={styles.contextTableEnglish} />
                                </View>
                              );
                            })}
                          </View>
                        ) : isDialogue ? (
                          section.items.map((item, idx) => {
                            // Some dialogues pair Kashmiri with a translation:
                            // "A: tati kyuth mosam chu ? - How about the climate?"
                            const [kashmiriPart, ...englishParts] = item.split(' - ');
                            return (
                              <View key={`${section.title}-${idx}`} style={styles.contextDialogueLine}>
                                {englishParts.length > 0 ? (
                                  <>
                                    <TappableKashmiriText
                                      text={kashmiriPart}
                                      style={styles.contextDialogueText}
                                    />
                                    <TappableEnglishText
                                      text={englishParts.join(' - ')}
                                      style={styles.contextDialogueText}
                                    />
                                  </>
                                ) : (
                                  <Text style={styles.contextDialogueText}>{item}</Text>
                                )}
                              </View>
                            );
                          })
                        ) : isNumbered ? (
                          // Render as numbered list
                          section.items.map((item, idx) => (
                            <View key={`${section.title}-${idx}`} style={styles.contextNumberedRow}>
                              <Text style={styles.contextNumber}>{idx + 1}.</Text>
                              <TappableKashmiriText
                                text={item}
                                style={styles.contextNumberedText}
                              />
                            </View>
                          ))
                        ) : (
                          // Default: bullet list
                          section.items.map((item, idx) => (
                            <View key={`${section.title}-${idx}`} style={styles.contextBulletRow}>
                              <Text style={styles.contextBullet}>{'\u2022'}</Text>
                              <Text style={styles.contextBulletText}>{item}</Text>
                            </View>
                          ))
                        )}
                      </View>
                    );
                  })}
                  {!shouldRenderLearnImageCaptions && lessonContext.highlights.map((highlight, idx) => (
                    <View key={`hl-${idx}`} style={styles.contextBulletRow}>
                      <Text style={styles.contextBullet}>{'\u2022'}</Text>
                      <Text style={styles.contextBulletText}>{highlight}</Text>
                    </View>
                  ))}
                </View>
              )}

              {/* Image-only course content */}
              {hasImages && !spokenContent && !hasLessonContext && (
                <View
                  style={styles.imagesSection}
                  onLayout={(e) => recordContentLayout('section:koul', e.nativeEvent.layout.y)}
                >
                  {/* No heading: the section picker pinned above already names
                      the section, and repeating it here was the last of the
                      labels that told the reader nothing. */}
                  {displayImages.map((img, idx) => {
                    const uri = img.imageUrl ?? lesson.imageBaseUrl + img.filename;
                    const aspect = imageAspectRatios[img.filename];
                    const rowKey = `item:koul:${idx}`;
                    return (
                      <Pressable
                        key={`${img.filename}-${idx}`}
                        onPress={() => playCardClip(idx)}
                        disabled={idx >= clips.length}
                        accessibilityRole="button"
                        accessibilityLabel={`Play ${currentClipNoun.toLowerCase()} ${idx + 1}`}
                        style={[
                          styles.koulImageFrame,
                          aspect ? { aspectRatio: aspect, height: undefined } : null,
                        ]}
                        onLayout={(e) =>
                          recordContentLayout(rowKey, e.nativeEvent.layout.y, ['section:koul'])
                        }
                      >
                        <Image
                          source={{ uri }}
                          style={styles.koulImage}
                          resizeMode="contain"
                        />
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </>
          ) : (
            <View style={styles.vocabSection}>
              <Text style={styles.vocabNote}>
                Words you add here go into your glossary too.
              </Text>
              {!user?.id ? (
                <Text style={styles.vocabWarning}>
                  Sign in to add words/phrases from lessons.
                </Text>
              ) : null}

              {vocabRecordingId && (
                <View style={styles.recordingBanner}>
                  <View style={styles.recordingDot} />
                  <Text style={styles.recordingText}>
                    Recording... tap Stop on the matching word to upload it.
                  </Text>
                </View>
              )}



              {vocabError ? (
                <Text style={styles.vocabError} accessibilityLiveRegion="polite">
                  {vocabError}
                </Text>
              ) : null}

              {vocab.length === 0 ? (
                <Text style={styles.emptyVocab}>
                  No words/phrases yet. Tap the + button to add what you hear in this lesson.
                </Text>
              ) : (
                vocab.map((item) => {
                  const isItemPlaying = vocabPlayingId === item.id;
                  const isItemRecording = vocabRecordingId === item.id;
                  const isItemSaving = vocabSavingId === item.id;
                  const hasItemAudio = !!item.audio_url;

                  return (
                    <View key={item.id} style={styles.vocabRow}>
                      {/* Delete sits on the left, away from the play/record controls, so it isn't hit by accident. */}
                      <View style={styles.deleteSlot}>
                        {isItemRecording ? null : (
                          <Pressable
                            onPress={() => handleDeleteVocab(item)}
                            style={styles.deleteBtn}
                            accessibilityRole="button"
                            accessibilityLabel={`Delete ${item.kashmiri}`}
                          >
                            <Text style={styles.deleteBtnText}>{'×'}</Text>
                          </Pressable>
                        )}
                      </View>
                      {/* Tapping the word plays it too, like the play button beside it. */}
                      <Pressable
                        style={{ flex: 1 }}
                        onPress={() => handleVocabPlay(item)}
                        disabled={!hasItemAudio || isItemRecording || isItemSaving}
                        accessibilityRole={hasItemAudio ? 'button' : undefined}
                        accessibilityLabel={`${item.kashmiri}, ${item.english}`}
                        accessibilityHint={hasItemAudio ? 'Plays the word' : undefined}
                      >
                        <Text style={styles.vocabKashmiri}>{item.kashmiri}</Text>
                        <Text style={styles.vocabEnglish}>{item.english}</Text>
                      </Pressable>
                      <View style={styles.vocabActions}>
                        {isItemSaving ? (
                          <ActivityIndicator size="small" color={Colors.primary} />
                        ) : isItemRecording ? (
                          <>
                            <RecordingTimer active />
                            <RecordButton recording onPress={() => handleVocabRecord(item)} size={30} />
                          </>
                        ) : (
                          <>
                            {hasItemAudio && (
                              <PlayButton
                                playing={isItemPlaying}
                                onPress={() => handleVocabPlay(item)}
                                size={30}
                              />
                            )}
                            {item.word_id && (
                              <RecordButton
                                recording={false}
                                size={30}
                                onPress={() => handleVocabRecord(item)}
                                accessibilityLabel={hasItemAudio ? 'Re-record audio' : 'Record audio'}
                              />
                            )}
                          </>
                        )}
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <LeaveLessonModal
        visible={pendingExit !== null && !leaveConfirmed}
        onAddWord={() => {
          setPendingExit(null);
          setActiveTab('vocab');
          useQuickAddStore.getState().open();
        }}
        onStay={() => setPendingExit(null)}
        onLeave={() => setLeaveConfirmed(true)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  topBarBack: { paddingHorizontal: Spacing.xs },
  topBarBackText: { fontSize: 24, color: Colors.primaryDark },
  topBarTitle: { flex: 1, minWidth: 0 },
  headerLinkText: {
    fontSize: FontSize.md,
    fontFamily: FontFamily.bodyBold,
    color: Colors.primaryDark,
  },
  headerAction: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surfaceLight,
    borderWidth: 1,
    borderColor: Colors.border,
    marginRight: Spacing.xs,
  },
  headerActionText: {
    fontSize: FontSize.xs,
    fontFamily: FontFamily.bodyBold,
    color: Colors.primaryDark,
    letterSpacing: 0.2,
  },
  scrollContent: { paddingBottom: Spacing.xxl },
  vocabScrollContent: { paddingBottom: Spacing.xxl * 3 },

  // Player
  playerCard: {
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    zIndex: 1,
  },
  clipScroll: { marginBottom: Spacing.sm },
  clipRow: { gap: Spacing.xs },
  clipChip: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surfaceLight,
    maxWidth: 140,
  },
  clipChipActive: { backgroundColor: Colors.primary },
  clipChipListened: { backgroundColor: '#EAF1EE' },
  clipChipText: { fontSize: FontSize.sm, color: Colors.textSecondary },
  clipChipTextActive: { color: '#fff', fontFamily: FontFamily.bodyBold },
  clipChipTextListened: { color: Colors.correct, fontFamily: FontFamily.bodyBold },
  progressBar: {
    height: 6,
    backgroundColor: Colors.border,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 3,
  },
  playerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  scrubColumn: { flex: 1, minWidth: 0 },
  scrubber: {
    height: 44,
    justifyContent: 'center',
  },
  scrubThumb: {
    position: 'absolute',
    top: (44 - 18) / 2,
    width: 18,
    height: 18,
    marginLeft: -9,
    borderRadius: 9,
    backgroundColor: Colors.primary,
    borderWidth: 2,
    borderColor: Colors.surface,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
    elevation: 2,
  },
  scrubThumbActive: {
    transform: [{ scale: 1.3 }],
    backgroundColor: Colors.primaryDark,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  timeText: {
    fontSize: FontSize.xs,
    color: Colors.textLight,
    fontVariant: ['tabular-nums'],
  },
  // The clip counter gives way first: the times either side of it are fixed
  // width and shouldn't be the thing that gets truncated.
  timeClipText: { flexShrink: 1 },
  // Narrow enough that play, track and both nav buttons share one row on a
  // small phone, but still 44pt tall for the thumb.
  navBtn: {
    minWidth: 40,
    height: 44,
    paddingHorizontal: Spacing.xs,
    borderRadius: BorderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navIcon: { fontSize: FontSize.lg, color: Colors.textSecondary },
  navLabel: { fontSize: FontSize.sm, color: Colors.textSecondary, fontFamily: FontFamily.bodySemi },
  navDisabled: { color: Colors.border },
  playBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtnLoading: { backgroundColor: Colors.textLight },
  playIcon: { fontSize: 24, color: '#fff' },
  pauseIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  pauseBar: {
    width: 5,
    height: 20,
    borderRadius: 2,
    backgroundColor: '#fff',
  },
  playerHint: {
    marginTop: Spacing.xs,
    fontSize: FontSize.sm,
    lineHeight: LineHeight.body(FontSize.sm),
    fontFamily: FontFamily.bodySemi,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  playerHintRule: {
    fontSize: FontSize.xs,
    lineHeight: LineHeight.body(FontSize.xs),
    color: Colors.textLight,
    textAlign: 'center',
  },
  audioError: {
    marginTop: Spacing.sm,
    fontSize: FontSize.xs,
    color: Colors.wrong,
    textAlign: 'center',
  },
  contextSection: {
    marginTop: Spacing.lg,
    marginHorizontal: Spacing.lg,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  contextNote: {
    fontSize: FontSize.sm,
    color: Colors.primaryDark,
    fontFamily: FontFamily.bodySemi,
    lineHeight: 20,
  },
  contextIntro: {
    fontSize: FontSize.md,
    color: Colors.text,
    lineHeight: 22,
  },
  learnWebViewFrame: {
    marginTop: Spacing.sm,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
    backgroundColor: Colors.surface,
  },
  learnWebView: {
    width: '100%',
    backgroundColor: Colors.surface,
  },
  contextSectionBlock: {
    gap: Spacing.xs,
  },
  contextSectionTitle: {
    fontSize: FontSize.sm,
    fontFamily: FontFamily.bodyBold,
    color: Colors.primaryDark,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: Spacing.xs,
  },
  contextBulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  contextBullet: {
    fontSize: FontSize.md,
    color: Colors.primary,
    lineHeight: 22,
  },
  contextBulletText: {
    flex: 1,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 21,
  },
  // Table rendering (vocabulary, numerals)
  contextTable: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.sm,
    overflow: 'hidden',
  },
  contextTableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  contextTableKashmiri: {
    flex: 1,
    fontSize: FontSize.sm,
    fontFamily: FontFamily.bodySemi,
    color: Colors.accent,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.surfaceLight,
  },
  contextTableEnglish: {
    flex: 1,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  // Dialogue rendering
  contextDialogueLine: {
    paddingVertical: 4,
    paddingHorizontal: Spacing.md,
    borderLeftWidth: 3,
    borderLeftColor: Colors.primaryLight,
    marginVertical: 2,
    backgroundColor: Colors.surfaceLight,
    borderRadius: 4,
  },
  contextDialogueText: {
    fontSize: FontSize.sm,
    color: Colors.text,
    lineHeight: 22,
    fontStyle: 'italic',
  },
  // Numbered list
  contextNumberedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    paddingVertical: 2,
  },
  contextNumber: {
    fontSize: FontSize.sm,
    fontFamily: FontFamily.bodyBold,
    color: Colors.primary,
    width: 24,
    textAlign: 'right',
  },
  contextNumberedText: {
    flex: 1,
    fontSize: FontSize.sm,
    color: Colors.text,
    lineHeight: 21,
  },
  tabBar: {
    flexDirection: 'row',
    marginHorizontal: Spacing.lg,
    backgroundColor: '#DDE5E1',
    borderRadius: BorderRadius.lg,
    padding: 2,
    gap: 2,
    borderWidth: 1,
    borderColor: '#C4D3CC',
    marginTop: 4,
    marginBottom: 2,
  },
  tabButton: {
    flex: 1,
    minHeight: 30,
    borderRadius: BorderRadius.md,
    paddingVertical: 3,
    paddingHorizontal: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabButtonActive: {
    backgroundColor: Colors.surface,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 1,
  },
  tabButtonText: {
    color: Colors.primaryDark,
    fontSize: FontSize.xs,
    fontFamily: FontFamily.bodyBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  tabButtonTextActive: {
    color: Colors.primary,
    fontFamily: FontFamily.bodyBold,
  },

  // Images
  imagesSection: { marginTop: Spacing.lg, paddingHorizontal: Spacing.lg },
  sectionTitle: { fontSize: FontSize.lg, fontFamily: FontFamily.heading, color: Colors.text },
  lessonImage: {
    width: '100%',
    height: 200,
    marginTop: Spacing.sm,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.surfaceLight,
  },
  translationIntro: {
    marginTop: Spacing.sm,
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
    lineHeight: 22,
  },
  translationCard: {
    marginTop: Spacing.md,
    backgroundColor: 'transparent',
    width: '100%',
  },
  // Spoken Kashmiri exchange cards alternate tints so a/b pairs read apart.
  exchangeCard: {
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
  },
  exchangeCardBase: { backgroundColor: Colors.surface },
  exchangeCardAlt: { backgroundColor: '#F6EFE4' },
  translationImageFrame: {
    width: '100%',
    height: 220,
    maxHeight: MAX_IMAGE_HEIGHT,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  translationImage: {
    width: '100%',
    height: '100%',
    backgroundColor: 'transparent',
  },
  translationImagePlaceholder: {
    width: '100%',
    height: 120,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceLight,
  },
  translationCopy: {
    paddingTop: 0,
    paddingHorizontal: 0,
    paddingBottom: 0,
    gap: Spacing.xs,
  },
  translationSpeaker: {
    color: Colors.primary,
    fontSize: FontSize.sm,
    fontFamily: FontFamily.bodyBold,
  },
  translationEnglish: {
    color: Colors.text,
    fontSize: FontSize.md,
    lineHeight: 22,
  },

  // Vocab
  vocabSection: { marginTop: Spacing.md, paddingHorizontal: Spacing.lg },
  vocabNote: {
    fontSize: FontSize.sm,
    lineHeight: LineHeight.body(FontSize.sm),
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
  },
  vocabError: {
    fontSize: FontSize.sm,
    color: Colors.wrong,
    marginBottom: Spacing.sm,
  },
  vocabWarning: {
    fontSize: FontSize.xs,
    color: Colors.secondary,
    fontFamily: FontFamily.bodySemi,
    marginBottom: Spacing.sm,
  },
  vocabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  vocabKashmiri: {
    fontSize: FontSize.md,
    lineHeight: LineHeight.kashmiri(FontSize.md),
    fontFamily: FontFamily.kashmiri,
    color: Colors.accent,
  },
  vocabEnglish: {
    fontSize: FontSize.sm,
    lineHeight: LineHeight.body(FontSize.sm),
    color: Colors.textSecondary,
  },
  vocabActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  deleteSlot: {
    width: 28,
    marginRight: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtnText: { color: Colors.wrong, fontSize: 18, fontFamily: FontFamily.bodyBold, lineHeight: 20 },
  vocabAudioBtn: {
    minWidth: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xs,
  },
  vocabAudioBtnActive: { backgroundColor: Colors.primary },
  vocabAudioIcon: { fontSize: 16, color: Colors.primary },
  vocabAudioIconActive: { color: '#fff' },
  vocabRecordBtn: {
    backgroundColor: '#fef2f2',
    minWidth: 76,
    paddingHorizontal: Spacing.md,
  },
  vocabRecordBtnActive: { backgroundColor: Colors.wrong },
  vocabRecordIcon: {
    color: Colors.wrong,
    fontSize: FontSize.xs,
    fontFamily: FontFamily.bodyBold,
    letterSpacing: 0.2,
  },
  vocabRecordIconActive: { color: '#fff' },
  recordingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef2f2',
    marginBottom: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
    gap: Spacing.sm,
  },
  recordingDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.wrong,
  },
  recordingText: {
    fontSize: FontSize.sm,
    color: Colors.wrong,
    fontFamily: FontFamily.bodySemi,
  },
  emptyVocab: {
    textAlign: 'center',
    color: Colors.textLight,
    fontSize: FontSize.sm,
    marginTop: Spacing.lg,
  },

  // Koul section picker
  koulPickerWrap: {
    marginBottom: Spacing.sm,
    position: 'relative',
    zIndex: 2,
  },
  koulPickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    gap: Spacing.sm,
    shadowColor: Colors.primaryDark,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
  koulPickerBtnOpen: {
    borderColor: Colors.primaryDark,
    backgroundColor: Colors.surfaceLight,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  koulPickerTextBlock: {
    flex: 1,
  },
  koulPickerPrefix: {
    fontSize: 10,
    letterSpacing: 1.2,
    fontWeight: '700',
    color: Colors.primary,
    marginBottom: 1,
  },
  koulPickerLabel: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  koulPickerCount: {
    fontSize: FontSize.xs,
    color: Colors.textLight,
    fontVariant: ['tabular-nums'],
  },
  koulPickerChevronBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  koulPickerChevronBadgeOpen: {
    backgroundColor: Colors.primaryDark,
  },
  koulPickerChevron: {
    fontSize: 18,
    lineHeight: 20,
    color: '#fff',
    fontWeight: '700',
  },
  koulPickerChevronOpen: {
    color: '#fff',
  },
  koulPickerMenu: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderTopWidth: 0,
    borderColor: Colors.primaryDark,
    borderBottomLeftRadius: BorderRadius.md,
    borderBottomRightRadius: BorderRadius.md,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
    overflow: 'hidden',
  },
  koulPickerItem: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    gap: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  koulPickerItemActive: {
    backgroundColor: Colors.surfaceLight,
  },
  koulPickerItemCheck: {
    width: 16,
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.primary,
    textAlign: 'center',
  },
  koulPickerItemCheckActive: {
    color: Colors.primary,
  },
  koulPickerItemText: {
    flex: 1,
    fontSize: FontSize.sm,
    color: Colors.text,
  },
  koulPickerItemTextActive: {
    color: Colors.primaryDark,
    fontWeight: '700',
  },
  koulPickerItemCount: {
    fontSize: FontSize.xs,
    color: Colors.textLight,
    fontVariant: ['tabular-nums'],
  },
  koulPickerItemCountActive: {
    color: Colors.primary,
    fontWeight: '700',
  },

  // Koul image rendering
  koulImageFrame: {
    width: '100%',
    marginTop: Spacing.sm,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
    backgroundColor: Colors.surfaceLight,
  },
  koulImage: {
    width: '100%',
    height: '100%',
  },

  // Kachru vocabulary block
  kachruVocabGroup: {
    marginTop: Spacing.md,
    gap: Spacing.xs,
  },
  kachruVocabCard: {
    marginTop: Spacing.sm,
    width: '100%',
  },
  kachruVocabPlayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: 4,
  },
  kachruVocabPlayBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kachruVocabPlayBtnActive: {
    backgroundColor: Colors.primary,
  },
  kachruVocabPlayIcon: {
    fontSize: 16,
    color: Colors.primary,
  },
  kachruVocabPlayIconActive: {
    color: '#fff',
  },
  kachruVocabPlayLabel: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  errorText: {
    textAlign: 'center',
    color: Colors.wrong,
    fontSize: FontSize.lg,
    marginTop: Spacing.xxl,
  },
});
