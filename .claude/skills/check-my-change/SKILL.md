---
name: check-my-change
description: Check a change to Wanwun works, for someone who isn't a developer — run the type check, try the change in the app preview at phone size, and report in plain language what works and what doesn't. Use when someone asks "does my change work?", "check this", "test it", "is it ready?", or before opening a PR.
---

# Check my change

The goal is an honest, plain-language answer: what works, what doesn't, and
what wasn't checked. Never say "done" or "works" for something you didn't see.

## 1. What changed?

```bash
git status --short
git diff --stat main...HEAD
git diff --stat
```

Summarise it for the person in a sentence or two, by what they'd see.

## 2. The code check

There is no automated test suite in this repo. The one check is the type check:

```bash
npx tsc --noEmit
```

No output means it passed. If it prints errors, fix them if they come from this
change, then explain in one line what was wrong ("a name was misspelt in the
Flashcards screen"). Don't paste the raw error at the person.

## 3. Try it in the app

Use [show-me-the-app](../show-me-the-app/SKILL.md) to open the screen that
changed, at phone size, signed in with the test account.

- Do the thing the change is about: tap the button, open the lesson, read the
  new wording. Screenshot before and after where it helps.
- Check the browser console for new errors (`read_console_messages` with
  `onlyErrors`).
- If the change affects layout, also run [screen-sizes](../screen-sizes/SKILL.md)
  on that screen so small phones (iPhone SE) and big ones are covered:

```bash
.claude/skills/screen-sizes/check.sh /flashcards
```

Website pages (`site/`) are plain HTML. Serve them in the background and open
`http://localhost:8099/` at phone size:

```bash
python3 -m http.server 8099 --directory site
```

## 4. Report

Keep it short, in this shape:

- **Works:** what you saw working, with a screenshot.
- **Doesn't work / looks off:** what, where, and whether you're fixing it.
- **Not checked:** anything the browser preview can't show, like iPhone-only or
  Android-only behaviour, notifications, sign in with Apple or Google, or
  purchases. Say these need a phone build ([build-for-phones](../build-for-phones/SKILL.md)).

If everything works, offer the next step: [open-a-pr](../open-a-pr/SKILL.md).

## Guardrails

Testing must not touch real testers' data. Don't write to the live Supabase
database directly, run migrations or upload to storage to test something. Ask
first and explain the impact if it truly can't be avoided.

Using the app as the **test account** is fine and needs no asking: add words,
rate flashcards, change settings, finish lessons, whatever the change needs to
be seen working. Its state can be changed freely.
