# Wanwun — Google Play listing and closed testing pack

Everything below is ready to paste into Play Console. Character limits are noted
and every field here is inside its limit.

App: **Wanwun** · Package `org.koshur.wanawun` · Version `1.0.0`

---

## 1. Store listing

### App name (limit 30)

```
Wanwun: Learn Kashmiri
```

Alternates, if the first is taken:

```
Wanwun — Learn Koshur
Wanwun: Kashmiri Lessons
```

### Short description (limit 80)

```
Speak Koshur the Kashmiri way: audio lessons, real voices, daily habit.
```

Alternate:

```
Learn Kashmiri (Koshur) with audio lessons, a spoken glossary and flashcards.
```

### Full description (limit 4000)

```
Maybe you grew up hearing Kashmiri at home and answered back in English. Maybe you are starting from nothing. Either way, Wanwun helps you understand it, and say it back.

Wanwun is a quiet, patient place to learn Kashmiri — Koshur, the language of the valley. It gives you real Kashmiri audio, a glossary you can hear and speak back to, and short practice rounds built from your own words.

NAANI SHOWS YOU AROUND
The first time you open the app, Naani greets you, asks how much Koshur you already have and how many minutes a day you can give, then walks you through the app herself. You can replay her tour any time from your profile.

AUDIO LESSONS FROM THE CLASSIC COURSES
Four full courses, sourced from koshur.org and cut into clips short enough to finish on a walk:

• Introduction to Spoken Kashmiri — Prof. Braj B. Kachru. 50 chapters of functional conversations, narratives and poems.
• Spoken Kashmiri: A Language Course — Omkar N. Koul.
• Audio Cassette Course in Kashmiri — CIIL (Central Institute of Indian Languages). 41 programmes on pronunciation, vocabulary and grammar.
• Let's Learn Kashmiri — Koshur.org. 34 chapters of vocabulary, grammar, conversation and poetry.

The app remembers which clips you have finished.

A GLOSSARY YOU BUILD
Tap a Kashmiri word inside a lesson to add it to your glossary. 5,999 dictionary recordings sit behind the app, so you can hear many of your words spoken. Naani starts you off with a set chosen for your level, and the + button adds your own.

PRACTICE IN A FEW MINUTES
Quick practice mixes your glossary words into a round of about three minutes. Listening trains your ear, Conversations uses lines from real dialogues, and Mistakes brings back the ones you missed.

A REASON TO COME BACK TOMORROW
Keep a daily streak, earn XP, finish three small quests a day and collect badges. If you would like a nudge, Naani can remind you at a time you choose.

SAY IT OUT LOUD
Record yourself saying a word, then play it back against the native audio. Your recordings are saved to your account, so you can listen again later.

FLASHCARDS THAT KNOW WHEN TO ASK
Spaced repetition in both directions, Kashmiri to English and English to Kashmiri. A word you keep missing comes back sooner, and a word you know gets out of your way.

YOUR WORDS FOLLOW YOU
Sign in with email or Google, and your glossary, recordings and review schedule follow you to any device. An account is required, because all of that is saved to it.

WHY "WANWUN"
Wanwun is the song Kashmiri women sing at weddings — voices carrying something forward together. That is the idea.

Wanwun is free. There are no ads and nothing to buy.

If something breaks or a translation is wrong, write to hello@wanwun.org — a real person reads it.

hello@wanwun.org · https://wanwun.org
```

---

## 2. Release / "What's new" (limit 500)

For the first public release. Beta builds take their notes automatically from
`release-notes/next.md`.

```
First public release of Wanwun.

• Lessons: four classic Kashmiri audio courses, clip by clip
• Glossary: tap a word in a lesson to save it, or add your own
• Practice: quick rounds from your glossary, plus Listening, Conversations and Mistakes
• Streaks, XP, daily quests and badges
• Flashcards: spaced repetition, both ways
• Record yourself and compare with native audio
• Naani's guided tour when you first open the app

Tell us what breaks: hello@wanwun.org
```

---

## 3. Closed testing track setup

| Field | Value |
|---|---|
| Track | Closed testing (create one, e.g. named `alpha`) |
| Testers | Email list, or a Google Group — add addresses in Play Console → Testing → Closed testing → Testers |
| Feedback channel (email) | `hello@wanwun.org` |
| Feedback URL | `https://wanwun.org/support.html` |
| Countries | Start with the ones your testers are actually in (UK, US, India) |

**Note on `eas.json`:** the Android submit config currently targets
`"track": "internal"`. Internal testing and closed testing are different tracks —
a build submitted there will not reach your closed testers. Change it to
`"track": "alpha"` (or promote the release from Internal → Closed inside Play
Console) when you want these builds landing in closed testing.

**Note on testing requirements:** Google requires personal (non-organisation)
developer accounts to run a closed test with a minimum number of opted-in
testers for a continuous period before production access is granted — 12
testers / 14 days at the time of writing. Confirm the current numbers on the
Play Console dashboard, since Google changes them.

### Instructions for testers

Play Console's own tester-facing fields are short, so send this as the welcome
email / feedback-page text rather than trying to cram it into a form field. A
≤500-character version for a capped field follows it.

```
Thanks for testing Wanwun.

What it is: an app for learning Kashmiri (Koshur) — audio lessons from the classic courses, a glossary with native recordings, and flashcards.

Getting in:
1. Accept the tester invite and install from Play.
2. Create an account with email, or use Sign in with Google. An account is required — progress and recordings are saved to it.
3. Naani will walk you through the app. You can replay her tour from Profile.

What we would love you to try:
• Play a few words in the Glossary, and add one of your own with the + button.
• Record yourself saying a word and play it back.
• Finish a clip or two in any Lessons course.
• Do a Quick practice round on the Practice tab, then check your streak and XP.
• Run a round of Flashcards.

What is not ready: Koshur Clash, the game at the bottom of the Practice tab. Tapping it only asks what you want from it.

Telling us things: hello@wanwun.org — bugs, wrong translations, missing audio, anything. Please say which phone and Android version you are on.
```

Short version, for any field capped at 500 characters:

```
Wanwun teaches Kashmiri (Koshur): audio lessons, a glossary with native recordings, and flashcards.

Create an account with email or Google — required, since progress and recordings save to it. Naani walks you through the app.

Please try: playing a Glossary word, adding one with the + button, recording yourself, finishing a lesson clip, a Quick practice round and some Flashcards. Koshur Clash is not ready yet.

Bugs or wrong translations: hello@wanwun.org, with your phone and Android version.
```

---

## 4. App access (required — Wanwun is fully behind sign-in)

Play Console → App content → App access → **All or some functionality is
restricted**. Add one instruction set:

| Field | Value |
|---|---|
| Name | Account required for all features |
| Username | *(a real test account you keep alive for review)* |
| Password | *(that account's password)* |
| Any other instructions | See below |

```
Every screen except the welcome and sign-in screens requires an account.

1. Launch the app, tap "I already have an account".
2. Sign in with the email and password above.
3. If the app asks whether it may see how you use it, choose either answer.
4. Naani's introductory tour starts automatically — tap through it or tap Skip.
5. All five tabs (Glossary, Lessons, Practice, Flashcards, Profile) are then reachable.

Google Sign-In is also offered but is not needed to review the app.
```

Keep that account's email confirmed and its password unchanged, or review fails.

---

## 5. Data safety form

Based on `site/privacy.html` (last updated 24 December 2026). Answers to give:

**Does your app collect or share any of the required user data types?** Yes
**Is all of the user data collected by your app encrypted in transit?** Yes
**Do you provide a way for users to request that their data is deleted?** Yes —
in-app (Profile → Delete Account) and at https://wanwun.org/delete-account.html

| Data type | Collected | Shared | Optional? | Purposes |
|---|---|---|---|---|
| Personal info → Name | Yes | No | Required | App functionality, Account management |
| Personal info → Email address | Yes | No | Required | App functionality, Account management |
| Audio → Voice or sound recordings | Yes | No | Optional (only if the user records) | App functionality |
| App activity → Other user-generated content (glossary words the user adds) | Yes | No | Optional | App functionality |
| App activity → Other user-generated content (in-app feedback text) | Yes | No | Optional (only if the user sends feedback) | App functionality |
| Photos and videos → Photos (a screenshot attached to feedback) | Yes | No | Optional (only if the user attaches one) | App functionality |
| App activity → App interactions (app opens, sign-ins, tour steps and study activity, through PostHog) | Yes | No | Optional (only if the user agrees; off by default) | Analytics |
| Personal info → User IDs (the account's ID number) | Yes | No | Required | App functionality, Account management, Analytics |
| App activity → Other actions (lesson/clip progress, review schedule, ELO rating) | Yes | No | Required | App functionality |

Everything else — location, financial info, health, contacts, messages,
browsing history, device IDs, advertising data — **not collected**.

Notes to keep the form honest:
- No advertising or analytics SDKs are in the build. If the user agrees, the app
  sends a short fixed list of events to PostHog itself
  (`src/services/analyticsService.ts`).
- Change the form when you release the first build that has a PostHog key in it.
- Supabase, Google (Sign-In only), PostHog, Netlify and Expo are service providers /
  processors, which Play does not count as "sharing".
- IP address is processed by the hosting provider for security; Play's form has
  no separate field for it and it is not used for anything else.

---

## 6. Content rating questionnaire

Category: **Reference, News, or Educational**

| Question | Answer |
|---|---|
| Violence, sexual content, profanity, drugs, gambling | No to all |
| Does the app allow users to interact or exchange content? | No (games are not shipped; recordings are private to the account) |
| Does the app share the user's location? | No |
| Does the app allow users to purchase digital goods? | No |
| Does the app collect personal information? | Yes — email address and name, for accounts |
| Does the app contain user-generated content that is shared? | No |

Expected outcome: Everyone / PEGI 3. Re-run the questionnaire the moment the
games tab ships, because player-vs-player changes the answers.

---

## 7. Other App content declarations

| Declaration | Answer |
|---|---|
| Ads | No, the app does not contain ads |
| In-app purchases | None |
| Target audience | 13+ (13–15, 16–17, 18+). Not 12-and-under — the privacy policy states the app is not directed at children under 13 |
| Appeal to children | No |
| News app | No |
| COVID-19 contact tracing | No |
| Data safety | See §5 |
| Government app | No |
| Financial features | None |
| Health apps | No |

---

## 8. Store settings

| Field | Value |
|---|---|
| App category | Education |
| Tags | Language Learning, Education, Reference (pick from Play's list) |
| Email address | `hello@wanwun.org` |
| Website | `https://wanwun.org` |
| Phone | Optional — leave blank |
| Privacy policy | `https://wanwun.org/privacy.html` |
| External marketing | Not applicable |

---

## 9. Graphic assets

Delivered in `store/play/`:

| Asset | Play requirement | File |
|---|---|---|
| App icon | 512×512 PNG, 32-bit, ≤1 MB | `graphics/icon-512.png` |
| Feature graphic | 1024×500 PNG or JPEG | `graphics/feature-graphic.png` |
| Phone screenshots | 2–8, PNG/JPEG, 320–3840 px per side, longest side ≤ 2× shortest | `screenshots/framed/*.png` (1080×1920) |
| Tablet screenshots | Optional. Only needed if you want the tablet listing | not produced |

Both a plain set (`screenshots/raw/`) and a captioned set
(`screenshots/framed/`) are included — upload whichever you prefer. Captions sell
better; the plain shots are more honest-looking. Do not mix the two styles in
one listing.

Screenshot order and captions are listed in `screenshots/captions.md`.
