# Final plan: your attention first, and a memory that stays small

This is the last page before the build. It states the features, the scope of the goal and the sequence. The research and the detail of each change are in the full plan: `.factory/plans/attention-and-memory-plan.md`.

## The goal

You see in seconds what waits on you, and you answer in place. An agent needs you only when it truly needs you. The memory of each project stays small and true, because each goal ends with a review.

## Done already, in version 73

- The review page is named Interrogator, and our copy is in a private repository.
- One plan holds all that you review: questions, research, diagrams and mocks.
- The last question of a grilling round has the option "Finalize the plan".
- An agent continues between the steps of an approved plan (version 72).

## The features that this goal builds

| # | Feature | What you can do when it is done |
|---|---|---|
| 1 | The app notifies you when an agent waits | You get one banner with a sound. It says the project, the work and the question. A click opens the session that asked |
| 2 | The attention rule in the harness | Each question from an agent says what the work is, what is asked, and what occurs with no answer. The agent first answers what it can answer itself |
| 3 | 3 mocks of the new home | You select the layout of the new first screen |
| 4 | The new home of the app | The first screen is one list of what waits on you, for all projects |
| 5 | A mock inside the plan | You review a mock in the same page as the plan |
| 6 | Answer a single question on its card | A single question opens the answer card of Interrogator. It works for Claude Code, Codex and each other agent |
| 7 | The default after 30 minutes | For a choice that the agent can undo, it takes its default after 30 minutes. You see each one in the list "decided without you" |
| 8 | Memory rules and limits | Each memory line has a type. The CLI warns on a similar line and marks a line that no session used for 30 days |
| 9 | Attention numbers | The status command shows how long agents waited on you, your answer time, and the share of default answers |
| 10 | The session review at the end of a goal | You get one page: what was built (screens, features, solution changes, code detail on demand) and at most 5 proposals for the memory |
| 11 | The session review on the 4 large projects | Each memory index returns under 120 lines |

## In the scope

- The Harness app: the notification, the new home, the list "decided without you".
- The CLI: the question options and the default, the 30 minute rule, the memory types and marks, the attention numbers, the session review command.
- The skills and the agreement: the attention rule, the session review skill, the memory save list.
- Interrogator: a mock inside a plan, and a single question as an answer card.
- Your 4 projects with a large memory: one session review each.

## Out of the scope

- **No dock badge.** You refused it.
- **No message to your phone.** It needs an outside service, and the question text leaves the Mac.
- **No "always do this" rules.** They wait for 2 weeks of attention numbers.
- **No scheduled runs at night.** That is a goal of its own, and it needs a budget limit first.
- **No full redesign of the app.** Only the home screen changes.
- **No rename inside the code of Interrogator**, until you settle that question.
- **No push to GitHub of the harness repository**, until you say so.

## The sequence

| Step | Feature | Waits for |
|---|---|---|
| 1 | The app notifies you (feature 1) | - |
| 2 | The attention rule (feature 2) | - |
| 3 | 3 mocks of the new home (feature 3) | - |
| 4 | Memory rules and limits (feature 8) | - |
| 5 | Attention numbers (feature 9) | - |
| 6 | A mock inside the plan (feature 5) | - |
| 7 | Answer on the card (feature 6) | Step 1 |
| 8 | The new home (feature 4) | Step 3, and your selection of a mock |
| 9 | The default after 30 minutes (feature 7) | Step 7 |
| 10 | The session review (feature 10) | Step 4 |
| 11 | The session review on the 4 projects (feature 11) | Step 10 |

Steps 1 to 6 do not depend on each other. 6 agents can build them at the same time. Each step ships as its own harness version or app build, and I tell you when you can try it.

## When you must answer during the build

- **One time, for the mocks:** you select 1 of 3 layouts.
- **One time for each of the 4 projects:** you approve the memory proposals.
- **Nothing more**, unless a step needs a choice that the agent cannot undo.

## Flow chart 1: today

This is what occurred on 2026-12-01 in the infrastructure project.

```mermaid
sequenceDiagram
    participant You
    participant Agent
    participant Harness as Harness and app
    You->>Agent: 06.54 You answer 16 questions on the plan page
    Agent->>Harness: Records each answer as a decision
    Note over Harness: Memory gets new lines. No line is merged or removed
    Agent->>Agent: Builds step 1 until 13.22
    Agent->>Harness: Tries to close the goal
    Harness-->>Agent: Refused. Tickets of step 2 are open
    Agent->>Harness: 13.25 Asks if it can start step 2, then stops
    Note over You,Harness: No notification. You work in a different window for 1 hour and 42 minutes
    You->>Agent: 15.07 You find the question and type go
    Agent->>Agent: Starts step 2 with 5 helper agents
    Note over You,Harness: Next day. You ask for a transcript analysis. Versions 71 and 72 are made by hand
```

**Lost:** 1 hour and 42 minutes of agent time. The lesson reached the harness only because you asked.

## Flow chart 2: after the 5 changes

The same day, with the plan built. The times are an example, not a measurement.

```mermaid
sequenceDiagram
    participant You
    participant Agent
    participant Harness as Harness and app
    You->>Agent: 06.54 You answer the questions and select Build and continue
    Agent->>Harness: Records each answer with a type
    Harness-->>Agent: Warns when a similar decision exists, so the agent merges it
    Agent->>Agent: Finishes step 1, reports it, continues with step 2
    Agent->>Harness: 14.10 Needs a real decision on a production change
    Harness->>You: Banner and sound. The banner says the project, the work and the question
    You->>Harness: 14.12 You click the banner. The session that asked opens with the context
    You->>Agent: You press 2 on the card
    Agent->>Agent: Continues
    Agent->>Harness: 18.30 The goal ends. Runs the session review
    Harness->>You: One page. Part 1 what was built. Part 2 four proposals for the memory
    You->>Harness: You approve 3 of the 4 proposals
    Note over Harness: Changes only the approved lines. Status shows that agents waited 2 minutes today
```

**Result:** a wait of about 2 minutes when you are at the desk. The lesson reaches the harness without a request from you.

## Flow chart 3: when you are away from the Mac

You selected this rule: after 30 minutes with no answer, the agent takes its default, but only for a choice that it can undo.

```mermaid
flowchart TD
    A[The agent needs a decision from you] --> B[Banner and sound]
    B --> C[The agent works on other tickets of the goal]
    C --> D{Did you answer in 30 minutes}
    D -->|Yes| E[The agent does what you selected]
    D -->|No| F{Can the agent undo this choice}
    F -->|Yes, for example a page layout| G[The agent takes its default]
    G --> H[The list Decided without you shows the decision and how to reverse it]
    F -->|No, it touches production, deletes data, spends money or bends a limit| I[The question waits for you with no time limit]
    I --> C
```

## Flow chart 4: the session review

```mermaid
flowchart TD
    A[A goal ends] --> B[A command reads the transcripts of the goal. No model, no network]
    B --> C[Digest. Your messages, the stops, the wait times, the failed commands]
    C --> D[The agent writes one review page]
    D --> E[Part 1. What was built. Screens, features, solution changes. Code detail is folded]
    D --> F[Part 2. At most 5 proposals. Each one changes one memory line or names one harness problem]
    E --> G[You read it on the plan review page]
    F --> G
    G -->|You approve a proposal| H[The command changes that one line]
    G -->|You refuse a proposal| I[Nothing changes]
```

## Risks

- **The session review reads your transcripts.** They stay on this Mac. The command sends nothing outside.
- **A wrong memory line repeats in each session.** So each change needs your approval, one line for each proposal.
- **The 30 minute default lets an agent decide alone.** It is only for a choice that the agent can undo. Production, deleted data, money and stated limits always wait for you.
- **The app restarts for each app build.** Your agent sessions survived each restart this week.
- **The expected results are estimates.** Feature 9 measures them.

:::question
Go: Do I build this plan?

- [ ] Build and continue - I build the 11 steps in this sequence and do not ask between them. I stop only for the 2 answers named above
- [ ] Build steps 1 to 6 only - the 6 steps that do not depend on each other. Then I stop and report
- [ ] Not now - the tickets stay on the board, and nothing is built

Recommended: Build and continue - I build the 11 steps in this sequence and do not ask between them. I stop only for the 2 answers named above
:::

:::question
Name inside the code: Do I change the name Plannotator inside the code of the review tool also?

On the plan page you selected "inside the code too". In the chat you approved "only the name that you see". The name that you see is done.

- [ ] No, keep the code names - updates from the original tool stay easy to merge
- [ ] Yes, inside too - packages, commands, the binary and its settings get the name Interrogator. Each update from the original tool then needs manual work

Recommended: No, keep the code names - updates from the original tool stay easy to merge
:::
