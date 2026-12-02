# The new home of the app, round 2: your projects first

Round 2 of 2.

**What the work is:** the first screen of the Harness app. In round 1 you selected no layout. You wrote that you want to see your projects, go to them easily, and know if they need you, and that questions must use the question tool of each agent host. These 3 mocks follow that.

## What changed from round 1

- **The project is the main object.** Each project shows clearly if it needs you, with the reason in words and the age of the wait.
- **No answer buttons in the app.** The agent asks in its own session, with the question tool of Claude Code, Codex, OpenCode or pi. The home shows the question as a preview, and one click or the Enter key takes you to that session.
- **Keys:** 1 to 7 open a project. N goes to the next project that needs you.

Each mock is a real page that you can click. Each one also has the state "Nothing needs you".

## A. Project rows

One row for each project. The projects that need you are first.

![Layout A, project rows](../artifacts/design/home-projects/a-project-rows.png)

- **Good:** you see all 7 projects, the reason and each agent on one screen.
- **Bad:** the rows are dense on a small window, and the lower rows scroll.
- **Open the page:** `.factory/artifacts/design/home-projects/a-project-rows.html`

## B. Project sidebar

All projects stay on the left with a state mark. The selected project is shown in full on the right, with a view of the session where the question waits.

![Layout B, project sidebar](../artifacts/design/home-projects/b-project-sidebar.png)

- **Good:** the fastest navigation. The project keys keep their position. It shows that you answer in the session.
- **Bad:** you see the detail of one project at a time.
- **Open the page:** `.factory/artifacts/design/home-projects/b-project-sidebar.html`

## C. Project cards

The cards of the projects that need you are large and pinned in the top row.

![Layout C, project cards](../artifacts/design/home-projects/c-project-cards.png)

- **Good:** the strongest "needs you" signal.
- **Bad:** the screen moves when a state changes, and it does not hold 10 or more projects well. You have 11.
- **Open the page:** `.factory/artifacts/design/home-projects/c-project-cards.html`

## What I decided already, with the reason

- **The session view on the right of layout B is a view, not a control.** Reason: you want the question tool of the host, so the app does not answer for you.
- **No dock badge.** Reason: you refused it.
- **The 3 numbers of today stay in the bottom bar.** Reason: they are facts to look at, not work to do.

## Not checked

- The real look of the question prompt of Codex, OpenCode and pi. The mock draws the prompt of Claude Code.
- The mocks inside the real app. They ran in a headless browser only.

:::question
Layout: Which layout do I build as the new home of the app?

- [ ] B. Project sidebar - all projects on the left, the selected project in full on the right
- [ ] A. Project rows - one row for each project, the ones that need you first
- [ ] C. Project cards - large cards for the projects that need you

Recommended: B. Project sidebar - all projects on the left, the selected project in full on the right
:::
