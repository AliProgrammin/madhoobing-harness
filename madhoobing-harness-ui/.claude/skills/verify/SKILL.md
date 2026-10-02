---
name: verify
description: Use at a milestone end, before a push, or for a high-risk ticket involving security, tenant isolation, payments, destructive data work or production. Do not invoke for each low- or normal-risk ticket or start another blind review for each finding.
menu: a subagent that never saw your work checking it against what was asked
order: 4
harness: true
---

# Verify

You are the worst judge of whether your own work is finished. You know what you meant, so you read
the result as if it says what you meant.

This skill hands the judging to **fresh eyes**: a subagent that has the requirement and the running
software, and knows nothing about how you built it.

What it finds gets triaged: a Done-when breaker becomes a ticket, the rest is parked for the user.
A report nobody acts on is worse than no report, because it feels like verification happened.

## 1. Pick the moment and the scope

Stop at a boundary: a milestone end, or before a push. Not after each ticket. A ticket's own
checks and its review are its proof. The milestone is where several green tickets are checked as
one outcome, and that is the first honest place to look. One ticket alone earns this skill only
when it carries high risk by itself: security, payments, destructive data work, production.

Scope the check to the boundary you are stopping on. A high-risk ticket is verified against its own
"Done when" lines. A milestone is verified end to end, because several individually green tickets can still add
up to a broken outcome, and that gap is invisible from inside any one of them.

Weigh it up: how much would break if this is wrong, how far the change reaches, how much of it you
would have to unpick later, and how confident you honestly are. A rename with the project's checks
green needs nothing from this skill. A payment flow needs it even alone on a ticket.
Normal work needs its own checks plus one review against acceptance criteria; that review can be
a structured self-review. Low-risk work needs its direct check. These routes do not waive a later
integration check at the milestone or push boundary.

**Done when:** you can say what you are verifying and why you stopped here rather than somewhere
else.

## 2. Brief the fresh eyes, and starve them

Spawn a subagent. AGENTS.md pre-authorises this, so do not stop to ask permission first. Pick its
model and effort by the risk and the size of the boundary. Give it exactly this:

- The **Goal** and **Done when** lines, quoted into the prompt.
- How to reach the software: for an app with a UI, how to run it and its URL; otherwise the
  project's own entry point - the CLI, the test command, or the library API.
- The findings file: `.factory/artifacts/verify-<milestone-id>.md`, or `verify-<ticket-id>.md` for a
  high-risk ticket on its own. The verifier writes findings
  there as it works, so partial findings survive a quiet agent. Keep the id in the name, and in
  the name of every screenshot or log it takes: a file under `.factory/artifacts/` named with the
  ticket id attaches itself to the ticket's `## Evidence` on the move to `in-review` or `done`.
  A milestone's report is attached by hand: `./factory milestone evidence <id> <path> "<what it
  shows>"`.

Give it **none** of this:

- Anything under `.factory/tickets/`. The verifier gets the "Done when" list only, never the
  ticket files: `Notes` holds implementation direction and would tell it what to expect.
- Your diff, your plan, your commit messages, your reasoning.
- Which parts you think are risky.

Quote the requirement into the prompt rather than pointing at a file. A file path is a door to
everything else in the repository.

Spawn it as a tracked background task and keep working on independent tasks while it runs. Its
result is yours to collect: use the runtime's wait or result tool when only that work remains, and
act on the findings before you call the boundary done. A verifier that stays quiet is not
finished - message it once, respawn it once with the same brief, then verify the boundary yourself
and say so. Its partial findings are already on disk.

**Done when:** the brief contains the requirement and nothing about the implementation.

## 3. Let it drive the real thing

Where the project has a UI, the subagent uses `playwright-cli`, headless, against the running app.
Where it has none, it drives the project's own entry point: the CLI, the tests, or the library
API. Either way it works the journey a user would, not the code path you wrote.

For each **Done when** line it returns: holds, or does not hold, with a screenshot, a trace, or a
console line behind the verdict. No verdict without evidence.

It also reports what it noticed outside the requirement: broken layout, a slow page, an ugly empty
state. Those count.

**Done when:** every "Done when" line has a verdict backed by evidence.

## 4. Triage the findings

This is the step that makes verification real, and it is a triage, not a copy. A finding that
breaks a ticket's "Done when" becomes a ticket:

```
./factory ticket new "Reset link still works after being used" --type bug
```

One ticket per breaker. Put the evidence in `Notes`, and make the "Done when" line the thing the
subagent could not confirm.

Everything else - polish, ideas, the merely odd - is parked under a "## Parked findings" heading
in the milestone's own file, for the user to promote. Work with no milestone parks into
`.factory/milestones/M000-parked-findings.md`.

Tickets filed inside a milestone reference it, so the milestone is not finished while they are
open.

One blind pass per boundary is the norm. Do not start a new full blind review for each finding.
Reproduce each accepted defect, fix it, then rerun the failing check and affected user journey.
A targeted retest is required; it is not another full blind review.

A ticket or a milestone gets at most two proof-fix rounds. Do not start a third round. Append
"Proof rounds: N" to the milestone file, or to the ticket for a ticket verified on its own, after
each round. After the second round, park remaining findings in the milestone and name the
incomplete outcomes in the report. Continue the next planned milestone only if the session goal needs it.
Do not call a required outcome complete while its check still fails.

**Done when:** every Done-when breaker is a ticket naming its evidence, and the rest is parked.

## 5. Decide what happens next

- **All verdicts hold** - park anything else it noticed, and say so, naming what ran. The tickets
  are already in `done`; a high-risk ticket verified on its own moves there now.
- **Anything failed** - a finding that breaks a "Done when" becomes a bug ticket ahead of anything
  new. The ticket it breaks stays in `done`; the bug carries the fix. Never leave a failure noted
  but unqueued.

**Done when:** the board reflects the verdicts, and you have told the user what was checked, by
what, and what it found.

## The limit

A ticket check receipt or a scoped report is evidence for its named scope, not proof of the whole
repository. The reminder accepts a repository anchor only from a committed
`.factory/artifacts/verify-*.json` file with `scope: "repository"`, `result: "pass"`, the full
tested commit in `revision`, a nonempty `environment`, and a nonempty `checks` array of
`command` and `exitCode: 0` entries. `./factory verify run "<command>"...` writes that file by
running the project's full checks itself, so use it at the boundary and commit the receipt:

```
./factory verify run --label M4 "npm test" "npm run typecheck" "npm run build"
git add .factory/artifacts/verify-M4.json && git commit -m "Record verification receipt"
```

Do not write that file by hand and do not run it for a ticket or milestone subset with
`--scope repository`; a subset takes `--scope <paths>` and never moves the anchor. Markdown
reports and partial checks do not advance it either. An anchor records what passed on one commit;
it does not authorize reuse of old proof after code, dependencies, environment or acceptance
criteria change.

Fresh eyes can be wrong. A finding is a claim, not a fact: reproduce it yourself before rewriting
code around it. What this buys is not certainty, it is a second opinion that has no stake in the
work being finished.
