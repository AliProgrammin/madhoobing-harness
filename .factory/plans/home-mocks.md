# The new home of the app: select 1 of 3 layouts

This is the one answer that the build needs from you for the home screen. The work: the first screen of the Harness app becomes one list of what waits on you, for all projects. The 3 mocks have the same content and the current design of the app. Only the layout is different.

Each mock is a real page that you can click. In each one you can answer a question with the keys 1, 2 and 3, reverse a decision, and switch to the state "Nothing waits".

## A. Inbox column

One list in priority order. The first question is large, with its options and the default.

![Layout A, inbox column](../artifacts/design/home-waiting/a-inbox.png)

- **Good:** one reading path. A question cannot hide.
- **Bad:** on a small window, the second "Decided without you" item and "Done today" are below the fold.
- **Open the page:** `.factory/artifacts/design/home-waiting/a-inbox.html`

## B. Two panes

The queue is on the left. The right side shows the full context of the selected item: the options, the last terminal lines of the agent, and the plan.

![Layout B, two panes](../artifacts/design/home-waiting/b-two-panes.png)

- **Good:** you answer with the evidence in view.
- **Bad:** the right side is mostly empty for a simple question.
- **Open the page:** `.factory/artifacts/design/home-waiting/b-two-panes.html`

## C. Board

One column for each group. "Waiting on you" is the widest column, on the left.

![Layout C, board](../artifacts/design/home-waiting/c-board.png)

- **Good:** you see all groups at the same time.
- **Bad:** 3 quiet columns use two thirds of the screen, and it is tight on a small window.
- **Open the page:** `.factory/artifacts/design/home-waiting/c-board.html`

## Not checked

- Light mode for A and C.
- The mocks inside the real app. They ran in a headless browser only.
- The color contrast was not measured.

:::question
Layout: Which layout do I build as the new home of the app?

- [ ] A. Inbox column - one list, the first question large. The calmest screen when nothing waits
- [ ] B. Two panes - the queue on the left, the full context on the right
- [ ] C. Board - one column for each group

Recommended: A. Inbox column - one list, the first question large. The calmest screen when nothing waits
:::
