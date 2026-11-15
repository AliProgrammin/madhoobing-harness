# Third measurement: harness versions 43 to 50, after the roll-out

Date: 2026-11-15. New window: 2026-11-13 18:35 UTC to 2026-11-15 16:30 UTC (45.9 h).
Read-only study. It changed no project. All times are UTC. Baseline: `measure-2.md`.

## Summary

**The sample is small, and one session drives it.** In the window, 3 of the 9 harness projects
had a session: docker-manged-agent (Forge), Agentic-lab and igrafx-trial. One Forge session
(1d6487af) holds 77 of 90 human messages and 61 of 66 finished agents. That session started at
version 42. It carried the version 42 agreement in its context until its compaction at 14 Nov
07:40. The stop hook was version 50 for the whole window. Read each number as a signal from 1 to
3 sessions, not as a trend.

Columns "12 Nov" and "13 Nov" come from `measure-2.md` (12 Nov = recomputed value where one
exists). "New window" counts the 9 projects without Madhoobing-harness. The 13 Nov column
included Madhoobing-harness; the like-for-like value is in the notes below the table.

| Measure | 12 Nov | 13 Nov | New window | Sample (new) | Verdict |
|---|---|---|---|---|---|
| 1. Agent clock time with only 1 agent running | 67% | 32% | 68% | 18.3 clock h, 66 agents with an end (84 launched), 3 projects | worse (back to 12 Nov level) |
| 1b. Same, Forge, by rules in context | - | v40: 21%, v41-42: 33% | v42 carry-over: 80% (5.4 h); v50 in context: 64% (12.2 h) | 1 session | worse |
| 2a. Idle share of main session time | 82% | 43% | 29% | 71.5 main h, 4 sessions, 2 nights | too small (depends on nights) |
| 2b. Wait on AskUserQuestion | 61.7 h (51 calls) | 0.1 h | 15.9 h (11 calls) | igrafx 13.1 h on 1 call overnight, Agentic-lab 2.8 h, Forge 0.06 h | worse (small) |
| 2c. Wait on a plan page | 9.9 h | 0.4 h | 0.0 h | 90 human msgs | too small |
| 2d. Human messages after a gap over 1 h | 74 of 379 (20%) | 5 of 60 (8%) | 4 of 90 (4%) | 90 msgs | too small |
| 3. Corrections per 100 human msgs, harness projects | 10.7-12.7 | 21.7 (13 of 60) | 17.8 (16 of 90) | 90 msgs, 2 projects | too small (reader differs) |
| 3b. Same, all Claude Code folders | 10.3 (30 days) | 26.7 (31 of 116) | 16.8 (24 of 143) | 143 msgs, 8 folders | better than 13 Nov, worse than 12 Nov (reader differs) |
| 4. Stop-hook pushes per 100 stops | 3.7 (52 of 1,423) | 5.8 (16 of 276) | 7.2 (26 of 361) | 26 pushes, 2 projects | worse |
| 4b. Same, Forge, by rules in context | - | - | v42 carry-over: 10.9 (16 of 147); v50 in context: 3.6 (6 of 165) | 1 session | better in v50 part (small) |
| 4c. Pushes with no edit and no commit in the pushed turn | 35 of 52 (67%) | 13 of 16 (81%) | 26 of 26 (100%); 20 of 26 (77%) when a ticket move or an agent launch also counts | 26 pushes | worse (small) |
| 5. Record keeping share of working time | 1.3% | 3.3% | 1.3% (91 of 6,996 min) | 3 projects | better than 13 Nov, same as 12 Nov |
| 6a. "Why did you stop" / "continue" per 100 human msgs | 1.4 (6 of 440) | 1.7 (1 of 60) | 2.1 (2 of 95) | 2 events | too small |
| 6b. "Where is it" / "can I test it" per 100 human msgs | 1.8 (8 of 440) | 3.3 (2 of 60) | 8.4 (8 of 95) | 8 events, all in 1 session | worse (small) |
| 6c. Turn ends with free work, only blocked by a ticket that waits on the user | not measured | not measured | 5 clear + 3 borderline, of 361 stops | 1 episode (Forge, 15 Nov) | too small (no baseline) |

Notes:
- 6a and 6b include Madhoobing-harness in all three columns (95, 60 and 440 messages), so they
  compare. The base column for 6a and 6b is the 12 Nov base window (21 Oct 10:31 to 11 Nov 10:30),
  harness project folders only.
- Like-for-like with Madhoobing-harness in the new window: idle share 56% (65.4 of 117.4 h),
  corrections 16.8 (16 of 95), pushes 7.1 (26 of 367), gaps over 1 h 6 of 95, record keeping
  1.3%. Agents side by side do not change.

**What improved:** record keeping fell back to 1.3%. In the Forge session, after version 50 was
in its context, pushes per stop fell (3.6 against 10.9 per 100). The corrections rate is below
13 Nov. Each sample is small.

**What did not improve:** agents ran alone most of the time again (68%). More pushes per stop
overall, and none of the 26 pushed turns had an edit or a commit. The user asked more often
where a result is or if he can test it (8 times, all in Forge, 6 of them with version 50 in the
context). An agent stopped with 50 open tickets because two tickets waited on the user (6c).

**One cause found for 6c and for most pushes:** a permanent background job in Forge, "Keep the
k3s tunnel open, restart when it drops". It caused 9 of the 15 "past its timeout" pushes. At each
idle stop on 15 Nov, the stop hook printed "Waiting on background work: Keep the k3s tunnel open,
restart when it drops. No other action is needed." and let the agent stop. It did not push
"the board still has unblocked work", while the board had 50 open tickets.

## 1. Coverage

Harness version at each time comes from the git log of `.factory/version` in each project. All 9
projects got version 48 at 13 Nov 14:50, 49 at 18:17 and 50 at 18:34:56. No version came after 50
in the window. `~/Desktop/my-marketing` has no git repository; its `.factory/version` says 50. The
agreement in a session's context is the one loaded at its start, or at its last compaction (Claude
Code loads `CLAUDE.md` again at a compaction). Hooks run from disk, so they were version 50 for
every session in the window.

| Project | Session | Started | Version at start | Agreement in context during the window | Human msgs | Main h in window | Subagent files |
|---|---|---|---|---|---|---|---|
| docker-manged-agent | 1d6487af (48 MB) | 13 Nov 10:30 | 42 | 42 until the compaction at 14 Nov 07:40; 50 after (loaded again at 07:40, 11:16, 23:47) | 73 | 45.8 | 82 (both sessions) |
| docker-manged-agent | 17ca5785 | 14 Nov 16:06 | 50 | 50 | 4 | 0.3 | (above) |
| Agentic-lab | 1e4b3112 | 14 Nov 08:01 | 50 | 50 | 10 | 6.0 | 6 (both sessions) |
| Agentic-lab | 7ffe1e06 | 14 Nov 08:04 | 50 | 50 (compaction at 13:17) | 3 | 5.2 | (above) |
| igrafx-trial | c09e8122 | 13 Nov 17:50 | 48 | 48 (no compaction) | 0 in window (3 before) | 14.3 | 5 |
| Madhoobing-harness | 347d217e | 8 Nov 16:34 | own builds | own builds (compaction 13 Nov 19:32) | 5 | 45.9 | 2 |
| orlan-claude, beyonway-surf, atlas-platform, cg-dev, orlan-codex, my-marketing | none | - | - | - | 0 | 0 | 0 |

- my-marketing has no session folder in either root, in this window or before.
- Codex: 10 `codex_exec` runs (scripted, no user). None ran in a harness project. Not counted, as
  in the two earlier studies.
- Forge human messages by rules in context: v42 carry-over 13 (13 Nov 18:35 to 14 Nov 07:40),
  v50 in context 64.

### Madhoobing-harness, reported apart

The upgrade work ended at 13 Nov 18:37, 2 minutes into the window. After that, the session got 5
human messages: 4 about the user's wifi and AWS sign-in (14 Nov 07:02 to 07:10) and 1 that
started this study. Main span 45.9 h, idle 98% (44.8 h), 1 agent (this study), 6 stops, 0
pushes, 0 corrections, 63 working minutes. It tells nothing about versions 43 to 50.

## 2. Method

- Time study, agents side by side, pushes, record keeping: `timestudy.py` and `analyze.py` of
  `measure-6`, unchanged, with the new window and the 9 project names as arguments.
- Stops by project and AskUserQuestion calls: new `stops.py` (the old script gives only a total).
- Forge by period: new `byver2.py`, the method of `byver.py` with the compaction time as the cut.
- Corrections: `humans2.py`, a copy of `humans.py` with the window as arguments (no other change).
  I read all 143 messages with the last assistant text before each. Same failure modes as
  `measure-2.md` section 4.
- 6a and 6b: `humans3.py` (as `humans2.py`, but a repeated message at a different time counts
  again, so repeated "cont" messages are not lost) and `six.py` (patterns). I then read every
  match in the harness folders and removed false matches: base 2 of 10 for 6b ("can we use that
  sandbox?", "how do we use the mcp?"); 13 Nov 1 of 2 for 6a ("don't stop for me", an order before
  the work); new 1 of 9 for 6b ("how do i run the k9s?", a tool question).
- 6c: `turnends.py` lists the last assistant text before each stop that names a wait on the user
  (63 of 361 stops). I read all 63, the turn ends around them and the stop-hook output. A turn end
  counts when nothing ran for the goal, the board had free work, and the agent named only a
  ticket or decision that waits on the user.

Scripts and outputs: `/private/tmp/claude-501/measure-7/`.

## 3. Time measures

### 3a. Agents side by side

| Agents at the same time | New: clock h | Share |
|---|---|---|
| 1 | 12.5 | 68% |
| 2 | 3.6 | 20% |
| 3 | 1.1 | 6% |
| 4 | 0.5 | 3% |
| 5 or more | 0.5 | 3% |
| Mean agents at once | 1.52 | |
| Agent run, median | 19.0 min | |

By project: Forge 69% (61 agents, 17.6 h), Agentic-lab 88% (5 agents, 1.9 h), igrafx 2 agents
with no completion notice. 18 of 84 agents have no completion notice in the window (Forge 15).
The script drops them, as on 12 and 13 Nov.

### 3b. Wait for the user

| Measure | New | Sample |
|---|---|---|
| Main session span | 71.5 h | 4 sessions |
| Idle wait for the next user message | 20.6 h (29%) | 90 msgs |
| Wait on AskUserQuestion | 15.9 h | 11 calls |
| Wait on a plan page | 0.0 h | |
| Main working time | 34.9 h | |
| Of that, parent waits on subagents | 10.8 h (31%) | |

The igrafx question waited 13.1 h overnight (13 Nov 18:55 to 14 Nov 08:01). It came 47 minutes
after the user wrote "yes go with ur recommendations, and i approve the plan". That session had
version 48 in its context.

| Gap before a user message | Msgs | h |
|---|---|---|
| under 2 min | 65 | 0.6 |
| 2 to 15 min | 19 | 1.3 |
| 15 to 60 min | 2 | 1.1 |
| 1 to 8 h | 4 | 17.7 |
| over 8 h | 0 | 0 |

### 3c. Stop-hook pushes

| Push reason | Pushes | No edit, no commit | Also no ticket move, no agent |
|---|---|---|---|
| Background job past its timeout | 15 | 15 | 12 |
| "Background work runs: ..." | 8 | 8 | 5 |
| Board has unblocked work | 3 | 3 | 3 |
| Total | 26 | 26 (100%) | 20 (77%) |

- 9 of the 15 timeout pushes are about the k3s tunnel job in Forge. The job runs on purpose for
  days, so each push is noise.
- The 3 board pushes are in Agentic-lab. One named C117 (in the goal; the agent checked it and
  found it waits on an answer). Two named B341 (another goal; the agent did not start it and said
  why, see 6c, borderline).
- Forge: 16 pushes in 147 stops with the v42 agreement in context, 6 in 165 stops with v50 in
  context.

### 3d. Record keeping

| Project | Working min | Git write min | Board min | Share |
|---|---|---|---|---|
| docker-manged-agent | 5,088 | 66 | 12 | 1.5% |
| Agentic-lab | 734 | 4 | 4 | 1.2% |
| igrafx-trial | 1,173 | 4 | 0 | 0.4% |
| Total (9 projects) | 6,996 | 75 | 16 | 1.3% |

## 4. Corrections

Same method as `measure-2.md` section 4. One reader, one pass. I am not the reader of 12 Nov or
of 13 Nov, so the rate can differ because of the reader.

| Folder | Harness | Human msgs | Corrections | Per 100 |
|---|---|---|---|---|
| docker-manged-agent | yes | 77 | 12 | 15.6 |
| Agentic-lab | yes | 13 | 4 | 30.8 |
| Madhoobing-harness | yes | 5 | 0 | 0 |
| beyon-graphify | no | 33 | 5 | 15.2 |
| 3meel-poster | no | 12 | 3 | 25.0 |
| orbit | no | 2 | 0 | 0 |
| report-drafter | no | 1 | 0 | 0 |
| Total | | 143 | 24 | 16.8 |

| Mode | All: count | All: per 100 | Harness (9 projects): count |
|---|---|---|---|
| Output quality or a defect the user found | 9 | 6.3 | 5 |
| Waited for a go | 4 | 2.8 | 4 |
| Poor communication | 4 | 2.8 | 4 |
| Wrong assumption | 3 | 2.1 | 1 |
| Handed work to the human | 2 | 1.4 | 1 |
| Said done, was not | 1 | 0.7 | 1 |
| Wrong tool | 1 | 0.7 | 0 |
| All | 24 | 16.8 | 16 |

Forge by rules in context: v42 carry-over 1 of 13, v50 in context 11 of 64. Too small to say.

Examples (the user's words):

| Words | Folder, rules in context | Mode |
|---|---|---|
| "where is the other mocks can u open all in brave" | Forge, v50 | Handed work |
| "is i tthe cli or the frontend for the mock?" | Forge, v50 | Poor communication |
| "man didn't we update this page?" | Forge, v50 | Said done, was not |
| "why did we stop the work?" | Forge, v50 | Waited for a go |
| "no need for these, just get our job done" | Agentic-lab, v50 | Waited for a go |
| "review from who?" | Agentic-lab, v50 | Poor communication |

"Waited for a go" was 0.8 per 100 on 12 Nov and 2.6 on 13 Nov. Here it is 4 of 90 in harness
projects (4.4). All 4 have version 50 in the context.

## 5. New measures

### 6a. Why did it stop, or continue

New window, harness: "are we still working?" (Forge, 15 Nov 07:45) and "why did we stop the
work?" (Forge, 15 Nov 16:24). Both come from the 6c episode. Base: 5 "cont" and 1 "why it
stopped?". 13 Nov: 1 "cont".

### 6b. Where is it, can I test it

New window, all in Forge: "where is the other mocks", "is the mock done?", "is the frontend done
building an i can use it ?", "can i try openrouter models now? or not yet?", "what is live so
far?", "did we finish it all?", "is there a plan?" (6 with v50 in context), and "how do i run the
agent in cli?" (v42 carry-over). The version 50 rule "tell the user at once where it is and how to
try it" did not stop these questions in this session. Most of them come after a long agent report
with many open items, not after a missing report.

### 6c. Stopped with free work, only for a ticket that waits on the user

Clear cases (5), all in Forge, one episode, version 50 in context:

| Time (15 Nov) | Next human message | Agent's closing words |
|---|---|---|
| 01:22 | 07:44 (6.4 h later) | "The mock check said READY, but the mock page had a JavaScript error, and its buttons did nothing. I filed this as a bug. It is next after your two answers." |
| 07:44 | 07:45 | "If you answer items 1 and 2, I will build them next. Otherwise I will take my defaults and continue with the open tickets." (It ended the turn.) |
| 07:45 | 07:45 | "No. Nothing is building now. I stopped after the last report, because two of the next tickets wait on your answers." |
| 07:45 | 07:45 | "I am waiting for your answer to the last question. Nothing runs in the background now." |
| 11:40 | 16:22 | "Say "go", and I will start step 1 of the plan with my defaults." |

At 07:44 the agent wrote that the board had "50 tickets in 5 milestones, about 77 hours of
work". Each of the two open decisions had a default. The stop hook printed "Waiting on background
work: Keep the k3s tunnel open ... No other action is needed." at each stop and did not push.
About 15 h passed in this state, part of it at night.

Borderline cases (3), not in the count of 5:
- Forge 15 Nov 07:46: a plan of all 50 tickets that ends "I work through them in the order
  above", and then the turn ends. Next human message 3.9 h later.
- Agentic-lab 7ffe1e06, 14 Nov 12:22, after two board pushes: "I closed that goal on the board
  for now, because nothing in it can move without you or the other session." Both waits had
  defaults. The pushed ticket was in another goal.
- Agentic-lab 1e4b3112, 14 Nov 14:00: "My default is to stop here and start none of them
  without your word." Four of six items change production, which is a real question. One item,
  a 500 error fix, did not.

## 6. Limits

- The sample: 3 harness projects, 6 sessions, 90 human messages. One Forge session gives 77 of
  them. Most "new window" numbers are that session.
- Mixed rules: the Forge session had the version 42 agreement in context for the first 13 h of
  the window, and igrafx had version 48 for the whole window. Only 2 Agentic-lab sessions, 1 short
  Forge session and the Forge session after 14 Nov 07:40 ran with version 50 in context. Hooks
  were version 50 everywhere.
- Nothing separates versions 43 to 50 from each other. They all landed within 4 hours on 13 Nov.
- The user's work differs between windows (night runs on 13 Nov, many short questions on 14 Nov).
  That changes agents side by side and gaps more than any rule does.
- Corrections, 6a, 6b and 6c: one reader, one pass, and a different reader from 12 and 13 Nov.
  The 6a and 6b patterns can miss close forms that I did not think of; I read only the matches.
- 6c has no baseline. I did not measure it on 12 or 13 Nov.
- Idle share depends on nights: this window has 2, 13 Nov had 1, 12 Nov had 21.
- 18 of 84 agents have no completion notice and drop out of the side-by-side measure.
- The "no edit" part of the push measure sees only the main session. In Forge most edits happen
  in subagents, so 100% overstates the waste. The stricter column (no move, no agent) is fairer.
- Codex sessions are not counted, as in the earlier studies.
- I did not copy secret values. One human message holds the names of stored keys, not values.
