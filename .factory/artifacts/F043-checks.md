# F043 checks

## Result

The board filters tickets by milestone and shows the selected milestone description.
All milestones and No milestone preserve access to the full board and unassigned tickets.
The filter changes no project files and does not change agent work selection.
The shared core sends milestone bodies to both the desktop and web renderer.
Legacy milestone filenames with no metadata resolve to their milestone ID.
Selections remain per project during the app session. They do not persist after an app restart.

## Commands

- `npm run typecheck`: exit 0.
- `npm test`: exit 0, 93 tests pass.
- `npm run build`: exit 0, desktop and web builds pass.
- `npm run check:milestones`: exit 0, real web server and headless Chromium checks pass.
- `node scripts/milestone-check.mjs`: exit 0 after screenshot capture timing adjustment.
- `git diff --check`: exit 0.

The first new test expected undefined instead of the existing null error value. It failed with `expected null to be undefined`.
The assertion was corrected and the full suite passed.
The first desktop probe failed with `Electron failed to install correctly`.
The Electron dependency download failed with `RequestError: read ECONNRESET`.
The final browser probe uses the built web host and shared renderer instead. No desktop runtime test is claimed.
The build reports the existing bundle size warning for chunks larger than 500 kB.

## Visual check

Opened both screenshots and checked the filter, milestone notes, column counts, and narrow layout.
The screenshot fixtures use a legacy milestone file, an empty file, and a ticket-only milestone ID.
The final capture disables transition animations so the screenshot does not record a partial theme change.
The isolated web terminal shows `posix_spawn failed.` with the local test dependencies.
This unrelated finding is recorded in M000. No terminal code changed.

## Delivery

Source and build outputs are ready. No cloud deployment, installed app replacement, or live agent restart took place.
Named scopes and session filters are outside this ticket.
