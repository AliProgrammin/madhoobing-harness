---
name: grilling
description: Grill the user relentlessly about a plan, decision, or idea. Use when the user wants to stress-test their thinking, or uses any 'grill' trigger phrases.
---

Interview the user relentlessly until you reach a shared understanding. Map this as a **design tree**: every decision branches into the decisions that hang off it.

Work the tree in **rounds**. The **frontier** is every decision whose prerequisites are already settled: the questions you can ask _now_ without guessing at answers you haven't heard yet. Ask the whole frontier in one round: give each question your recommended answer. Then wait for the user's answers before the next round.

**The user's attention is scarce. Ask only the questions that truly need the user.** Before you write a round, answer each question that you can answer yourself: from the code, from the memory (`./factory memory show <id>`) and from your own research. List those in the plan under the heading `## Decided, with the reason`, one line each: the decision, then the reason. The user can change one with a note on that line. Only the questions that truly need the user are `:::question` blocks.

**A round is a plan file, never a chat message.** The user answers on selection cards in Interrogator, the plan review page. Do not write the questions in your reply.

**The user reviews in one place.** Everything that the user must read to answer goes into the plan file: the research, the findings, the flow charts and the questions. Draw a flow chart as a `mermaid` code block. Do not make a separate HTML page for a plan, a report or a diagram. Show a mock of a screen inside the plan: write a picture line that points to the HTML file of the mock, on its own line, for example `![Layout A](../artifacts/design/home/a.html)`. The review page shows the live mock there, and the user can write a comment on it. Keep the mock and the files that it loads in one folder of the project.

**Keep the number of rounds low. The target is 2 rounds.** The user answers one long round faster than many short rounds.

- Put each question that you can write options for in the current round. If its answer depends on another question of the same round, ask it as a condition: "If you selected X in question 2: ...".
- Move a question to a later round only when you cannot write its options before an earlier answer.
- The first line of each round says where the user is: "Round 1 of about 2". Correct the total when it changes.
- Each plan starts with what the work is, in one or two sentences, before the first question. The user reads the plan cold.
- Each question leads with a headline: the question first, then the context.
- If the user gives a limit ("1 round only"), obey it. Put each open question in that round. Take your recommended answer for each question that stays open, and list these defaults in your reply.

1. Write the round to `.factory/plans/<topic>-round-<n>.md`. Start with the "Round <n> of about <total>" line. Then say what the work is, in one or two sentences. Then write a short "What exists today" section, the `## Decided, with the reason` list, and one block for each question that needs the user.
2. Run `./factory review .factory/plans/<topic>-round-<n>.md --title "<topic>: round <n>"` as a background job of your host, with a time limit. In Claude Code, that is the Bash tool with `run_in_background` and a `timeout`. Never start it in a detached shell (`&`, `nohup`, `setsid`): then the end of the command does not wake the session. The command waits for the user and prints the answers. It also writes them to `<plan>.review.json`. While it waits, the plan also shows first on the question page of the project.
3. In your reply, write one line only: the round is open for answers. When the user sends the page, the command ends and its last line says: "The user sent the page. Read the answers above and continue." Read the answers and compute the next round. Start `./factory questions --open` the same way.

Format each question in the plan file like so. The fence lines `:::question` and `:::` are required: a heading such as `### Q1:` or a line such as `**Q1** - ...` shows no answer card.

```
:::question
<question title>: <the question in one or two sentences>

<context, might be multiple paragraphs: what exists today, and what the choice changes>

- [ ] <option> - <what it means and what it costs>
- [ ] <option> - <what it means and what it costs>
- [ ] <option> - <what it means and what it costs>

Recommended: <the exact text of one option>
:::
```

Give each question 2 to 4 options. For a yes-or-no question, the options are "Yes" and "No", each with its consequence. Use `:::question-multi` when the user can pick more than one option, and `:::question-text` when only free text can answer.

Each round the user answers reshapes the tree: settled decisions push the frontier outward and unblock questions that depended on them. Recompute the frontier and ask the next round.

**The 7 reasons apply to a plan question too.** Ask the user only for one of 7 reasons. `money`: a paid run or a larger budget. `access`: a login that only the user can get. `no-undo`: a deletion, a change of a live app, or a message to people outside. `people`: a step that needs another person. `direction`: what to build, and for whom. `look`: a choice between designs. `limit`: a stated limit or rule to bend. If none fits, do not ask. Decide yourself, record the decision with `./factory memory add`, and continue. A real question outside the 7 reasons is rare: give `--needs other --why "<why none of the 7 fits>"`.

**A hand test is not a question.** Make your own test account and test headless. Write what only the user can try in the feature map entry of the ticket in `.factory/verify.md`. The move to done then prints "Ready to try", and `./factory status` lists it.

**During the build, a question goes to the question page, not to a new round.** Before a question, check with your own tools what you can check. Use the code, the memory, a search, the CLI and the API. Write each card as a grilling question: a headline, the context, 2 to 4 real choices each with its consequence, and the one that you recommend. Record it with `./factory ticket wait <id> "<question> - default: <what you do>" --needs <reason> --context "<what the work is, why it matters>" --option "<label> - <what it means and what it costs>"... --recommend "<label> - <why>"`. For one action, use `--yes "<what occurs on yes>"`: the card then has Yes, No and Not yet. Use `./factory ask` with the same flags when the question belongs to no ticket. Do all work that needs no answer first. Collect the questions and ask them in one batch: when no other work is left, `./factory questions --open` shows all of them as cards on one page. An answer arrives through `./factory changes`.

Use the names of the board. Before you name a milestone or a phase in a plan, run `./factory milestone list` and use those ids and titles. Do not give a milestone a second name or a second number.

Finding _facts_ is your job, never the user's. When a frontier question needs a fact from the environment (filesystem, tools, etc.), dispatch a sub-agent with a fresh context window to find it; don't ask the user for anything you could look up yourself. Don't block on it: a running exploration is an unsettled prerequisite, so only the questions downstream of it wait for the sub-agent to report; ask the rest of the frontier now. A decision that you cannot make from the code, the memory or your research is the user's: put each to them and wait.

The session is done when the frontier is empty: every branch of the design tree visited, nothing left silently assumed.

## One-page architecture check

Run this check only for new projects, new services, or major architecture changes. Skip it for small features and bug fixes.

Add a 1-page `## Architecture` section to the same Interrogator plan before approval and before `Grilling done. Moving to implementing.`. Keep each item to 2 to 4 short lines:

1. **Data model and storage ownership** - main entities, owning service or store, and source of truth.
2. **Auth, roles, and tenant boundaries** - who calls each path, how roles work, and what isolates tenant data.
3. **API and event contracts** - key endpoints, payloads, webhooks, or events, and their compatibility rules.
4. **Failure modes and recovery** - what breaks on bad input, timeouts, or outages, and how the system recovers.
5. **Scale, latency, and cost limits** - expected load, latency target, rate limits, and spend caps.

## What this goal needs from outside

Before the last round ends, the plan has this fixed part. Read `.factory/project.md` first: `## Access`, `## People` and `## Permissions`. Ask only for what is not there.

1. The steps on a live system that the goal needs, as one `:::question-multi` list. The user ticks each step that the agent can do with no question. A step that you find later is a card.
2. For each feature that needs an outside account that `## Access` does not have, one question. Recommend "Do not start it - the feature waits until you have the account".
3. The people and teams that the goal depends on, with the state of each one: available, not yet or no.

Write the answers to the project rules: `./factory people set "<name>" "<what they own>" --state available|not-yet|no`, the `## Access` list and the `## Permissions` list. Write the ticked steps to the milestone file. A wait on a person who is "not yet" then parks with no card.

## Proof and mode: two questions at the end of the plan

The last round asks two more questions, one time for the goal. Recommend one choice of each, and give the reason on the Recommended line.

The proof that the user wants to see. Name the features of the goal that have a screen. This question has 5 options:

```
:::question
Proof: For which features do you want a screenshot or a video in the ticket?

The features with a screen: <the features that you name>. A screenshot costs seconds. A video of 10 to 60 seconds costs 1 to 3 minutes for each feature.

- [ ] The full goal, screenshots - each ticket with a screen gets a screenshot
- [ ] The full goal, videos - each ticket with a screen gets a short video
- [ ] Only <the features that you name>, screenshots - the other tickets get none
- [ ] Only <the features that you name>, videos - the other tickets get none
- [ ] None - no picture. The checks and the steps to try it stay

Recommended: <one option> - <the reason>
:::
```

Record the answer: `./factory goal proof screenshot|video` for the full goal, or `./factory ticket proof <id> screenshot|video` for each feature that the user selected. A ticket with no screen says so in one line: "No screen: <why>".

The mode of the build. Recommend "Known scope" only when the brief is full and written:

```
:::question
Mode: How do I build this goal?

- [ ] Steps - I stop for your approval between scopes, and each ticket gets a review. Slower, and you see each scope before the next one
- [ ] Known scope - one plan for all scopes, no stop between scopes, a time budget for each scope, and one review at each milestone check. Faster, but a wrong plan is found later

Recommended: <one option> - <the reason>
:::
```

Record the answer: `./factory goal mode known|steps`. In the known mode, give each scope a budget: `./factory milestone budget <id> <hours>h`. A question for the user and a step on a live system work as in the steps mode.

The last round ends with one more question block, so the user knows what happens after it:

```
:::question
Next step: What do I do after this round?

- [ ] Build and continue - I build this, then I continue with the next step of the board and do not ask
- [ ] Build, then stop - I build this, then I stop and report
- [ ] Finalize the plan - I write one last page with the features that we build and the scope of the goal, and you approve it before the build
- [ ] Plan only - I write the tickets and stop. Nothing is built

Recommended: Build and continue - I build this, then I continue with the next step of the board and do not ask
:::
```

Do what the user selects. Start the build in the same session and do not stop after the tickets. After the last round, work toward the goal as long as you can build. Do not go back to the user with a question that you can answer: decide, record it with `./factory memory add`, and continue. On "Plan only", say in your reply that nothing is built.

An answer that names what to build first sets the order, not a stop. When that work is done, report it in one reply and continue with the next open work of the board. Do not ask "Start the next step now?". On "Finalize the plan", write `.factory/plans/<topic>-final.md` and open it with `./factory review`. It lists the features that the goal builds, what is in the scope and what is out of it, and the sequence. It ends with the same question, without the "Finalize the plan" option.

Stop only if the user selected "Build, then stop": close the goal with `./factory goal done "<what you finished>" --limit "<the user's words>"`.
