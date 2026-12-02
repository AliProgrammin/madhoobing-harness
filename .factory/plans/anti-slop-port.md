# Port the "no slop" practices into the harness and your projects

Round 1 of about 1.

**What the work is:** you shared the talk "12 Rules for a Software Factory That Doesn't Ship Slop" by Dex Horthy. You want its concepts in your harness and your projects, and you want the port itself to be good work, not slop. This page gives the options, what I decided already, and 3 questions that need you.

Source: I read the written transcript page of the talk and the manifesto, and I ran one of the lint rule sets on the harness code. I did not see the video.

## The idea of the talk in one picture

An agent makes code fast. A person reviews slowly. So the work must be pushed back to the agent by checks, before it reaches you.

```mermaid
flowchart LR
    A[Work starts. A ticket, a request, or an incident] --> B[The agent builds]
    B --> C{Checks that the agent runs itself}
    C -->|A check fails| B
    C -->|All checks pass| D[A second agent reviews]
    D -->|It finds a problem| B
    D -->|It finds none| E[You review what matters. The plan, the result, the risky code]
    E -->|You find a problem 2 times| F[A new check or lint rule. Not a new note]
    F --> C
    E -->|Good| G[It ships]
```

The talk names this "back pressure". The important box is the last loop: a mistake that you find 2 times becomes a check, so you never find it a third time.

## Each practice of the talk, and where the harness is

| Practice | The harness today | Gap |
|---|---|---|
| Know the enemy: an agent adds code and does not remove it | Nothing measures this | **Yes.** No check for code that grows or repeats |
| Plan before you build, by "expected pain" | Grilling, the plan page, "Finalize the plan" | **Small.** The agent has no rule for which choice needs you |
| Show the plan as a picture | Mocks, flow charts in the plan | None, from version 73 |
| Let the agent test its own build | The browser skill, real form submit, evidence on tickets | None |
| Fight slop with lint rules | Nothing. 3 of your 11 projects have a lint tool, and the harness does not run it | **Yes.** The largest gap |
| A second agent reviews before you | The `verify` skill, at a milestone end | **Small.** Not for each ticket, by design |
| Keep decisions near the code | The memory, the plans, one place to review | None |
| A failure from a past session becomes a test | The session review ticket covers memory lines only | **Yes** |
| Review what matters, by the stakes | Low, normal and high risk in the agreement | **Small.** No page tells you what the agent did not check |
| Work starts from events | Only your prompt starts work | Yes, but large. Not in this plan |
| Feature flags and trials | Nothing | Yes, but it is for products with users. Not in this plan |
| Count what shipped, not the number of agents | The report names what a person can do now | None |

## What "no slop port" means for this work

A port is slop when it adds rules that nobody proves. So this port has 5 rules for itself:

1. **Each concept becomes a check that runs, not only a sentence.** A sentence in a skill does not hold an agent. A check that fails does.
2. **A number before and a number after.** We measure one project before the port and after it. If the number does not move, we remove the rule.
3. **Old code is not a failure.** A check looks only at the files that the agent changed. The trial found about 2,150 findings in the app code with all rules on. An agent must not use hours on that.
4. **A project keeps its own tools.** Where a project has a lint tool, the harness runs that tool. It adds no second set of rules.
5. **A small set that you approve.** No rule set comes in whole. One style rule gave 90% of the trial findings. Each rule earns its place with a real finding in your code.

## The 3 options

| | Option 1: text only | Option 2: checks that run | Option 3: the full factory |
|---|---|---|---|
| What it is | The practices go into the skills and the agreement as rules | Option 1, plus the checks: the lint of the changed files, a growth check, and "2 times makes a check" | Option 2, plus events that start work, feature flags, and tests made from past sessions |
| Work | 1 day | About 1 week, 4 tickets | Weeks. A goal of its own |
| Cost for each ticket of an agent | None | Seconds to run. I estimate some minutes to fix findings | The same, plus tokens for work that starts by itself |
| Does it hold an agent? | Weak. You saw this with the grilling rule: text alone did not work | Yes | Yes |
| Risk | The port is slop: rules with no proof | Wrong rules slow agents. The pilot and the numbers limit this | Agents start work that nobody asked for |

I recommend option 2.

## What I decided already, with the reason

You can change each one with a note.

- **Only changed files are checked.** Reason: rule 3 above.
- **The check warns and does not block.** Reason: a check that blocks gets turned off. The agent sees the warning before it says "done", and the report names it.
- **A project with a lint tool uses its own tool.** Reason: 2 rule sets can disagree.
- **TypeScript and JavaScript first.** Reason: it is the main language in 10 of your 11 projects. Python uses `ruff` and Go uses `go vet` in the same step. A language with no tool is skipped with one line.
- **The rules are copied into the project, with their license text.** Reason: the author of the rule set says to do it this way, and nothing loads from the network at run time.
- **The style rule stays out.** Reason: 90% of the trial findings, and no quality gain.
- **"Expected pain" goes into the grilling skill.** The chance that a decision changes, times how hard the change is. Low: the agent decides and lists it. High: a question for you. Reason: it is your rule "the agent needs me only when it truly needs me", as a measure.
- **A mistake that the session review finds 2 times becomes a lint rule or a test.** Reason: the manifesto, point 12, and it keeps the memory small.
- **A growth check.** For each ticket, the report says how many lines the agent added and removed, and names a file that grew past a limit. Reason: the talk says that agents add and do not remove, and today nothing shows it.

## The pilot, and how we know that it works

```mermaid
flowchart TD
    A[Measure the pilot project today. Lint findings, lines added and removed for each ticket, your corrections] --> B[Turn on the checks for the pilot only]
    B --> C[Agents build 10 tickets with the checks]
    C --> D[Measure again]
    D --> E{Better, and agents did not get slower by more than a few minutes for each ticket}
    E -->|Yes| F[Roll out to the other projects, one project at a time]
    E -->|No| G[Remove the rules that did not help. Try again with the rest]
```

## The tickets of option 2

1. **The changed-files lint step** in the CLI: it finds the tool of the project, runs it on the changed files, and warns at "done". This ticket is on the board already.
2. **The starter rule set for TypeScript**: the fast default rules, plus the rules from the trial that found real problems. You approve the list in a plan, with 3 real findings from your code for each rule.
3. **The growth check** in the report.
4. **"Expected pain" in the grilling skill**, and "2 times makes a check" in the session review.

Then the pilot, the numbers, and the roll-out.

## Risks

- **Agents get slower.** A check that finds much costs fix time. The changed-files rule and the pilot numbers limit this.
- **False alarms.** A lint rule can be wrong for your code. Each rule needs your approval, and a rule with false alarms in the pilot leaves.
- **A lint rule does not find bad design.** The talk says the same: checks are useful but not sufficient. You still review the plan and the result.
- **The numbers of the talk are from one benchmark.** I did not check them.

:::question
Depth: How far do we port the practices?

- [ ] Option 2: checks that run - the rules in the skills, plus the lint of changed files, the growth check and "2 times makes a check". About 1 week
- [ ] Option 1: text only - the rules go into the skills and the agreement. 1 day, and weak
- [ ] Option 3: the full factory - option 2, plus events that start work, feature flags and tests from past sessions. Weeks, a goal of its own

Recommended: Option 2: checks that run - the rules in the skills, plus the lint of changed files, the growth check and "2 times makes a check". About 1 week
:::

:::question
Pilot: Which project gets the checks first?

The pilot needs active work, so that 10 tickets pass through it soon.

- [ ] The harness itself - 228 source files, no lint tool today, and I work in it each day. A wrong rule hurts only us
- [ ] agentic-infra - 230 source files plus Python, Terraform and shell. It is your most active product, so a wrong rule slows real work
- [ ] Both at the same time - faster proof, and 2 places to watch

Recommended: The harness itself - 228 source files, no lint tool today, and I work in it each day. A wrong rule hurts only us
:::

:::question
Next step: When do I build this?

The attention and memory goal is in the build now. 4 of its 11 steps are finished.

- [ ] After the attention and memory goal - one goal at a time. The session review exists then, and "2 times makes a check" needs it
- [ ] Now, at the same time - more agents at one time on this Mac, and both goals change the same CLI files
- [ ] Plan only - the tickets go on the board, and nothing is built

Recommended: After the attention and memory goal - one goal at a time. The session review exists then, and "2 times makes a check" needs it
:::
