# Session review: your attention first, and a memory that stays small

Round 1 of 1.

**What the work was:** you shared 2 talks and asked for a plan, and then for the build. In one day and one night the harness went from version 72 to version 78, the review tool became Interrogator, and the app lost its dashboard and got a projects column. This page says what was built and what the harness can learn from the session. This is the first session review that the new command made.

## Part 1: What was built

### What changed on the screens

- **The app opens on a project, with a projects column on the left.** The dashboard screen is gone. The column folds to a slim rail, and you can drag its edge. The projects that need you are first, with the reason and the age of the wait.

  ![The projects column in the real app](../artifacts/F118/need-open-1440.png)

  <details><summary>Code detail</summary>

  New: `src/renderer/src/column.ts`, `fit.ts`, `components/ProjectsColumn.tsx`, `components/RemoveProject.tsx`. Removed: `components/Dashboard.tsx`. Changed: `App.tsx`, `store.ts`, `Dock.tsx`, `Workspace.tsx`, `Palette.tsx`, `styles.css`, `core/factory.ts`, `core/terminal.ts`. 23 check scripts now use one helper, `scripts/_open.mjs`. Commits 3423e20, f7faabb, d54b40c.
  </details>

- **The column lists what an agent decided without you**, with the way to reverse each decision.

  ![The list Decided without you](../artifacts/F118/fix-decided-open-1440.png)

- **A plan shows a live mock inside the review page.**

  ![2 live mocks inside a plan](../artifacts/F124/harness-layout-plan.png)

  <details><summary>Code detail</summary>

  In the review tool: commits 991e8df, 5bb2840, 2f01165, c697a15. The mock runs in a closed frame. The syntax is a picture line that points to an HTML file. The how-to is `.factory/artifacts/F124/how-to-embed-a-mock.md`.
  </details>

- **The review page has the name Interrogator**, in its title, its header and inside its code.
- **The app sends a notification when an agent waits.** Not proven: see "What I did not check".

### New features of the harness

- **Version 73:** one plan holds all that you review. The last question of a grilling round has "Finalize the plan".
- **Version 74:** a question carries its context and a default. Memory lines have a type and an age. The status command shows the attention numbers. A single question uses the question tool of the agent host.
- **Version 75:** the lint skills `install-anti-slop` and `migrate-oxlint-config`, as they are, and our skill `lint-practices`.
- **Version 76:** the session review, as a command and a skill.
- **Version 77:** after 30 minutes the agent takes its default for a choice that it can undo.
- **Version 78:** a mock shows live inside a plan.

<details><summary>Code detail</summary>

CLI source: `madhoob-harness/src/06`, `07`, `08`, `09`, `10`, `10b-session-review.mjs` (new), `11`. Skills: `grilling`, `harness-cli`, `lint-practices` (new), `session-review` (new), 2 skills from other authors. 6 releases, each with the full suite at exit code 0, each rolled out to the 10 projects.
</details>

### Changes in the solution

- **The review tool runs from a stable copy**, in `/Users/alihussain/.local/share/interrogator-stable`. Work on the tool no longer touches the page that you use.
- **Our copy of the review tool is the private repository** `AliProgrammin/interrogator`.
- **The harness repository has a lint**, as the pilot: `npm run lint`, 1.3 seconds, 623 findings in old code as the baseline.
- **The terminal hides its own project column.** The app wrote 2 marked lines into your terminal settings file and kept a backup.

### What I did not check

- **The notification banner.** The code is in the installed app and its tests pass. In the night the screen was off, so I have no proof of a real banner or of the click.
- **A real wait of 30 minutes.** The tests set the clock.
- **Light mode** of the new column, and the **Full screen** button of a mock.
- **Codex, OpenCode and pi** for the session review. It reads Claude Code sessions only.

## Part 2: What to learn

The session had 15 messages from you, 6 plan pages, and 1 stop at the usage limit. The digest marks 2 real corrections from you: "why we did not create a plan in the review page" and the mock rounds where no layout fitted. Both are in the harness now, as version 73 and as the projects column. These 3 proposals are what is left.

:::question
Your global rules: Do I change the line in your global rules file that caused the HTML plan page?

Your file `~/.claude-work/CLAUDE.md` says "Save visual deliverables as self-contained local .html files". The harness now says that a plan, a report and a diagram go into the review page. The 2 rules disagree, and the global file wins in each project. The change: the line keeps HTML files for mocks, and sends plans, reports and diagrams to the review page.

- [ ] Yes - I change that one line and show you the new text
- [ ] No - the file stays as it is

Recommended: Yes - I change that one line and show you the new text
:::

:::question
Proof by a helper agent: Do I add this rule to the harness?

2 times in this session a helper agent reported "it works" and it did not: the review tool built in its work folder but not in a fresh copy, and the mock showed in the test folder but not in the folder layout of your projects. I found both only because I tested again in the real place. The rule, for the skill on parallel agents: a helper proves its work in a fresh copy and in the real folder layout of a project, and the main agent tests one real case before it accepts the work.

- [ ] Yes - add the rule to the skill, as the next harness version
- [ ] No - keep the skill as it is

Recommended: Yes - add the rule to the skill, as the next harness version
:::

:::question
Helper agents and your usage limit: How many helper agents on the largest model can work at the same time?

You asked for the largest model for the helpers. 4 of them at the same time reached your 5-hour limit in about 1 hour, and all work stopped until the reset.

- [ ] 2 at the same time - slower, and the limit holds longer
- [ ] 4 at the same time, as in this session - faster, with a stop when the limit comes
- [ ] The largest model only for hard work - I select a smaller model for simple work, such as mocks and test repairs

Recommended: The largest model only for hard work - I select a smaller model for simple work, such as mocks and test repairs
:::
