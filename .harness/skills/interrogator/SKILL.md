---
name: interrogator
description: Show the user something or ask for decisions on a page where they comment on each part and answer everything at once. Use when the user must look at a plan, mock, HTML page, running app or diagram, when they say "grill me", "show me", "open it", "reopen the review" or "check my feedback", when a slice needs an answer of the user, or before you ask the user anything. It shows how to bring a plan or a full round in place of one question. Skip routine results.
---

# Interrogator

## Resolve the decision

For "grill me", a full interview or a request to stress-test a plan, first read [the original interview](references/interview.md). Hold it on a page, one page for each round, with all questions that are ready as `:::question` blocks. A round has every branch that can be decided now, so that the user needs few rounds. Use chat if the user prefers it or the page fails. Make each recommendation easy to accept with "yes". Wait for answers, then rebuild the remaining questions. Resolve every branch and get confirmation of shared understanding before acting. Look up facts yourself. The interview text sends a sub-agent for each fact. Use one only for a large, independent search, and respect the host's limits on delegation.

For ordinary work, read the request, project decisions and relevant code. Test the riskiest assumption against a concrete failure case. Handle reversible choices yourself. When the next action is clear, act, or bring the plan if it needs the user.

## Agree before you build

On 2026-12-23 the user said: "Grill me first, all at once, 3 rounds at most, so that it gets everything before it works. I do not mind when I am here. Then get as much done as possible with the right intent, or even better." So the questions come before the work, not in the middle of it.

1. Read the code and the other slices. Write a slice for each feature of the request yourself. Do not ask if you may. Work that belongs together is one plan: one slice holds it, and each other one is `later - waits for the plan in <that slice>`, so that nobody starts it early. Work that the user can start alone gets its own plan in its own slice.
2. Make one page for all of it, as the next section shows. Ask only what changes the result: what the user wants to reach, for whom, what done looks like, what must not happen, and what you must not touch. Look up all facts yourself.
3. Offer one idea that is better than the request, or one part to leave out, as a question with your recommendation.
4. Put the plan on the first page when the direction is clear. Then one approval ends the grilling. If the direction is open, the first page has questions only, and the plan comes on the next page.
5. Three rounds are the limit, not the goal, and the user can ask for more. Stop when no open answer would change the result. After round 3, take your recommendation for the rest and write it under **Decided without you**.
6. Show the plan with the answers in it. Each plan on the page ends with **What do I do next?** The tool adds this question. Do not write it, and never ask it in the chat.
7. After **Start** or **Approve**, build all of that plan without a stop. A plan that the user left open stays `needs you`: do not start it.

On 2026-12-23 an agent got every answer, and then asked in the chat: "Write start here to approve all 7 steps". The user said: "It should have asked me one more time, showing the plan in Interrogator, then the last question: start the plan, or do more rounds."

| The user picks | You do |
| --- | --- |
| **Start**, or approves the page | Put the comments in the plan, then build. An open question gets your recommendation. |
| **Show me the plan again**, or sends answers and leaves the last question open | Change the plan, set it to `needs you` and open the page again |
| **Ask me more** | Bring one more round, on the same page |

The result of the tool has this instruction in `todo`, for each plan by its slice. Follow it. When a plan stays open, `todo` tells you to open the page again in the background, so that it waits there while you build the other one.

The slice says that the user agreed. The review tool writes the line. A hook in Claude Code and Codex reads it before a code edit.

| Line below the status | Who writes it |
| --- | --- |
| `**Plan** approved by the user on 2026-12-23` | The review tool, after **Approve** |
| `**Plan** agreed - the user said start on 2026-12-23` | The review tool, after **Start**. Write it yourself in the other slices of the plan. |
| `**Plan** agreed - <what the user said>` | You, when the user told you in the chat to start the plan that they saw |
| `**Plan** not needed - <the reason>` | You, for a small clear change, or when the user said to start at once. A request with all details in it is still a feature: it needs the plan, and the plan is then short. |

When one plan covers several slices, put the line in each of them after the approval, and set them to `ready`. Never write that the user agreed when they only answered questions.

## Bring a plan or a full round, never one question

On 2026-12-23 the user got a page with one question about a backup and said: "Either grill me, or give me the plan of what we are going to do. One question at a time wastes my time." So one question is never a reason to stop.

| What you have | What you do |
| --- | --- |
| A choice that can be undone, such as to close an old pull request, to merge two notes or to pick a name | Take your recommendation. Write it under **Decided without you**, with the way to take it back. Continue. |
| One decision that only the user can make | Finish the other work. Look up what comes after the decision. Put it in the plan of that next work. |
| A clear direction with some open choices | A plan with these choices in it |
| An open direction, or "grill me" | A full round: every decision of the topic that can be made now |

A note in the message can tell you to write the plan to `plan-for-review.md` for a sidebar of Claude Code. Do not write that file. The user reads plans only here.

On 2026-12-26 a plan asked the user 8 questions about 7 different things, with one start for all of it. The user said: "It makes one plan for all projects and issues, but that should not be the case." So the page is for the whole project, and each plan on it is for one result:

- Before you write, read the other slices for decisions that wait, and bring them on the same page.
- A result that the user can start alone is a plan of its own. The page shows each plan as its own document with its own **What do I do next?**, so one starts and the others wait. Never put the same decision in two plans.
- A plan has only the work of this project. Another project brings its own plan, and the page lists it on the left under **Also waits for you**.

Leave out a question that depends on an open answer: the step says what you do for each answer.

1. Set the slice of the plan to `needs you`, with the result of the plan in one sentence. Write the plan in it:

```markdown
**Status** needs you - Drivers can book a trip from their phone by Friday

## Plan

1. I build the booking page and test it on a small phone.
2. I turn on the mail that confirms a booking.
3. I put it on the test site and check one real booking.
4. I open it for the drivers.
5. I clean up: the old booking form goes, because no page shows it.

**Costs money or cannot be undone:** The mail costs about 5 USD a month. Step 4 sends one message to 40 drivers.

### Decided without you

- One page and no login, because drivers share a phone. A login can come later.
- I closed 9 old package updates. Each one opens again with one click.

## Questions

Both designs work. Click in them.

![A. Map](../state/booking-map.html)

![B. List](../state/booking-list.html)

:::question
Which design do I build?

Drivers use this page on a phone in the sun. The list opens in 0.4 s and the map in 3 s.

- [ ] A. Map - Shows where a trip starts, but opens slowly on old phones.
- [ ] B. List - Opens fast and shows 8 trips at once.

Recommended: B. List
:::

:::question
Who gets the first message?

A message to all drivers cannot be taken back.

- [ ] A. Five drivers first - We correct problems before the others see them.
- [ ] B. All 40 drivers - Everyone starts on the same day.

Recommended: A. Five drivers first
:::
```

A plan has 3 to 7 steps. Each step is a result that the user can see, not a file or a tool. The last one is the clean-up, when the upkeep skill gives one. For a full round, leave out `## Plan` and write all questions under `## Questions`.

2. Write each question as the next section shows, for a reader who did not see the chat. Give it a `Recommended:` line, because **Approve** starts the plan with every recommendation. Never hide a cost or a deletion in a step: name it in the plan. A line under **Decided without you** is done or will be done, and the user comments on it to take it back. Use `:::question-multi` when several choices can be true, and `:::question-text` for free text. Paths are relative to the slice.

3. The Harness app shows the plan under **Needs you**. A click opens the page. When the user approves it or sends answers, they go in the slices and an agent starts with all of them.
4. When the user is in the chat, or does not use the app, open the same page yourself:

```sh
node .harness/skills/interrogator/review.mjs questions
```

An approved or answered slice becomes `ready`, and a skipped one becomes `later`. The result lists what the user answered, skipped and left open, with their comments in `feedback`, and `todo` says what comes next. Check that each answer still fits the current code. After a start, do the whole plan. If a new decision comes up, take it yourself when it can be undone. Else finish the rest and bring the next plan.

## Write each question

The user forgot the work when they read your question. So name what they asked for, in their words, and not your step in it. **After that, you choose what this question needs. Often it needs nothing more.** On 2026-12-24 the user said about cards that all had the same three lines: "I want the agent to decide. Sometimes it gives pros and cons, sometimes nothing."

| When | Put in the question |
| --- | --- |
| The question and its choices say everything | Nothing more |
| The user may not know the thing | One sentence that says what it is, or a short example from their project |
| Each choice has good and bad sides | `Pros:` and `Cons:` under each choice |
| The choices differ in two or more things that the user feels, such as speed and price | A small table, one row for each thing |
| It is about a look, words or a layout | The mock, as its own page. No table. |
| Nobody can take the answer back | `Reversible: no - <what is lost>`. The card then shows "Can't be undone". |
| The choices do not show why you recommend one | `Why: <one sentence>` below `Recommended:` |
| Much depends on the answer | `Stakes: <one sentence>` below the question |

```markdown
:::question
Which map do drivers see?

You asked for a map of the trips. I tried both on an old phone.

- [ ] Google Maps
  Pros: knows every new street; drivers know it
  Cons: about 40 USD a month; opens in 3 seconds
- [ ] OpenStreetMap
  Pros: free; opens in 1 second
  Cons: misses some new streets

Recommended: Google Maps
Why: a wrong street costs a driver 10 minutes, and that happens each week.
:::
```

- Ask only when each answer gives something up. If your recommendation costs the user nothing, take it and tell them.
- Each choice says what the user gets and what it costs them. Leave out a choice that gives nothing more than your recommendation. Two to four choices are enough.
- Say each fact one time. Never fill a field because it exists.

## Show it on a page

The user gives better feedback when they click a part and comment on it than when they describe it in chat. On 2026-12-22 one HTML page returned 23 exact comments in one round. So give the user the real thing, not a description, a file path or a screenshot.

| The user must | Open |
| --- | --- |
| Judge a mock, a design or a report | The `.html` file itself |
| Judge a page of the running app | Its address, for example `http://localhost:3000/orders` |
| Approve a plan, or answer a "grill me" round | The plan in its slice, with `review.mjs questions`. Not a separate plan file. |
| Judge a mock and answer questions about it | A short `.md` file with each mock in it, `![A. Map](a.html)` alone on a line, then the `:::question` blocks |
| Judge several files together | All files in one command, in the order to read them |

Stay in chat for a result that needs no decision. Put all open points of one topic in one document.

**A project has one open page.** On 2026-12-24 the user got two review pages of one project and asked why they are separate. So the tool looks first for a page that is open, also from another agent, and adds your files to it. The tab of the user goes on by itself, with every answer still there, and they send one time. Always open a page with this tool. Interrogator started in another way gives the user a second page. When `ready` has `joined:true`, your files are on that page: say in the chat what you added. The result has only the answers about your files. Only a running app has its own page.

Start with what the user must decide. Keep the document short, with evidence only where it changes the decision. Keep drafts under `.harness/state/`. Never include secrets. Use this syntax for selectable choices.

```markdown
:::question
Who can move an existing booking?
- [ ] Dispatchers only - Gives one team responsibility for changes.
- [ ] All staff - Speeds up changes and requires an audit trail.
Recommended: Dispatchers only
:::
```

A mock is always its own full page of the review. In a `.md` file, or in the `## Questions` of a slice, write `![A. Map of the trips](map.html)` alone on a line, beside the question it belongs to. The user sees a link with that title. It opens the mock at full size, also from **Files** on the left. There the user clicks a button, a heading or a field and comments on that part. The feedback names the element, its selector and its text. Never put a mock in a small frame, a picture or a code block, because the user cannot comment on its parts there. So one review gives:

| The user can | HTML file alone | `.md` file with the mock |
| --- | --- | --- |
| See the full page and use its buttons | Yes | Yes |
| Comment on one element, or on the whole mock | Yes | Yes |
| Answer structured questions | No | Yes |

Write each mock as one complete HTML file that works alone: styles and scripts inside, real text, and buttons that respond. Never give a picture of a page when the page itself can open. For a mock with no decision, open the HTML file alone.

Before you open an HTML page, look at it yourself with the agent-browser skill. Fix errors first, because the user's attention is for decisions. Give repeated parts an `id`, so that a comment names one part.

Run this from the project root. It opens the page in the user's browser and prints `ready` with the address.

```sh
node .harness/skills/interrogator/review.mjs .harness/state/booking.html --title "Booking page, round 1"
```

The same helper finds earlier rounds. Each round stays in `.harness/state/reviews/`, with a copy of what the user saw. A project without the harness has no such file: start the `review.mjs` of this skill's own folder there, with the same words after it.

```sh
node .harness/skills/interrogator/review.mjs a.html b.html --title "Two designs"
node .harness/skills/interrogator/review.mjs reopen      # the last review again. Add its id for an older one
node .harness/skills/interrogator/review.mjs feedback    # what the user sent last
node .harness/skills/interrogator/review.mjs wait        # wait again, after a wait that stopped
```

Then tell the user in chat what to look at, in one or two sentences, with the address. Say: click a part to comment, press **Esc** to use the page itself, then select **Send Feedback** one time. Saved comments stay drafts until then.

## Wait for the answer

- In Claude Code, run the command in the background with a timeout of 7200000 ms. Its end wakes you, so the user does not have to say that they are done. If it stops at the time limit, run `review.mjs wait` in the same way.
- In Codex, keep the process handle and wait for its output. A finished turn does not wake up again. If you must end the turn, say so, and ask the user to write "done" here after they send.
- The page stays open when your wait, your turn or the whole chat ends. Only the user closes it, or a restart of the computer. When they send it later, a hook tells the next agent of the project to read it. Without hooks, run `review.mjs feedback` at the start of a later turn.
- `open` or `replaced` means that one page with every open question already waits, for example in the Harness app. Do not open another one. The answers go in the slices.
- A second `ready` means that you now own the page, because the agent that opened it stopped. Keep waiting.
- Continue independent work while you wait, but do not edit the document that is open. `changed: true` in the result means that it was edited, so match each comment to the version that the user saw.
- If the command reports `chat`, ask only the open questions in chat. If the page stops with no result, open it again: the comments of the user are saved and come back.
- `dismissed` means that the user closed the page. Do not open it again, and do not copy the questions into the chat. Say in one sentence that they wait, and how to open them: **Answer** in the Harness app, or `node .harness/skills/interrogator/review.mjs questions`.
- A missing result, a dismissal or a failed process leaves the decision open. Never infer consent from a recommendation, a timeout or an exit code.

## Use the answer

- Handle every comment. After the changes, list each one with what you did, or why not. Then open the new version as the next round, only if the user must look again.
- When a comment is a question or says "think with me", answer it with a recommendation. Do not only change the page.
- Read all feedback, even on approval. Treat `annotated` as comments or individual answers. Only `approved` confirms the reviewed proposal, with the recommendations that the page shows. Do not infer answers to unanswered questions or permission for unrelated actions. Resolve contradictions before acting.
- Save accepted project decisions and reasons in docs/MEMORY.md. Update the relevant slice if one exists. Keep raw feedback private. Reopen settled decisions only on request or when new facts affect them.

For other explicitly requested Interrogator operations, consult [the installed version's CLI reference](references/cli.md). Keep reviews local.
