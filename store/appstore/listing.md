# Wanwun — App Store Connect listing

Ready to paste into App Store Connect. Apple's limits are noted; every field
here is inside its limit. The Google Play equivalent lives in
`store/play/listing.md` — the two say the same things in different shapes, so
edit both when the app changes.

App: **Wanwun** · Bundle `org.koshur.wanawun` · Version `1.0.0`

---

## 1. App Information

| Field | Value |
|---|---|
| Name (limit 30) | `Wanwun: Learn Kashmiri` |
| Subtitle (limit 30) | `Koshur audio, word by word` |
| Primary category | Education |
| Secondary category | Reference |
| Age rating | 4+ |
| Support URL | `https://wanwun.org/support.html` |
| Marketing URL | `https://wanwun.org` |
| Privacy Policy URL | `https://wanwun.org/privacy.html` |
| Copyright | `2026 Wanwun` |

Name alternates, if the first is taken:

```
Wanwun — Learn Koshur
Wanwun: Kashmiri Lessons
```

Subtitle alternates:

```
Learn Koshur, the Kashmiri
Kashmiri lessons and words
```

---

## 2. Promotional text (limit 170 — editable without a new build)

```
Grew up hearing Kashmiri but answering in English? Learn it with Naani: classic audio courses, native recordings, and practice rounds that take about three minutes.
```

---

## 3. Description (limit 4000)

```
Maybe you grew up hearing Kashmiri at home and answered back in English. Maybe you are starting from nothing. Either way, Wanwun helps you understand it, and say it back.

Wanwun is a quiet, patient place to learn Kashmiri — Koshur, the language of the valley. It gives you real Kashmiri audio, a glossary you can hear and speak back to, and short practice rounds built from your own words.


NAANI SHOWS YOU AROUND

The first time you open the app, Naani greets you, asks how much Koshur you already have and how many minutes a day you can give, then walks you through the app herself. You can replay her tour any time from your profile.


AUDIO LESSONS FROM THE CLASSIC COURSES

Three full courses, sourced from koshur.org and cut into clips short enough to finish on a walk:

• Introduction to Spoken Kashmiri — Prof. Braj B. Kachru. 50 chapters of functional conversations, narratives and poems.
• Spoken Kashmiri: A Language Course — Omkar N. Koul.
• Audio Cassette Course in Kashmiri — CIIL (Central Institute of Indian Languages). 41 programmes on pronunciation, vocabulary and grammar.

The app remembers which clips you have finished.


A GLOSSARY YOU BUILD

Tap a Kashmiri word inside a lesson to add it to your glossary. 5,999 dictionary recordings sit behind the app, so you can hear many of your words spoken. Naani starts you off with a set chosen for your level, and the + button adds your own.


PRACTICE IN A FEW MINUTES

Quick practice mixes your glossary words into a round of about three minutes. Listening trains your ear, Conversations uses lines from real dialogues, and Mistakes brings back the ones you missed.


A REASON TO COME BACK TOMORROW

Keep a daily streak, earn XP, finish three small quests a day and collect badges. If you would like a nudge, Naani can remind you at a time you choose.


SAY IT OUT LOUD

Record yourself saying a word, then play it back and hear how you sound. Your recordings are saved to your account, so you can listen again later.


FLASHCARDS THAT KNOW WHEN TO ASK

Spaced repetition in both directions, Kashmiri to English and English to Kashmiri. A word you keep missing comes back sooner, and a word you know gets out of your way.


YOUR WORDS FOLLOW YOU

Sign in with email, Apple or Google, and your glossary, recordings and review schedule follow you to any device. An account is required, because all of that is saved to it.


WHY "WANWUN"

Wanwun is the song Kashmiri women sing at weddings — voices carrying something forward together. That is the idea.


Wanwun is free. There are no ads and nothing to buy.

If something breaks or a translation is wrong, write to hello@wanwun.org — a real person reads it.

hello@wanwun.org · https://wanwun.org
```

### Shorter description, if you want the first three lines to carry more

Apple shows roughly the first three lines before "more". If you prefer a
tighter opening, swap the first two paragraphs for:

```
Speak Koshur the Kashmiri way. Three classic audio courses, a glossary with native recordings you can speak back to, and practice rounds that take about three minutes.
```

---

## 4. Keywords (limit 100 characters, comma-separated, no spaces after commas)

```
kashmir,language,vocabulary,flashcards,pronunciation,speaking,heritage,lessons,phrases,beginner
```

95 characters. Do not repeat words already in the app name or subtitle
(Wanwun, Learn, Kashmiri, Koshur, audio, word) — Apple indexes those already,
so repeating them wastes the field.

Alternate set, if you would rather chase heritage-speaker searches:

```
kashmir,mother tongue,heritage,south asia,dialect,phrases,listening,accent,vocabulary
```

---

## 5. What's New (limit 4000) — for version 1.0.0

Apple has no What's New field on an app's first version, so this is not sent for
1.0.0. Keep it for the website or the next update.

```
First public release of Wanwun.

• Lessons: three classic Kashmiri audio courses, clip by clip
• Glossary: tap a word in a lesson to save it, or add your own
• Practice: quick rounds from your glossary, plus Listening, Conversations and Mistakes
• Streaks, XP, daily quests and badges
• Flashcards: spaced repetition, both ways
• Record yourself saying a word and play it back
• Naani's guided tour when you first open the app

Tell us what breaks: hello@wanwun.org
```

---

## 6. App Review Information

| Field | Value |
|---|---|
| Sign-in required | Yes |
| Demo account | *(a real account you keep alive — email confirmed, password unchanged)* |
| Contact | Your name, phone, `hello@wanwun.org` |

Notes for the reviewer:

```
Every screen except the welcome and sign-in screens requires an account.

1. Launch the app and tap "I already have an account".
2. Sign in with the demo email and password above.
3. If the app asks whether it may see how you use it, choose either answer.
4. Naani's introductory tour starts automatically — tap through it or tap Skip.
5. All five tabs (Glossary, Lessons, Practice, Flashcards, Profile) are then reachable.

Sign in with Apple and Google Sign-In are also offered but are not needed to review the app.

The app records audio only when you tap the record button on a glossary word,
so you can play your own pronunciation back. Recordings are
saved to the user's account.

Lesson audio and text come from koshur.org's public Kashmiri language courses.
```

---

## 7. App Privacy (nutrition labels)

Drawn from `site/privacy.html`. Nothing is used for tracking and nothing is
used for advertising, so every item below is "Not used to track you". All of it
is linked to the user's identity. Two items have a second purpose, Analytics:
people who agree share how they use the app, through PostHog.

Production builds have the PostHog key (seen in build 33's log), so the Analytics
answers below apply now.

| Data type | Collected | Linked to identity | Used for tracking | Purpose |
|---|---|---|---|---|
| Contact Info → Name | Yes | Yes | No | App Functionality |
| Contact Info → Email Address | Yes | Yes | No | App Functionality |
| User Content → Audio Data (your recordings) | Yes | Yes | No | App Functionality |
| User Content → Other User Content (words you add) | Yes | Yes | No | App Functionality |
| Usage Data → Product Interaction (lesson progress, review schedule; and, if the user agrees, app opens, tour steps and study activity) | Yes | Yes | No | App Functionality, Analytics |
| Identifiers → User ID | Yes | Yes | No | App Functionality, Analytics |

The in-app feedback form is off in the build to submit. If it is ever turned back
on, add User Content → Customer Support (linked, App Functionality).

Not collected: location, financial info, health and fitness, contacts, photos,
browsing history, search history, purchases, device ID, advertising data,
diagnostics. There are no advertising SDKs in the build, and no analytics SDK
either: the app sends a short fixed list of events to PostHog itself
(`src/services/analyticsService.ts`), only after the user says yes.

This is not "tracking" in Apple's sense (nothing is combined with other companies'
data or used for ads), so the App Tracking Transparency prompt is not needed.

Account deletion: in-app at Profile → Delete Account, and at
`https://wanwun.org/delete-account.html`. Apple requires the in-app path to
exist and be reachable — it does.

---

## 8. Screenshots

Eight per device, in `store/appstore/screenshots/`, uploaded in file-name order:

- `iphone-6.9/framed/`: 1320×2868
- `ipad-13/framed/`: 2064×2752, required because `app.json` sets `supportsTablet: true`

Each one enlarges a real piece of the app (captured from the web build, kept in
`crops/`) under a short caption, with labels pointing at what matters and Kashmiri
motifs around it. The 12-day streak is staged, and leftover test words on the test
account are filtered out. Retake them after a visible change, with the web app running
and a test account in the environment. If the dev server (`npx expo start --web`)
shows error screens under load, the script stops; serve an `npx expo export
--platform web` build instead and set `WANWUN_URL` to it.

```bash
node scripts/appstore-shots.mjs
```

---

## 9. Things that can get this rejected

**The "Koshur Clash" card.** Guideline 2.1 covers visible features that do not
work, so https://github.com/imansyed0/wanawun/pull/58 hides the "COMING SOON"
card. Submit a build made after that is merged.
Do not mention the game in the description: Apple's 2.3 rules want metadata to
describe what the app does now.

**The beta feedback button.** Guideline 2.2 rejects apps that present themselves
as betas. Its form carries a "BETA" badge and mentions TestFlight, so
`BETA_FEEDBACK_ENABLED` has to be `false` in the build you submit. Build 33 still
has it on.

**A course that isn't there.** "Let's Learn Kashmiri" is switched off in
`src/data/courses.ts`, so the listing names three courses. Add it back here only
when it is back in the app.

**Sign in with Apple.** Guideline 4.8 applies because Google Sign-In is offered.
The app now shows Apple's button on iPhone and iPad; check that it works in the
exact build you submit.

---

## 10. Build notes

- `ITSAppUsesNonExemptEncryption: false` is already set in `app.json`, so the
  export-compliance question is answered automatically.
- `NSMicrophoneUsageDescription` is set and accurately describes the recording
  feature.
- `app.config.js` strips the local-network / Bonjour keys from anything EAS
  builds outside the `development` profile, so a production build will not
  prompt reviewers for local-network access.

---

## 11. Filling in App Store Connect and submitting

`scripts/appstore-submit.mjs` reads sections 1 to 4 and 6 of this file. Run it from the
**App Store submission** workflow on GitHub, which has the App Store Connect key:

1. `status`: shows what App Store Connect has now. Changes nothing.
2. `prepare`: fills in the draft (text, categories, screenshots, review notes,
   build). Nothing goes to Apple's reviewers.
3. `submit`: sends the draft to App Review. Once approved, the app waits for you
   to press Release.

By hand in App Store Connect, because the script does not do them: App Privacy
(section 7), the age rating questions, price and availability, content rights,
and the review contact and demo account.
