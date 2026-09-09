# B025 update dialog proof

## Result

The update dialog keeps its action buttons inside the viewport.
The header and actions stay in place. Release notes and reports scroll between them.
The action row wraps on narrow screens.
Only the update component changes. Other dialogs keep their existing layout.

## Reproduction before the fix

The real Electron app opened an isolated project with harness version 1.
The app carries version 17. At 480 by 420 pixels, the dialog bottom was 1120.625 pixels.
All three action buttons ended at 1103.625 pixels, below the viewport.
The reproduction exited 1 with `Error: Update action is outside viewport`.
`B025-update-before.png` shows the failure.

The reproduction uses an isolated registry and blocks credential reads before app import.
It disables terminal startup in its observation process. It does not change the user's app settings.
Its fixture remains at `/tmp/B025-update-proof` for review.

## Checks after the fix

Run these commands from `madhoobing-harness-ui` with `/opt/homebrew/bin` and `/usr/local/bin` on PATH.

- `npm run build`: exit 0. Electron and web builds passed. Vite reported its existing large-chunk warning.
- `npm run typecheck`: exit 0.
- `HERDR_SOCKET_PATH=/Users/alihussain/.config/herdr/sessions/m9-check/herdr.sock node scripts/update-check.mjs`: exit 0, 40 of 40 checks passed.
- `git diff --check`: exit 0 for the component and check script.

From the repository root, `node .factory/artifacts/B025-update-repro.mjs after` returned exit 0.
At 480 by 420 pixels, the dialog ends at 378 pixels. All action buttons end at 361 pixels.
`B025-update-after.json` records the measured bounds.

The expanded existing browser check uses the real version 1 to 17 update flow.
It checks bounds at 360 by 640 and 480 by 420 pixels.
It scrolls the long release notes and checks that the actions do not move.
It clicks the preview action at the smaller size, then exercises defer, success, and failure paths.
It checks that plan, success, and failure actions also fit the small viewport.
The real update writes the missing hook and new version. The failure fixture remains unchanged.
`B025-update-check.txt` holds the output.

The first regression runs exposed two test assumptions, which the test now handles.
The responsive layout hides the dock at small widths, so dock checks restore the original size.
Electron returns null for `page.viewportSize()`, so the test records `innerWidth` and `innerHeight` instead.
The failed runs reported `waiting for locator('.dock') to be visible` and `viewportSize: expected object, got null`.
A repeated dock failure came from a failed edit command with the wrong working directory.
A first build command also used the repository root and reported `Missing script: "build"`.
All final commands above ran from the correct directory and passed.

## Visual review

The before and after screenshots were inspected, along with ask, plan, success, and failure screenshots.
The buttons fit, their labels remain clear, and long text stays inside the scroll area.
The existing success toast briefly overlaps the dialog title at the small viewport.
It does not cover any action. This is outside the ticket's action-visibility requirement.
Screenshots remain local under `.factory/artifacts/B025-update-*.png`.

## Cleanup and handoff

The update check now closes its own Electron processes and fixture sessions even on a failed assertion.
It no longer kills all Electron processes from the app's binary path.
All checks and observation jobs ended. The parent-owned `m9-check` Herdr server remains running.
The parent session owns ticket closeout, the full app check, and cloud deployment.
