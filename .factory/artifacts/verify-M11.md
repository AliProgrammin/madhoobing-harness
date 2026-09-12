# Blind verification - M11

Verifier ran on 2026-09-12 in /Users/alihussain/Documents/Projects/Madhoobing-harness at HEAD ca560c70def2a2ae1d530819b74639ae3f0d7424, clean tree. No ticket, plan, diff or commit message was read.

## Requirement 1: `./factory verify run` executes checks, writes a receipt with real exit codes, and the push reminder anchors on it

Verdict: holds.

Evidence:

- Temp project: `node madhoob-harness/bin/factory.mjs create <scratch>/vtmp/app --json` exit 0. `git init`, `git add -A`, one commit -> HEAD 766490f9862d0f25f4b60857ee175ff8351e6ccc.
- Failing run: `./factory verify run --label T "node -e 0" "node -e \"process.exit(3)\""` printed
  ```
  ok   node -e 0  (46 ms)
  FAIL node -e "process.exit(3)"  (52 ms)
  verify run  fail  766490f  worktree clean
    wrote .factory/artifacts/verify-T.json
    fix the failing check and run it again; a failed receipt never moves the verification anchor
  ```
  Exit code 1. Receipt `.factory/artifacts/verify-T.json`:
  ```
  "scope": "repository", "result": "fail", "revision": "766490f9862d0f25f4b60857ee175ff8351e6ccc", "worktree": "clean",
  "checks": [ {"command": "node -e 0", "exitCode": 0, ...}, {"command": "node -e \"process.exit(3)\"", "exitCode": 3, ...} ],
  "attestation": "executed"
  ```
- The CLI really runs the command: `./factory verify run --label P "node -e 0" "node -e \"require('fs').writeFileSync('proof.txt','ran')\""` exit 0. `ls -la proof.txt` -> `-rw-r--r-- 3 bytes`, `cat proof.txt` -> `ran`. Receipt verify-P.json: result pass, both exitCode 0, revision 766490f, worktree hash dd6eae13... (dirty because verify-T.json was uncommitted).
- Committed the receipt (HEAD 06c1b1c). `node .factory/hooks/verify-reminder.mjs --push` with a clean tree printed nothing, exit 0.
- Added `newsrc.js`, committed (HEAD 716f3c0). `node .factory/hooks/verify-reminder.mjs --push` printed:
  ```
  Pushing. Since the last verification (2026-09-12, 766490f), 1 file changed with no ticket: newsrc.js. 1 changed file no test names: newsrc.js. Verify that pile now or carry it further - your call, and nothing here is waiting on the answer.
  ```
  The note names the receipt revision 766490f (not the receipt commit) and lists only newsrc.js.
- `./factory help verify` exit 0 and prints the `factory verify run [--scope repository|<paths>] [--label <name>] "<command>"...` usage with the receipt fields (scope, result, revision, worktree, environment, startedAt, durationMs, checks, attestation: executed), the exit 1 rule for a failing check, and the anchor rule.
- Temp project deleted after the run.

## Requirement 2: The repository carries a committed passing receipt, and the push reminder names only the changes after it

Verdict: holds.

Evidence:

- `git ls-tree -r --name-only HEAD -- .factory/artifacts | grep 'verify-.*json'` -> one file: `.factory/artifacts/verify-M11-C025.json`.
- Receipt content: `scope: repository`, `result: pass`, `revision: d685747db096fdfc2842039c75ed88c61c3f5f2d`, `worktree: clean`, `startedAt: 2026-09-12T07:10:03.231Z`, `attestation: executed`. Three checks, each exitCode 0:
  - `cd madhoob-harness && npm test` (tail: `# tests 382 / # pass 382 / # fail 0`)
  - `cd madhoobing-harness-ui && npm run typecheck`
  - `cd madhoobing-harness-ui && npm test` (tail: `Test Files 21 passed (21) / Tests 111 passed (111)`)
- `git merge-base --is-ancestor d685747 HEAD` -> yes. Files changed between d685747 and HEAD are all under `.factory/` (the receipt, the milestone file, progress.md, two ticket files).
- Clean tree: `node .factory/hooks/verify-reminder.mjs --push` printed nothing, exit 0.
- With scratch file `scratch-verify.js` (untracked): the same command printed
  ```
  Pushing. Since the last verification (2026-09-12, d685747), 2 tickets changed scratch-verify.js. 1 changed file no test names: scratch-verify.js. Verify that pile now or carry it further - your call, and nothing here is waiting on the answer.
  ```
  It names the receipt revision d685747 and only the scratch file. Scratch file deleted; `git status --short` empty afterwards.

## Requirement 3: The installed Harness app is rebuilt from current source, the old app is closed, and projects open in fresh hashed herdr sessions

Verdict: holds.

Evidence:

- `shasum -a 256` on both app.asar files: identical, `7483ead85adb2e662f5fad392f9663c510268e0140e0f3d551b4060644a12c14`, both 14002169 bytes, both dated Sep 12 10:32. Last commit touching `madhoobing-harness-ui/src` is 80c0bdaa at 09:19 +0300 (before the build); `git status --short madhoobing-harness-ui` is empty, so the build is from the committed source. The installed asar contains the string `h-${legacySessionName(path.basename(root)).slice(0, 12)}-${hash}` (grep -a), so the hashed-session code is in the installed app.
- `codesign --verify --deep --strict /Applications/Harness.app` exit 0, no output.
- `pgrep -fl 'Harness.app/Contents/MacOS'` -> `44796 /Applications/Harness.app/Contents/MacOS/Harness`. `ps -o lstart -p 44796` -> started Sep 12 10:33:48, after the 10:32 build. No other Harness main process (no process from the dist folder).
- `herdr session list`: the only running session is `h-Agentic-lab-f3d00614aeb5e5831a36c9ef` (pattern `h-<name>-<24 hex>`). Exact-name grep for `Agentic-lab|atlas-platform|marketing-folder|igrafx-trial|madhoobing-harness-ui` over the name column: no match (exit 1).
- `madhoobing-harness-ui/src/core/session-identity.ts` lines 14-18: `sessionName` = `h-` + `legacySessionName(basename(realpath)).slice(0, 12)` + `-` + first 24 hex of sha256(realpath). Computed with node for `/Users/alihussain/Documents/Projects/Agentic-lab` (realpath unchanged): `h-Agentic-lab-f3d00614aeb5e5831a36c9ef`. Matches the running session.
- No herdr session was stopped, deleted or created. The app was not quit or opened.

## Unrelated findings

- Only one hashed session is running (Agentic-lab). The requirement speaks of "projects" in the plural; other projects are not open in the app at the time of this check, so I could only prove the pattern for one. I did not open any.
- A stopped session named `Madhoobing-harness` (legacy, non-hashed name) still exists in `herdr session list`, alongside many stopped `packaged-probe-pk-probe-*`, `fx-*`, `web-*` and other test sessions. They are stopped, not in the forbidden list, and left alone.
- Reminder wording: with an untracked scratch file, the note reads "2 tickets changed scratch-verify.js". The two tickets are the ones that moved since the receipt; the scratch file has no ticket. The sentence links them as if the tickets changed that file. Content is right, wording is misleading.
- `verify run` writes `worktree: <sha256>` (dirty) when only the earlier failing receipt was uncommitted, and the reminder still anchors on that receipt after it is committed. The help text says a committed passing repository receipt moves the anchor; it does not require a clean worktree. That matches the documented rule, but a receipt measured on a dirty tree anchors at a revision whose checked content differed from HEAD.
- The git status snapshot at session start showed `.factory/milestones/M11-trusted-proof-and-a-faster-loop.md` modified and HEAD e77f080; by the time of this check HEAD was ca560c7 with a clean tree. The verification ran on the later state.
