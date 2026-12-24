# Working on Wanwun with Claude Code (no coding needed)

This folder holds "skills": written-down ways of doing things that Claude
follows when you ask in plain words. You don't call them by name. Just say what
you want, and Claude picks the right one.

## The usual day, in your own words

| You say something like… | What happens | Skill |
|---|---|---|
| "Let's do WAN-62" / "What should I work on?" | Claude reads the Linear ticket, makes a fresh branch, and tells you the plan in plain English **before changing anything** | `start-ticket` |
| "Show me the app" / "What does the Lessons screen look like?" | The app opens at phone size and Claude sends screenshots | `show-me-the-app` |
| "Change the wording on…" / "Fix the title of lesson 3" | Claude edits lesson, app or website text | `update-content` |
| "Does my change work?" | Claude checks the code, tries the change in the app, and tells you what works and what doesn't | `check-my-change` |
| "Send this for review" / "Open a PR" | Claude saves the work, writes a readable summary, and links it on the Linear ticket. It asks you first | `open-a-pr` |
| "Get this onto phones" / "Make a TestFlight build" | Claude starts the iPhone and Android builds and tells you when testers will get them | `build-for-phones` |
| "Make a ticket for…" | Claude turns a rough idea into a tidy Linear ticket | `make-a-ticket` |
| "Make a marketing plan" / "Is this post any good?" | Claude fills in a one-page plan for finding and keeping learners, or checks one idea against it. Drafts only: nothing is posted or sent | `one-page-marketing` (by [Wondel.ai](https://github.com/wondelai/skills)) |

Specialist skills the others lean on: `run-wanawun` (driving the app),
`screen-sizes` (checking layouts on many phones), `release-build` (the full
release process), `naani-tour` (Naani's guided tour), `dictionary-audio` (word
recordings).

## What Claude will never do without asking you first

These hold in every skill. If Claude is about to do one of them, it stops,
explains what will happen and what it affects, and waits for a clear "yes".

- **Never write to the live database directly.** No hand-edited Supabase
  data, no database migrations, no uploads to storage, and never touch other
  people's accounts. Testers' accounts and progress live there.
  Using the app signed in as the **test account** is fine, though: adding
  words, rating flashcards, changing settings or finishing lessons on it is
  how changes get tested, and needs no "yes".
- **Never merge a PR, push to `main`, or delete anything** (files, branches,
  tickets, data) without your explicit go-ahead.
- **One ticket per PR.** Small changes are easy to review and easy to undo.
- **When something fails, you get a plain explanation**: what happened, whether
  anything was harmed, and what to do next. Never just an error dump.

## One-time setup (ask Iman if any of this is missing)

- Claude Code installed, with this repository open.
- The **Linear** connector signed in (for tickets).
- The **GitHub** CLI signed in (`gh auth status`) for PRs.
- A file called `.env` in the repository with the Supabase keys, plus
  `WANWUN_EMAIL` and `WANWUN_PASSWORD` for a **test account**, so Claude can sign
  in to the app preview. (The spelling `WANAWUN_EMAIL` / `WANAWUN_PASSWORD` works
  too. In a cloud session, these are environment variables instead of `.env`.)
  Never use your personal password here.

## If you get stuck

Say "I'm stuck, what state are things in?" Claude will tell you which branch
you're on, what has changed, and whether anything has been saved or sent.
