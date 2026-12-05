# Session review - 2026-12-05

The goal of this day: analyze docker-manged-agent and correct where the harness fails it.

## What was built

- **A ticket in review is work.** An agent gets it before new work, and it holds a stop. A ticket has 2 states only: work for an agent, or handed to the owner with a reason.
- **One card for a login that expired.** Tickets wait on the login, not on 21 questions.
- **At most 3 milestones in work,** and each new ticket names its line of the brief.
- **A memory archive** with a search by fit when an agent starts a ticket.
- **A plan is shown only on the review page.** No window opens by itself.
- **In docker-manged-agent:** the address of the product, the test command, and 2 duplicate memory lines retired.

Harness versions 92 to 95. Only 95 went to the projects.

## What went wrong, and what to learn

- **3 independent checks found 11, 8 and 6 defects.** The builder's own tests passed each time. One defect made the command for the next work hang for ever. No project got those releases, because the roll-out waited for the checks.
- **2 designs failed 2 fix rounds and were replaced.** Each time the first design gave an agent a private way around a rule. The second design used only ways that the owner already sees.
- **My first rule for the memory sort was wrong.** It moved decisions about money and security to the archive, because their title starts with a ticket number. I had told the owner that the sort was safe.
- **A reader agent looked in the wrong folder** and reported "nothing confirmed". I had not checked where the session files are.
- **Yesterday I installed an app build whose own check had failed.** I saw it one step later.

## Proposals

:::question
[s1] A guard change waits for its check: Do I make that a rule of the release command?

Today I held releases 92 to 94 back by my own decision. The release command does not know that a change touches the stop check, the question gate, or the memory.

- [ ] Yes - a release that changes the stop hook or the question gate prints a line: "an independent check must pass before the roll-out", and the roll-out skill asks for the check result
- [ ] Text only - the rule goes into the roll-out skill, with no change to the release command
- [ ] No - it stays my decision in each case

Recommended: Yes - a release that changes the stop hook or the question gate prints a line: "an independent check must pass before the roll-out", and the roll-out skill asks for the check result
:::

:::question
[s2] The checker's boards in the suite: Do I add the 128 case matrix and the 20 random boards to the harness tests?

Each independent check wrote scripts that build boards in many states and run the stop check on each. They found what the builder's tests did not. They exist as scratch files only. A test with 12 mixed boards and a time limit is in the suite from release 95.

- [ ] Yes - the matrix and the random boards run in the full suite. It adds about 1 minute
- [ ] Yes, before a release of a guard change only - not in each full run
- [ ] No - the test with 12 boards is enough

Recommended: Yes, before a release of a guard change only - not in each full run
:::

:::question
[s3] The app install: Do I change the install step so that it cannot use a failed build?

Yesterday the build command failed at its last check, and my next command installed the files that it left.

- [ ] Yes - one script builds, and installs only on exit code 0. Agents use that script, not single commands
- [ ] No - the skill text says it, and that is enough

Recommended: Yes - one script builds, and installs only on exit code 0. Agents use that script, not single commands
:::

## Seen one time

- The age of the oldest ticket in review shows as 0 days in docker-manged-agent, because each ticket file changed today.
- The dream script ignored the option for the count of days after a first run. Corrected.
- With a background job in progress, the stop check lists free work one time and then lets the agent stop. That is an old rule, from before this work.
