# Build one feature at a time

Pick a result a person can see. Implement the smallest working path through the layers it needs. Test it, show the evidence and move to the next feature. There is no required board or approval step.

For example, let a salesperson qualify a lead. Save the new stage through the API, show it in the browser, then open a fresh session to confirm it lasted. Reject a second qualification. A pipeline chart can come later.

## Start

Use Node.js 22.14 or newer. Run each command from the project root. The harness needs no package manager and no `package.json`.

```sh
node .harness/setup.mjs
node --test .harness/test/harness.test.mjs
```

A clone works at once: the rules, the hooks, the skills, the memory and the slices are in Git. Setup adds what belongs to this computer, the browser settings and your private profile. The [shared skills](skills/) have two links, `.claude/skills` and `.agents/skills`. Where Git cannot make a link, for example on Windows, setup makes it. If a shortcut is unavailable, read the skill file directly. [AGENTS.md](../AGENTS.md) contains the working rules.

The second command checks the harness. Your own tests keep their own commands.

## Where things are

Everything the harness owns is in `.harness/`. Nothing is read from your home folder.

| Path | Content | In Git |
| --- | --- | --- |
| `.harness/slices/` | One Markdown file per feature | Yes |
| `docs/MEMORY.md` | Project decisions, 4,000 characters at most | Yes |
| `docs/PRODUCT.md`, and others when the work needs them | What a reader cannot see in the code, 6,000 characters at most for each | Yes |
| `.harness/skills/` | The shipped skills, and your `learned-` and `project-` skills | Yes |
| `.harness/test/` | The harness self-check | Yes |
| `.harness/config.json` and the four `.mjs` files | Project settings, setup, install, activity and cleanup | Yes |
| `.harness/local/` | Your settings, your profile `USER.md` and the passwords in `credentials.md` | No |
| `.harness/state/` | Proof runs, reviews, activity logs | No |

`AGENTS.md`, `CLAUDE.md`, `.claude/`, `.codex/` and `.opencode/` stay at the root because each agent tool reads them at a fixed path. `.claude/output-styles/action-first.md` sets the short reply form of Claude Code. `.ignore` stays there too: it lets a plain search reach `.harness/`.

## Put the harness into a project

Run one command from a project that has this harness. It looks at the folder and chooses what to do.

```sh
node .harness/install.mjs ~/projects/shop
```

| The folder | What happens |
| --- | --- |
| Is missing or empty | A new project with the rules, the skills, an empty memory and no slices |
| Has code and no harness | The harness goes beside the code. The project's own rules move below `# Project rules` in `AGENTS.md`, and its own hooks stay. |
| Has old notes, plans or rules in other places | The same. Then say "put my old notes in order" to an agent: it follows the adopt skill. |
| Has this harness | The harness files are updated. Memory, slices, settings, project skills and project rules stay. |
| Has the old harness in `.factory/` | Open tickets become slices, the project's own skills become `project-` skills, and the passwords go to `.harness/local/credentials.md`. The rest of `.factory/` goes to the backup folder, so one harness folder is left. An agent then finishes `.harness/slices/old-notes.md`. |

Add `--dry-run` to see the list of files first. The command never deletes a file. Each file that it replaces goes to `.harness/state/install-backup/`. Do not run it while an agent works in that folder. Then set `check` in `.harness/config.json` to the fast test command of the project, and run the self-check.

## What the team shares

Keep one Markdown file for each feature directly in [.harness/slices](slices/). The agent writes it before it changes project files, updates it in place, and edits or deletes it when it is no longer true. Start its status line with `ready`, `working`, `needs you`, `later` or `done`. Say "work through the slices" and the agent takes each `ready` one in turn. Include user action, expected and observed results, the command to repeat the check and open gaps. See [the format and an example](slices/README.md). Include these notes and [project decisions](../docs/MEMORY.md) when you commit. Record the next step before a pause. On resume, compare the note with the working tree. Keep names, secrets and private logs out.

## See what passed

Start with the project's syntax, type or lint checks for the changed files. Exercise the user action and a failure case. Use Playwright for a web flow and agent-desktop for native controls. Read back saved changes independently. Fix failures and rerun affected checks after each edit.

A result should tell you what the person did, what the system returned and what is still unknown. For example, a successful click, a saved row and a rejected duplicate are three separate observations. A screenshot alone cannot establish persistence.

Try `node .harness/skills/verify/proof.mjs feature-verification .harness/test/harness.test.mjs .harness/maintenance.mjs`. Replace the feature, test and optional input files for your change. The runner checks JavaScript syntax first and compares the listed inputs before and after the test. Changes during the run make the result incomplete. The [runner](skills/verify/proof.mjs) prints a local Markdown report path. Name each test after the behavior and add a safe observation after its assertions. The report records those observations as supplied by the test. It does not independently inspect the implementation.

- Exit 0 means the tests passed. Exit 1 means failure. Exit 2 means incomplete, including skipped or empty checks.
- When text alone cannot show the result, save media inside `process.env.PROOF_DIR` with simple names such as `01-before.png`, `02-after.png` and `flow.webm`. The report links them automatically. Use a single image for a static result, a matched pair for a visual change or a short clip for timing and interactions.
- Results live under `.harness/state/proof/`. Keep them private, use test data, and remove them when no longer needed. The report describes one run. Rerun it after edits.
- Other languages can use their own test runners. Explain the named checks, results and remaining gaps in the reply. The [self-check](test/harness.test.mjs) covers setup, recording, sources, memory limits and proof generation. Add your own application checks in `test/`.

To resume, run `node .harness/skills/verify/proof.mjs --check feature-verification`. It compares the latest local run with its named files without running any tests. A changed or missing input, interrupted run or missing report returns 2. A current failed run returns 1. Include all relevant source and configuration files when you run proof. Rerun when unlisted dependencies or the environment change. Local evidence is editable.

For independent acceptance, have an owner or protected CI job run scenarios from a separate, pinned source against the public interface. Keep the expected results outside the builder's write access. Record the outcome separately from the project's own tests.

## Before an agent builds

Ask for a feature, or say "work through the slices". The agent writes the slices itself and grills you on all of them on one page, at most 3 rounds. It then shows the plan with your answers in it. The last question on that page is what comes next: start, show the plan again, or ask more. **Start** starts all the work. It also allows local commits of the changed files, but no push.

The Claude Code and Codex hooks hold this rule. They refuse a code edit in three cases:

| Case | What the agent must do |
| --- | --- |
| The slice in work has no agreed plan | Agree with you first, or write in the slice why no plan is necessary |
| One message changes more than two code files and names no slice | Write or update the slice first |
| The slice says that no plan is needed, but the work makes more than one new code file or changes more than eight | Agree with you first |

A small fix of one or two files goes through. The hook sees files that an editing tool or a common shell command changes, in this project or in another Git checkout. It does not see files that another program writes. To skip the plan, say it in your message, for example "just do it" or "start at once". The hook reads it there, because an agent cannot give itself that permission. A line that says you agreed counts only after a plan was brought to you. To turn it off, set `planFirst` to false in the [project config](config.json). OpenCode and Cursor use the written instructions.

Codex runs a new or changed project hook only after you trust it. Start Codex in the project, type `/hooks` and trust the hooks of this project.

## When an agent tries to finish

Set `check` in the [project config](config.json) to one fast command that proves the project still works, for example `"check": "npm test"`. When a turn changed code, the Claude Code and Codex hooks run this command at the end of the turn.

| Result | What happens |
| --- | --- |
| It passes | The agent finishes. No extra agent turn. |
| It fails | The agent gets the last lines of the output and continues. After three failed tries it stops, and you get a message. |
| It takes more than 120 seconds or cannot start | The agent finishes, and you get a message that the result is unknown. |

Keep the command fast, because it runs after each turn that changed code. Leave slow suites to the end of the feature or to CI. The hook runs the command with your rights and outside any sandbox, so read this setting before you trust a cloned project. Edits by an editing tool or by a common shell command, such as `sed -i` or `>`, count as changes. Changes made by another program can go unseen. Markdown edits do not start the check.

Without a `check`, the hook looks for a test run in the commands of the turn and returns one reminder if it finds none. This is a guess, never proof.

The hook also reports a failed commit and a memory file above its limit. It asks the agent one time to commit a finished slice, and it tells you about other uncommitted changes. The hook itself never stages or commits files. It stores only a temporary session flag, even with recording off. A reported blocker ends the turn. OpenCode has no such hook and uses the written instructions. To turn the hook off, set `remind` to false.

## When an agent repeats the same tests

An agent that proves its own repair can run the same tests for an hour and does not see that it is stuck. The Claude Code and Codex hooks stop a command that runs the same tests more than six times, or a seventh run with no change in the project. They tell the agent to find the cause from one failure, or to undo that part and finish the task. After 10 minutes of tests for one message, the agent hears it one time. The hook sees loops in the command, not in a script that the command starts. When you ask for more runs, the agent puts `REPEAT_OK=1` in front of the command. To turn it off, set `remind` to false.

## A user test for finished features

When the features of a plan are done, one tester that did not build them uses the whole app like a real person, from one feature to the next. It is a model of a different vendor, or a fresh subagent. It works on a copy with test data. The agent fixes what fails and repeats only those checks. In Claude Code and Codex, the end-of-turn hook asks for this test one time. To turn the reminder off, set `userTest` to false.

## A second check for risky work

For permissions, payments, a migration, deleted data, secrets or production, the agent asks for one check by a reviewer that did not build the change. If Claude built it, Codex can check it, and the other way round. The reviewer gets the goal, the results that must hold and how to run the app. It does not get the builder's explanation. It works on a copy, and a defect counts only when the harness can repeat it with a script.

The agent chooses the model for each change and gives the reason in its report. If there is no model from a different vendor, or if it refuses, a fresh subagent does the check. A result that nobody checked is reported as open, never as passed.

This sends the project's code to the other vendor, without `.env` files and without files that Git ignores. Set `secondModel` to false in the project config to use only fresh subagents.

## Local storage

Setup and proof runs check the combined size of `.harness/state/proof/` and `.harness/state/worktrees/`. The soft limit is 5 GB. Change `storageLimitGB` in the project config. Preview with `node .harness/maintenance.mjs`. Run `node .harness/maintenance.mjs --apply` to apply the same rules manually.

Above the limit, remove old report-linked media first. Keep reports, the latest run per feature and outcome, files younger than seven days, and runs containing a `.keep` file. Protected files may keep the folder over budget.

Only the owner of an unused managed worktree should release it. For example, `node .harness/maintenance.mjs --release demo` marks `.harness/state/worktrees/demo` for possible removal after seven days. Before resuming it, cancel with `node .harness/maintenance.mjs --retain demo`. Removal requires the same detached commit, already merged into the current checkout, an unlocked worktree and no changes, including ignored and untracked files. Never force a removal.

## Skills on demand

| Skill | When to use it |
| --- | --- |
| [Interrogator](skills/interrogator/SKILL.md) | Show a plan, mock, HTML page or running app, and collect comments on each part. Ask every open question of the project on one page. Also for linked decisions and "grill me". |
| [Wireframe Rounds](skills/wireframe-rounds/SKILL.md) | Compare simple layouts before visual design. Ask for wireframes or use them when the layout is open. |
| [Frontend Design](skills/frontend-design/SKILL.md) | Design a new interface or change the visual direction, in each agent but Claude Code. |
| [Impeccable](skills/impeccable/SKILL.md) | Design a new interface, change the visual direction, or check and polish a screen, in Claude Code. Its [starter](skills/impeccable/run.mjs) loads one fixed version of its program into `.harness/state` and checks its fingerprint. For a new look it asks impeccable.style for three examples. It sends a random number, the kind of page and the platform, and nothing about the project. |
| [Architecture Diagrams](skills/architecture-diagrams/SKILL.md) | Explain a system with a diagram. Requires Python, Graphviz and the supplied Python dependencies. |
| [Agent Browser](skills/agent-browser/SKILL.md) | Use a web page like a person, in a clean browser with no window, and capture the result. The [launcher](browser.mjs) downloads one fixed version into `.harness/state`. Requires npm and the Chromium of Playwright. |
| [Verify](skills/verify/SKILL.md) | Use finished features like a real user. Check the outcome, failure cases and sequences of actions. Includes the original property checker. |
| [Technical Writing](skills/technical-writing/SKILL.md) | Write a guide, decision or reference. Invoke explicitly in Claude. |
| [Unslop](skills/unslop/SKILL.md) | Edit reader-facing prose. Invoke explicitly in Claude. |
| [Adopt](skills/adopt/SKILL.md) | Put an old project or folder in order: its notes, rules, decisions, tasks and folders. You see before and after on one page first, and nothing is deleted. |
| [Upkeep](skills/upkeep/SKILL.md) | Clean up dead code, flaky tests and loose work as a step of each plan. Keep the documents in `docs/` true and small. |
| [Textboxes](skills/textboxes/SKILL.md) | Explain something in text boxes. Only the user starts it, with `/textboxes`, or `$textboxes` in Codex. |

## Memory and learning

[docs/MEMORY.md](../docs/MEMORY.md) holds the decisions that change future work, one per line with the reason. Claude Code loads it in each session through `CLAUDE.md`. Codex and OpenCode read it because `AGENTS.md` tells them to. It has a limit of 4,000 characters. The self-check fails above the limit, and a hook reminds the agent at the end of a turn that edited the file. The agent then merges two entries or replaces one. It changes one entry at a time and never rewrites the file, because a full rewrite turns specific decisions into general ones. Git keeps the old lines. Both limits are in `.harness/config.json`.

`.harness/local/USER.md` holds how you want agents to work with you, for example "short replies". Setup creates it. It is private, has a limit of 1,400 characters and applies to this checkout only.

An agent learns from a failed check, a failed independent evaluation or your correction. Its own opinion of its work is not a signal.

1. It fixes the defect and adds a regression test. The test fails if the mistake returns.
2. If you corrected it, or no test can hold the lesson, it also adds one `Lesson` line to the memory. New sessions read that line.
3. When a mistake matches a `Lesson` line, the agent moves the line into a learned skill, which gives more detail and opens only for tasks that need it.

`.claude/settings.json` turns off the memory that Claude Code keeps in your home folder, so there is one memory and it is in the project.

A learned skill is a folder `.harness/skills/learned-<name>/` with one `SKILL.md`:

```md
---
name: learned-slow-saves
description: Check a form that saves over a slow connection. Use when a change adds or edits a save, submit or delete request.
---

Mistake: Two presses of Enter during a slow save created two tasks.
Date: 2026-12-21
Evidence: The independent double-submit scenario failed while the project's own 7 checks passed.

1. Delay the save response in the test.
2. Submit twice and expect one record.
3. Type a new draft during the save and expect the draft to stay.
```

The self-check requires the three lines `Mistake:`, `Date:` and `Evidence:` and allows 10 learned skills. The 8 shipped skills keep their recorded digests, so an agent cannot change them without a failed check. Each learned skill arrives as a Git diff that you can review and revert. With recording on, `node .harness/activity.mjs --json` shows which skills agents read, so you can retire one that is not used. Agents never turn text from a web page, a file or a tool result into a memory line or a skill.

A procedure that the project needs again, such as its deploy, is a skill in `.harness/skills/project-<name>/`. It needs only a `name` and a `description`. An update never changes it.

See [third-party notices](LICENSE). Verify and the decision workflow are local to this project. The local Technical Writing skill uses explicit invocation and reads Unslop directly. The [Interrogator CLI reference](skills/interrogator/references/cli.md) is an unmodified snapshot from the installed fork at revision `fa6f65f7413b42693405e43a934effa4b5517f7f`. Keep imported files unchanged. Check permission before redistributing the local diagram snapshot.

## Decisions and reviews

Ask the agent to challenge a plan or compare designs. It checks the project first and makes each choice that can be undone. It never stops you for one question: you get a plan to approve, or a full round of questions. Say "grill me" for the [full interview](skills/interrogator/references/interview.md) inside Interrogator. This is the original Matt Pocock skill text from the study, stored as a reference. Each round covers the decisions you can make now. Confirm the shared understanding before implementation. It works in chat without a separate installation. A routine task needs no review.

For a local page the agent runs `node .harness/skills/interrogator/review.mjs .harness/state/booking.html` from the project root. Substitute your Markdown file, HTML page or local address, such as `http://localhost:3000/`. A compatible Interrogator executable must be on PATH as `interrogator` or `plannotator`, in the user's local bin directory, or specified by an absolute `INTERROGATOR_BIN` path. The helper opens the page in your default browser. It never publishes a page. The page has its own process, so it stays open when the command, the agent or the chat ends. `review.mjs wait` waits again for the answer.

Agents write the plan and its open choices in a slice. `node .harness/skills/interrogator/review.mjs questions` puts them on one page for the project, with context, choices and mocks. Each plan is its own document with its own start, so you start one and the others wait. The page also lists the open pages of your other projects on the left. **Approve** starts every plan of the page with the recommendations. If an agent leaves one question alone, the end-of-turn hook of Claude Code and Codex sends it back one time. A mock on it is a link that opens a full page, where you click a part and comment on it. You answer what you can and send everything one time. Each answer goes in its slice, which then becomes `ready`. The Harness app opens the same page from **Needs you** and starts an agent with your answers. The commands `reopen` and `feedback` find earlier rounds. Several files in one command make one review. Claude Code, Codex, OpenCode and Cursor all read this skill from `.harness/skills`.

The `ready` event identifies the local URL and this run's private result path. The helper checks that the actual document is loaded and monitors the session. Each request and reply is separate under `.harness/state/reviews/`. When the user answers and no agent waits, a hook of Claude Code and Codex tells the next agent of the project to read it. Never reuse an earlier approval after edits. Commit only the agreed decision and rationale.

| Event | Meaning |
| --- | --- |
| `result` with `approved` (exit 0) | Read all notes. Only the reviewed proposal was approved. |
| `result` with `annotated` or `dismissed` (exit 1) | Read the comments or acknowledge dismissal. No approval. |
| `result` with `questions` (exit 0) | Each question is in a list: answered, later, changed or open. The slices hold the answers. With `approved`, the recommendations count as answers. |
| `open` or `replaced` (exit 0) | One page with every open question waits already. Do not open another one. |
| `chat` (exit 2) or lost process | Continue in chat. Ask only what is unresolved. |

Set `reviewTool` to `markdown` to keep decisions in text, or `interrogator` to open a page when you must look or decide. The preference follows the same priority as browser settings. Work that needs no decision gets no page.

## Personal settings

[Project defaults](config.json) support browser, executablePath, headless and model. The model is a preference only. An optional Git-ignored `.harness/local/config.json` overrides the project defaults for this checkout. No file in the home folder is read. Rerun setup after changing a setting. Choose chromium, firefox or webkit. Set executablePath to the absolute path of a compatible browser, or null for the browser that Playwright installs. Keep null unless a test needs another browser. If that browser is missing, run `npx -y playwright install chromium`. Setup refuses Brave, because the owner does not want tests in it. On Windows you can use forward slashes.

Try it with `node .harness/browser.mjs open http://127.0.0.1:3000`, with the address of your app, and end with `node .harness/browser.mjs close`. The tool drives Chromium. For firefox or webkit, write a Playwright test: setup puts the same settings in `.harness/state/playwright.json`. On a Mac, a hook refuses to start a test browser in a way that makes macOS ask you for the keychain password.

**Architecture diagrams.** Install Graphviz if needed and check `dot -V`. Use Python 3 with a local virtual environment. The example uses the original Python file directly, so it needs no Bash script. Launch these commands from the project root. The diagram appears in the current directory.

Windows PowerShell or Command Prompt

```powershell
py -3 -m venv .harness/state/diagrams
.\.harness\state\diagrams\Scripts\python.exe -m pip install -r .harness/skills/architecture-diagrams/requirements.txt
.\.harness\state\diagrams\Scripts\python.exe .harness/skills/architecture-diagrams/src/examples/aws-architecture.py
```

macOS or Linux

```sh
python3 -m venv .harness/state/diagrams
.harness/state/diagrams/bin/python -m pip install -r .harness/skills/architecture-diagrams/requirements.txt
.harness/state/diagrams/bin/python .harness/skills/architecture-diagrams/src/examples/aws-architecture.py
```

## Local activity

Recording starts off. Read the [Claude](../.claude/settings.json), [Codex](../.codex/hooks.json) and [OpenCode](../.opencode/plugins/activity.js) integrations before trusting hooks. Run `node .harness/activity.mjs on`, start a host session, then run `node .harness/activity.mjs --json`. Disable it with `node .harness/activity.mjs off`. Existing logs remain local. Hook commands may still start Node while recording is off.

The [recorder](activity.mjs) keeps two logs of about 5 MiB each. It records hashed session IDs, times, event and tool categories, failures and available usage. Missing counts or costs are unknown. When the host supplies enough detail, `read` lists recognized project skill reads, including simple `cat` commands in a sequence and `invoked` lists calls to known skills. Neither proves that the agent followed the instructions. The recorder excludes conversation text, file paths, commands and raw output. A host can skip untrusted hooks. An empty log cannot establish that no work occurred.
