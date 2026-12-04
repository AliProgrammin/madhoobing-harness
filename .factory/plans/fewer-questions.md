Round 1 of about 1

# Fewer questions for you

The work: agents ask you less during a build. The harness learns the usual answers one time, before the build, and each answer that you give changes the board.

## What exists today

- An agent can ask only for 1 of 7 reasons. Each project has one question page of cards.
- A card has 2 buttons: "Take the default" and "I answer in the box".
- An answer is a note on the ticket. It does not cancel, park or start work.
- Grilling asks about the product. It does not ask what the build needs from outside.

## Research 1: your 66 cards

I read the 21 cards that you answered in Agentic-lab and the 45 cards that are open in 7 other projects. I put each card in one class.

| Class | Cards | Example | Can the agent know it before the build? |
|---|---|---|---|
| "May I change a live system?" | 19 | Remove a port rule on pilot, publish to npm, deploy to production | In part. The steps of a goal are known at the plan. A step that the agent finds in the middle is not. |
| "Give me an outside account" | 17 | Teams bot, Entra tenant, storage bucket, GitHub token | Yes. A feature names its outside systems in the plan. |
| "Ask other people, or who owns this?" | 17 | Beyon IT for a domain, the org admin for cost tags, Vivid for legal texts | Yes. The same 3 or 4 people come back in each project. |
| "Test this by hand" | 5 | Open a share link, type the code | Yes. It is not a question. |
| A real product decision | 7 | Which side panel design, can an unverified merchant send campaigns | No. These are the cards that must stay. |
| One rule that only you can do | 1 | Start the red-team review | No. |

What this shows:

- **Only 8 of 66 cards are decisions.** 53 cards are about the world around the build: permission, accounts and people.
- **One blocker makes many cards.** "Beyon IT" is the blocker of 9 cards in 3 projects. The org admin of the AWS payer account is the blocker of 3 cards in 2 projects. You said one time that Beyon IT items come later, and the agents still asked 9 times.
- **Your answers had no effect.** "Nope, lets remove this", "not yet" and "no" are notes on tickets. No ticket is cancelled or parked.
- **The buttons misled you.** On 14 cards "Take the default (your recommendation)" means "I do not do it". The cards had no "Yes" button.
- **One card was old.** The work was done before the card reached you.

## Research 2: how other tools solve it

A helper agent read the documents of other tools. I did not read each source myself. Lines with (not confirmed) come from a second-hand source.

| Idea | Who does it | What we can take |
|---|---|---|
| A list of steps that need no approval, a list that always asks, and a list that is forbidden. Forbidden wins. | Claude Code, Codex | One list for each environment of a project. |
| A change type that is approved one time. Each later use needs no approval. | ITIL "standard change" | "Read-only step on pilot" is approved one time, not each time. |
| A risk level for each step. The tool asks only above a limit. | OpenHands | We have the 7 reasons. We add the environment. |
| A fixed check for outside systems before the build, with a limit of 5 questions. The answers go into the plan. | GitHub Spec Kit | Grilling gets a fixed part: what this goal needs from outside. |
| Each question says which replies it accepts: accept, edit, respond, ignore. | LangGraph Agent Inbox | Buttons that have an effect: Yes, No, Not yet. |
| "Snooze" hides an item until a date. "Won't do" closes it. | Linear, Jira | "Not yet" parks. "No" cancels. |
| A changed decision marks each linked item as "suspect" until a person checks it. | IBM DOORS, the ADR tools | A changed decision shows the old work that names it. |
| Questions come 3 times a day, not one by one. In a trial with 237 people this gave better attention. | A Duke University study | We have this: one banner when the agent has no work left. |

Known failures in those tools:

- A wide "no approval" list lets an agent do damage. Cursor says that its list is "not a security guarantee".
- People approve without a read. Anthropic reports that users accept 93% of permission prompts.
- A list gets old. The environment changes and nobody checks the list.
- A strict "all inputs first" rule can stop work that can start (Mike Cohn, on the definition of ready).

No tool has a rule for "test this by hand". Our own rule stands: the agent makes its own test account and tests headless.

## The design that I propose

```mermaid
flowchart TD
  A[The agent has a question] --> B{Is the answer in the project lists?}
  B -- yes --> C[Use it. No card.]
  B -- no --> D{Is it a hand test?}
  D -- yes --> E[The agent tests. The rest goes to Ready to try. No card.]
  D -- no --> F{Is the same blocker on a card?}
  F -- yes --> G[Add the ticket to that card]
  F -- no --> H[New card: Yes, No, Not yet]
  H --> I{Your answer}
  I -- Yes --> J[The ticket continues]
  I -- No --> K[The ticket is cancelled. Linked tickets are listed.]
  I -- Not yet --> L[The ticket is parked. No card, no work, until you open it.]
```

The project lists are 3 short lists in the project rules. Grilling fills them before the build:

1. **Permissions:** what the agent can do on each environment with no question.
2. **Outside accounts:** each account that the goal needs, and if you have it.
3. **People:** who owns what, and who is "not yet".

## Decided, with the reason

These choices are easy to undo, so I do not ask. Write a note on a line if you disagree.

- **"No" cancels the ticket.** The harness then lists each ticket that depends on it, and the agent cancels or changes each one. A cancelled ticket stays on the board, so you can open it again.
- **"Not yet" parks the ticket.** No card and no work. The dashboard shows a count of parked tickets, and one click opens a ticket again.
- **A hand test is not a question.** The agent tests with its own account. What only you can try goes to the "Ready to try" list.
- **The agent checks each card that is older than 7 days** against the board and the memory before the page shows. An old card closes with the reason.
- **A changed decision shows its old work.** When a decision changes, the harness lists the open tickets and cards that name it. It cannot judge them. The agent must cancel or update each one.
- **The recommended mark never goes on "do nothing"** for a "May I" card. Such a card has no recommended mark, or the mark is on a real choice.
- **A list entry has a date.** The session review at the end of a goal asks the agent to check entries that are older than 90 days.

## Your decisions

:::question
Buttons: Which buttons does a "May I" card get?

Today a card has "Take the default" and "I answer in the box". You pressed the default 14 times, and each time it meant no.

- [ ] Yes, No, Not yet - plus a text box. Each button says what occurs, for example "No - the rule stays"
- [ ] Yes, No - plus a text box. "Not yet" is text only
- [ ] Keep the 2 buttons - only the wording changes, to "Do not do it"

Recommended: Yes, No, Not yet - plus a text box. Each button says what occurs, for example "No - the rule stays"
:::

:::question
Permissions: What can an agent do on a live system with no question?

This is the largest class: 19 of 66 cards. A wide answer removes more cards and adds more risk. A delete, a spend and a step with no undo stay a card in each option.

- [ ] Narrow - read-only steps are free on each environment. Each change is a card
- [ ] Medium - read-only steps are free. A change with an undo is free on dev and test stages. Each change on pilot and production is a card
- [ ] You set it for each project - grilling shows the list one time for each project, with Narrow as the start
- [ ] As today - each step on a live system is a card

Recommended: You set it for each project - grilling shows the list one time for each project, with Narrow as the start
:::

:::question
Batch: When does the agent ask for the live steps of a goal?

Example: the security goal of Agentic-lab had 7 "May I" cards. The agent knew all 7 at the plan.

- [ ] In the plan, as one list - you tick the steps that you allow before the build. A step that the agent finds later is a card
- [ ] During the build, as cards - as today

Recommended: In the plan, as one list - you tick the steps that you allow before the build. A step that the agent finds later is a card
:::

:::question
Accounts: What does the agent do with a feature when you do not have its outside account?

Example: the Teams channel was built, then it stayed blocked, because there is no Teams bot.

- [ ] Do not start it - the feature is parked until you have the account. Other work goes on
- [ ] Build it with a fake, and park the live proof - the code exists, but nobody proved it on the real system
- [ ] Ask for each feature in the plan - with "Do not start it" as the recommended answer

Recommended: Ask for each feature in the plan - with "Do not start it" as the recommended answer
:::

:::question
People: Where does the list of people and blockers live?

The same people block work in many projects: Beyon IT, the AWS org admin, Vivid.

- [ ] One list on this Mac for all projects - you say "Beyon IT: not yet" one time. A project can add its own people. The file stays on this Mac and is never pushed
- [ ] One list in each project - you answer again in each project

Recommended: One list on this Mac for all projects - you say "Beyon IT: not yet" one time. A project can add its own people. The file stays on this Mac and is never pushed
:::

:::question
Groups: Do cards with the same blocker become one card?

Example: 9 cards wait for Beyon IT. One card "Beyon IT: 9 tickets wait" with Yes, No, Not yet answers all 9.

- [ ] Yes, one card for each blocker - the card lists its tickets, and you can open one to answer it alone
- [ ] No, one card for each ticket - as today

Recommended: Yes, one card for each blocker - the card lists its tickets, and you can open one to answer it alone
:::

:::question
One page: Do the plan questions and the build cards go on one page?

You asked why they are different. Today a project has 2 chips and 2 pages.

- [ ] Yes, one page and one chip - plan questions first, then build cards. The 7 reasons apply to both
- [ ] Not now - first the changes above, then I look at this again

Recommended: Yes, one page and one chip - plan questions first, then build cards. The 7 reasons apply to both
:::

:::question
Agentic-lab: What do I do with the 14 cards where you pressed the default?

Each of them is "no" today. Two are a security risk if you did not mean no: the leaked iGrafx dev key stays valid, and the break-glass alarm reaches nobody.

- [ ] Open all 14 again with the new buttons - after the new cards exist
- [ ] Open only the 2 security cards again - the other 12 stay "no"
- [ ] Leave all 14 as "no"

Recommended: Open all 14 again with the new buttons - after the new cards exist
:::

:::question
The open cards: Do I put the 45 open cards through the new rules?

That means: I group them by blocker, I move hand tests to "Ready to try", and I change each "May I" card to the new buttons. No card closes without a reason in a list.

- [ ] Yes - after the build, with a list of each change
- [ ] No - the new rules are only for new cards

Recommended: Yes - after the build, with a list of each change
:::

:::question
Next step: What do I do after this round?

- [ ] Build and continue - I build this, then I continue with the next step of the board and do not ask
- [ ] Build, then stop - I build this, then I stop and report
- [ ] Finalize the plan - I write one last page with the features that we build and the scope of the goal, and you approve it before the build
- [ ] Plan only - I write the tickets and stop. Nothing is built

Recommended: Build and continue - I build this, then I continue with the next step of the board and do not ask
:::

## What I expect

An estimate from the 66 cards, not a measurement:

- 5 hand tests: no card.
- 17 "other people" cards: about 5 cards, one for each blocker.
- 17 account cards: you answer them one time in the plan. During the build they are not cards.
- 19 "May I" cards: most of them move to the list in the plan. A few stay as cards, because the agent finds them late.
- 8 decisions: they stay.

So about 66 cards become 15 to 20 cards during the build, plus one list in each plan.

## Risks

- **A permission list is a standing yes.** If it is too wide, an agent changes a live system with no question. The guard is the narrow start, and that a delete, a spend and a step with no undo always stay a card.
- **A list gets old.** A person leaves, an account closes. The 90 day check is a prompt for the agent, not a proof.
- **"Not yet" can hide a real blocker.** A parked ticket shows only as a count. I recommend that the session review lists parked tickets.
- **Grouping can hide a difference.** Two tickets with the same blocker can need different answers. You can open one ticket of a group and answer it alone.
- **"No" cancels work.** A wrong click cancels a ticket. The ticket stays on the board, and one command opens it again.
- **The harness cannot find each link.** It finds a ticket only when the ticket names the decision or the blocker. Other old work stays until an agent sees it.
- **The gate covers the harness command only.** An agent can still ask in plain chat text.
