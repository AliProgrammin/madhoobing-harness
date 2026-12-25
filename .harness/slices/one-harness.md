# One harness, one folder, in every project

**Status** done - 12 projects, the app 0.8.0, Interrogator 1.0 and the public start command work.

**Plan** approved by the user on 2026-12-24 - "Start all three", on the page "Everything that waits for you"

**Outcome** Each project has one harness folder that works from a clone. The app, the harness and Interrogator use it, and nothing of the first harness is left.

## Acceptance examples

| Action | Expected | Observed |
| --- | --- | --- |
| Look for `.factory` in a project of the app | It is not there | True in 12 projects |
| Clone a project and run its harness test | It passes without the app | True in 12 projects |
| Run `npx github:AliProgrammin/madhoobing-harness my-shop` | A new project with the lean harness | True from GitHub, also without a login. The new project passes its 37 tests |
| Open the app 0.8.0 | It has the Changes tab with Commit, and Files with the viewers | Installed. The packed app passed 7 of 7 checks, and the build passed all checks of `npm run check` |
| Leave a review page without a tab, then open it again | The page and its answers stay | True in the live Interrogator |

## Next

The report page has the next plan: dead code, four films that are not in Git, and what goes to `main` in the other projects.
