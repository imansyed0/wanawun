---
name: start-ticket
description: Start work on a Wanwun Linear ticket for someone who isn't a developer — find the ticket, make a fresh branch off main, and explain the plan in plain English before changing anything. Use when someone says "let's do WAN-12", "start this ticket", "what should I work on?", "pick up the next ticket", or names a Linear issue they want to work on.
---

# Start a ticket

The person you're helping may not be a developer. Speak plainly, no jargon
without a one-line explanation, and **change nothing until they agree to the
plan.**

## 1. Find the ticket

Linear team key is `WAN` (team "Wanwun"). Use the Linear connector:

- Given an ID ("WAN-62"): read it with `get_issue`, including comments.
- Asked "what should I work on?": list open issues assigned to them
  (`list_issues` with `assignee: "me"`, leave out Done/Canceled/Duplicate),
  and suggest 2–3 small ones, saying why each is a good pick.

If the Linear connector isn't available, say so and ask them to sign in to it.

## 2. Check the starting point is safe

```bash
git status --short
git branch --show-current
```

- **Uncommitted changes?** Don't throw them away. Tell the person what's
  there and ask what to do (usually: finish and open a PR for that first).
- Start every ticket from an up-to-date `main`:

```bash
git fetch origin
git checkout main
git pull --ff-only
```

## 3. Make the branch

One branch per ticket. Name it `claude/wan-<number>-<two-to-four-word-summary>`,
for example `claude/wan-62-feedback-button-placement`.

```bash
git checkout -b claude/wan-62-feedback-button-placement
```

## 4. Explain the plan, then wait

Before touching any file, tell them in a few short lines:

- What the ticket asks for, in your own words.
- What you'll change, by **what they'd see** ("the Lessons list", "the sign-up
  page"), with file names in brackets for the curious.
- How you'll check it works (usually `check-my-change`).
- Anything that needs their decision, or anything risky. Database changes,
  migrations and storage uploads are always risky: say so, and don't do them
  without a separate, explicit yes.

Then ask: "Shall I go ahead?" Only start once they say yes.

## When the ticket is unclear

Ask one question at a time. If the ticket is really several jobs, suggest
splitting it (see `make-a-ticket`) and doing the smallest part first, since
it's one ticket per PR.
