# Harness updates from the talk "Proactive Agent Engineering"

Round 1 of about 1.

Source: Sydney Runkle, LangChain, AI Engineer, 29 minutes, published 2026-11-30. I read the
speaker's own article on the talk and the chapter list of the video. YouTube blocked the
subtitle download, so I did not read the questions and answers at the end word for word.

## What the talk says

- **Your attention is the limit.** When agents work on long goals, the person becomes the slow
  part. Each check-in costs attention.
- **Three triggers.** An agent starts from an event (a new pull request), from a schedule that
  the developer set (a nightly job), or from a schedule that the agent set (a follow-up tomorrow).
- **Memory has three sources.** Seed: what exists before the first run. Feedback: your answer to
  what the agent proposes. Outcomes: what occurs after the agent acts.
- **Memory needs upkeep.** Three problems: what is worth a record, when a record is out of date,
  and two records that say different things. A background job ("dreaming") reads the recent
  sessions and corrects the memory before the next run.
- **Useful silence.** An agent must not report what does not need you.
- **Built for review.** Each check-in must be fast to answer: one headline, then the detail.
- **Where you work.** The check-in comes to the place where you are, not to a page that you must
  remember to open.
- **Autonomy grows.** When you stop changing what the agent proposes, the agent can decide that
  topic alone.

## What exists today

| Topic of the talk | The harness today | Gap |
|---|---|---|
| Seed memory | The `adopt` skill reads old plans and decisions into the memory | None |
| Feedback into memory | The agent records each answered round as a decision | Corrections that you type in the chat are not collected |
| Outcomes | Check receipts and ticket evidence | Nothing measures your wait time or how often you take the recommended answer |
| Memory upkeep | `memory retire` and `memory supersede`, by hand | No job does it. The index of this project has 123 lines against a target of 120 |
| Useful silence | Reply rules: answer first, one report for each goal | Good. No change |
| Built for review | Plan review page with answer cards, and the Review tab | The tab does not sort "waits on you" first |
| Where you work | The Harness app and the terminal | No notification. On 2026-12-01 an agent waited 1 hour and 42 minutes before you saw it |
| Triggers | Only your prompt starts an agent | No schedule and no event |
| Autonomy grows | "Decide yourself" holds for one session | Nothing learns from your answers. In the last round you took the recommended answer in 11 of 16 questions |

## The recommendations

1. **Notify when an agent waits.** The app sends a macOS notification when an agent starts to
   wait on you, and one more after 30 minutes. Size: small. App only.
2. **Session review after each goal ("dreaming").** A new command reads the transcripts of the
   finished goal. It collects your corrections ("i just need 1 round"), the stops and the wait
   times. It writes proposals to one plan: memory lines to add, to merge and to retire, and
   harness changes. This is what I did by hand 2 times this week. Size: medium.
3. **Memory upkeep.** `memory add` warns when a decision with a similar title exists. A decision
   can carry a "check again on" date. The session review lists the decisions that are past the
   date. Size: small.
4. **Attention numbers in `factory status`.** Hours that agents waited on you, the number of
   questions for each goal, and the share of questions where you took the recommended answer.
   Size: small.
5. **Autonomy that grows.** When you take the recommended answer on a topic 3 times in
   sequence, the session review proposes a standing decision: "the agent decides this topic and
   tells you". You approve each one. Size: medium, needs items 2 and 4.
6. **"Waits on you" first in the Review tab.** The plan list gets 3 groups: waits on you,
   answered, no action. Size: small. App only.
7. **Schedules.** A nightly session review, and a morning brief of what each project finished
   and what waits on you. Size: large. It needs a process that starts agents without you.

I recommend items 1, 2, 3, 4 and 6 now, item 5 after 2 weeks of data, and item 7 as a goal of
its own.

## Risks

- **Item 2 reads your transcripts.** They stay on this Mac. The command sends nothing outside.
- **Item 5 lets agents decide more.** A wrong standing decision repeats. Each one needs your
  approval, and `memory retire` removes it.
- **Item 7 starts agents without you.** It can spend tokens during the night. It needs a budget
  limit before it is built.

:::question-multi
Scope: Which items do we build now?

- [ ] 1. Notify when an agent waits
- [ ] 2. Session review after each goal
- [ ] 3. Memory upkeep
- [ ] 4. Attention numbers in status
- [ ] 5. Autonomy that grows
- [ ] 6. "Waits on you" first in the Review tab
- [ ] 7. Schedules

Recommended: 1, 2, 3, 4 and 6
:::

:::question
Notification: Where does the notification go when an agent waits on you?

Today you must look at the app or the terminal to see a wait.

- [ ] macOS notification from the Harness app - works only when the app runs
- [ ] macOS notification and a message to your phone - needs a push service outside this Mac, and the text of the question leaves the Mac
- [ ] No notification - the app shows a badge only

Recommended: macOS notification from the Harness app - works only when the app runs
:::

:::question
Session review: What does the session review do with its findings?

- [ ] It writes a plan and you answer - nothing changes without your answer
- [ ] It changes the memory at once and tells you - faster, but a wrong merge can remove a decision from the index
- [ ] It changes only duplicates and expired decisions at once, and puts the rest in a plan - less to answer, small risk

Recommended: It writes a plan and you answer - nothing changes without your answer
:::

:::question
When: When does the session review run?

- [ ] When a goal ends - the agent of that session runs it before its last report
- [ ] Only when you ask - you type one command
- [ ] Each night for each project - needs item 7

Recommended: When a goal ends - the agent of that session runs it before its last report
:::

:::question
Next step: What do I do after this round?

- [ ] Build and continue - I build the selected items, then I continue with the next step of the board and do not ask
- [ ] Build, then stop - I build the selected items, then I stop and report
- [ ] Plan only - I write the tickets and stop. Nothing is built

Recommended: Build, then stop - I build the selected items, then I stop and report
:::
