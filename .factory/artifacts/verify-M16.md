# Blind verification - M16 "Hill-climb goals: agents chase a measured target"

Date: 2026-11-03. Verifier: a fresh agent with only the requirement text.
CLI: `node madhoob-harness/bin/factory.mjs` (harness version 27). Scratch projects under
`/private/tmp/m16v/` (p1 = target project, p0 = no-target project, pold = p0 with the v26 CLI
and hooks copied from `~/Documents/Projects/rota/.factory/` as the "before" baseline). The scratch
folders were deleted at the end.

Stop hook input used for each hook call:
`{"session_id":"sN","hook_event_name":"Stop","stop_hook_active":false,"cwd":"<dir>","transcript_path":"/private/tmp/m16v/tr.jsonl"}`
The transcript holds one Bash tool_use with `./factory next`, so the engine counts the session as one
that took work.

Score command of each target: a `node scoreN.cjs` file that prints a log line, then the JSON in
`/private/tmp/m16v/scN.json`. I edit that JSON to set the score.

## Summary

| # | Requirement | Verdict |
|---|---|---|
| 1 | Score history; push until met, plateau of 5, or run cap | HOLDS |
| 2 | Regression or changed target stops the push and asks the user | DOES NOT HOLD (changed target: holds; regression: does not) |
| 3 | `judge` scores screenshots against references with a blind panel | HOLDS (deterministic part only; no live panel run) |
| 4 | Two `--heavy` checks never run at once on one Mac; `status` shows the wait | HOLDS, with one edge case (TMPDIR) |
| 5 | A project with no target runs exactly as before | HOLDS (only the `status` blockers block is new, which line 4 asks for) |

## Line 1 - HOLDS

Milestone M1 frontmatter:
```
target:
  command: node score.cjs
  threshold: 0.9
```
- Before any run: `./factory next --peek` -> `climb M1 ... M1 target not met, no run yet (threshold 0.9).`
- Hook call 1 -> `{"decision":"block","reason":"M1 target not met, no run yet (threshold 0.9).\nMake one change toward the target, then ./factory target run M1. ..."}`
- Hook call 2 with no new run -> no output, exit 0 (push is once per new run, by design).
- `./factory target run M1` -> `target run M1  score 0.5  not met, best 0.5 of 0.9  (run 1)`;
  `.factory/targets/M1.jsonl` gets `{"at":...,"revision":"0fccb55...","dirty":false,"score":0.5,"cases":{"a":true,"b":0.5},"hash":"93a5...","lockWaitMs":1}`.
- Hook after each new run -> a new block push (`... best 0.5 of 0.9 after N runs.`).
- Plateau: runs 2 to 6 at 0.5. Run 6 prints
  `stop: M1 target plateau: 5 runs with no new best, best 0.5 of 0.9 (scores: 0.5, ...). Keep climbing, change the approach, or stop? - default: I stop the climb and keep the best run, revision 0fccb55`.
  Hook -> `{"systemMessage":"Waiting on your answer: M1 - M1 target plateau: ..."}` (no push).
  Run 7 -> `target run M1  stopped, nothing ran`, exit 1. `next` -> `stop ... M1 waits on you`.
- Met: after `target reset M1 "keep climbing"`, scores 0.7 then 0.95 -> `met, best 0.95 of 0.9 (run 2)`.
  `next` -> `plan` (no tickets), hook -> no output (allowed).
- Cap: M2 with `cap: 4`. Run 4 -> `stop: M2 target hit its run cap: 4 runs of 4 ...`; run 5 -> `stopped, nothing ran`, exit 1;
  hook -> `systemMessage` wait line. Raising `cap: 6` resumes the climb with no reset (as the help says).
- `direction: down` with `plateau: 2` (M4): scores 300, 200, 250, 210 -> plateau after 2 runs with no new best; after reset, 90 -> `met, best 90 of 100`.
- `target show` prints the history table (run, score, cases, revision, time).
- `goal done` after `goal continue` while M3 climbs -> `error: goal done is refused: The target of M3 is not met, best 0.5 of 0.9 ...`, exit 2.
- A failing command or a line with no numeric `score` records nothing and exits 1 (`error: the score command printed no line like {"score": n, "cases": {...}}; nothing was recorded`).

## Line 2 - DOES NOT HOLD

Changed target: HOLDS.
- M3 ran once at threshold 0.9, then I edited it to 0.8.
  `target show M3` -> `stop: M3 target changed after its first run: the command, threshold or direction differs. Start a new climb on the new target (./factory target reset M3), or put the old block back? - default: I run nothing until you answer`.
  `target run M3` -> `stopped, nothing ran`, exit 1. `next` -> `stop ... M3 waits on you`. Hook -> `{"systemMessage":"Waiting on your answers to 2 tickets: M2, M3. ./factory status lists them. ..."}` (no push).

Regression: DOES NOT HOLD. A case that passed and now fails does not stop the push and does not ask the user.
- M2 run 1 `{"score":0.5,"cases":{"a":true,"b":0.5}}`, run 2 `{"score":0.6,"cases":{"a":false,"b":0.6}}`:
  ```
  target run M2  score 0.6  not met, best 0.6 of 0.9  (run 2)
    regression: a passed in an earlier run and fails now. Fix it first.
  exit 1
  ```
  `next --peek` -> `climb M2 ... The last run broke cases that passed before: a. Fix them first.` (action `climb`, not a wait).
  Hook -> `{"decision":"block","reason":"M2 target not met, best 0.6 of 0.9 after 2 runs. The last run broke cases that passed before: a. Fix them first. ..."}` - the push continues.
  `status` -> `M2  regression  best 0.6 of 0.9, 2 runs`, but `waiting on the user: nothing`.
- When the target is already met, a regression changes nothing: M1 run 4 `{"score":0.96,"cases":{"a":false,...}}`
  -> `met, best 0.96 of 0.9 (run 4)` plus the regression line, exit 1. `next` -> `plan`, hook -> silent allow,
  `status` -> `M1  met`. No question reaches the user, and the run that broke case `a` is now the best run.
- The CLI help agrees with this behavior (`target run ... is recorded, named and exits 1 - fix it first`), so it is a
  design gap against the requirement, not a crash. The goal line says "stops by itself when ... an old win breaks";
  it does not.

## Line 3 - HOLDS (deterministic part)

`judge` is an optional skill: off by default; `node <harness> skills enable judge` installs
`.claude/skills/judge/{SKILL.md,judge-brief.md,rubric.example.md,score.mjs}`.
- SKILL.md: references in `.factory/references/<state>.png`, captures in `captures/`, a panel of 3 fresh
  subagents (plus optional `score.mjs codex`, read-only in an empty temp folder), each judge gets only the brief.
- `node score.mjs brief` output holds the generic brief, the rubric and the absolute image pairs only. No plan,
  ticket, diff or milestone text.
- Fixture test (4x4 PNG files, states `kickflip` and `grind`):
  - no references -> `judge: no reference images in ...`, exit 1
  - no rubric -> `judge: no rubric at .../rubric.md`, exit 1
  - missing capture -> `judge: no capture for state "grind" in .../captures`, exit 1
  - 3 judge files (kickflip 0.9/0.8/0.7, grind 0.2/0.4/0.3, mixed object and bare-number forms) ->
    `{"score":0.55,"cases":{"grind":0.3,"kickflip":0.8}}`, exit 0 (median per state, median of states)
  - score 1.4 -> `has no score from 0 to 1 for "kickflip"`, exit 1; missing state -> same error for "grind"
  - a capture newer than the judge files -> `is older than the images - run the panel again`, exit 1
- The output line is in the form that `target run` reads. A live panel was not run.

## Line 4 - HOLDS (one edge case)

- Two projects, started 0.5 s apart:
  `p0: verify run --heavy --label h1 "echo A-start $(date +%s); sleep 3; echo A-end $(date +%s)"`,
  `p1: verify run --heavy --label h2 "...B..."`.
  p1 printed `waiting for the heavy lock held by pid 92689 (echo A-start ...): one heavy check at a time on this machine`.
  Outputs: `A-start 1793733140 / A-end 1793733143`, `B-start 1793733143 / B-end 1793733146`. Total 6 s. Receipts: h1 `lockWaitMs 1`, h2 `lockWaitMs 2575`.
- `status` after: `heavy lock wait: 2.6 s`, `check time: 3.0 s over 1 receipt`, `slowest check: 3.0 s ...`; `--json` `blockers.lockWaitMs: 2581`.
- `target run M2` while p0 held the lock with `sleep 3` -> waited; ledger `lockWaitMs: 2589`.
- Nested: `verify run --heavy "cd p1 && ./factory target run M1"` -> no deadlock, 0 s, ledger `lockWaitMs: 0`.
- Stale lock: a lock file with pid 999999 -> the next heavy run started at once and removed it.
- Edge case: the lock path is `os.tmpdir()`, which follows `TMPDIR`. With `TMPDIR=/private/tmp/m16v/tA` and
  `TMPDIR=/private/tmp/m16v/tB`, two `sleep 3` heavy runs ran at the same time (elapsed 3 s, `lockWaitMs 1`).
  An agent sandbox that sets its own TMPDIR does not share the lock.
- `status` during a live wait shows nothing about it (in progress: nothing, heavy lock wait 0.0 s). It shows the wait
  only after the receipt is written.

## Line 5 - HOLDS

Same commands in p0 (v27) and pold (v26 CLI and hooks):
- `next --json --peek`, empty board -> `diff` empty (SAME).
- With milestone M1 and ticket F001: `next --json --peek` SAME; stop hook calls 1, 2, 3 SAME (same block push for F001).
- `goal done` output and the hook after it: SAME.
- `next` time, 5 calls: 0.22 s (v26) vs 0.21 s (v27).
- No `.factory/targets/` folder is made in a no-target project.
- Only difference: `status` adds the `what slows the work:` block (8 lines, including `targets: none`) and
  `--json` adds `blockers`. Line 4 asks for this block, so I count it as expected, not as a regression.

## Other findings

1. `status` says `waiting on the user: nothing` and `waits on the user: 0` while a target waits on the user
   (plateau, cap, changed). Only the `targets:` line shows the state. `next` and the hook do report the wait.
2. The hook wait line calls milestones tickets and points at a list that does not exist:
   `Waiting on your answers to 2 tickets: M2, M3. ./factory status lists them.`
3. The single wait line repeats the id: `Waiting on your answer: M1 - M1 target plateau: ...`.
4. Human `next` output joins two waits on one line with no separator: `... revision 89b6243 M3 waits on you: ...`.
5. A run with a regression can still become the best run and can still mark the target met (M1 `best 0.96` came from the run that broke case `a`).
6. A plateau or cap stop run exits 0, but the next call on the same stopped target exits 1. A script that checks the exit code does not see the stop on the run that made it.
7. `goal done` is refused for an unmet target only after `goal continue` or when the session worked in the milestone through tickets. A session that only ran `target run` can run `goal done` while the target climbs (passed for M3 before `goal continue`).
8. `score.mjs` (judge) reads the JSON from the first `{` to the last `}`. A judge answer with a `{` in its prose fails with `holds no JSON object`. The Codex path saves the raw answer this way, so a Codex reason with a brace fails the run.
9. The vendored CLI `./factory skills list` does not list the optional skills (judge, unslop, review-gates); the harness CLI lists them as `off optional`. A user inside a project cannot see that `judge` exists.
10. The heavy lock is per `TMPDIR`, not per machine (see line 4).
11. `status` gives no live sign of a session that waits for the heavy lock now.
