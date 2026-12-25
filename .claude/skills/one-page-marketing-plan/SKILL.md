---
name: one-page-marketing-plan
description: Build or update Wanwun's one-page marketing plan using the nine boxes from Allan Dib's "The 1-Page Marketing Plan" — who it's for, the message, where to reach them, sign-ups, follow-up, first use, experience, retention and referrals — or test one marketing idea against it. Use when someone says "make a marketing plan", "how do we get more learners?", "who are we targeting?", "is this a good ad/post/email?", "what should we do for launch?", "why aren't people signing up / staying?", or "how do we get people to share it?".
---

# One-page marketing plan

Fill in nine boxes, on one page, then pick the few actions that matter most.
The method is from Allan Dib's *The 1-Page Marketing Plan* (Successwise, 2016),
put in our own words and adapted to a free language app.

| | Box 1 | Box 2 | Box 3 |
|---|---|---|---|
| **Before**: they don't know us. Goal: they *know* us and respond | 1. Target market | 2. Message | 3. Media |
| **During**: they've shown interest. Goal: they *like* us enough to start | 4. Capture | 5. Nurture | 6. Conversion |
| **After**: they've started. Goal: they *trust* us, stay, and bring others | 7. Experience | 8. Lifetime value | 9. Referrals |

- [references/playbook.md](references/playbook.md): each box's ideas, questions,
  examples and pass/fail test. **Read the section for a box before working on it.**
- [references/example-plan.md](references/example-plan.md): a complete worked
  plan for Wanwun. Shows the level of detail to aim for. It is a draft with
  guesses in it, not decisions anyone has made.

## Ideas that run through all nine boxes

1. **Strategy before tactics.** "Should we be on TikTok?" can't be answered
   until boxes 1 and 2 are. If asked for a tactic, check those two first.
2. **Ask for a response; don't "raise awareness".** Everything we put out should
   be aimed at one kind of person, ask for one action, and be traceable to where
   it ran. Big-brand advertising needs a big-brand budget.
3. **A good product keeps people; it doesn't fetch them.** Nobody knows how good
   the lessons are until after they've started.
4. **Build a system, not one-offs.** Each activity should hand people to the
   next box. A post that leads nowhere is a random act of marketing.
5. **Done beats perfect.** A rough page this week, improved monthly.

## What changes because Wanwun is free

The book assumes a business making a profit per sale. Translate, don't copy:

| In the book | For Wanwun |
|---|---|
| Lead | Someone who gave us their email |
| First purchase | First real study: a clip finished, a word saved, or a practice round done |
| Price, the main risk | Time, effort, embarrassment, handing over an email |
| Lifetime value | How long someone keeps learning, plus what they give back (feedback, recordings, referrals) |
| Return on ad spend | Cost, in money *and hours*, per person still learning four weeks later |

If Wanwun ever charges, revisit boxes 2, 6 and 8 with the book's pricing ideas.

## Making or updating the plan

### 1. Gather what's already true

Read these before asking anything:

- `docs/marketing/one-page-plan.md`, if it exists. Then this is an update:
  keep what still holds and change only what's new.
- `.agents/product-marketing.md`, if it exists (from the `product-marketing` skill).
- `store/appstore/listing.md`, `store/play/listing.md`, `site/index.html`,
  `site/join/index.html`, `site/privacy.html`, `release-notes/next.md`.

Don't trust the examples in this skill over those files. The app moves on.

### 2. Ask only what the files can't answer

Usually these. Ask them together, and accept "don't know":

- Who are the three keenest learners so far, and what did they say, word for word?
- Where did the sign-ups so far actually come from?
- How many hours a week, and how much money if any, can go into this?
- What's the one result that matters most in the next 90 days?

### 3. Fill the boxes in order

For each: read its playbook section, draft it, run its test. Order matters.
Box 2 can't be written until box 1 names one kind of person.

Mark every line that isn't backed by a file, a number or a real quote with
**(guess)**. Guesses are fine; hidden guesses aren't. Never invent testimonials,
learner numbers or quotes.

### 4. Find the weakest link

Rate each box: **working**, **patchy** or **missing**. Fix the leak nearest the
end that is losing people before pouring more in at the start. Choose **at most
three actions** for the next 30 days, each with a person, a date and a number
that will show whether it worked.

### 5. Save it

Write `docs/marketing/one-page-plan.md` with the template below, and show the
person the page plus the three actions. Keep it to a page: if a box needs more
than about four short lines, it hasn't been decided yet.

```markdown
# Wanwun one-page marketing plan
Updated: YYYY-MM-DD · 90-day goal: …

## Before
**1. Target market:** …
**2. Message:** …
**3. Media:** …

## During
**4. Capture:** …
**5. Nurture:** …
**6. Conversion:** …

## After
**7. Experience:** …
**8. Lifetime value:** …
**9. Referrals:** …

## Health check
| Box | Working / patchy / missing | Why |

## Next 30 days (three at most)
| Action | Box | Who | By when | Number that tells us it worked |

## Numbers
| Measure | Last month | This month | Where it comes from |

## Guesses to test
- …
```

## Checking one idea, ad, post or email

For "is this any good?", skip the full plan and answer these:

1. **Who** is the one kind of person this is for? Would they think "that's me"?
2. **What** is the one action it asks for? Cut anything that doesn't help it.
3. **Swap test:** put another language app's name on it. If it still makes
   sense, it isn't saying anything.
4. **Them or us?** Does it open on their situation or our feature list?
5. **Where next?** Which box does it hand people to, and does that box work?
6. **How will we know?** Which link, form or count shows it worked?

Give a verdict, the biggest problem, and a rewritten version.

## Limits

- **Drafts only.** Never publish, post, email anyone or spend money without an
  explicit yes to that exact thing.
- **Emails must match what people signed up for.** Read the consent wording on
  the form they used, and `site/privacy.html`, before planning any email.
  Every mailing needs a way out.
- **Adding analytics or tracking changes promises** made in the privacy policy
  and both store listings ("no trackers"). Raise it as a decision; don't assume it.
- **Only claim what's true today.** No made-up scarcity, countdowns, reviews or
  numbers. If a comparison names a competitor, check it that day.
- **Never shame people** for not speaking Kashmiri, and keep politics out: the
  audience spans communities with painful, differing histories.
- **Don't paste passages from the book** into the repo or into marketing.

## Handing work on

- Website or app wording → [update-content](../update-content/SKILL.md)
- An action that needs building → [make-a-ticket](../make-a-ticket/SKILL.md)
- Store title, keywords or screenshots → the `aso` skill, if installed
- Detailed positioning or voice notes → the `product-marketing` skill, if installed
