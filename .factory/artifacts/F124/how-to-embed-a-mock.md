# How to show a mock inside a plan

A plan that the review tool (Interrogator) opens with `annotate <file>` can show a live HTML mock in the page. The owner sees the mock, uses its toggles, and writes a comment on it. The comment comes back with the other feedback.

## Syntax

Write a picture line whose target is the local `.html` file of the mock. Put it on its own line, with an empty line above and below:

```markdown
![Layout A](../artifacts/design/projects-column/a-open-column.html)
```

- The text in the square brackets is the title of the mock.
- The path is relative to the folder of the plan file. An absolute path also works.
- The file must end in `.html` or `.htm`.
- Do not add a query (`?x=1`), a fragment (`#top`), a second picture or other text on the same line. Then the line is a normal picture again.

## Example

```markdown
## Layout A: open column

![Layout A](../artifacts/design/projects-column/a-open-column.html)

## Layout B: slim rail

![Layout B](../artifacts/design/projects-column/b-slim-rail.html)

:::question
Which layout do we build?
- A: open column (Recommended)
- B: slim rail
:::
```

You do not need a screenshot of the mock any more, and you do not need to write the path as text.

## Size and controls

Each mock shows in a frame with a header. The header has these controls:

- **Viewport**: "Fit width" (default: the width of the text column, 560 px high), "1440 × 900" or "1280 × 800". A desktop size shows the page at that size and makes it smaller to fit the column. It never makes the page larger.
- **Open in new tab**: opens the mock alone in a browser tab.
- **Full screen**: shows the mock on the full screen. The page keeps its state. Press Esc or "Exit full screen" to go back.
- **Comment on this mock**: opens the comment box. The feedback then shows the comment as `Feedback on: "mock Layout A (a-open-column.html)"`, with the line number of the mock line. After the first comment the button shows the count, for example "Comment (1)".

The frame loads only when it comes near the screen, so a plan with 3 or more mocks stays fast.

## Limits

- The mock file must be inside the project of the plan. The project is the git repository that holds the plan (the nearest folder above it with a `.git` folder or file). With no git repository, it is the folder where the review started, if the plan is in that folder; else it is the folder of the plan. So a plan in `.factory/plans/` can show a mock in `.factory/artifacts/`. A path that goes out of the project, a symlink that points out of it, and a web address (`https:`, `file:`, `//host`) do not show. In their place the page shows a red message with the reason and the path.
- A file that does not exist shows "The mock file does not exist". A file larger than 2 MB does not show.
- The mock loads its own files (CSS, JS, images) only from its own folder and the folders below it. A link to `../shared/style.css` does not load. Keep each mock self-contained or keep its files next to it.
- The mock runs its scripts in a sandbox. It cannot read the plan, the answers or the comments, and it cannot send the review. Forms, pop-up windows and links that change the whole page do not work inside the frame. It can load files from the internet (for example fonts).
- A comment is on the whole mock. You cannot pin a comment to one element inside the mock.
- Mocks show in `annotate` sessions for a local file. The plan review of the Claude Code hook (`ExitPlanMode`) does not show mocks yet: there the line stays a picture.
- Mocks show only as a line of their own at the top level of the plan. A mock line inside a list, a quote or a question card stays a picture.

## Screenshots in this folder

- `plan-1-top.png`: a plan with 2 real mocks inside the page, at "Fit width".
- `plan-3-layout-b-1440.png`: Layout B at "1440 x 900", scaled to fit the column.
- `plan-5-after-comment.png`: a comment on Layout A in the comment panel; the button shows "Comment (1)".
- `plan-2-probe.png`: a test mock tries to read the review, send it and read the parent page. All 3 are blocked. Its CSS file next to it loads.
- `guard-1-top.png`: 5 refused mocks (out of the project, outside folder, symlink out, web address, missing file), each with its reason.
- `harness-layout-plan.png`: the harness layout (plan in `.factory/plans/`, mocks in `.factory/artifacts/`) in a git repository: both live mocks show inside the plan.
- `harness-layout-comment.png`: the same plan with the question answered, a comment on Layout A, and the probe mock (its CSS loads, its reads and its send are blocked).
