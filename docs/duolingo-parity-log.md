# Duolingo feature parity — log

Branch: `claude/duolingo-parity` · started 2026-12-03

The aim: bring Wanwun up to Duolingo's feature set where it makes sense, without
copying its look (colours, mascot, art). Wanwun's content is the koshur.org audio
courses, the Hassan dictionary (romanised + native audio) and the learner's own
glossary — much thinner than a Duolingo course, so some features are translated
rather than copied, and some are left out.

Decisions already taken with Iman (2026-12-03):

- **Quiz words:** the learner's glossary first; if there are too few, top up with
  speaker-reviewed dictionary words that have native audio, each with a one-tap
  "add to glossary".
- **Streak rule:** any real study keeps it — a practice round, a flashcard review,
  or listening to a lesson clip.
- **Daily quests:** "add N words" rotates in on some days, not every day.
- **Cutting is allowed:** existing features can be replaced, not only added to.

## How Duolingo was explored

In the browser, as a guest (no account): onboarding → first two Hindi lessons
(including deliberate mistakes) → the post-lesson sequence → home path, unit
guidebook, letters, leaderboards, quests, shop, streak and hearts popovers,
quitting mid-lesson. Profile, friends, leagues-in-progress and the practice hub
need an account, which wasn't created; for those this log goes on Duolingo's
public behaviour.

Status key: ✅ built · 🔁 translated to fit Wanwun · ⏭️ skipped (reason) · 💭 later / needs a decision

## Onboarding

| Duolingo | Wanwun before | Decision |
|---|---|---|
| Mascot intro, one question per screen, progress bar | Naani asks level, goal, reminder | Already at parity. |
| "How did you hear about us?" | — | ⏭️ Marketing survey, no learning value. |
| "Why are you learning?" | — | ⏭️ Low value for now; would only be useful if it changed what we show. |
| Level question (5 options) | 3 levels | Parity. |
| Daily goal (5/10/15/20 min) | 5/10/15 min | Parity. |
| "Start from scratch / find my level" placement test | Level picks a recommended course | ⏭️ No graded content to test against. |
| Lesson **before** sign-up; account asked for after the first lesson | Sign-in is mandatory before anything | 💭 Decision for Iman: Duolingo lets you feel the product first. Not changed — mandatory sign-in was a deliberate choice. |

## Lessons (the exercise player)

Wanwun lessons are audio + images + English transcripts with no exercises, so the
Duolingo exercise player becomes a separate **Practice** session rather than being
bolted into lessons.

| Duolingo | Decision |
|---|---|
| Top progress bar; X to quit with "Wait, don't go!" confirmation | ✅ In practice sessions (quit confirmation reuses the lesson leave pattern). |
| "Which one of these is X?" picture choice | 🔁 No pictures per word, so: English prompt → pick the Kashmiri (text cards). |
| "Select the correct meaning" | ✅ Kashmiri prompt (with audio when the word has it) → pick the English. |
| "Tap what you hear" (build sentence from tiles) | 🔁 **Listen and pick**: native clip plays → pick the meaning. Word tiles aren't possible: we don't have Kashmiri text for lesson sentences. |
| Slow-audio (turtle) button | ⏭️ Needs time-stretching the clips; not worth it yet. |
| "Can't listen now" → no listening for 15 min | ✅ Skips listening questions for the rest of the session. |
| "Write this in English" word bank | ⏭️ Needs Kashmiri sentences with word-level English; we only have whole-line translations. |
| Match pairs | ✅ Five Kashmiri–English pairs, tap to match. |
| Dialogue/story listening | 🔁 **Dialogue lines**: a Spoken Kashmiri exchange clip plays → pick its English line from the same conversation. Uses the course content directly, no glossary needed. |
| Speaking exercises with speech recognition | ⏭️ No Kashmiri speech recognition exists. |
| Hover/tap a word for hints | Already exists in lessons (tappable Kashmiri/English). |
| "NEW WORD" tag | ✅ Shown on words the learner hasn't been quizzed on before. |
| Check button → feedback footer ("Great!" / correct solution + meaning) | ✅ |
| Combo counter ("4 in a row") | ✅ |
| Missed exercises re-asked at the end ("Let's review the ones you missed") | ✅ Naani says it. |
| Mascot encouragement mid-lesson | ✅ Light version: Naani line at combo milestones. |
| Keyboard shortcuts 1–4 / Enter (web) | ✅ |
| "Report" an exercise | 🔁 Report a wrong translation — useful because the data is scraped. Goes through the existing beta feedback channel. |
| "Too easy / too difficult" | ⏭️ We have no difficulty model to feed it into. |
| Hearts (lose one per mistake, refill over time / with gems) | ⏭️ Punishes mistakes on a language with very little content to retry; wrong for Wanwun's gentle tone. |

## After a lesson

| Duolingo | Decision |
|---|---|
| "Lesson complete" with XP, accuracy, time cards (count-up) | ✅ Practice summary: XP, accuracy, time. |
| Review lesson | ✅ "Practise mistakes" from the summary when there were any. |
| Streak screen with week strip | ✅ Shown on the first finish of the day. |
| Streak goal commitment (7/14/30/50) | 💭 Later; small, but one more screen in an already long sequence. |
| Daily quests progress screen | ✅ Quests completed in that session are shown on the summary. |
| Gems reward chest | ⏭️ No currency/shop. |
| Language score | ⏭️ Needs a proficiency model. |

## Home / path

| Duolingo | Decision |
|---|---|
| Linear path of units and nodes, locked ahead | ⏭️ Wanwun courses are reference audio courses from four authors, not a graded sequence; locking them would hide content people come for. The courses list already shows "Up next". |
| "Jump here?" | n/a — nothing is locked. |
| Unit guidebook (key phrases with audio) | Lessons already show transcripts with audio. |
| Top bar: streak, gems, hearts | 🔁 Streak and today's goal shown at the top of the Practice tab. |
| Side panel: daily quests, leaderboard teaser | ✅ Quests on the Practice tab. |

## Habit & motivation

| Duolingo | Decision |
|---|---|
| Daily streak + week strip + popover | ✅ Stored per account on the device. 💭 Moving it to Supabase would make it follow the learner across devices. |
| Streak freeze | 💭 Later, once streaks have been in testers' hands. |
| XP | ✅ Practice answers, flashcard reviews, lesson clips and added words earn XP. |
| Daily goal (XP per day) | 🔁 Goal minutes → XP target (5 min = 10 XP, 10 = 20, 15 = 30). Shown as a bar on Practice. |
| Daily quests with countdown to refresh | ✅ Three per day, picked from the date; "add words" quest only on some days. |
| Monthly challenges / badges | 🔁 Achievements on Profile instead (streak, words kept, practice rounds, lesson clips, flashcard reviews, one flawless round). |
| Leaderboards / leagues | ⏭️ Needs a server-side weekly ranking and a big enough user base; with a handful of testers it would demotivate. |
| Friends, friend streaks, friend quests | ⏭️ Social backend; revisit with Koshur Clash. |
| Reminders | Already exist. |

## Practice hub

| Duolingo | Decision |
|---|---|
| Practice hub (mistakes, words, listening) | ✅ The Play tab becomes **Practice**: Quick practice, Listening, Dialogue lines, Mistakes. |
| Words list | Wanwun's Glossary already goes further (own recordings, adding words). |
| Letters / characters | 💭 Translation idea: a "Sounds" page for the romanisation marks (ə, ι, ʰ, ā…) with dictionary words that use each mark and their native audio. Not built: needs a speaker to check which examples to show. |

## Profile

| Duolingo | Decision |
|---|---|
| Stats: streak, total XP, league, courses | ✅ Profile shows Streak, Total XP, Words. **Cut:** "Rating" (Elo from games that don't exist yet) and "Games played" (always 0 — games are a fake door). |
| Achievements | ✅ |
| Following / followers | ⏭️ Social backend. |

## Shop & monetisation

Gems, hearts refills, Super, power-ups — ⏭️ all skipped; Wanwun has no currency
or paid tier.

## Changes to existing features

- **Play tab → Practice tab.** The Koshur Clash "coming soon" card moves to the
  bottom of Practice so the interest logging (WAN-48) carries on.
- **Profile stats** replaced as above.

## Build notes

### Where things live

- `src/services/progressService.ts`: streak, XP, daily goal, quests and achievements.
  One record per account on the device (`progress:<userId>`). `recordActivity`
  is the single way in; `noteActivity` is the fire-and-forget version used by
  flashcards, lesson clips and the add-word sheet.
- `src/services/practiceService.ts`: builds a round (word pool, question kinds,
  distractors, dialogue lines from the Spoken Kashmiri chapters), remembers seen
  words and recent mistakes per account.
- `app/practice/[mode].tsx`: the session player. `src/components/practice/`
  holds the match board and the summary; `src/components/progress/StreakWeek.tsx`
  is shared by Practice, the summary and Profile.
- `app/(tabs)/play.tsx` is the Practice hub (route kept as `/play` so the tour
  and links still work).

### Rules worth knowing

- XP: 1 per first-try correct answer, +5 for finishing a round, +5 more for a
  flawless one; 1 per flashcard review, 1 per new lesson clip heard, 2 per word
  added. Adding words earns XP but doesn't keep the streak on its own: the
  streak is for study.
- A round only counts as a round (finish bonus, quests, badges) once at least
  five questions were played, or all of a shorter round. "Can't listen now" can
  otherwise end a Listening round after one question. "Flawless" and the 90%
  quest also need five or more questions, so a two-word mistakes round doesn't
  earn them.
- New words alternate between "pick the meaning" and "pick the Kashmiri"; they
  are never first met by ear alone. Seen words get any of the three kinds.
- Missed questions are re-asked once at the end with their options reshuffled.
  Re-asks don't change accuracy.
- Match pairs can't be failed (as on Duolingo); slips only cost first-try credit.
- A Mistakes round clears the words answered right first time. Other rounds
  add missed words; they stay until cleared (cap 40).

### Fixed along the way (in existing code)

- **Token refresh threw people back to the Glossary.** `useAuth` set `loading`
  on every auth event, including routine token refreshes and another tab
  syncing the same sign-in. The tabs layout blanks itself while loading, so the
  tab bar unmounted and came back on its first tab. Anyone mid-flashcards or
  mid-round lost their place. Now only a new sign-in shows the loading state; a
  refresh for the same user updates the profile quietly. Reproduced in the
  browser before the fix and checked after it.

- **Transcript typo:** "a m onth" in the Spoken Kashmiri data ("Getting
  Acquainted", an English line) fixed to "a month"; it showed up as a quiz option.
- Known and left alone: expo-audio's web player logs "play() request was
  interrupted by a call to pause()" when audio is stopped while it's starting.
  It's harmless.

### Verified in the browser (web, 375×812; also 320×568 and 768×1024)

- Practice hub: streak card, week strip, daily goal bar, quests with countdown,
  mode cards, Mistakes disabled when empty, Koshur Clash card.
- Quick practice end to end: pick-the-meaning, pick-the-Kashmiri, match pairs
  (including a wrong pair), right and wrong feedback, combo counter turning
  saffron at five, keyboard 1–4 and Enter, quit dialog, missed word re-asked
  after Naani's "let's go over the ones you missed", summary (XP count-up,
  accuracy, time, streak card, quests, badges), hub and Profile updating after.
- Listening: native clip, word revealed in the feedback, "Can't listen now".
- Conversations: course line image and audio, distractors from the same
  conversation, options scroll clear of the feedback panel.
- Mistakes: missed words asked the other way round, then cleared.
- A flashcard review and a lesson clip each add XP and count as study.
- Profile: streak, total XP, words kept, this week, achievements with progress.

### Not done / ideas

- A "Practise this conversation" button on Spoken Kashmiri lessons could open
  `/practice/dialogue?chapter=N` (the route already supports it).
- Progress lives on the device; moving it to Supabase is the natural next step
  once testers like it.
