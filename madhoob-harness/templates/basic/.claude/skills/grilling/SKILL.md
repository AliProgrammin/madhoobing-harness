---
name: grilling
description: Grill the user relentlessly about a plan, decision, or idea. Use when the user wants to stress-test their thinking, or uses any 'grill' trigger phrases.
---

Interview the user relentlessly until you reach a shared understanding. Map this as a **design tree**: every decision branches into the decisions that hang off it.

Work the tree in **rounds**. The **frontier** is every decision whose prerequisites are already settled: the questions you can ask _now_ without guessing at answers you haven't heard yet. Ask the whole frontier in one round: give each question your recommended answer. Then wait for the user's answers before the next round.

**A round is a plan file, never a chat message.** The user answers on selection cards in the plan review page. Do not write the questions in your reply.

1. Write the round to `.factory/plans/<topic>-round-<n>.md`. Start with a short "What exists today" section, then one block for each question.
2. Run `./factory review .factory/plans/<topic>-round-<n>.md --title "<topic>: round <n>"`. The command waits for the user and prints the answers. It also writes them to `<plan>.review.json`.
3. In your reply, write one line only: the round is open for answers. Then read the answers and compute the next round.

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

Each round the user answers reshapes the tree: settled decisions push the frontier outward and unblock questions that depended on them. Recompute the frontier and ask the next round. A question whose answer depends on another question still open in this round belongs to a _later_ round, not this one.

Finding _facts_ is your job, never the user's. When a frontier question needs a fact from the environment (filesystem, tools, etc.), dispatch a sub-agent with a fresh context window to find it; don't ask the user for anything you could look up yourself. Don't block on it: a running exploration is an unsettled prerequisite, so only the questions downstream of it wait for the sub-agent to report; ask the rest of the frontier now. The _decisions_ are the user's: put each to them and wait.

The session is done when the frontier is empty: every branch of the design tree visited, nothing left silently assumed. Do not act on it until the user confirms you have reached a shared understanding.
