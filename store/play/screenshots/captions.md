# Screenshot set — order and captions

Upload in this order. Play shows the first two or three in search results, so
the Glossary and Lessons shots do the selling; the Naani shot opens the gallery
because it is the one image nobody else's language app has.

| # | File | Screen | Headline | Sub |
|---|---|---|---|---|
| 1 | `01-naani.png` | Welcome | Naani will teach you **Koshur** | A guided start, whether you grew up hearing Kashmiri or not. |
| 2 | `02-glossary.png` | Glossary tab | Your glossary, in a **Kashmiri voice** | Tap to hear a word. Tap the red dot to say it back. |
| 3 | `03-lessons.png` | Lessons tab | Four classic courses, **clip by clip** | Kachru, Koul, CIIL and Koshur.org — cut into minutes, not hours. |
| 4 | `04-chapters.png` | Course chapter list | Fifty chapters, **a few minutes each** | The app remembers every one you finish. |
| 5 | `05-lesson.png` | Kachru lesson interior | Play it, **line by line** | Each chapter keeps its own audio, its page, and its word list. |
| 6 | `06-dialogue.png` | Koul lesson interior | Every line, **both languages** | Follow the recording, one sub-lesson at a time. |
| 7 | `07-flashcards.png` | Flashcards, prompt | Review that knows **when to ask** | Spaced repetition, Kashmiri to English and back. |
| 8 | `08-review.png` | Flashcards, answer revealed | Tell it how that **went** | Again in ten minutes, or easy in six months. It schedules itself. |

Eight is Play's maximum, so this set is full — adding another means dropping one.

Both sets are 1080×1920 PNG:

- `raw/` — the plain app screens, nothing added.
- `framed/` — the same screens with the captions above, on alternating
  lake-green and walnut backgrounds. The app's own ivory is so close to a light
  frame that the screen stops reading as a phone, which is why the frames are dark.

Pick one set. Mixing them looks like an accident.

## What is deliberately not in here

- **The quick-add sheet.** Captured well, but the web build draws a browser
  focus ring on the text input that Android never shows. It would be a
  screenshot of a browser, not of the app.
- **A CIIL lesson interior.** On web it renders "Open this lesson in the mobile
  app to view the full formatted content" — that content is native-only. If you
  want a CIIL screen in the listing, capture it on a real device.

## Regenerating

With the dev server running (`npx expo start --web`) and a test account:

```bash
WANWUN_EMAIL=… WANWUN_PASSWORD=… node scripts/store-shots.mjs
```

`--frame-only` re-renders the captions over the existing raw shots without
re-capturing the app.

The capture emulates a 432×768 @2.5x device so every PNG comes out at exactly
1080×1920 — 9:16, the tallest ratio Play accepts, since it requires the longest
side to be no more than twice the shortest.

## Caveat worth knowing

These come from the **web build**, not from an Android device. The layout is the
same React Native code, but a device capture would show the real status bar,
system font metrics and safe-area insets. They are accurate enough for a closed
test; before production, consider replacing them with device captures.
