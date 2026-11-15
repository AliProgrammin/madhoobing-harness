# Interactions study: where the user's time and patience go

Date: 2026-11-15. Window: 2026-11-05 00:00 to 2026-11-15 23:59 UTC (11 days).
Read-only study. It changed no project. All times are UTC. One reader, one pass.
Scripts and data: `/private/tmp/claude-501/measure-8/` (`extract.py`, `msgs.json`, `cls.txt`,
`idle.txt`, `final.json`).

## Summary

- **540 human messages in 5 harness projects**, 22 main sessions. Forge (docker-manged-agent)
  gives 276 of them (51%). atlas-platform, cg-dev, orlan-codex, beyonway-surf and my-marketing
  have no human message in the window.
- **192 of 540 messages (36%) are friction.** The 4 largest friction classes are about the state
  of the work, not about its quality: login and access chores (55), status questions (43), "where
  is it / how do I try it" (29) and lost plans or pages (15). Real corrections are only 8.
- **Idle time:** the user came back after a gap of over 30 minutes 64 times (635 idle hours,
  nights included). In 37 of the 64 returns (332 h) an agent question waited. In 14 (240 h) the
  goal was finished. Background work ran in only 2 (1.4 h).
- **The user typed one standing rule 12 times:** "do not wait for me, get the job done". The
  agreement already holds it, but only after the handoff line. "Use subagents" came 5 times and
  "test it yourself" came 4 times. Both rules are in every `AGENTS.md`.
- **The data supports the `desk/` design.** The user asked for it in his own words ("i want a
  place i can look at that will show what is waiting for me"). The desk can answer up to 142 of
  the 192 friction messages, but only if it holds 4 kinds of item. See section 6.

## 1. Data and method

| Source of a human message | Count | Note |
|---|---|---|
| `user` entry with `origin.kind = human` | 426 | the filter of the earlier studies |
| `queued_command` attachment with `origin.kind = human` | 57 | text typed while the agent worked. **The earlier studies missed these.** |
| `sdk-cli` user text without origin | 6 | 6 questions about the ALB in 3 small Forge sessions on 13 Nov |
| AskUserQuestion answer (tool result) | 51 | counted as "answer to an agent question" |
| Total after clean-up | 540 | |

Removed: 6 copies of the same message at the same minute (the same text in two places in a
transcript); 1 burst of "continue" in 1 second steps after a terminal restore (12 Nov 10:25, not
the user, as `measure-2.md` found); 1 "herdr crashed ... then continue" prompt that the terminal
app sent. Compaction summaries, hook text, task notifications, `[Request interrupted]` and empty
slash commands are not human messages.

Each message has one class. A message that does two things gets the class of its main need. Secret
values are replaced with [hidden]. I did not copy personal contact data that the user typed.

Projects and sessions with human messages: Forge 276 (9 sessions), Madhoobing-harness 100 (2),
Agentic-lab 74 (6), orlan-claude 70 (3), igrafx-trial 20 (2).

## 2. Classification of every human message

I added two classes: "question about the product or a concept" (the user learns, for example
"what is ECS?") and "did not understand the agent message" (the user asks what the agent's own
words mean). I do not count the first class as friction. It is the user's own learning and the
harness cannot remove it. I count the second class as friction.

| Class | Total | Share | Forge | Madhoobing-harness | Agentic-lab | orlan-claude | igrafx-trial |
|---|---|---|---|---|---|---|---|
| New work request | 165 | 31% | 53 | 61 | 18 | 27 | 6 |
| Answer to an agent question | 92 | 17% | 33 | 13 | 17 | 20 | 9 |
| Question about the product or a concept (new) | 91 | 17% | 54 | 8 | 28 | 0 | 1 |
| Login or access chore the agent asked for | 55 | 10% | 46 | 1 | 1 | 7 | 0 |
| Status question | 43 | 8% | 32 | 2 | 4 | 5 | 0 |
| Where is the result, how to test or run it | 29 | 5% | 26 | 0 | 0 | 0 | 3 |
| Plan, page or mock lost or not seen | 15 | 3% | 7 | 5 | 0 | 2 | 1 |
| Repeated instruction (standing rule) | 14 | 3% | 9 | 0 | 2 | 3 | 0 |
| Why stopped, or continue | 11 | 2% | 6 | 4 | 1 | 0 | 0 |
| Did not understand the agent message (new) | 11 | 2% | 5 | 1 | 2 | 3 | 0 |
| Correction of the agent | 8 | 1% | 4 | 1 | 1 | 2 | 0 |
| Machine trouble (processes, heat, network) | 5 | 1% | 1 | 3 | 0 | 1 | 0 |
| Other | 1 | 0% | 0 | 1 | 0 | 0 | 0 |
| All | 540 | 100% | 276 | 100 | 74 | 70 | 20 |

Friction (all classes except new work, answers and concept questions): 192 of 540. By project:
Forge 136 of 276 (49%), orlan-claude 23 of 70 (33%), Madhoobing-harness 18 of 100 (18%),
Agentic-lab 11 of 74 (15%), igrafx-trial 4 of 20 (too small to say).

Notes:
- "Correction" is low (8) because this study puts "did less than asked", "handed work to the
  human" and "waited for a go" into their own classes (repeated instruction, chore, plan lost).
  Do not compare the 8 with the correction rates of `measure-2.md` and `measure-3.md`.
- 5 of the 11 "why stopped / continue" messages follow an API error or a usage limit. The harness
  cannot remove them.
- Sub-types of the login and access chores (55): AWS login 21, GitHub token, app or secret 18,
  domain and contact form 5, macOS permission for cmux or herdr 5, app set-up steps ("admin
  done") 4, other 2.
- Sub-types of the status questions (43): progress, done or left 30, time estimate ("by what
  time", "how long") 10, "what do you need from me" 3.
- When the user typed them: of the 55 chores, 33 came while the agent worked (queued or under
  2 minutes); of the 29 "where is it", 18; of the 43 status questions, 17. Most of this friction
  happens while the user sits at the keyboard, not after a return.

## 3. The 5 largest friction classes

### 3.1 Login or access chore (55)

| Quote | Where, when | What came before |
|---|---|---|
| "done aws log in lets cont" | Agentic-lab, 9 Nov 06:47 | The agent stopped at night. A release waited on an expired AWS session. Gap 7.5 h. |
| "what is admin done?" | Forge, 11 Nov 10:22, and again 14:49: "what is admin done? and what is choice of teams or slack>" | The agent wrote "Waiting on you: "admin done" on Jira-lite" three times without a meaning. |
| "forge secret set GITHUB_CI_TOKEN zsh: command not found: forge" | Forge, 11 Nov 09:55 | The agent gave a command that did not run on the user's shell. |

Cause: **missing information**. The agent does not check how long a credential stays valid before
a long or night run, and it hands chores out one at a time (GitHub token: 9 messages in 20 minutes
on 11 Nov). The "admin done" case: **the agent broke a rule** ("Explain each new name once"). The
"command not found" case: **the agent broke a rule** ("Run a command yourself before you give it
to the user").

### 3.2 Status question (43)

| Quote | Where, when | What came before |
|---|---|---|
| "how are we doing ?" | Forge, 13 Nov 05:07 | "One agent runs: it fixes the secret rule, ships it ..." Gap 18 min. |
| "by what time we will be done?" | Forge, 11 Nov 10:51 | A long report that ends "Still running: F022, F017 and the Jira-lite fix run". No time. |
| "did we finish it all?" | Forge, 15 Nov 07:44 | The agent stopped 6.3 h before with 50 open tickets. The stop hook said "Waiting on background work: Keep the k3s tunnel open ... No other action is needed." |

Cause: **missing information**. No place shows live / running / left / time in one look. The
agent's reports are long, and they bury it. For time estimates **the rule does not exist**: the
board has hour estimates (the agent quoted "about 77 hours for all 50 open tickets"), but no rule
or command turns them into "done by". The 15 Nov case: **wrong signal from the harness** (version
51 changed this; see recommendation 5).

### 3.3 Where is the result, how to test or run it (29, 26 in Forge)

| Quote | Where, when | What came before |
|---|---|---|
| "is the solution reached somewher i can test it ? or" | Forge, 13 Nov 18:28 | A long answer about CPU and build options. The user then sent it to the harness session as "this is also a painpoint". |
| "how do i run the agent in cli?" | Forge, 13 Nov 18:59 | An answer about worker slots. |
| "can i try openrouter models now? or not yet?" | Forge, 14 Nov 15:40 | "I deploy the gateway change when the agent finishes." |

Cause: **missing information**. The rule "When a feature is ready, tell the user at once where it
is and how to try it" exists (version 47 and later). It acts once, inside one report. Nothing
keeps a list of what the user can try now. 4 of the 29 were about the live demo passcode and
sign-in on igrafx-trial.

### 3.4 Plan, page or mock lost or not seen (15)

| Quote | Where, when | What came before |
|---|---|---|
| "where is the plan?" | Forge, 12 Nov 18:09 | "Say "go" and I start milestone 1 ... If you want, I can show the plan as a page." |
| "cam u opne the plan" | Madhoobing-harness, 12 Nov 08:07 | The agent named a page on a localhost port, after a 1 h gap. |
| "is ther a plan that has all of these questions?" | Madhoobing-harness, 10 Nov 05:57 | Three open questions in the chat, others on a page and on the board. Gap 12.3 h. |

Cause: the first case: **the agent broke a rule** (the plan goes to a page before a "go"). The
other cases: **wrong signal from the harness**. A page lives on a local server that stops, and the
questions sit in three places (chat, page, board).

### 3.5 Repeated instruction (14; full count of each rule in section 5)

| Quote | Where, when | What came before |
|---|---|---|
| "aight get the things done, everything and u decide don't stop for me, and wait on eks" | Forge, 12 Nov 19:16 | The agent had stopped for a "yes" before. |
| "keep working and will catchup in the morning , don't ask me" | Forge, 13 Nov 19:04 | The user leaves for the night. |
| "why u cannot test this with playwright ? why do u need me/" | Forge, 11 Nov 14:53 | The agent asked the user to click through the Jira-lite set-up in a browser. |

Cause: the rule exists. "Do not wait" applies only "after the handoff line", and the user's
"I go to sleep" is not a handoff line. So **the rule has a gap**. "Test it yourself": **the agent
broke a rule** ("try your own tools ... the headless browser").

## 4. Time: what the user came back to

A return is a human message (or an AskUserQuestion answer) more than 30 minutes after the last
event of the session. For an AskUserQuestion answer the gap starts at the question. I read the
last agent text and the stop-hook output before each of the 64 returns.

| State before the return | Returns | Idle h (all) | Returns of 8 h or less | Idle h (8 h or less) | Median gap h |
|---|---|---|---|---|---|
| Agent asked something (question, approval, page) | 37 | 331.8 | 21 | 47.0 | 3.9 |
| Agent finished the goal | 14 | 240.1 | 6 | 12.7 | 19.7 |
| Agent waits on a login or access chore | 5 | 33.8 | 3 | 12.9 | 7.5 |
| API error or usage limit | 3 | 15.4 | 2 | 2.4 | 1.3 |
| Agent stopped with free work | 3 | 12.9 | 3 | 12.9 | 3.9 |
| Background work ran | 2 | 1.4 | 2 | 1.4 | 0.9 |
| All | 64 | 635.4 | 37 | 89.3 | |

- Returns over 8 h are mostly nights and weekends. The "8 h or less" columns are the fairer view
  of the time lost in a working day.
- Of the 37 "agent asked" returns: 18 in Madhoobing-harness, 8 in orlan-claude, 6 in Agentic-lab,
  4 in igrafx-trial, 1 in Forge. 14 of the 37 asked to install the app or to roll out a version.
  12 pointed to a page. 9 named a default or a recommendation and still stopped. 8 were
  AskUserQuestion calls (two of them waited overnight in igrafx-trial: 17.8 h and 13.1 h).
- The 5 "login chore" returns: 4 in Forge, 1 in Agentic-lab. The agent wrote "I stop here until
  you log in" or "After you sign in, I continue".
- The 3 "free work" returns: Forge 15 Nov 01:22 and 07:46 (both in `measure-3.md` 6c) and
  Agentic-lab 14 Nov 08:47 ("It needs no answer from you. I write the plan page ... next", then the
  turn ended).
- Background work: the per-session count of open background jobs in my script is not reliable
  (jobs without a completion notice stay open). I classified the state from the agent's words and
  the stop-hook text, not from that count.

## 5. Repeated instructions

A rule counts when the user typed it as an instruction to an agent. Questions about the rule in
the harness project count apart, in the last column.

| Rule the user typed | Times | Where | In the current `AGENTS.md` (all 5 projects, version 51)? | Harness-project talk about it |
|---|---|---|---|---|
| Do not wait for me, keep going, get the job done, you decide | 12 | Forge 9, Agentic-lab 2, orlan-claude 1 | Yes: "After the handoff line, the user is gone. Do not stop to ask." and "When the user says "decide yourself", that holds for the rest of the session." Both since Forge's first harness (9 Nov). | - |
| Use subagents, work in parallel | 5 | Madhoobing-harness 3 (to the harness agent), Forge 2 | Yes, but in a narrow form: "Delegate only work that can run side by side". | 3 ("why it does not automatically use subagents") |
| Test it yourself (headless browser, CLI), do not hand it to me | 4 | Forge 3, orlan-claude 1 | Yes: "Before a step goes to the user, try your own tools: ... the headless browser". Forge since 12 Nov. | 1 |
| Use `/architecture-diagrams` for diagrams | 4 | Forge 2, Agentic-lab 1, Madhoobing-harness 1 | No (no file mentions it). | - |
| Make sure it works end to end, live in production | 3 | orlan-claude 2, igrafx-trial 1 | Yes: "Each feature you touch ships fully working, end to end" and "live only after a real form submit". | - |
| Do not disturb my running terminal sessions | 3 | Madhoobing-harness 3 (app installs) | Partly: "stops the containers and processes it started, but not a stack that other agents still use". Nothing about terminal sessions. | - |
| Do not build or test on my laptop, use the cloud, dev or staging | 3 | Forge 1, Madhoobing-harness 2 | Yes: "When the dev or staging environment can run it, run it there." Since 13 Nov. | - |
| Mocks need no "go" | 2 | orlan-claude 1, Madhoobing-harness 1 | Yes: "A mock is local and easy to undo. Build it at once, without approval." | - |
| Keep the codebase clean | 2 | Madhoobing-harness 2 | Partly (Surgical changes); no clean-up rule. | - |

All 5 rule files hold 6 of these 9 rules. The rules are there, and the agents still stop. More
words in `AGENTS.md` will not fix this.

Size check: `wc -c` of the current `AGENTS.md` gives 19,494 bytes in Forge and beyonway-surf,
19,858 in Agentic-lab, 19,978 in orlan-claude, 20,664 in Madhoobing-harness and 22,784 in
igrafx-trial. That is not the 17,491 bytes of the brief. The limit may count a different part of
the file. Check this before any rule change.

## 6. The `desk/` design: what the data says

**For:**
- The user asked for it in his own words (15 Nov 17:04): "i don't want notifcations i want a place
  i can look at that will show what is waiting for me".
- He asked the desk question in the chat many times: "which approvals do u need?", "what do u
  need from me?", "do u need me or i can go sleepe?", "is ther a plan that has all of these
  questions?".
- The largest idle state is "agent asked something" (37 returns, 47 h on working days). The
  questions sit in three places (chat, page, board), and the user meets them only when he comes
  back to that one terminal.
- Up to 142 of the 192 friction messages ask about something a desk can show: chores 55, status
  43, where to try 29, lost pages 15.

**Against, or risks:**
- 68 of those 142 came while the agent worked and the user sat at the keyboard. A desk helps
  there only if the agent also answers from it in one or two lines.
- Forge gives 136 of the 192 friction messages. The desk case rests mostly on one project with
  many AWS and GitHub chores. In the other projects the sample is small.
- A wrong item breaks trust. The user already saw "review" shown as "needs me" (15 Nov 17:06:
  "sometimes the review is seen as needs me which is not coorect yea?").
- A desk does not make a chore go away. AWS login (21 messages) still needs the user's hands.

**What the desk must hold to remove the measured friction:**

| Desk part | Removes | Content |
|---|---|---|
| One file per decision | "agent asked" idle (37 returns), lost questions | The question in one plain sentence, the default, when the agent takes the default, and what the agent does in the meantime. No code words ("admin done"). |
| One file per chore | chores 55, "login" idle (5 returns) | The exact command, which the agent ran first and saw fail only for the missing login. Why the agent needs it. All chores of a goal at once, put there before the user leaves or before a night run. |
| One file per thing to try | where is it 29 | The url or the command, the test account name (not the password), and "live on <environment>" or "not live yet". It stays until the user marks it seen. |
| One file per page | lost pages 15 | The file path of the plan or the mock under `.factory/`, never only a localhost port. |
| One status file | status 43 | Live now, running now (with the time left from the board hours), left, and the count of items that wait on the user. |
| Status line | all of the above | One count, for example "desk 3". It shows only items that need the user, never a review. |

## 7. Recommendations

Ranked by the friction they remove. Each one respects: no new hook, rules are guidelines, remove
or shorten before you add, the `AGENTS.md` limit, each project stands alone, no notifications.

1. **Build the desk, and let it replace text.** `./factory ask`, `./factory ticket wait` and the
   "ready to try" report write a desk file. `./factory desk` prints the status file and the items.
   The existing stop hook counts the items for its one line. In `AGENTS.md`, replace the bullets
   on batch questions, `ticket wait` and `factory ask` with one line ("Put each item that waits
   on the user on the desk with `./factory desk add`."). Targets: chores 55, status 43, where to
   try 29, lost pages 15, and the "agent asked" idle (37 returns, 332 h, 47 h on working days).
2. **Put the chores on the desk before the user leaves.** When the user says he leaves, or before
   a night run, the agent checks how long each credential stays valid (for AWS, read the expiry of
   the session) and puts all chores on the desk at once, each with a tested command. Fold this into
   the chore item of recommendation 1. Do not add a new section. Targets: AWS 21 and GitHub 18
   chore messages, and 5 returns (33.8 h) where the agent stopped "until you log in".
3. **Rewrite two rules the user keeps typing, and make them shorter.** (a) "After the handoff
   line" becomes "after the handoff line, or when the user says he leaves or "you decide"". Merge
   it with the "decide yourself" bullet into one bullet. (b) The subagent rule says what to do,
   not only the limit: "Give each independent ticket its own agent." Targets: "do not wait" typed
   12 times and "use subagents" typed 5 times.
4. **Make status one fixed block.** `./factory desk` (the status file) gives live / running / left
   / "done by" from the board's hour estimates. When the user asks for status, the agent pastes
   that block first. This replaces the general "Put the answer in the first line" for status
   answers. Targets: 43 status questions, of them 10 time estimates.
5. **Keep the stop-hook fix of version 51, and measure it.** Version 51 (B074) stops a server or
   tunnel from hiding the board. Also check that the hook pushes once when the only waits are desk
   items with a default and the board has free work. Target: 3 returns (12.9 h) with free work.
   Small. Measure it again before more change.
6. **Plans and mocks are files first.** The desk page item holds the file path. The agent never
   ends a turn with "say go" for a plan that has no page. This is already a rule, so do not add
   words: let the page item of the desk carry it. Target: 15 lost-page messages.

Not recommended: more rules about testing yourself, end to end or the laptop. Each is in the files
already (section 5). More words did not stop the repeats.

## 8. Limits

- One reader, one pass. The class of a mixed message is my judgement. The counts can move by a few
  per class with another reader.
- Forge gives 51% of the messages and 71% of the friction. Read the per-class numbers as mostly
  Forge numbers.
- The window holds many harness versions (28 to 51). I did not split the counts by version. Most
  rules in section 5 were in the files before the repeats.
- The idle states come from the agent's last words and the stop-hook text. The board state at that
  time was not read, so "agent asked" can hide some "free work" cases.
- Codex sessions and Claude Code folders outside the harness projects are not counted.
- No secret value is copied. One quoted command names a secret, not its value.
