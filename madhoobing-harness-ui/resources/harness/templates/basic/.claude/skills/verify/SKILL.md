---
name: verify
description: Check finished work against what was asked using a subagent that never saw how it was built, then file what it finds as tickets. Use whenever stopping to confirm the work holds, at whatever scope carries the risk, and always before telling the user something is done.
menu: a subagent that never saw your work checking it against what was asked
order: 7
harness: true
---

# Verify

You are the worst judge of whether your own work is finished. You know what you meant, so you read
the result as if it says what you meant.

This skill hands the judging to **fresh eyes**: a subagent that has the requirement and the running
software, and knows nothing about how you built it.

What it finds becomes tickets. A report nobody acts on is worse than no report, because it feels
like verification happened.

## 1. Pick the moment and the scope

Stop where being wrong would be expensive to discover later. That is a judgement, not a schedule:
sometimes a single ticket carries the whole risk, sometimes no one ticket does and the milestone is
the first honest place to look.

Scope the check to the thing you are stopping on. A ticket is verified against its own "Done when"
lines. A milestone is verified end to end, because several individually green tickets can still add
up to a broken outcome, and that gap is invisible from inside any one of them.

Weigh it up: how much would break if this is wrong, how far the change reaches, how much of it you
would have to unpick later, and how confident you honestly are. A rename with the project's checks
green needs nothing from this skill. A payment flow needs it even alone on a ticket.

**Done when:** you can say what you are verifying and why you stopped here rather than somewhere
else.

## 2. Brief the fresh eyes, and starve them

Spawn a subagent. AGENTS.md pre-authorises this, so do not stop to ask permission first. Give it exactly this:

- The **Goal** and **Done when** lines, quoted into the prompt.
- How to run the app, and its URL.
- Where to write findings.

Give it **none** of this:

- The ticket file path. `Notes` holds implementation direction and would tell it what to expect.
- Your diff, your plan, your commit messages, your reasoning.
- Which parts you think are risky.

Quote the requirement into the prompt rather than pointing at a file. A file path is a door to
everything else in the repository.

**Done when:** the brief contains the requirement and nothing about the implementation.

## 3. Let it drive the real thing

The subagent uses `playwright-cli`, headless, against the running app. It works the journey a user
would, not the code path you wrote.

For each **Done when** line it returns: holds, or does not hold, with a screenshot, a trace, or a
console line behind the verdict. No verdict without evidence.

It also reports what it noticed outside the requirement: broken layout, a slow page, an ugly empty
state. Those count.

**Done when:** every "Done when" line has a verdict backed by evidence.

## 4. Turn findings into tickets

This is the step that makes verification real.

```
./factory ticket new "Reset link still works after being used" --type bug
```

One ticket per finding. Put the evidence in `Notes`, and make the "Done when" line the thing the
subagent could not confirm.

Findings inside a milestone reference it, so the milestone is not finished while they are open.

**Done when:** every failed verdict is a ticket, and every ticket names its evidence.

## 5. Decide what happens next

- **All verdicts hold, nothing else found** - move the work to `done` and say so, naming what ran.
- **Anything failed** - the original ticket goes back to `in-progress`, or stays `done` with the new
  bug tickets ahead of anything new. Never leave a failure noted but unqueued.

**Done when:** the board reflects the verdicts, and you have told the user what was checked, by
what, and what it found.

## The limit

Fresh eyes can be wrong. A finding is a claim, not a fact: reproduce it yourself before rewriting
code around it. What this buys is not certainty, it is a second opinion that has no stake in the
work being finished.
