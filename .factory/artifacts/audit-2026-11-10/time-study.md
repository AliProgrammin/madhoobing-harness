# Time study: where the coding agents spend wall-clock time

Date: 2026-11-11. Source: Claude Code transcripts of the last 21 days (2026-10-21 to 2026-11-11, UTC) for orlan-claude, Agentic-lab, igrafx-trial and Madhoobing-harness. The study is read-only. It changed no file except this report.

## Summary

**Coverage.** 29 main session files (17 of them hold more than 6 minutes of work) and 419 subagent transcripts: 448 transcripts, 149,079 events, 53,010 tool calls. Fewer than 30 main session files exist in the window, because one session file runs for days. 326 ticket ids are visible. 251 tickets have measured work buckets and 179 have an in-progress move and a later in-review or done move.

**The large picture.**

- The main sessions span 1,744 h. 83% of that (1,450 h) is the wait for the next user message, nights included. 62 h is the wait for an answer to AskUserQuestion. 9.5 h is the wait for feedback on a plan page.
- The main sessions work for 196 h. 119 h of that (61%) is the parent with its turn ended, in wait for a subagent.
- The subagents span 258 h: 190 h of work, 51 h of stalls, 17 h idle between two runs.
- Main and subagent work together, with no time counted twice: 16,018 min (267 h).

**Top time sinks, as a share of the 16,018 working minutes.**

| # | Sink | Minutes | Share |
|---|---|---|---|
| 1 | Tests and checks: foreground runs 2,494, wait for background checks 1,555, poll loops on a test run 396 | 4,445 | 27.7% |
| 2 | Model thinking and wait for first output | 3,366 | 21.0% |
| 3 | Wait for background jobs that are not checks 1,289, and sleep and poll calls 541 | 1,830 | 11.4% |
| 4 | Writing code: Edit and Write 919, edits through the shell 709 | 1,628 | 10.2% |
| 5 | Other shell commands (inline scripts, project scripts, loops) | 1,490 | 9.3% |
| 6 | Responses that stopped and were cut off 687, API errors 494 | 1,181 | 7.4% |
| 7 | Read and search | 870 | 5.4% |
| - | All other: remote commands 401, text to the user 346, git 174, other tools 115, board commands 70, browser QA 64, compaction 28, stop hooks 11 | 1,209 | 7.5% |

All model time together (thinking, text, and the writing of each tool call) is 7,737 min, 48% of the working time, in 49,262 model calls: 9.4 s for each call on average.

**Rework.**

- 133 of 251 tickets (53%) had at least 1 check that ended with an exit code that is not 0. This is the lower limit. 216 (86%) had an exit code that is not 0 or failure text in the output. This is the upper limit.
- For 95 tickets, a check command that failed ran green later.
- 450 of 6,133 check commands (7%) were a re-run of the same command with no edit between. They took 130 min in the foreground.
- 5 of 300 tickets went back to in-progress after in-review or done. 12 tickets used more than 1 build subagent.
- 121 subagents did verification, review, critique or audit: median 4.6 min, p90 44 min, 27.4 h of work in total. 22 tickets had a verifier of their own: 19 with 1 round, 3 with 2 rounds.

**The 5 slowest tickets (by working time).**

1. agentic-lab B348, 438 min of work, 907 min span: 11 responses cut off (135 min) and 134 min of wait for first model output. 470 min of the span is stall or idle.
2. agentic-lab B349, 364 min: 8 responses cut off (112 min) and 178 min of wait for first model output.
3. agentic-lab C090, 277 min of work, 951 min span: 7 responses cut off (89 min). 674 min of the span is stall or idle.
4. igrafx-trial F163, 267 min of work, 499 min wall: 211 min in poll loops that waited for a data load job.
5. orlan-claude B105, 166 min: 111 min in API errors and retries, 30 min in checks.

B348, B349 and C090 ran side by side from 2026-10-25 15:30 UTC. 37 of the 94 cut-off responses are in transcripts that started on that day. The data does not show the cause of the cut-offs.

**Surprises.**

- A ticket is not slow. The median wall time from in-progress to in-review or done is 24 min, and p90 is 85 min. The median working time in the builder transcript is 23 min.
- The time is in a small number of long autonomous runs. Of 357 cycles from one user message to the next, the median is 0.8 min. 52 cycles are longer than 60 min, and they hold 261 of 291 h.
- The orchestrator works in series. For 69% of the clock time with an agent running, only 1 agent runs (all 4 projects counted together). During an agent run, the parent does its own work for 4% of the time (median).
- The harness ceremony is small. Stop-hook pushes: 52 in 21 days, 110 min in pushed turns. Stop hooks: 21 min of run time for 1,425 stops. Git write commands and board commands: 244 min (1.5%). Compaction: 34 times, 28 min. Read calls after a compaction: 64 in total.
- Orientation is short. A subagent makes its first edit after 3.3 min (median) and 17 read calls.
- The full suite is rare: 158 full-suite test runs (288 min) against 3,610 targeted runs (2,073 min).
- The heavy queue costs less than the checks in it. The receipts of orlan-claude show 221 min of lock wait against 1,082 min of check run time (82 heavy receipts, longest wait 25.5 min).
- The context is large. The first model call of a subagent carries 45,000 input tokens on average. The median model call carries 183,000 tokens in a subagent and 238,000 in a main session. Cache reads are 10.9 billion tokens in 21 days.
- 94 responses were cut off mid-stream, all in subagents. 14 API errors say "Your computer went to sleep mid-response". 66 gaps (73 h) are stalls.
- AskUserQuestion blocked a session for 61.7 h in 51 calls. 7 waits over 60 min hold 58 h of that. 99 of 359 user messages came after an assistant text with a question mark at its end. 10 of the 28 board pushes came after such a text: in these 10 cases the agent tried to stop with a question while the board had unblocked work.

**Limits.** See section 16. The most important ones: the buckets come from gaps between events and from regexes, so they are estimates. A sleeping laptop looks like a long wait. The wait in the heavy queue of a background run is not in the transcripts.

---

## 1. Coverage

| Project | Main session files | Subagent transcripts | Main span (h) | Subagent span (h) |
|---|---|---|---|---|
| agentic-lab | 7 | 106 | 512.9 | 90.7 |
| igrafx-trial | 7 | 35 | 237.8 | 5.8 |
| madhoobing-harness | 4 | 33 | 451.0 | 5.5 |
| orlan-claude | 11 | 245 | 542.6 | 156.3 |
| Total | 29 | 419 | 1744.4 | 258.4 |

Events in the window: 149079 . Tool calls: 53010 . Window: 10-21 to 11-11 (UTC).

## 2. Wall-clock split

"Working time" is all time except idle time for the user, stalls, usage-limit waits, and subagent idle time between two runs. "Main" is the orchestrator session. "Sub" is the subagent transcripts.

Main total 1743.4 h, of which 196.2 h is not idle or stalled ("working time"). Subagent total 257.9 h, working time 189.8 h.

| Bucket | Main min | Main % of all | Main % of working | Sub min | Sub % of all | Sub % of working |
|---|---|---|---|---|---|---|
| Model: thinking and wait for first output | 515 | 0.5% | 4.4% | 2852 | 18.4% | 25.0% |
| Model: writing text to the user | 107 | 0.1% | 0.9% | 239 | 1.5% | 2.1% |
| Model: response stopped, was cut off and written again | 0 | 0.0% | 0.0% | 687 | 4.4% | 6.0% |
| Read and search | 75 | 0.1% | 0.6% | 795 | 5.1% | 7.0% |
| Edit and write files | 223 | 0.2% | 1.9% | 1405 | 9.1% | 12.3% |
| Checks in the foreground | 616 | 0.6% | 5.2% | 1878 | 12.1% | 16.5% |
| Browser QA | 1 | 0.0% | 0.0% | 63 | 0.4% | 0.6% |
| Sleep and poll calls | 134 | 0.1% | 1.1% | 407 | 2.6% | 3.6% |
| Git and board ceremony | 125 | 0.1% | 1.1% | 119 | 0.8% | 1.0% |
| Remote and network commands | 158 | 0.2% | 1.3% | 244 | 1.6% | 2.1% |
| Other shell commands | 399 | 0.4% | 3.4% | 1091 | 7.0% | 9.6% |
| Other tools | 97 | 0.1% | 0.8% | 18 | 0.1% | 0.2% |
| Wait: subagents | 7140 | 6.8% | 60.7% | 4 | 0.0% | 0.0% |
| Wait: background checks | 750 | 0.7% | 6.4% | 804 | 5.2% | 7.1% |
| Wait: poll loop or Monitor | 854 | 0.8% | 7.3% | 158 | 1.0% | 1.4% |
| Wait: other background jobs | 322 | 0.3% | 2.7% | 352 | 2.3% | 3.1% |
| Stop hooks | 11 | 0.0% | 0.1% | 0 | 0.0% | 0.0% |
| Compaction | 28 | 0.0% | 0.2% | 0 | 0.0% | 0.0% |
| API errors and retries | 220 | 0.2% | 1.9% | 274 | 1.8% | 2.4% |
| Wait: usage limit reset | 205 | 0.2% | - | 0 | 0.0% | - |
| Stall (gap longer than the tool timeout or 20 min of model time) | 1339 | 1.3% | - | 3052 | 19.7% | - |
| Subagent idle between two runs | 0 | 0.0% | - | 1034 | 6.7% | - |
| Idle: wait for user feedback on a page | 567 | 0.5% | - | 0 | 0.0% | - |
| Idle: wait for an answer to AskUserQuestion | 3704 | 3.5% | - | 0 | 0.0% | - |
| Idle: wait for the next user message | 87020 | 83.2% | - | 0 | 0.0% | - |

### 2a. Activity buckets: tool time and the model time that wrote the call

| Activity | Main tool min | Main model min | Sub tool min | Sub model min |
|---|---|---|---|---|
| Read and search | 8 | 67 | 65 | 730 |
| Edit and write files | 123 | 101 | 278 | 1127 |
| Checks in the foreground | 570 | 46 | 1545 | 332 |
| Browser QA | 0 | 0 | 43 | 20 |
| Sleep and poll calls | 121 | 13 | 375 | 32 |
| Git and board ceremony | 54 | 70 | 35 | 84 |
| Remote and network commands | 131 | 27 | 176 | 68 |
| Other shell commands | 323 | 76 | 643 | 448 |
| Other tools | 7 | 90 | 11 | 7 |

### 2b. Main and subagent working time together

The wait of a parent on its subagents is not in this table, because the subagent transcripts hold that time. No time counts twice.

| Bucket | Tool or wait min | Model min (writing the call) | Total min | Share |
|---|---|---|---|---|
| Model: thinking and wait for first output | 0 | 3366 | 3366 | 21.0% |
| Checks in the foreground | 2116 | 378 | 2494 | 15.6% |
| Wait: background checks | 1555 | 0 | 1555 | 9.7% |
| Other shell commands | 966 | 524 | 1490 | 9.3% |
| Edit and write files (Edit, Write) | 4 | 915 | 919 | 5.7% |
| Read and search | 73 | 797 | 870 | 5.4% |
| Edit through the shell (heredoc script, sed -i) | 396 | 313 | 709 | 4.4% |
| Model: response stopped, was cut off and written again | 0 | 687 | 687 | 4.3% |
| Wait: other background jobs | 674 | 0 | 674 | 4.2% |
| Sleep and poll calls | 496 | 45 | 541 | 3.4% |
| API errors and retries | 494 | 0 | 494 | 3.1% |
| Remote and network commands | 307 | 95 | 401 | 2.5% |
| Wait: poll loop or Monitor on a test or check run | 396 | 0 | 396 | 2.5% |
| Model: writing text to the user | 0 | 346 | 346 | 2.2% |
| Wait: poll loop or Monitor, other | 339 | 0 | 339 | 2.1% |
| Wait: poll loop or Monitor on a deploy or build | 276 | 0 | 276 | 1.7% |
| Git write commands | 71 | 102 | 174 | 1.1% |
| Other tools (Agent launch, web, questions) | 18 | 97 | 115 | 0.7% |
| Factory (board) commands | 18 | 52 | 70 | 0.4% |
| Browser QA | 43 | 20 | 64 | 0.4% |
| Compaction | 28 | 0 | 28 | 0.2% |
| Stop hooks | 11 | 0 | 11 | 0.1% |
| Total | 8282 | 7737 | 16018 | 100% |

All model time: 7737 min (48.3% of working time), in 49262 model calls: 9.4 s for each call on average.

### 2c. Size of the waits (main sessions)

| Wait | Gaps | Median min | p90 min | Total h | Gaps over 60 min | Hours in gaps over 60 min |
|---|---|---|---|---|---|---|
| Wait: subagents | 682 | 3.4 | 21.8 | 119.0 | 8 | 36.9 |
| Wait: poll loop or Monitor | 77 | 5.7 | 24.3 | 14.2 | 1 | 1.1 |
| Wait: background checks | 47 | 17.2 | 27.8 | 12.5 | 1 | 1.1 |
| Wait: other background jobs | 85 | 1.9 | 8.2 | 5.4 | 0 | 0.0 |
| Wait for user feedback on a page | 20 | 6.2 | 113.7 | 9.5 | 3 | 7.2 |
| Wait for an answer to AskUserQuestion | 51 | 2.1 | 162.8 | 61.7 | 7 | 58.1 |

## 3. Per session (main session files)

"Own work" is working time minus the waits on background work. "Subagent h" is the span of the subagent transcripts of the session. 12 files hold only a few events.

| Project | Session | Days | Span h | Idle user h | Working h | Own work h | Wait on background h | Subagents | Subagent h | User msgs | Stop pushes | Compactions | Ticket moves | Commits |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| madhoobing-harness | 63b89d87 | 10-27..11-10 | 324.8 | 318.4 | 3.9 | 2.5 | 1.4 | 23 | 2.3 | 39 | 2 | 3 | 28 | 51 |
| orlan-claude | 286bcebb | 10-26..11-07 | 282.9 | 258.9 | 16.6 | 2.6 | 14.0 | 37 | 19.3 | 28 | 5 | 4 | 48 | 86 |
| agentic-lab | 1ab6c467 | 10-24..11-01 | 198.1 | 174.6 | 23.3 | 2.6 | 20.7 | 42 | 67.3 | 35 | 10 | 1 | 7 | 0 |
| igrafx-trial | 65b9212c | 10-22..10-27 | 118.3 | 114.8 | 3.5 | 2.2 | 1.3 | 9 | 0.8 | 15 | 0 | 1 | 14 | 9 |
| agentic-lab | 4a0ddc5c | 11-02..11-06 | 103.8 | 98.0 | 3.5 | 1.4 | 2.1 | 17 | 3.3 | 17 | 0 | 2 | 10 | 7 |
| agentic-lab | 08f25a2a | 11-07..11-11 | 100.1 | 85.1 | 14.3 | 5.5 | 8.8 | 34 | 14.9 | 30 | 7 | 4 | 40 | 21 |
| madhoobing-harness | 7c459554 | 10-23..10-27 | 97.8 | 93.7 | 0.6 | 0.6 | 0.0 | 0 | 0.0 | 11 | 0 | 1 | 9 | 7 |
| orlan-claude | 42d95200 | 11-07..11-11 | 97.2 | 20.8 | 59.5 | 9.0 | 50.5 | 156 | 84.5 | 33 | 15 | 2 | 248 | 234 |
| orlan-claude | a0296ed6 | 10-23..10-27 | 88.3 | 62.6 | 25.7 | 3.8 | 22.0 | 24 | 26.6 | 33 | 6 | 3 | 51 | 74 |
| agentic-lab | 3f3c166e | 11-01..11-04 | 69.7 | 62.0 | 6.7 | 2.4 | 4.3 | 12 | 5.3 | 50 | 2 | 6 | 16 | 23 |
| igrafx-trial | 32f4f60a | 11-08..11-11 | 69.3 | 64.7 | 4.6 | 1.0 | 3.6 | 1 | 0.0 | 9 | 0 | 1 | 3 | 3 |
| orlan-claude | b1e07c6f | 10-21..10-23 | 51.6 | 29.0 | 22.4 | 2.0 | 20.4 | 28 | 25.9 | 12 | 2 | 2 | 16 | 33 |
| igrafx-trial | 3bff4514 | 10-27..10-29 | 47.0 | 38.4 | 8.0 | 4.5 | 3.5 | 25 | 4.9 | 27 | 1 | 3 | 17 | 4 |
| madhoobing-harness | 347d217e | 11-10..11-11 | 28.1 | 26.0 | 2.1 | 0.2 | 1.9 | 10 | 3.3 | 7 | 1 | 0 | 2 | 3 |
| orlan-claude | f5ea9957 | 11-02..11-03 | 22.4 | 22.1 | 0.3 | 0.3 | 0.0 | 0 | 0.0 | 8 | 1 | 0 | 5 | 5 |
| agentic-lab | 5558a657 | 11-08..11-09 | 21.4 | 21.2 | 0.1 | 0.1 | 0.0 | 0 | 0.0 | 10 | 0 | 0 | 2 | 1 |
| agentic-lab | 36ac07c3 | 11-06..11-07 | 19.5 | 18.7 | 0.8 | 0.8 | 0.0 | 1 | 0.0 | 5 | 0 | 1 | 2 | 4 |
| igrafx-trial | 8dce9d81 | 10-22..10-22 | 3.0 | 3.0 | 0.0 | 0.0 | 0.0 | 0 | 0.0 | 4 | 0 | 0 | 0 | 0 |
| igrafx-trial | c0380324 | 10-27..10-27 | 0.1 | 0.1 | 0.0 | 0.0 | 0.0 | 0 | 0.0 | 2 | 0 | 0 | 0 | 0 |
| agentic-lab | 264f3797 | 11-02..11-02 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0 | 0.0 | 2 | 0 | 0 | 0 | 0 |
| orlan-claude | e57afe1f | 10-27..10-27 | 0.1 | 0.0 | 0.1 | 0.0 | 0.0 | 0 | 0.0 | 0 | 0 | 0 | 0 | 0 |
| orlan-claude | b06732e4 | 10-27..10-27 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0 | 0.0 | 1 | 0 | 0 | 0 | 0 |
| orlan-claude | 3b267bd4 | 10-27..10-27 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0 | 0.0 | 1 | 0 | 0 | 0 | 0 |
| orlan-claude | a58faa4d | 10-27..10-27 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0 | 0.0 | 1 | 0 | 0 | 0 | 0 |
| orlan-claude | 29d79297 | 10-27..10-27 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0 | 0.0 | 0 | 0 | 0 | 0 | 0 |
| igrafx-trial | c39d4719 | 10-27..10-27 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0 | 0.0 | 1 | 0 | 0 | 0 | 0 |
| orlan-claude | 567a2a49 | 10-27..10-27 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0 | 0.0 | 0 | 0 | 0 | 0 | 0 |
| madhoobing-harness | 4c803732 | 11-10..11-10 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0 | 0.0 | 0 | 0 | 0 | 0 | 0 |
| igrafx-trial | 02d5b0dc | 10-22..10-22 | 0.0 | 0.0 | 0.0 | -0.0 | 0.0 | 0 | 0.0 | 1 | 0 | 0 | 0 | 0 |

## 4. Reading and orientation before the first edit

Measured in subagent transcripts, because a subagent starts with no context. An edit is Edit, Write or a shell edit.

| Measure | Value |
|---|---|
| Subagent transcripts with an edit | 355 |
| Subagent transcripts with no edit (review, audit, research) | 64 |
| Time from start to first Edit/Write: median | 3.3 min |
| Same: p90 | 7.9 min |
| Same: total | 25.4 h |
| Read and search calls before the first edit: median | 17 |
| Same: p90 | 37 |
| Same: total | 6982 |
| Read tool time plus model time for those calls, before first edit: median | 0.6 min |
| Time to first edit as a share of the transcript span: median | 17% |
| All read and search calls (main + sub) | 23264 |
| All Edit and Write calls (main + sub) | 4586 |
| All edits through the shell (main + sub) | 3457 |

## 5. Test and check commands

A command with 2 check kinds counts in both "has" rows. The background rows show elapsed time from launch to the end notification, for the 246 background checks with an end notification.

| Group | Count | Total min | Median | p90 | Failed: exit code not 0 | Failed: exit code or failure text | Re-run, same command, no edit between |
|---|---|---|---|---|---|---|---|
| All foreground checks | 5697 | 1833 | 4 s | 47 s | 335 | 1845 | 412 |
| All background checks (elapsed until the notification) | 436 | 2227 | 252 s | 1509 s | 0 | 0 | 38 |
| Foreground, has test | 2791 | 859 | 5 s | 45 s | 132 | 955 | 213 |
| Foreground, has e2e | 714 | 731 | 30 s | 159 s | 51 | 315 | 67 |
| Foreground, has build | 75 | 28 | 3 s | 59 s | 5 | 18 | 7 |
| Foreground, has type | 1378 | 406 | 8 s | 39 s | 61 | 353 | 58 |
| Foreground, has lint | 1825 | 276 | 1 s | 22 s | 132 | 453 | 74 |
| Foreground, has release | 3 | 0 | 1 s | 1 s | 0 | 1 | 0 |
| Foreground, in main sessions | 675 | 529 | 13 s | 133 s | 6 | 127 | 54 |
| Foreground, in subagents | 5022 | 1305 | 4 s | 37 s | 329 | 1718 | 358 |
| `factory verify run` (heavy or not), foreground | 77 | 41 | 6 s | 105 s | 24 | 44 | 3 |
| `factory verify run`, background | 167 | 842 | 224 s | 1412 s | 0 | 0 | 14 |

| Test and e2e commands | Count | Total min | Median s |
|---|---|---|---|
| Targeted (a file, a pattern or a filter in the command) | 3610 | 2073 | 8 |
| Full suite (no file, pattern or filter) | 158 | 288 | 68 |

Re-runs of the same command with no edit between: 450 of 6133 (7%), 130 min in the foreground. 
Of these: 231 after a failed run (upper-limit rule), 219 after a green or unknown run.

Top foreground check commands by total time (digits replaced by #):
| Project | Command (cut to 90 characters) | Runs | Total min |
|---|---|---|---|
| madhoobing-harness | `npm test` | 32 | 46 |
| orlan-claude | `pnpm test:real-decks` | 17 | 38 |
| agentic-lab | `npx tsc --noEmit` | 85 | 29 |
| orlan-claude | `pnpm test:real-decks --update ; pnpm test:real-decks` | 5 | 25 |
| orlan-claude | `pnpm typecheck` | 232 | 25 |
| orlan-claude | `pnpm typecheck ; pnpm vitest run --project unit packages/slides apps/web/src/slides apps/s` | 5 | 21 |
| igrafx-trial | `npx hyperframes lint` | 42 | 18 |
| orlan-claude | `pnpm lint ; pnpm typecheck ; pnpm exec vitest run --project unit --maxWorkers=# ; pnpm exe` | 10 | 17 |
| agentic-lab | `npx vitest run src/scripts/promote-order.test.ts` | 1 | 15 |
| orlan-claude | `pnpm typecheck ; pnpm vitest run --project unit packages/slides apps/web/src/slides ; pnpm` | 6 | 15 |
| orlan-claude | `pnpm exec playwright test e#e/verify-f#.spec.ts` | 5 | 14 |
| orlan-claude | `pnpm exec playwright test e#e/deck-history.spec.ts e#e/agent-slide-changes.spec.ts e#e/sli` | 3 | 14 |

## 6. Heavy queue

The first table is exact, from the verify receipts on disk in the main checkouts. Agentic-lab and igrafx-trial have no receipt with a start time in the window.

| Project | Receipts on disk | Heavy receipts | Receipts that waited over 1 s | Lock wait total min | Longest wait | Check run time total min | Failed receipts | Oldest receipt |
|---|---|---|---|---|---|---|---|---|
| Madhoobing-harness | 4 | 3 | 2 | 7.1 | 363 s | 11 | 0 | 2026-11-03 |
| orlan-claude | 83 | 82 | 30 | 220.9 | 1530 s | 1082 | 23 | 2026-10-26 |

From the transcripts: 244 `factory verify run` commands (77 foreground, 167 background). The text "waiting for the heavy lock" is in the result of 4 foreground runs. For those, elapsed time minus the check times that the CLI printed gives an estimated wait of 0.7 min in total (2 runs with printed times).

Idle wait that ended with the notification of a background `factory verify run`: 51 min in main sessions and 561 min in subagents. This holds queue wait and run time together.

## 7. Subagents

The parent "works" when it is in model time or foreground tool time. It "waits" when its turn ended and the next event is a task notification.

| Measure | Value |
|---|---|
| Agent launches | 418 |
| Launches in the background (async) | all but 1 |
| Launches with a completion notification in the window | 389 |
| Duration launch to first completion: median | 15.3 min |
| Same: p90 | 45.8 min |
| Same: max | 905.8 min |
| Same: total | 189.2 h |
| Share of the agent run in which the parent did its own work (model or tool time): median | 4% |
| Agents during which the parent worked under 10% of the time | 278 |
| Parent time in "wait on subagents" (turn ended, next event is an agent notification) | 119.0 h |
| Sum over agents: parent waiting on background work | 152.8 h |
| Sum over agents: parent idle for the user | 23.5 h |

| Agents running at the same time (all projects together) | Clock hours | Share |
|---|---|---|
| 1 | 89.0 | 69% |
| 2 | 28.9 | 22% |
| 3 | 7.0 | 5% |
| 4 | 1.7 | 1% |
| 5 or more | 2.8 | 2% |

Agent run time summed: 189.2 h. Clock time with at least one agent running: 129.3 h. Mean agents running at once: 1.5.

| Subagent role (from the brief) | Count | Span median min | Span p90 min | Working time median min | Working time total h |
|---|---|---|---|---|---|
| Verify, review, critic or audit | 121 | 4.6 | 44.1 | 4.6 | 27.4 |
| Build or other | 298 | 23.2 | 76.6 | 22.8 | 162.4 |

## 8. Background jobs, sleep and poll loops, Monitor

| Job type | Launched | With an end seen | Median min | p90 min | Total h |
|---|---|---|---|---|---|
| Background shell: checks | 436 | 246 | 4.2 | 25.1 | 37.1 |
| Background shell: other | 591 | 195 | 7.2 | 42.2 | 103.2 |
| Monitor | 168 | 4 | 1.0 | 3.8 | 0.1 |

| Foreground sleep and poll | Main | Sub |
|---|---|---|
| Calls (Bash with sleep or a while/until loop, Monitor, ReadNotifications) | 187 | 681 |
| Tool time min | 121 | 375 |
| Idle wait that ended with an event of a poll loop or a Monitor, min | 854 | 158 |
| Idle wait that ended with a background check, min | 750 | 804 |
| Idle wait that ended with another background job, min | 322 | 352 |

Largest waits on Monitor events and other background jobs, by description (digits replaced by #):
| Project | Description or command (cut) | Wake-ups | Total min |
|---|---|---|---|
| orlan-claude | `[SYSTEM NOTIFICATION - NOT USER INPUT] This is an automated background` | 54 | 177 |
| orlan-claude | `until ! pgrep -f "b#.env" >/dev/null; do sleep #; done; tail -# /priva` | 1 | 82 |
| igrafx-trial | `Update runbook, then wait for load and post steps` | 1 | 68 |
| orlan-claude | `Run browser daemon in background` | 1 | 63 |
| igrafx-trial | `Wait for the full delta check to finish` | 1 | 60 |
| igrafx-trial | `Wait for the load and post steps to end or fail` | 1 | 55 |
| igrafx-trial | `Wait for the first five load stages and show their results` | 1 | 54 |
| orlan-claude | `Wait for the dev deploy to finish` | 4 | 53 |
| orlan-claude | `Wait for dev and check both fills` | 1 | 52 |
| agentic-lab | `Build the app image from a clean worktree of main` | 1 | 33 |
| orlan-claude | `Wait for bisect to finish` | 1 | 32 |
| orlan-claude | `Wait for the base backup to finish` | 1 | 31 |
| orlan-claude | `Deploy to dev, then prod, with checks` | 4 | 31 |
| orlan-claude | `Wait for the dev deploy and the chart fill` | 1 | 30 |

## 9. Idle human time

| Gap before a real user message | Messages | Hours | Last assistant text had a question mark in its last 200 characters |
|---|---|---|---|
| under 2 min | 141 | 1.8 | 45 |
| 2 to 15 min | 106 | 9.9 | 26 |
| 15 to 60 min | 38 | 20.5 | 8 |
| 1 to 8 h | 27 | 92.9 | 8 |
| over 8 h | 47 | 1296.4 | 12 |
| Total | 359 | 1421.6 | 99 |

| From a user message to the last event before the next user message | Value |
|---|---|
| Cycles | 357 |
| Median | 0.8 min |
| p75 | 13.3 min |
| p90 | 109.2 min |
| Max | 27.9 h |
| Total | 291.0 h |
| Cycles under 2 min | 210 |
| Cycles over 60 min | 52 |
| Hours in cycles over 60 min | 261.0 |

## 10. Stop hooks and pushes

A push is a "Stop hook feedback" message. The pushed turn runs from the push to the next stop or user message.

| Measure | Value |
|---|---|
| Stops (stop hook ran), main sessions | 1425 |
| Hook run time, exact sum of the hook durations, min | 20.9 |
| Pushes ("Stop hook feedback" messages) | 52 |
| Pushes per main session: median / max | 0 / 15 |
| Stops that ended in a push | 3.6% |

| Push reason | Count | Time in pushed turns min | Median min | Turns with no Edit/Write and no commit | Their time min | Turns with also no ticket move and no agent launch | Their time min | Text before the push had a question mark |
|---|---|---|---|---|---|---|---|---|
| Board has unblocked work | 28 | 28 | 0.5 | 14 | 6 | 11 | 4 | 10 |
| Background job past its timeout | 24 | 82 | 0.2 | 21 | 75 | 21 | 75 | 0 |

## 11. Git and board ceremony

| Item | Main calls | Main tool min | Sub calls | Sub tool min |
|---|---|---|---|---|
| `factory` commands (not help, not verify run) | 737 | 9.9 | 403 | 4.1 |
| git write commands (add, commit, push, ...) | 669 | 42.0 | 1045 | 22.4 |
| Model time that wrote those calls | - | 70.2 | - | 84.5 |
| Commits (`git commit` in a command) | 565 | - | 480 | - |
| Ticket moves | 518 | - | 49 | - |

Most used factory subcommands: `memory show` 268, `ticket move` 127, `ticket checks` 85, `verify run` 75, `ticket new` 70, `memory list` 66, `memory add` 63, `memory supersede` 57, `help` 55, `agent done` 42, `ticket show` 34, `agent start` 26, `report --ticket` 24, `ticket wait` 24.

### 11a. What "other shell commands" and "remote" hold (foreground tool time, top command heads)

| Class | Command head | Calls | Total min |
|---|---|---|---|
| bash_other | `sh scripts/round.sh` | 29 | 80 |
| bash_other | `S=scratchpad` | 439 | 66 |
| bash_other | `python3 -` | 358 | 50 |
| remote | `export` | 242 | 40 |
| bash_other | `mkdir` | 245 | 34 |
| remote | `ssh myvps` | 147 | 31 |
| bash_other | `for` | 375 | 23 |
| bash_other | `ls` | 357 | 19 |
| bash_other | `cat` | 423 | 16 |
| bash_other | `.promote.sh` | 11 | 15 |
| remote | `ssh -o` | 53 | 15 |
| bash_other | `.build-image.sh` | 3 | 15 |
| bash_other | `npx sst` | 25 | 14 |
| remote | `mkdir` | 46 | 14 |
| remote | `curl` | 146 | 12 |
| remote | `cat` | 121 | 11 |

## 12. Context compactions

| Measure | Value |
|---|---|
| Compactions | 34 |
| In main sessions / in subagents | 34 / 0 |
| Trigger | 33 automatic, 1 manual |
| Compaction run time (exact, from the event): median / total | 48 s / 27.7 min |
| Tokens before compaction: median | 294790 |
| Read and search calls after a compaction and before the next edit or user message: median / total | 0.0 / 64 |
| Time in those read calls (tool + model): median / total | 0.0 min / 1.8 min |

## 13. Tickets

Ticket ids repeat between projects, so the key is project + id.

Tickets seen: 326 (ticket ids in `factory ticket move` commands or in one-ticket subagent briefs). With an in-progress move and a later in-review or done move: 179. With measured work buckets: 251 (210 from subagent transcripts, 41 from the main session interval).

| Per ticket | Count | Median | p90 | Max |
|---|---|---|---|---|
| Wall time, in-progress to in-review or done (includes idle and night) | 179 | 24 min | 85 min | 13.9 h |
| Working time in the builder transcript (no idle, no stall) | 251 | 23 min | 66 min | 7.3 h |
| Same, tickets built by a subagent only | 210 | 26 min | 69 min | - |
| Time in-review to done | 38 | 88 min | 2384 min | - |
| Time to first edit | 245 | 3.2 min | 7.5 min | - |
| Check commands | 251 | 17 | 38 | 100 |

### 13a. Median share of each bucket in the working time of a ticket

Tickets built by a subagent (n = 210):
| Bucket | Median share | Mean share | p90 share |
|---|---|---|---|
| Model: thinking and wait for first output | 26.3% | 25.7% | 38.2% |
| Model: writing text to the user | 1.6% | 2.1% | 3.3% |
| Model: response stopped, was cut off and written again | 0.0% | 2.3% | 7.0% |
| Read and search | 7.7% | 8.6% | 13.4% |
| Edit and write files | 10.4% | 12.4% | 23.7% |
| Checks in the foreground | 19.5% | 22.9% | 46.8% |
| Sleep and poll calls | 0.1% | 3.2% | 9.8% |
| Git and board ceremony | 0.9% | 1.3% | 2.6% |
| Remote and network commands | 0.2% | 2.0% | 6.8% |
| Other shell commands | 5.0% | 7.8% | 17.7% |
| Wait: background checks | 0.0% | 8.6% | 32.3% |
| Wait: other background jobs | 0.0% | 1.6% | 0.0% |

Tickets built in the main session (n = 41):
| Bucket | Median share | Mean share | p90 share |
|---|---|---|---|
| Model: thinking and wait for first output | 9.5% | 12.2% | 29.0% |
| Model: writing text to the user | 0.6% | 1.2% | 2.8% |
| Read and search | 1.7% | 3.1% | 10.0% |
| Edit and write files | 2.1% | 6.6% | 15.7% |
| Checks in the foreground | 6.2% | 21.7% | 70.0% |
| Git and board ceremony | 1.4% | 5.9% | 12.6% |
| Remote and network commands | 0.0% | 3.4% | 4.0% |
| Other shell commands | 1.8% | 7.6% | 17.8% |
| Other tools | 0.0% | 1.2% | 2.4% |
| Wait: subagents | 0.0% | 26.8% | 86.1% |
| Wait: background checks | 0.0% | 2.2% | 0.0% |
| Wait: poll loop or Monitor | 0.0% | 4.7% | 1.3% |
| Wait: other background jobs | 0.0% | 2.0% | 0.0% |

### 13b. Rework

| Measure | Value |
|---|---|
| Tickets with measured work buckets | 251 |
| Tickets with at least 1 check that ended with an exit code not 0 | 133 (53%) |
| Tickets with at least 1 check with an exit code not 0 or failure text in the output | 216 (86%) |
| Tickets where a check command with exit code not 0 later ran green | 95 |
| Checks with exit code not 0 per ticket: median / p90 / max | 1 / 3 / 6 |
| Check re-runs with no edit between, per ticket: median / p90 | 1 / 4 |
| Tickets moved back to in-progress after in-review or done | 5 of 300 with moves |
| Tickets built by more than 1 build subagent | 12 |
| Verify, review, critic or audit subagents (all) | 121 |
| Of these, with exactly one ticket id in the brief | 25 |
| Tickets with such a subagent | 22 |
| Rounds per such ticket: 1 / 2 / 3 or more | 19 / 3 / 0 |
| Time of one verify round (span): median / p90 / total | 4.6 min / 44.1 min / 43.0 h |

### 13c. The 5 slowest tickets by working time

| Project | Ticket | Source | Working min | Wall min (moves) | Builder span min | Checks | Failed | Re-runs | Verify agents | Build agents | Reopened | Idle or stall min | Largest buckets |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| agentic-lab | B348 | sub | 438 | - | 907 | 19 | 2 | 2 | 0 | 1 | 0 | 470 | Model: response stopped, was cut off and written again 135 min, Model: thinking and wait for first output 134 min, Edit and write files 70 min |
| agentic-lab | B349 | sub | 364 | - | 451 | 25 | 3 | 2 | 0 | 1 | 0 | 87 | Model: thinking and wait for first output 178 min, Model: response stopped, was cut off and written again 112 min, Model: writing text to the user 34 min |
| agentic-lab | C090 | sub | 277 | - | 951 | 19 | 1 | 1 | 0 | 1 | 0 | 674 | Model: response stopped, was cut off and written again 89 min, Model: thinking and wait for first output 76 min |
| igrafx-trial | F163 | main | 267 | 499 | - | 7 | 0 | 0 | 0 | 0 | 0 | 232 | Wait: poll loop or Monitor 211 min, Remote and network commands 19 min, Other shell commands 14 min |
| orlan-claude | B105 | sub | 166 | - | 170 | 21 | 1 | 1 | 0 | 1 | 0 | 4 | API errors and retries 111 min, Checks in the foreground 30 min, Model: thinking and wait for first output 11 min, Model: response stopped, was cut off and written again 4 min |

## 14. Tokens

Input tokens of a call = fresh input + cache write + cache read.

| Measure | Main sessions | Subagents |
|---|---|---|
| Transcripts with a first usage record in the window | 28 | 419 |
| Input tokens of the first model call (fresh + cache write + cache read): mean | 62166 | 45477 |
| Same: median | 61946 | 48740 |
| Context per model call: median | 237720 | 182874 |
| Context per model call: p90 | 604677 | 384922 |
| Model calls | 8888 | 40374 |
| Fresh input tokens (millions) | 0.0 | 0.1 |
| Cache write tokens (millions) | 32.3 | 175.1 |
| Cache read tokens (millions) | 2599.6 | 8301.0 |
| Output tokens (millions) | 5.2 | 27.6 |

Biggest single tool results (characters; about 4 characters per token):
| Characters | Class | Tool | Project | In subagent | Call (cut) |
|---|---|---|---|---|---|
| 72114 | read | Read | orlan-claude | yes | `/Users/alihussain/Documents/Projects/orlan-claude/.claude/worktrees/agent-a4d0f533c1d2f9175/apps/web/src/slide` |
| 61050 | read | Read | agentic-lab | yes | `/Users/alihussain/.claude-work/projects/-Users-alihussain-Documents-Projects-Agentic-lab/4a0ddc5c-54a9-4a9f-9c` |
| 60347 | read | Read | madhoobing-harness | yes | `/Users/alihussain/Documents/Projects/Madhoobing-harness/madhoob-harness/bin/factory.mjs` |
| 60215 | read | Read | orlan-claude | yes | `/Users/alihussain/Documents/Projects/orlan-claude/.claude/worktrees/agent-a261db458f7bccccb/apps/web/src/topic` |
| 58838 | read | Read | orlan-claude | yes | `/Users/alihussain/Documents/Projects/orlan-claude/.claude/worktrees/agent-aa95c3e166ec68e98/apps/api/src/mcp.t` |
| 56221 | read | Read | orlan-claude | yes | `/Users/alihussain/Documents/Projects/orlan-claude/.claude/worktrees/agent-a25e806f1ebb780d7/.factory/artifacts` |
| 55251 | read | Read | orlan-claude | yes | `/Users/alihussain/.claude/projects/-Users-alihussain-Documents-Projects-orlan-claude/b1e07c6f-ff23-49ff-abfd-f` |
| 54597 | read | Read | igrafx-trial | yes | `/Users/alihussain/Documents/Projects/igrafx-trial/src/components/agent-drawer.tsx` |
| 53872 | read | Read | orlan-claude | yes | `/Users/alihussain/Documents/Projects/orlan-claude/.claude/worktrees/agent-a0e05a985abb8e1e9/apps/api/src/mcp.t` |
| 53836 | read | Read | orlan-claude | yes | `/Users/alihussain/Documents/Projects/orlan-claude/.claude/worktrees/agent-a9760b6a720eb2aa1/apps/web/src/slide` |
| 52461 | read | Read | agentic-lab | yes | `/Users/alihussain/Documents/Projects/Agentic-lab/skills/beyon-slides-neat/scripts/neat.py` |
| 52058 | read | Read | orlan-claude | yes | `/Users/alihussain/Documents/Projects/orlan-claude/.claude/worktrees/agent-a75697ecbf7ff71a0/apps/api/src/inbox` |

Tool result characters by class:
| Class | Results | Characters (millions) | Mean characters |
|---|---|---|---|
| read | 23264 | 62.9 | 2705 |
| bash_other | 8174 | 11.4 | 1396 |
| check | 5889 | 3.8 | 653 |
| factory | 1143 | 2.2 | 1962 |
| edit_shell | 3457 | 2.1 | 617 |
| remote | 2252 | 1.9 | 866 |
| git | 1728 | 1.4 | 827 |
| web | 282 | 1.1 | 4035 |
| edit | 4586 | 0.9 | 198 |
| agent | 672 | 0.6 | 931 |
| sleep_poll | 868 | 0.5 | 576 |
| browser | 396 | 0.3 | 734 |
| check_heavy | 244 | 0.1 | 541 |
| ask_human | 51 | 0.0 | 470 |
| other_tool | 3 | 0.0 | 983 |

Cut-off responses: 94 (94 in subagents). Time from the last tool result to the cut-off notice: median 202 s, total 735 min.

Stalls: 66 gaps. The longest:
| Minutes | Bucket before reclassification | Project | In subagent | Start (UTC) |
|---|---|---|---|---|
| 1003 | bg_wait:mon_check | orlan-claude | no | 2026-11-10T16:22 |
| 797 | tool:bash_other | orlan-claude | yes | 2026-10-24T17:00 |
| 777 | model:thinking | orlan-claude | yes | 2026-10-21T17:28 |
| 228 | model:tool:edit | agentic-lab | yes | 2026-10-25T20:31 |
| 215 | bg_wait:remote | orlan-claude | no | 2026-11-05T11:13 |
| 109 | model:tool:read | agentic-lab | yes | 2026-10-26T04:41 |
| 95 | tool:bash_other | orlan-claude | yes | 2026-10-24T12:03 |
| 70 | model:text | agentic-lab | yes | 2026-10-26T13:46 |

## 15. Method

### What is exact and what is an estimate

Exact (read from fields in the transcripts or receipts):

- Event timestamps and all counts: tool calls, user messages, stops, pushes, compactions, agent launches, ticket moves, commits.
- Compaction run time and tokens before compaction (`compactMetadata`).
- Stop hook run time (`hookInfos[].durationMs`).
- Token numbers (`message.usage`, one record for each model call id).
- Heavy lock wait and check run time in section 6 (`lockWaitMs` and `checks[].durationMs` in `.factory/artifacts/verify-*.json` of the 4 main checkouts, receipts started on or after 2026-10-21).
- The size of a tool result in characters, as the transcript holds it.

Estimates:

- Every time bucket. The transcript has no duration for a model call or a tool call. I gave each gap between two events to the event that ends it. A gap that ends at an assistant event is model time. A gap that ends at a tool result is tool time of that tool. A gap that ends at a task notification is a wait for that background job. A gap that ends at a real user message is idle human time. With tool calls side by side, the time of the first result holds the shared wait.
- "Model: thinking and wait for first output" is the gap before a thinking block. It holds queue time and network time too.
- The class of each shell command (regexes below).
- Failed checks. Lower limit: the tool result has `is_error` (exit code not 0). A pipe to `tail` hides the exit code. Upper limit: `is_error` or this text in the output: `[1-9]\d* (failed|failing)`, `FAIL`, `error TS\d+`, `Exit code [1-9]`, `exit=[1-9]`, `[1-9]\d* errors?`, `npm ERR!`, `ELIFECYCLE`.
- Full suite or targeted: a test or e2e command is targeted when it has a positional argument after the runner, or one of `-t -k -g --grep --testNamePattern --project --filter --changed --related`.
- Re-run: the same check segments (redirections removed) ran before in the same transcript, with no Edit, Write, shell edit or agent completion between the two runs. An edit by a different agent in the same checkout is not visible.
- Stall: a model gap over 20 min, a foreground tool gap longer than its timeout plus 2 min (10 min when the call names no timeout), a wait over 120 min for a background job that is not an agent, or an API error that says the computer went to sleep. A stall is not working time.
- Ticket link. A ticket interval in a transcript runs from `factory ticket move <id> in-progress` to the move to in-review, done, cancelled or todo in the same transcript. A subagent transcript belongs to a ticket when its description, or the first 400 characters of its brief, names exactly 1 id of the form letter + 3 digits. The role is "verify" when the description or the first 250 characters of the brief match `blind|verif|critic|review|audit|red.?team|judge`.
- Real user message: `origin.kind == "human"`. Task notifications, hook feedback, compaction summaries, coordinator messages, image notes and reminders are not user messages.

### Command classes

A shell command is cut into simple commands at `;`, `&&`, `||`, `|`, `&` and line ends. Heredoc bodies and quoted strings are removed first. Prefixes `VAR=value`, `nice`, `timeout N`, `caffeinate`, `time`, `exec`, `env`, `do`, `then` are removed from each simple command. The class of the whole command is the first class in this order that any simple command has: heavy check, check, browser, sleep, git write, factory, then shell edit, remote, read, other.

```
heavy      ^(?:(?:\./|\S*/)?factory(?:\.mjs)?|node\s+\S*(?:factory|cli)\.mjs)\s+verify\s+run\b
factory    ^(?:(?:\./|\S*/)?factory(?:\.mjs)?|node\s+\S*(?:factory|cli)\.mjs)\s+[a-z]
fhelp      ^(?:(?:\./|\S*/)?factory(?:\.mjs)?|node\s+\S*(?:factory|cli)\.mjs)\s+help\b
check_pm   ^(?:npm|pnpm|yarn|bun|npx)\b(?!\s+(?:install|add|remove|dlx|i)\b)(?=.*\s(?:test|lint|typecheck|type-check|check|build|e2e|tsc|ci|vitest|jest|eslint|biome|prettier)(?::[\w:.-]+)?(?:\s|$)|.*\splaywright\s+test\b)
check_bin  ^(?:vitest|jest|pytest|tsc|eslint|ruff|mypy|biome)\b|^playwright\s+test\b|^node\s+(?:--[\w=.-]+\s+)*--test\b|^cargo\s+(?:test|build|check|clippy)\b|^go\s+(?:test|build|vet)\b|^make\s+(?:test|check|lint|build|e2e)\b|^python3?\s+-m\s+(?:pytest|unittest)\b|^xcodebuild\b|^docker\s+(?:compose\s+)?build\b|^swift\s+(?:build|test)\b|^turbo\s+run\b|^(?:next|vite)\s+build\b|^(?:(?:sh|bash)\s+)?\S*release-check\.sh\b
browser    ^(?:npx\s+(?:-y\s+)?)?playwright-cli\b
sleep      ^sleep\s+[\d$.]
gitw       ^git\s+(?:-C\s+\S+\s+)?(?:commit|add|push|tag|merge|rebase|stash|checkout|switch|branch|worktree|pull|fetch|reset|restore|rm|mv|cherry-pick|apply|revert)\b
gitr       ^git\s+(?:-C\s+\S+\s+)?(?:status|diff|log|show|blame|ls-files|rev-parse|grep|describe|remote)\b
remote     ^(?:ssh|scp|rsync|aws|vercel|gh|docker|kubectl|curl|wget)\s
sededit    ^(?:sed\s+(?:-E\s+)?-i|perl\s+-p?i)
read       ^(?:ls|cat|head|tail|grep|rg|find|sed\s+-n|wc|tree|awk|jq|stat|file|diff|which|pwd|echo|nl|cut|sort|du|true|cd|printf|test|\[)\b
```

- Shell edit: a `python` or `node` heredoc whose body writes a file (`open(..., "w")`, `.write(`, `write_text(`, `writeFileSync`), or `cat > file <<EOF` to a path that is not under a temp folder, or `sed -i` or `perl -pi`.
- Read: all simple commands are read commands, and no output goes to a file.
- Other tools: Read, Grep, Glob, Skill, ToolSearch are "read". Edit, Write, NotebookEdit are "edit". Monitor and ReadNotifications are "sleep and poll". Playwright MCP tools and `playwright-cli` are "browser QA".
- Check kind for each check command: `release-check.sh` is release. `biome|eslint|prettier|ruff|lint` is lint. `tsc|typecheck|mypy` is type. `playwright test|e2e|cypress` is e2e. `build` is build. `vitest|jest|pytest|unittest|test|--test` is test. A command with several check segments counts in each kind.
- A wait on a poll loop or a Monitor is "on a test or check run" when its description matches `e2e|test|spec|integration|check|lint|typecheck|verify|suite`, and "on a deploy or build" when it matches `deploy|build|image|promote|pilot|staging|release|push`. A wait whose description matches `feedback|annotat|lavish|plan page` is a wait for the user.

### Sample

All transcripts of the 4 projects with a change in the last 21 days, and in them all events on or after 2026-10-21 10:31 UTC. This is not a sample: it is every event in the window. Folders used: the project folders of orlan-claude, Agentic-lab, igrafx-trial and Madhoobing-harness under `~/.claude-work/projects/` and `~/.claude/projects/`, and the scratchpad folders of orlan-claude and Madhoobing-harness. Events with the same uuid in two files (forked sessions) count one time: 323 duplicates.

## 16. What I did not measure, and limits

- **Heavy queue wait from the transcripts.** The CLI prints "waiting for the heavy lock" to the output of the run. 167 of the 244 `factory verify run` commands ran in the background, and their output is not in the transcript. Section 6 uses the receipts on disk. Receipts written in an agent worktree that no longer exists are not counted, so the 221 min is a lower limit.
- **Laptop sleep.** A transcript does not record sleep. 14 API errors name it. The stall rule is my estimate of it. Idle time and waits under the stall limits can still hold sleep.
- **A question with unblocked work.** The transcript does not hold the board. I can see it only when the stop hook pushed: 10 cases. The 99 turns that ended with a question mark and were not pushed are counted, but I do not know if unblocked work existed.
- **Tickets from commit subjects.** I did not use commit subjects to find tickets. The moves and the subagent briefs gave 326 ids.
- **Tickets built by an agent with a brief for several tickets.** They have no bucket split. Their time is in the totals.
- **Verification rounds for each ticket.** Only 25 of the 121 verify subagents name exactly 1 ticket. The others check a milestone or several tickets.
- **The end of many background jobs.** 441 of 1,027 background shell jobs show an end notification. The others were stopped, were read with a poll loop, or are servers. Monitor durations are not measured.
- **Commands in quotes.** A check that runs in `bash -c "..."` or `ssh host "..."` is not a check in this study.
- **Time re-reading after a compaction.** I counted read calls from the compaction to the next edit or user message. A read after that point is not counted.
- **Causes.** The study shows where the time is. It does not show why a response was cut off, why a check is slow, or if a wait was needed.
- **Time zone.** All times are UTC.
