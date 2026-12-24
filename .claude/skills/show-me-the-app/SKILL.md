---
name: show-me-the-app
description: Show a non-developer the Wanwun app at phone size — start the web preview, open the screen they care about, and send screenshots. Use when someone says "show me the app", "what does the Lessons screen look like?", "open the app", "let me see it", or wants to see a change before or after making it.
---

# Show me the app

This is the friendly wrapper around [run-wanawun](../run-wanawun/SKILL.md),
which has all the details and gotchas. Follow it; this page is the short path.

## 1. Start the preview (once per session)

Prefer the desktop app's built-in browser when it's there: start the dev server
with `preview_start` using the **"Expo Dev Server (Web)"** entry in
`.claude/launch.json` (port 8081). Otherwise run it in the background:

```bash
npx expo start --web
```

The first load takes ~10–20 seconds. A blank or spinning page usually means
it's still bundling, not broken.

## 2. Make it phone-sized

Always show the app at a phone size, because that's what testers use:

- Built-in browser: `resize_window` with preset `mobile` (375×812).
- Headless driver (run-wanawun): it already uses a phone-sized window.

If the built-in browser pane is hidden, the app can stall on a spinner (fonts
never finish loading in a background page). Bring the pane to the front.

## 3. Sign in

Every screen except Welcome needs an account. Use the **test account**,
never the person's own login. Its details are in `.env`, or in the environment
variables in a cloud session, as `WANWUN_EMAIL` / `WANWUN_PASSWORD` or
`WANAWUN_EMAIL` / `WANAWUN_PASSWORD`. Either spelling works. If neither pair is
set, say so plainly and ask for test credentials. Don't guess.

## 4. Open the screen and take screenshots

Screens by name:

| They say | Route |
|---|---|
| Glossary / words | `/learn` |
| Lessons | `/lessons` |
| Play / games | `/play` |
| Flashcards | `/flashcards` |
| Profile | `/profile` |

A fresh page load can land on the Glossary. Tap the tab at the bottom if so.

With the headless driver:

```bash
node .claude/skills/run-wanawun/driver.mjs goto /lessons shot lessons.png
```

Screenshots land in `.claude/skills/run-wanawun/shots/`. **Look at each one
yourself before describing it**, then send it to the person. Describe what's on
screen in one or two sentences.

## Don'ts

- Adding words, rating flashcards or changing settings on the **test account**
  to show something is fine. Never do it on anyone else's account.
- Don't leave the browser at a forced size when you're done (`resize_window`
  preset `desktop`).
