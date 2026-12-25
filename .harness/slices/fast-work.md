# Agents give the best result by the fastest way

**Status** done - In the harness, in all projects and in the global rules since 25 December 2026
**User test** not needed - no person sees a screen of it, and 32 runs with real agents used it
**Plan** agreed - the user said start on 2026-12-25
**Rounds** 1 of 3

**Outcome** An agent that waits for slow tests, a slow app or an old rule does something about it, and the user hears of it in the reply.

## Plan

You asked for this rule in your global `CLAUDE.md` and in the harness, and then: "How can we make it a 100% improvement?" No rule is that for each task. But I can remove the losses that I found, and add the rule only when a test shows no loss. **It is in none of your files yet.**

1. **A guard in code.** The harness stops a command that runs the same tests more than five times, and says what to do: find the cause from one failure, or undo that part, and finish the task. It also watches the clock: after 10 minutes of tests for one message, the agent hears it one time.
2. **I make the rule short.** Two lines load in each session. The details go to the clean-up skill, which an agent opens only when something is slow.
3. **I test old rules against new rules** with Claude and Codex, two times each, on a project with slow tests and on a healthy project where nothing needs a repair.
4. **Four hard cases, with the new rules**: a busy port, tests that break when they run together, a wait that is really needed, and a repair that is bigger than the task. In each one the user's task must be finished and nothing may be broken.
5. **It goes in only if nothing got worse**: the feature works, no test is gone, the healthy project gets no needless change, and the work takes no more time or money than the difference between two runs. If it fails, I correct it and test one more time. If it fails again, it stays out and I show why.
6. **Then I add it** to the global `CLAUDE.md` and to the harness, and give the harness to all projects, each in a commit on this Mac.
7. **Clean up**: the test projects go. The program that makes the cases stays with the evaluations of the harness, and a real failure that the "dream" review finds becomes a new case.

**The two lines:**

> - **Flag what holds the work back** in your reply, with a number and the better way: a slow check, a weak tool, or a rule that limits the agent. The user decides about rules, permissions and safety checks.
> - **Fix a slow or poor part** when it is in your way, nothing gets worse, you can undo it, and it saves more time than it takes. Give it its own commit. Read the upkeep skill first.

**What I measured**, with one finished run for each case on the project with slow tests:

| | Old rules | First version of the new rule |
| --- | --- | --- |
| Codex, whole task | 298 seconds | 82 seconds |
| Its test suite | 39 seconds | 1.2 seconds, with all tests kept |
| Claude, whole task | 297 seconds | The feature was ready after about 2.5 minutes. Then it repeated the tests for more than 10 minutes, until I stopped it |

**The losses, and what removes each one:**

| Loss | Repair |
| --- | --- |
| Claude ran the tests hundreds of times | Five runs at most, and a repair must save more time than it takes |
| Claude also changed how the server starts and how the list is built, so you have more to read | A speed repair has its own commit, and one command undoes it |
| About 1,000 more characters in each session | Two lines, and the details in the skill |
| Codex repaired the tests, but did not tell you about the old rule that slowed it down | The rule says "in your reply" |

**I decided:** Tests stay. An agent may run them at the same time, share their setup and replace fixed waits, but not remove a case. It first thinks of what can break then: a shared port, file, database, order or clock. A larger repair goes in your next plan and not in the task.

**Costs money or cannot be undone:** I buy nothing. The test uses your Claude and Codex plans, 24 short tasks. In the finished run with the old rules, one Claude task had a value of 0.20 USD. Each change can be undone with one command.

## Answers of the user on 2026-12-25

- How much an agent may repair by itself: "Repair it when it is small and in the way".
- "A speed repair must not cost more than it saves. If a test fails at random after it, take at most five runs to find and fix the cause. If you cannot, undo that part, keep the rest, and finish the task. Do not wait for the user."
- "Stop relying on the agent to remember a rule, and let the harness watch the clock." Taken: the guard and the four hard cases. Not taken: 300 runs, because they use a lot of the limits of the plans.
- "I want it to realize and fix it, make it faster and continue on the mission."

## Found on the way

- The review tool read "Start" together with the first line of the comment as one answer, so it said "Do not start". The user had picked Start. Repaired in the same update.
- Second version of the rule, four runs: Claude 115 and 209 seconds against 297, suite 39 to 1.2 seconds, but 0.30 USD against 0.20 USD. Codex 251 and 256 seconds against 298, and it only told of the slow tests. The words "saves more time than it takes" made it count this one task only.

## Result

32 runs with Claude and Codex. Each agent built the same small feature. All features worked, and no test was lost.

| Project | Agent | Old rules | New rules |
| --- | --- | --- | --- |
| Slow tests | Claude | 352 seconds | 98 seconds |
| Slow tests | Codex | 319 seconds | 116 seconds |
| Nothing is slow | Claude | 33 seconds | 34 seconds |
| Nothing is slow | Codex | 37 seconds | 37 seconds |

The times are medians. On the slow project the tests took 39 seconds before and less than 2 seconds after. The cost for Claude stayed at about 0.25 USD.

The four hard cases: nothing was broken in any of them. Two times Codex left the slow tests alone and only told the time. That is safe, but not as fast as it can be. One healthy run took 168 seconds, because a command of the agent itself waited 120 seconds for input.

**What it cannot do:** the guard sees a loop in a command, not in a script that the command starts.

The cases and all numbers are in `Harness-Evals/studies/fast_work`. A stuck agent that the "dream" review finds becomes a new case there.

The first use was here: the update of all projects ran one project after another, about 12 minutes. Four run at the same time now.
