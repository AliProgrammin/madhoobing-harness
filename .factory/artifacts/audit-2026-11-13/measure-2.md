# Second measurement: the numbers of 12 Nov, measured again

Date: 2026-11-13. Window "after": 2026-11-12 12:00 UTC to 2026-11-13 13:11 UTC (25.2 h).
Read-only study. It changed no project. All times are UTC.

## Summary

**The sample is small.** In the window, only 3 harness projects had a real session:
docker-manged-agent (Forge), orlan-claude and Madhoobing-harness. The other 7 of the 9 projects
(Agentic-lab, igrafx-trial, beyonway-surf, atlas-platform, cg-dev, orlan-codex, my-marketing) had
no Claude Code session and no Codex session with a user. One Forge session holds 78% of the
agent work. Read each number as a signal from 1 to 3 sessions, not as a trend.

| Measure | 12 Nov (published) | 12 Nov (recomputed, same script as "after") | After (13 Nov) | Sample after | What it shows |
|---|---|---|---|---|---|
| Share of agent clock time with only 1 agent running | 69% | 67% (111 clock h, 376 agents) | 32% | 15.7 clock h, 75 agents, 3 projects | More agents run side by side. Real change, but 89% of it is one Forge session. |
| Same, Forge only, by version | - | - | v40: 21% (44 agents, 9.1 h); v41-42: 33% (15 agents, 4.0 h) | 1 session | Too small to separate v41-42 from v40. |
| Wait for the user: idle share of main session time | 83% | 82% (1,744 h) | 43% | 54 h, 3 sessions, 1 night | Not comparable: a 25 h window holds 1 night, 12 Nov held 21. |
| Wait for an answer to AskUserQuestion | 61.7 h (51 calls) | 61.7 h | 0.1 h | 60 human msgs | Fewer blocking questions. Too small to say more. |
| Wait for feedback on a plan page | 9.5 h | 9.9 h | 0.4 h | 60 human msgs | Too small to say. |
| Human messages after a gap over 1 h | 74 of 359 | 74 of 379 | 5 of 60 | 60 human msgs | Too small to say. |
| Corrections per 100 human messages (all projects) | 10.3 (30 days); 11.4 (11-09 to 11-11) | - | 26.7 (31 of 116) | 116 msgs, 8 project folders | Higher. One reader, a different reader from 12 Nov. See section 4. |
| Same, harness projects only | 10.7 orlan-claude, 12.7 docker-manged-agent, 8.2 Madhoobing-harness | - | 21.7 (13 of 60) | 60 msgs, 3 projects | Higher, but small. |
| Stop-hook pushes per 100 stops | 3.6 (52 of 1,425) | 3.7 (52 of 1,423) | 5.8 (16 of 276) | 16 pushes, 2 projects | More pushes per stop. Small. |
| Pushes that changed nothing (no edit, no commit in the pushed turn) | 35 of 52 (67%) | 35 of 52 (67%) | 13 of 16 (81%) | 16 pushes | Most pushes still change nothing. Small. |
| Record keeping: git write and board commands, share of working time | 1.5% (244 of 16,018 min) | 1.3% (264 of 20,759 min) | 3.3% (139 of 4,156 min) | 4,156 working min, 3 projects | Up. Forge 3.5%, Madhoobing-harness 3.4%, orlan-claude 1.5%. |
| Time to a first result in a new project | not measured | - | not measurable | 0 new projects | No harness project started in the window. |

**What changed for sure:** agents now run side by side much more often in Forge (one agent alone
for 21% to 33% of agent time, against 67% to 69% before). The user also told the agent "make sure
to spin subagents" at 18:39 on 12 Nov, before version 44. So the harness is not the only cause.

**What did not improve:** the correction rate, the share of pushes that change nothing, and the
time in record keeping. Each sample is too small to call a regression.

## 1. Coverage

| Project | Main session files with work | Probe files (no user) | Subagent transcripts | Human messages | Main span h | Subagent span h |
|---|---|---|---|---|---|---|
| docker-manged-agent | 2 (49b80a0b, 1d6487af) | 3 | 73 | 31 | 19.1 | 47.5 |
| Madhoobing-harness | 1 (347d217e) | 0 | 19 | 25 | 25.2 | 5.4 |
| orlan-claude | 1 (b4b079c3) | 0 | 0 | 4 | 10.1 | 0.0 |
| Agentic-lab, igrafx-trial, beyonway-surf, atlas-platform, cg-dev, orlan-codex, my-marketing | 0 | 0 | 0 | 0 | 0 | 0 |
| Total | 4 | 3 | 92 | 60 | 54.3 | 53.0 |

- Codex: 7 session files in the window. None has its folder in one of the 9 projects. 4 are
  `codex_exec` runs (scripted, no user) in `~/beyon-graphify` and `~/Documents/Projects`. 3 are
  Codex Desktop sessions in `~/Documents/Codex/`. The 12 Nov study did not read Codex. This one
  does not count them either.
- The corrections count (section 4) reads all Claude Code project folders, as the 12 Nov study
  did: 116 human messages in 8 folders.
- Harness version at the time of each event comes from the git history of `.factory/version` in
  each project. The 9 projects got version 39 at 17:13 (orlan-claude at 15:02), 40 at 18:29 on
  12 Nov, 41 at 06:12, 42 at 06:33 and 44 at 12:48 on 13 Nov. Before 39, Forge ran version 28 and
  orlan-claude ran version 33. Madhoobing-harness runs its own builds, about at the same times.

| Period (UTC) | Version in the 9 projects | Human msgs (3 projects) | Agents launched |
|---|---|---|---|
| 12 Nov 12:00 to 17:13 | 28 (Forge), 33 (orlan-claude) | 5 | 3 |
| 12 Nov 17:13 to 18:29 | 39 | 15 | 3 |
| 12 Nov 18:29 to 13 Nov 06:12 | 40 | 26 | 48 |
| 13 Nov 06:12 to 12:48 | 41 and 42 | 12 | 21 |
| 13 Nov 12:48 to 13:11 | 44 | 2 | 0 |

Version 44 had 23 minutes in the window. Nothing in this report measures version 43 or 44.

## 2. The script and its calibration

I did not find the script of the 12 Nov study. I wrote it again from section 15 of
`time-study.md`: the same rules for gaps, stalls, command classes and pushes. Then I ran it on the
old window (2026-10-21 10:31 to 2026-11-11 10:30, the same 4 projects) to check it.

| Check | Published 12 Nov | My script on the old window |
|---|---|---|
| Transcripts | 448 | 441 |
| Agent launches | 418 | 412 |
| Stops / pushes | 1,425 / 52 | 1,423 / 52 |
| Pushes: board / timeout | 28 / 24 | 28 / 24 |
| Pushed turns with no edit and no commit: board / timeout | 14 / 21 | 14 / 21 |
| Idle wait for the next user message | 1,450 h | 1,422 h |
| One agent alone, share of agent clock time | 69% | 67% |
| Git and board ceremony, share of working time | 1.5% | 1.3% |
| Parent waits on subagents, share of main working time | 61% | 35% |

The script matches on counts and pushes. It differs on the parent wait for subagents (35% against
61%). I compare that measure only with my own recomputed value. For the other rows the
"recomputed" column is the fair baseline.

## 3. Time measures

### 3a. Agents side by side

An agent runs from its launch to its first completion notice.

| Agents at the same time | 12 Nov recomputed: clock h | Share | After: clock h | Share |
|---|---|---|---|---|
| 1 | 74.4 | 67% | 5.1 | 32% |
| 2 | 25.5 | 23% | 4.5 | 28% |
| 3 | 7.0 | 6% | 2.8 | 18% |
| 4 | 1.6 | 1% | 2.6 | 16% |
| 5 or more | 2.8 | 2% | 0.8 | 5% |
| Mean agents at once | 1.50 | | 2.36 | |
| Agent run, median | 14.9 min | | 23.7 min | |

By project after: Forge 29% one agent (61 agents, 13.9 h), Madhoobing-harness 75% (14 agents,
3.2 h), orlan-claude ran no agent.

### 3b. Wait for the user

| Measure | 12 Nov recomputed | After | Sample after |
|---|---|---|---|
| Main session span | 1,744 h | 54.3 h | 3 sessions |
| Idle wait for the next user message | 1,422 h (82%) | 23.3 h (43%) | 60 msgs |
| Wait for an answer to AskUserQuestion | 61.7 h | 0.1 h | 60 msgs |
| Wait for feedback on a plan page | 9.9 h | 0.4 h | 60 msgs |
| Main working time | 213 h | 28.5 h | |
| Of that, parent waits on subagents | 74 h (35%) | 9.9 h (35%) | |

| Gap before a user message | 12 Nov: msgs | 12 Nov: h | After: msgs | After: h |
|---|---|---|---|---|
| under 2 min | 161 | 1.8 | 22 | 0.3 |
| 2 to 15 min | 106 | 9.9 | 25 | 2.3 |
| 15 to 60 min | 38 | 20.5 | 8 | 3.3 |
| 1 to 8 h | 27 | 92.9 | 4 | 8.7 |
| over 8 h | 47 | 1,297 | 1 | 8.8 |

The share of idle time depends on the window length (nights). The AskUserQuestion and page waits
fell, but 60 messages are too few to say more.

### 3c. Stop-hook pushes

| Push reason | 12 Nov | No edit, no commit | After | No edit, no commit |
|---|---|---|---|---|
| Board has unblocked work | 28 | 14 | 5 | 3 |
| Background job past its timeout | 24 | 21 | 9 | 8 |
| "Background work runs: ..." (new text of version 43 and 44) | - | - | 2 | 2 |
| Total | 52 | 35 (67%) | 16 | 13 (81%) |

| Period | Pushes | No edit, no commit |
|---|---|---|
| Before 39 | 1 | 0 |
| 40 | 8 | 7 |
| 41 and 42 | 5 | 4 |
| 44 | 2 | 2 |

The 2 pushes of version 44 came 2 times for the same background work in Forge. Both changed
nothing. 2 pushes are too few to judge the version 43 change "the stop hook lists ready work one
time".

### 3d. Record keeping

"Record keeping" is the 12 Nov bucket "git and board ceremony": git write commands and `factory`
commands (not help, not verify run), tool time plus the model time that wrote the call.

| Project | Working min | Git write min | Board min | Share |
|---|---|---|---|---|
| 12 Nov, 4 projects (recomputed) | 20,759 | 188 | 76 | 1.3% |
| After: docker-manged-agent | 3,256 | 98 | 16 | 3.5% |
| After: Madhoobing-harness | 579 | 10 | 10 | 3.4% |
| After: orlan-claude | 321 | 4 | 1 | 1.5% |
| After: total | 4,156 | 112 | 27 | 3.3% |

The rise is mostly git write time in Forge. The data does not show which git commands were slow.

### 3e. Time to a first result in a new project

Not measurable. No harness project started in the window. The only new git repository under
`~/Documents/Projects` is `beyon-slides-neat-dark` (first commit 12 Nov 19:06), with no harness
and no session folder. The 12 Nov study did not measure this either: the "6 of 10" in the plan was
an estimate.

## 4. Corrections

Method of `corrections-study.md`: human messages (`origin.kind = human`) in the main session
files of all Claude Code project folders, with the last assistant text before each. I read all
116 and classified each one. Same 16 failure modes.

| Folder | Harness | Human msgs | Corrections | Per 100 |
|---|---|---|---|---|
| docker-manged-agent | yes | 31 | 7 | 22.6 |
| Madhoobing-harness | yes | 25 | 5 | 20.0 |
| orlan-claude | yes | 4 | 1 | 25.0 |
| beyon-graphify | no | 20 | 9 | 45.0 |
| managed-madhoob-software | no | 20 | 6 | 30.0 |
| orbit | no | 9 | 2 | 22.2 |
| vividing-gsd | no | 6 | 1 | 16.7 |
| home folder | no | 1 | 0 | 0 |
| Total | | 116 | 31 | 26.7 |

| Mode | 12 Nov: 30 days, per 100 | 12 Nov: 11-09 to 11-11, per 100 | After: count | After: per 100 |
|---|---|---|---|---|
| Handed work to the human | 1.0 | 4.2 | 7 | 6.0 |
| Wrong assumption | 2.1 | 2.7 | 4 | 3.4 |
| Poor communication | 1.2 | 0.4 | 4 | 3.4 |
| Output quality or a defect the user found | 0.9 | 0.0 | 4 | 3.4 |
| Said done, was not | 1.7 | 0.8 | 3 | 2.6 |
| Waited for a go | 0.8 | 0.8 | 3 | 2.6 |
| Too slow, work in series | 0.4 | - | 2 | 1.7 |
| Did less than asked | 0.4 | - | 2 | 1.7 |
| Wrong tool | 0.3 | - | 2 | 1.7 |
| All | 10.3 | 11.4 | 31 | 26.7 |

Harness projects by period (13 corrections in 60 messages): before 39: 1 of 5; 39: 5 of 15;
40: 3 of 26; 41 and 42: 4 of 12; 44: 0 of 2. Too small to say.

Examples (the user's words):

| Words | Folder, version | Mode |
|---|---|---|
| "man u can test with playwright cli headless" | orlan-claude, 33 | Handed work |
| "man it should run as claude code u know it calls subagents and so on" | docker-manged-agent, 39 | Wrong assumption |
| "where is the plan?" (the agent asked for a "go" in the chat, page optional) | docker-manged-agent, 39 | Waited for a go |
| "why is it happenign ? the agent sitll stops" | Madhoobing-harness, 40 | Said done, was not |
| "is there other work that we can do while that is working? or it has to be sequentional?" | docker-manged-agent, 42 | Work in series |
| "what about the things i told u to investigate? can u add them to the plan ?" | Madhoobing-harness, 42 | Did less |
| "open the htmls" | beyon-graphify, none | Handed work |
| "man if it is a quesiton i cannot copy it to my laptop?" | managed-madhoob-software, none | Defect, asked 3 times |

Side signals:

| Signal | 12 Nov | After |
|---|---|---|
| Status questions ("is it still running", "how are we doing") | 65 of 1,627 (4.0 per 100) | 14 of 116 (12.1 per 100) |
| Last assistant text asks for a go or a choice | 22% | 36% (40 of 111); harness 46%, others 26% |
| Last assistant text asks the human to do a step | 10% | 23% (26 of 111); harness 16%, others 31% |

The two last rows use my own pattern, not the 12 Nov pattern. Compare them with care.

Two facts outside the window, found on the way:
- On 12 Nov at 10:25, before the window, a Forge session got 45 "continue" messages in one minute
  after a terminal restore. The messages did not come from the user.
- "Use the headless browser, do not ask me" was a correction in Forge (11 Nov) and again in
  orlan-claude (12 Nov 14:23, version 33). After version 39 it did not come again in the window.

## 5. Limits

- The sample: 3 projects, 4 sessions with work, 60 harness messages, 23 minutes of version 44.
  One Forge session drives most numbers. The user in that session asked for more agents. Do not
  read any "after" number as an effect of one version.
- Corrections: one reader, one pass, and not the reader of 12 Nov. I counted defects that the user
  found in a product the agent built (Forge, Madhoob) as "quality". The 12 Nov study likely did the
  same, but I cannot check. The rate can be high because of the reader, not the agents.
- Two 12 Nov measures do not match my script: the parent wait on subagents (61% against 35%) and
  the cause is not known. I compare it only with my recomputed value.
- Idle time depends on nights. The window has 1 night; the 12 Nov window had 21.
- Codex sessions are not in the time or corrections numbers, as on 12 Nov.
- The time buckets are estimates (gap rules), as on 12 Nov.

Scripts: `/private/tmp/claude-501/measure-6/` (`timestudy.py`, `analyze.py`, `byver.py`,
`humans.py`, `inventory.py`).
