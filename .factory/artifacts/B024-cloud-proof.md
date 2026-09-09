# B024 cloud proof

## Result

The image paste fault is corrected on the live cloud Harness.

```text
https://d2s1isbdxjbrjf.cloudfront.net/
```

## Failure

A real browser clipboard held a 1 by 1 PNG. The Orbit terminal received the paste shortcut.
No path appeared, and the browser console showed no error.

Xterm handles paste on `.xterm-helper-textarea` and stops the event from bubbling.
The Harness listened for paste in the bubble phase on `.term-host`.
The prior synthetic tests dispatched directly on `.term-host`, so they bypassed the fault.

## Correction

The terminal container now uses `onPasteCapture`. It sees image files before xterm stops the event.
The handler does not cancel the event, so xterm still handles plain text.
Image drop behavior stays unchanged.

The cloud checkout was at `5a3960c`. It had unrelated untracked files.
No existing file was changed except `Dock.tsx`.
The deployment did not pull the thirteen newer local commits.

The cloud `npm run build:web` completed. It built 62 web modules and 14 server modules.
The running server was not restarted. Its service uses `KillMode=process`.
The existing login session and Herdr panes stayed active.

## Live browser proof

After reload, the same real browser action saved this file:

```text
/home/ubuntu/projects/orbit/.factory/artifacts/pasted/2026-09-09-1.png
```

`stat` reported 70 bytes. The terminal received the full path once.
A second clipboard check pasted `b024-text-paste` as normal text.
The text was cleared and was not executed. The browser console showed no paste error.

The 70-byte PNG remains as local test evidence in Orbit's ignored pasted-artifact folder.

## Local checks

- `npm run typecheck`: exit 0.
- `npm run build`: exit 0.
- `node scripts/paste-check.mjs`: exit 0, 3 of 3 checks passed.
- `npm test`: exit 0, 14 files and 87 tests passed.
- `node scripts/web-check.mjs`: exit 0, 79 of 79 checks passed with no console errors.
- `git diff --cached --check`: exit 0 before commit `cdf6859`.
- Independent review: PASS in `verify-B024.md`.
