# Your idea: no dashboard, a projects column in the workspace

Round 1 of about 1.

**What the work is:** you proposed to remove the dashboard and put a projects column into the workspace, beside the board and the terminal. The column shows each project and a small dashboard when something needs you. These 3 mocks show 3 forms of that column. Each mock is a real page that you can click.

## What I checked first

- **The terminal can hide its own project column.** The terminal tool has a setting for this. So the list of projects shows one time, in our column, and the terminal gets that width back. Today its own column uses about 320 px.
- **Nothing of the dashboard is lost.** "New project", the scan for projects, remove a project, "Skills", "Backups", "Update harness", the 3 numbers of today and "Decided without you" each have a place in each mock.

## A. Open column

A column of 240 px on the far left, always open. The projects that need you are first, with the reason in words and the age of the wait. The small dashboard is at the top, and the numbers of today are at the bottom.

![Layout A, open column](../artifacts/design/projects-column/a-open-column.png)

- **Good:** the reason and the age are always in view, for each project.
- **Bad:** the board keeps 582 px, so the "Done" lane folds to a strip. On a small window the column folds to the rail of layout B.
- **Open the page:** `.factory/artifacts/design/projects-column/a-open-column.html`

## B. Slim rail

A rail of 56 px with one mark for each project. A project that needs you has a strong mark and the age. The full column opens over the board when you move the pointer on it, or with a key. A line in the top bar says what needs you next.

![Layout B, slim rail](../artifacts/design/projects-column/b-slim-rail.png)

- **Good:** the board keeps 4 full lanes. It is the same on a small window.
- **Bad:** you see the reason in words for one project only, in the top bar. For the others you must open the column.
- **Open the page:** `.factory/artifacts/design/projects-column/b-slim-rail.html`

## C. Column beside the terminal

The column sits between the board and the terminal, in the place of the terminal's own column. Each project shows its sessions as a tree.

![Layout C, column beside the terminal](../artifacts/design/projects-column/c-terminal-side.png)

- **Good:** the session list is next to the terminal, where you answer.
- **Bad:** the board is the narrowest of the 3, and on a small window its lanes stack.
- **Open the page:** `.factory/artifacts/design/projects-column/c-terminal-side.html`

## The widths

| Layout | Board at a large window | Board at a 13 inch laptop | Terminal |
|---|---|---|---|
| A. Open column | 582 px | 606 px, the column is folded to a rail | 618 px, 82 text columns |
| B. Slim rail | 766 px | 606 px | 618 px, 82 text columns |
| C. Beside the terminal | 578 px | 418 px | 618 px, 82 text columns |

## What I decided already, with the reason

- **A and B are one design with 2 states.** The column of A folds to the rail of B with one key. So your selection is which state is the default. Reason: both mocks work this way already.
- **The terminal hides its own column.** Reason: one project list, and the terminal keeps its width.
- **No answer buttons in the app.** The agent asks in its own session. Reason: your decision.
- **The dashboard screen leaves.** With no project yet, the workspace shows one "New project" screen. Reason: your idea.

## Not checked

- **The keys.** The mocks use the plain keys 1 to 9 and N. In the real app these keys go to the terminal when you type there. The app needs a key with Cmd for this. I select the exact keys in the build.
- The mocks ran in a headless browser, not in the real app.
- I looked at the screenshots of A and B. The agent that made the mocks looked at all of them.

:::question
Layout: Which form of the projects column do I build?

- [ ] A. Open column by default - you always see each project with its reason. One key folds it to the slim rail
- [ ] B. Slim rail by default - the board keeps its full width. One key or the pointer opens the full column
- [ ] C. Column beside the terminal - the sessions of each project as a tree, next to the terminal

Recommended: A. Open column by default - you always see each project with its reason. One key folds it to the slim rail
:::
