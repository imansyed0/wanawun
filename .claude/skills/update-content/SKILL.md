---
name: update-content
description: Safely change words in Wanwun — lesson and course titles and descriptions, app screen wording, Naani's lines, or pages on the wanwun.org website — for someone who isn't a developer. Use when someone says "change the wording", "fix this lesson title", "update the course description", "edit the website", "fix a typo on the site", or "update the privacy page".
---

# Update lesson or site content

Text edits are the safest changes there are, but a stray quote mark can break
the whole app, so always check afterwards.

## Where things live

| What | File |
|---|---|
| Course names, descriptions, lesson titles | `src/data/courses.ts` (each course's lessons; CIIL titles are the `ciilTitles` list, Koul titles `KOUL_CHAPTER_TITLES`, Kachru's in `spokenKashmiriChapters`) |
| Naani's tour lines | `src/components/tutorial/tutorialCopy.ts` (see [naani-tour](../naani-tour/SKILL.md)) |
| Wording on an app screen | the screen's file under `app/` (e.g. `app/(tabs)/flashcards.tsx`); find it by searching for the exact words |
| The wanwun.org website | `site/`: `index.html` (home), `join/`, `privacy.html`, `terms.html`, `support.html`, `delete-account.html`, styles in `styles.css` |

To find where some wording lives, search for it exactly:

```bash
grep -rn "the exact words" app src site --include=*.ts --include=*.tsx --include=*.html
```

## Rules

- **Lesson IDs never change.** In `courses.ts` each lesson has an `id` like
  `"ciil-prog18"`. Learners' progress is saved against it. Only edit `title`
  and `description`, never `id`.
- Lesson titles are **topic only**. The app already shows the lesson number, so
  don't write "Lesson 3: …".
- Apostrophes inside single-quoted text need care: `'Granny Lalla\'s'` or use
  double quotes. If unsure, run the check below.
- Don't change facts about Kashmiri you can't verify. Ask, or keep the
  original source's wording.
- Legal pages (`privacy.html`, `terms.html`, `delete-account.html`): only
  change what the person asked for, and point out that legal wording may need a
  second pair of eyes.

## Check it

1. `npx tsc --noEmit` (no output = fine) for anything under `app/` or `src/`.
2. Look at it: app text via [show-me-the-app](../show-me-the-app/SKILL.md);
   website pages by serving `site/` in the background and opening
   `http://localhost:8099/` (e.g. `/privacy.html`) at phone size:
   `python3 -m http.server 8099 --directory site`. Check that nothing is cut
   off. Note the `/join` form only submits on the live Netlify site.
3. Then [open-a-pr](../open-a-pr/SKILL.md).

## How it goes live

- **App text** reaches testers with the next phone build
  ([build-for-phones](../build-for-phones/SKILL.md)).
- **Website** changes go live when merged to `main` (Netlify deploys `site/`,
  see `netlify.toml`). Merging is a separate, explicit yes.
