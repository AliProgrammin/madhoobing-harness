# Session review, 2026-12-08: question cards, and what the Orlan mock session teaches

This session rebuilt the question cards (harness v97) and asked the 7 held questions again in the new
form. You also asked me to study your last 2 hours with the Orlan agent, and to find what a mock and
wireframe skill can learn from it. That study is part 2.

## Part 1 - What was built

- **A question card now gives you what you need to answer.** It leads with the question. Then it
  gives the context, what the agent tried, what occurs with no answer, real choices, and the agent's
  recommendation with its reason. You can press "Accept recommended". Live in this repo (harness v97),
  not rolled out to other projects yet.
- **The harness refuses a weak card.** A card with less than 12 words of context, a recommendation
  with no reason, or a question over 35 words does not go to you.
- **A risky card never answers itself.** Only a card with a safe default closes after 3 days. A yes-no,
  money, no-undo or limit card stays open until you answer.
- **The 7 old questions are on your question page again**, each with choices and a recommendation:
  http://127.0.0.1:4393

<details>
<summary>Code detail</summary>

- `madhoob-harness/src/11-questions-gate.mjs`: the gate codes `needs-context`, `needs-recommendation`,
  `question-too-long`, `unsafe-default`.
- `madhoob-harness/src/11-questions.mjs`: the card layout.
- Hints in 19 places (skills, hooks, CLI) now show `--context` and `--recommend`.
- `templates/basic/AGENTS.md`: the wait line names `--context`, `--option`, `--recommend`, `--tried`.
- Commits `e9f4105` and `d292b53`. Full suite and guard tests: exit 0, receipt
  `.factory/artifacts/verify-F152.json`. Release check: ok.

</details>

### What I did not check

- I did not roll v97 into the other projects or into the installed Harness app.
- I did not watch you answer a card on the new page. Only the headless browser used it.

## Part 2 - What to learn

### The Orlan mock session, 14:39 to 16:49

The Orlan agent (your second Claude account, project `orlan-claude`) designed the Orlan Mac app.
It tried two ways, one after the other. The second way worked.

| Time | What the agent did | Your answer |
|---|---|---|
| 14:41 - 15:35 (54 min) | Wrote 17 user stories and a 12-screen brief. Three agents made three full high-fidelity mocks (Claude A, Claude B, Gemini C), about 150-200 KB of HTML each. | "All the options are kinda the same, and they are too much. I want something like an AI agent on the side ... very simple ... organized by files and folders. Don't give the agents specialized requirements, give them my general pain points." |
| 16:31 - 16:32 (2 min) | Wireframe 1: gray boxes, 3 parts (folders, file, agent), 5 steps, 2 questions. | Yes. Note: "similar to VS Code but for Office", "like Plannotator on the side: annotations and AI", "run multiple things at the same time". You added 2 screenshots of the review page panel as the reference. |
| 16:36 - 16:37 (2 min) | Wireframe 2: tabs, parallel tasks, the Annotations and AI panel. | Yes. Note: "git history of Office changes, per slide or component or all ... we need to nail the user experience here". |
| 16:41 - 16:42 (2 min) | Wireframe 3: three options of ONE decision (history) in one file, keys A, B, C. | "A and C together. I like this." |
| 16:45 - 16:45 (2 min) | Wireframe 4: the last 4 screens in one round. | You locked 3. Your note removed the 4th: "no need for these ... I don't want distractions, inbox or notice or notifications". |
| 16:48 | The build plan from the locked screens. One ticket cancelled, 3 changed, 1 added. Each lock saved in memory at once (D273 to D277). | Waits for you. |

Four rounds of gray wireframes locked the whole app in about 18 minutes. The 54 minutes of full mocks
gave nothing that the build kept.

### Why the full mocks failed

1. **The brief was too complete.** The 12 screens came from the old plan: inbox, menu bar, notices.
   You later removed all three. A long spec draws the old feature list, not your problem.
2. **Three agents with one detailed brief make three similar answers.** The brief fixed the screens,
   the content and the day. Only the colors could differ. Your fix: give the makers your pain points.
3. **High fidelity hides the frame.** Polish asks "do you like the look?" before "is this the right
   shape?". You cannot answer the first question while the second is open.
4. **The design skill pushed it.** The agreement says "For UI or mocks, use impeccable", and that skill
   asks for "full commitment" and production-grade work. No step said: lock the frame first.

### Why the wireframes worked

1. **Gray boxes, low cost.** About 15 KB and 2 minutes for each round. You can throw one away.
2. **One decision for each round.** Frame, then the middle and the panel, then history, then the last
   screens. Each round locks before the next starts.
3. **Options of one decision side by side.** Wireframe 3 put A, B and C in one file. You compared and
   picked "A and C together".
4. **Your notes held the real answer.** Three times you picked "Yes" and the note added or removed a
   feature. The agent followed the note. Your deck-interview skill has the same rule: "The user's
   notes override the option they selected."
5. **You pointed at a tool you already use.** The two screenshots of the review page panel told more
   than any spec: "make the side panel like this".
6. **Each lock went to memory at once,** and the agent superseded the older decision and cancelled the
   stale ticket.
7. **The agent looked at its own screenshots before it showed you.** It found and fixed 2 to 3 defects
   in each round.

### What still went wrong in the rounds

- You opened each wireframe with a Terminal command (`open -a "Brave Browser" ...`), and the page
  showed PNG pictures. The grilling skill says the review page can show the live mock in place, from a
  picture line that points at the HTML file. The agent did not use it.
- A "Lock it?" question for a part that you did not want (menu bar, notices). A better first question:
  "Do you need this at all?"
- The Gemini maker lost its network in the middle of one long write, and retried for 30 minutes. The
  restart in smaller parts worked.

### The skill I propose: `wireframe-rounds`

Your deck-interview skill and this session have the same shape: a skeleton, then one part at a time,
lock, next, and the polished build only at the end. The skill puts that shape into the harness for
every app and screen.

<details>
<summary>Draft of the skill (about 60 lines when written)</summary>

```
name: wireframe-rounds
description: Design a new app or screen in short rounds of gray wireframes. Lock the frame,
  then one part per round, then build the full look from the locked frame. Use before a
  high-fidelity mock, for a new app, a new screen, or a redesign.

Round 0 - Pain points, not features
  - Write the user's pain points in their words (from memory, the request, earlier plans).
  - Ask once: "Which app that you use is closest to what you want?" Ask for a screenshot.
  - Do not copy an older feature list into the first wireframe.

Round 1 - The frame
  - One gray-box HTML file, under 20 KB: system font, no colors except one mark color.
  - Show only the main regions and one user story that runs through them, in steps (keys 1-N).
  - Ask at most 2 questions: "Is the frame right?" and the one biggest open choice.

Rounds 2..N - One decision per round
  - Keep the locked frame. Change only the part of this round.
  - When there are choices, put 2-3 options of THIS decision in one file (keys A, B, C).
  - Ask "Do you need this at all?" before "Lock it?" for each feature from an older plan.
  - Each question has a recommendation with its reason.
  - The user's note overrides the option the user picked.

Each round
  - Take a screenshot of each step, look at it, fix what is wrong, then show it.
  - Put the live HTML in the plan with a picture line, so the user clicks it on the review page.
  - Save each lock with ./factory memory add (supersede the older decision), and update
    or cancel the tickets it changes.

Last round - The full look
  - Only when every region is locked.
  - Give each maker agent: the pain points, the locked wireframes, the reference app.
    No long feature spec. Use the impeccable skill for the look.
  - Two or three makers in parallel, each with its own folder and its own direction.
  - Large writes go in parts, so a network break loses one part, not the page.
```

</details>

### Proposals

:::question
New skill: Do I add the `wireframe-rounds` skill to the harness, as drafted above?

Your Orlan session showed that gray wireframes in rounds locked the Mac app in 18 minutes, after 54
minutes of full mocks that you rejected. The skill makes every project start a new screen that way.
It ships in the next harness version.

- [ ] Yes - I write the skill from the draft and ship it in harness v98
- [ ] No - mocks stay as they are now

Recommended: Yes - I write the skill from the draft and ship it in harness v98
:::

:::question
Agreement line: Do I change step 3 of the work cycle so that the frame is locked in wireframes first?

The new step 3: "Lock the frame with gray wireframes first (wireframe-rounds), then make the look
with impeccable". Today step 3 says only "For UI or mocks, use impeccable", and that skill asks for full,
production-grade work at once. The agreement is at its byte limit (7998 bytes). The new line adds
about 60 bytes, so I raise the limit by that size and name the reason in the test.

- [ ] Yes - I change the line and raise the limit by the size of the line
- [ ] No - step 3 stays as it is, and the skill alone carries the rule

Recommended: Yes - I change the line and raise the limit by the size of the line
:::

:::question
Memory line: Do I add the decision that a new screen starts as gray wireframes in rounds?

The line: "A new screen starts as gray wireframes in rounds. The full look comes only after the frame
is locked. Mock makers get pain points, not a feature spec." This records why the harness works this way, with the Orlan session of 2026-12-08 as the evidence.
Type: decision.

- [ ] Yes - I add it with ./factory memory add --type decision
- [ ] No - no memory line

Recommended: Yes - I add it with ./factory memory add --type decision
:::

:::question
Retire D024: Do I retire the memory line "Design and discussion are separate surfaces"?

D024 (2026-08-05) says that a UI mock never shows on the plan review surface. Later decisions say the
opposite: the review page is the one place to review (D210), and the grilling skill puts each mock
inside the plan. The memory index has 142 lines, over its target of 120.

- [ ] Yes - I retire D024, because D210 and the grilling skill replace it
- [ ] No - D024 stays

Recommended: Yes - I retire D024, because D210 and the grilling skill replace it
:::
