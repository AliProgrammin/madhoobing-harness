# Questions go to Interrogator, and only the ones that truly need you

Round 1 of about 2.

**What you asked for:** remove the "Needs you" list from the dashboard. An agent asks its questions in Interrogator. A question does not stop work that needs no answer. A question reaches you only if it truly needs you.

**The state today, counted on 2026-12-04:** 140 waits in 12 projects. 42 are in `docker-manged-agent`, 39 in `orlan-claude`, 31 in `Agentic-lab`. Some are weeks old. An agent in `docker-manged-agent` stopped with no reason, and the stop check let it, because 2 old questions were open.

## Current and after

```mermaid
flowchart TB
  subgraph NOW["Today"]
    A1[Agent has a doubt] --> A2[Records a question on the board]
    A2 --> A3[A line in the Needs you list]
    A3 --> A4[The list grows: 140 lines]
    A4 --> A5[You do not read it]
    A2 --> A6[An old question lets an agent stop with no reason]
  end
  subgraph AFTER["After"]
    B1[Agent has a doubt] --> B2{Does it truly need you?}
    B2 -- No --> B3[Agent decides, records it, continues]
    B3 --> B4[Shown as: decided without you, with the way to reverse it]
    B2 -- Yes --> B5[A card on the question page of the project, in Interrogator]
    B5 --> B6[Agent continues with all work that needs no answer]
    B6 --> B7[No more such work: one banner]
    B7 --> B8[You answer all cards in one pass]
    B8 --> B9[The answer goes back to the agent, and the card closes]
  end
```

## The 5 parts

### 1. A gate before a question is recorded

- **Now:** each doubt can become a question. The command accepts all.
- **After:** the command asks for the reason, from a short list (your answer to question 1 below). With no reason from the list, it refuses and tells the agent: "Decide yourself, record it, continue."
- **How:** `./factory ask` and `./factory ticket wait` get a required flag `--needs <reason>`. This is in the CLI, so it holds for Claude Code, Codex, OpenCode and pi.

### 2. One question page for each project, in Interrogator

- **Now:** a flat list of text lines in the app. No options, no context.
- **After:** each project has one page of question cards. A card has the topic in plain words, the context in 2 lines, the options, the recommended option, and what occurs with no answer. You tick and send.
- **How:** the CLI writes each question as a `:::question` block into one plan file of the project. The review command shows that file. This is the same page type that you read now.

### 3. A question does not stop other work

- **Now:** an open question, old or new, permits a stop.
- **After:** a question blocks only the ticket that names it. The stop check pushes the agent to all other work. An agent stops only when no work is left that it can do with no answer.
- **How:** a change in the stop check. An old question never permits a stop.

### 4. The answer goes back to the agent

- **Now:** you type the answer in the terminal of the agent, or paste it.
- **After:** you send the page. The CLI writes each answer on its ticket and closes the card. An agent that works sees the answer at its next board command. An agent that stopped gets the answer when you open its session, as the first line.
- **A limit:** the harness cannot wake a closed session by itself. The app can show "3 answers wait for this agent" and start it with one click.

### 5. The dashboard

- **Now:** the "Needs you" list.
- **After:** the list is gone. What replaces it is question 3 below.

## What I do not know yet

- How many of the 140 waits pass the gate. My estimate from the 47 that I read: about 1 in 4.
- If a question page that stays open for days is stable in the review tool. Today a page lives for one review. I test this before I build on it.

## Questions

:::question-multi
What truly needs you: Which reasons permit an agent to ask you?

All other doubts: the agent decides, records the decision, and continues.

- [ ] Money - a paid run, a larger budget, a new paid service
- [ ] Access - a token, an account or a login that only you can get
- [ ] No undo - a deletion of data, a change of a live app, a message to people outside
- [ ] Other people - a step that needs a person in Beyon, for example IT or security
- [ ] Product direction - what to build, and for whom
- [ ] The look - a choice between designs
- [ ] A stated limit or rule that the agent wants to bend

Recommended: all 7. They are the cases where an agent cannot take a safe default.
:::

:::question
When you hear about it: When does the banner come?

- [ ] When the agent has no more work that it can do with no answer - one banner for all its open cards
- [ ] At once for each new card - you see it sooner, with more banners
- [ ] 2 fixed times each day, for all projects - the fewest banners, and an agent can stand idle for hours

Recommended: When the agent has no more work that it can do with no answer - one banner for all its open cards
:::

:::question
The dashboard: What takes the place of the "Needs you" list?

- [ ] A small count on each project card, for example "3 questions" - a click opens the question page of that project
- [ ] One page for all projects - all cards of all projects in one place, in groups by project
- [ ] Nothing - only the banner tells you

Recommended: A small count on each project card, for example "3 questions" - a click opens the question page of that project
:::

:::question
The 140 old waits: What do I do with them?

- [ ] I put each one through the gate. Those that fail close with their default, and I list each one with its reason. Those that pass become cards.
- [ ] All close with their default. The pages start empty. I list all 140, so you can open one again.
- [ ] All 140 become cards. Nothing closes without your tick.

Recommended: I put each one through the gate. Those that fail close with their default, and I list each one with its reason. Those that pass become cards.
:::

:::question
An old card with a default: Does the agent take the default by itself after a time?

Today the limit is 30 minutes, but only for a choice that the agent can undo. This question is about the cards that pass the gate, which mostly have no undo.

- [ ] No - a card that passed the gate waits until you answer. After 7 days the banner comes one more time.
- [ ] Yes, after 14 days - the default is "do not do it" in most cases, so the work stays undone and the card leaves
- [ ] Yes, after 3 days

Recommended: No - a card that passed the gate waits until you answer. After 7 days the banner comes one more time.
:::

:::question
The next step: What do I do after your answers?

- [ ] Build and continue - all 5 parts, as the next harness versions and an app update, then the 140 waits
- [ ] Build, then stop - the 5 parts, and you look before I touch the 140 waits
- [ ] Finalize the plan - one page with the features and the scope, and no build yet
- [ ] One more round of questions

Recommended: Build, then stop - the 5 parts, and you look before I touch the 140 waits
:::
