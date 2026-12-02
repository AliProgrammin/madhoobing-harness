# The plan: your attention first, and a memory that stays small

This page is the full plan. It replaces the separate HTML page. It has the research, the flow charts, each change, the sequence, and 4 questions at the end about the new topics that you raised.

## The short answer

Three facts from your own sessions started this plan:

- **1 hour and 42 minutes.** An agent waited for one word from you on 2026-12-01. The app sent no notification.
- **4 of 11 projects** have a memory index above the target of 120 lines. The largest has 329 lines.
- **11 of 16 answers** in your last question round were the answer that the agent recommended.

The plan has 5 changes. All 5 are on the board as one milestone with 10 tickets. Nothing is built yet.

| # | Change | What you get |
|---|---|---|
| 1 | "Waiting on you" becomes the home of the app, with notifications | You see a blocked agent in seconds. One click opens the session that asked, with the context |
| 2 | Answer on the card | You answer a question with one key |
| 3 | Memory rules and limits | The memory stays short and true |
| 4 | Session review at the end of a goal | One page: what was built, and what the harness must learn. You approve each change |
| 5 | Attention numbers | You see how long agents waited and how many questions were necessary |

## What you decided on 2026-12-02

- All 5 changes go on the board. A plan and tickets only.
- **Your attention is scarce.** This is a rule for the full harness and the app.
- A notification opens the session that asked, and it says what the work is.
- The dashboard starts with 3 mocks, and you select one.
- Away from the Mac: after 30 minutes the agent takes its default, only for a choice that it can undo.
- Grilling stays, with few rounds. After it, the agent works toward the goal as long as it can.
- The session review shows the full picture: screens, features, solution changes, and the code detail on demand.
- The session review runs on the 4 projects with a large memory when it is built.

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

## What the research says

Sources: the talk "Proactive Agent Engineering", 10 more talks and posts of the AI Engineer channel and LangChain, the memory designs of Anthropic, OpenAI, Letta, Devin and Cursor, and how 12 tools show many agents to one person.

**On memory**

- Keep a short index that loads each time, and open the detail on demand. The harness does this already.
- Agents add lines but do not merge them. LangChain saw an agent list each vendor to ignore, not the rule "ignore all cold outreach".
- A separate job must merge and remove. Anthropic names it "dreaming". OpenAI Codex does it after 6 idle hours.
- The job must write a proposal. In one study a full rewrite cut a memory from 18,282 to 122 tokens, and the accuracy fell from 66.7 to 57.1.

**On attention**

- The best tools sort all agents by what needs you. Claude Code, Devin and Codex each have a "needs input" group at the top.
- One card shows the exact question, numbered options and a default. You answer in place.
- Send one notification for one wait. Apple says not to repeat it. Show the age of the wait.
- An interruption in the middle of a task doubles errors. One at the end of a task costs almost nothing.

**On self-improvement**

- A second agent reads the finished runs and your feedback, and proposes a change to a skill. A person approves it. Warp and LangChain do this.
- Turn a repeated correction into a check or a skill, not into more text. OpenAI keeps its agent file at about 100 lines.
- One team measured a skill made from past runs: 9 of 25 runs passed without it, 25 of 25 with it. The method is not published.
- Proof is weak in general. One study found that context files did not raise success and added 20% cost.

## How big is the memory, and what must it hold

| Where | What loads in each session | Limit |
|---|---|---|
| Claude Code memory index | One line for each memory | The first 200 lines or 25 KB |
| OpenAI Codex agent file | The rules file | 32 KB. OpenAI's own file is about 100 lines |
| OpenAI Codex memories | Memories from past sessions | A memory that is not used for 30 days leaves |
| This harness | The last 20 index lines at the start | Target 120 lines. A warning only |

Your projects, measured on 2026-12-02:

| Project | Index lines | Index size |
|---|---|---|
| docker-manged-agent | 329 | 30.8 KB |
| Agentic-lab | 153 | 15.5 KB |
| Madhoobing-harness | 123 | 9.3 KB |
| orlan-claude | 123 | 8.3 KB |
| igrafx-trial | 106 | 8.0 KB |
| agentic-infra | 65 | 7.8 KB |
| 5 other projects | 4 to 25 | 0.3 to 2.4 KB |

**Save:** your corrections on the second time, your preferences, decisions that the code does not show, rules that a test proved, and where to find outside information.

**Do not save:** what the code or git records, release notes, one-time state, single cases, and procedures with steps. A procedure is a skill.

## Each change

### 1. "Waiting on you" becomes the home of the app

- **What you see:** the first screen is one list of what waits on you, for all projects, the oldest first. Then work that is ready for review, then the agents that work. Done work is folded.
- **Notification:** one banner with a sound for one wait. It says the project, the work in one line, and the question. A click opens the session that asked.
- **How we build it:** the app knows each wait already. We sort the list across projects, and add the macOS notification. You select the layout from 3 mocks first.
- **Good:** you see a blocked agent in seconds, in one list.
- **Bad:** it helps only at this Mac. The view of one project moves to second place.
- **Expected result:** a wait such as the 1 hour and 42 minutes is seen in about 1 minute at the desk. This is an estimate.

### 2. Answer on the card

- **What you see:** a question shows its options as numbered buttons, with the default marked. You press one key.
- **How we build it:** the CLI question commands take options and a default, in the same form as a plan question. The app writes your answer through the CLI.
- **Good:** an answer takes seconds, with no terminal.
- **Bad:** a fast wrong click is possible. So a choice that deletes, deploys or spends money has no one-key answer and is never the default.
- **Expected result:** single questions get an answer without the terminal. Change 5 measures it.

### 3. Memory rules and limits

- **What you see:** almost nothing. Each memory line has a type, and old lines are marked.
- **How we build it:** a type for each line, a warning when a similar line exists, a date of last use, and an optional "check again on" date. The save list and the do-not-save list go into the harness text.
- **Good:** a small change that follows what Claude Code and Codex publish.
- **Bad:** "not used for 30 days" can mark a line that is true but rare. So the mark only proposes.
- **Expected result:** with change 4, each project returns under 120 lines.

### 4. Session review at the end of a goal

- **What it is:** when a goal ends, the agent reads the transcript of that goal one more time and writes one page. Part 1 says what was built: screens, features, solution changes, with the code detail folded. Part 2 has at most 5 proposals for the memory and the harness.
- **Is it necessary:** yes. Agents only add memory lines, and your largest project has 329. And the lessons of this week reached the harness only because you asked me to read transcripts. I did the session review by hand 2 times.
- **How we build it:** a command makes a digest of the transcript without a model. A skill tells the agent to write the page from the digest. The command applies only what you approve, one line for each proposal.
- **Good:** the harness improves after each goal, and you keep control.
- **Bad:** one more page for you at the end of each goal, and it costs tokens. A wrong proposal that you approve repeats in each session.
- **Expected result:** a correction that you type 2 times becomes a rule. The research gives no number that I trust for this, so change 5 measures it.

### 5. Attention numbers

- **What you see:** for each project, the minutes that agents were blocked, your middle answer time, the number of questions, and the share answered with the default.
- **How we build it:** the CLI records the time of each question and answer already. We add the totals.
- **Good:** we see if changes 1 to 4 work. Today we guess.
- **Bad:** the "took the default" number can push toward agents that decide too much. It only proposes.

## The sequence

| Step | What | Waits for |
|---|---|---|
| 1 | The app notifies you, and the banner opens the session that asked | - |
| 2 | The attention rule in the agreement, the CLI and the skills | - |
| 3 | 3 mocks of the new home | - |
| 4 | Memory rules and limits | - |
| 5 | Attention numbers | - |
| 6 | Answer on the card | Step 1 |
| 7 | The new home of the app | Step 3 |
| 8 | The default after 30 minutes, and the list "decided without you" | Step 6 |
| 9 | The session review | Step 4 |
| 10 | The session review on the 4 projects with a large memory | Step 9 |

Steps 1 to 5 do not depend on each other. 5 agents can build them at the same time.

## Risks

- **The session review reads your transcripts.** They stay on this Mac. The command sends nothing outside.
- **A wrong memory line repeats in each session.** So each change needs your approval.
- **A web page can plant text in a transcript.** The review marks sessions that read the web.
- **More notifications can become noise.** Only a blocked agent gets a banner.
- **The proof for memory gains is weak.** So we measure before we build more.

## Not checked

- YouTube blocked the subtitles. For the talks, I read written summaries and the speakers' own posts.
- Research agents read the sources. I did not open each source page myself.
- The "after" flow charts are a design, not a test.

## New: one place to review

You wrote that you want everything in one review page, and no separate HTML page for a plan. I agree. This is what I found:

- **Why it occurred:** your global rules tell an agent to make a visual deliverable as a local HTML file. No harness rule says that a plan and its diagrams go into the plan review page.
- **The review page can do it:** it draws diagrams from text, as on this page.
- **The fork today:** the plan review page is the tool Plannotator. Your copy is `AliProgrammin/plannotator` on GitHub. It is a public fork. The original has the MIT and Apache 2.0 licenses, so a private copy with a new name is permitted when the license files stay.
- **A fact about GitHub:** a fork of a public repository cannot become private. A private copy needs a new repository that is not a fork.

:::question
One place: What goes into the plan review page?

- [ ] Everything that you review - plans, research, flow charts, session reviews and questions are one page there. A mock of a screen stays a real HTML page, and the plan links to it
- [ ] Everything, and mocks too - the review page shows a mock inside the plan. This needs a change in the review tool
- [ ] Only plans with questions - reports stay as HTML pages, as today

Recommended: Everything that you review - plans, research, flow charts, session reviews and questions are one page there. A mock of a screen stays a real HTML page, and the plan links to it
:::

:::question
Name: Do we change the name from Plannotator to Interrogator?

- [ ] Only the name that you see - the page title, the app tab, the harness text and the skills say Interrogator. The code inside keeps its names, so updates from the original stay easy to merge
- [ ] The full name, inside the code too - packages, commands and files get the new name. Each update from the original then needs manual work
- [ ] Keep the name Plannotator

Recommended: Only the name that you see - the page title, the app tab, the harness text and the skills say Interrogator. The code inside keeps its names, so updates from the original stay easy to merge
:::

:::question
Private copy: Where does our copy of the review tool live?

- [ ] A new private repository in your GitHub account - I copy the full history there, keep the license files, and point the harness at it. The public fork stays until you delete it
- [ ] A new private repository, and I delete the public fork - a delete cannot be undone, so I do it only after the private copy works
- [ ] Keep the public fork - no change

Recommended: A new private repository in your GitHub account - I copy the full history there, keep the license files, and point the harness at it. The public fork stays until you delete it
:::

:::question
Next step: What do I do after this page?

- [ ] Build and continue - I add tickets for the answers above, then build the plan in its sequence and do not ask between the steps
- [ ] Build only the one-place rule and the name now - the 10 tickets of the plan wait for your word
- [ ] Plan only - I add tickets for the answers above and stop. Nothing is built

Recommended: Build only the one-place rule and the name now - the 10 tickets of the plan wait for your word
:::
