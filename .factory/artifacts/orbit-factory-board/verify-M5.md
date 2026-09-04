# Verify M5 — issue.notify_admins (ORBIT-6)

Verifier: blind (did not read tickets, plans, progress, git history). Date: 2026-09-04.
Target: production build on http://localhost:3200, branch `orbit-6-admins`, local dev DB.

Evidence files (all under `.factory/artifacts/`):
- `verify-M5-cli-transcript.md` — my own CLI/HTTP transcript (Bob, plus extra actors).
- `verify-M5-db-eng177.log` — DB rows for ENG-177 and the admin's `/notifications` query.
- `verify-M5-db-qad1.log` — DB rows for the two-admin workspace and denied attempts.
- `verify-M5-checks.log`, `verify-M5-checks-exitcodes.log` — declared checks.

## Verdicts

### 1. Posts a `For the admins:` comment and notifies every ADMIN, no non-admin — HOLDS

Bob Reyes (MEMBER of MAIN, PAT) via CLI:

```
$ orbit issue.create --projectKey ENG --title "verify-M5: staging deploy blocked on AWS credential" --type TASK
  -> "key": "ENG-177"
$ orbit issue.notify_admins --key ENG-177 --message "The staging deploy needs an AWS credential for the ENG account. Please grant it."
{ "ok": true }
$ orbit issue.comments --key ENG-177
  body: "For the admins: The staging deploy needs an AWS credential for the ENG account. Please grant it."
  authorName: "Bob Reyes"
```

DB (`verify-M5-db-eng177.log`). MAIN has 1 ADMIN (admin@), 4 MEMBERs, 1 VIEWER:

```
NOTIFICATIONS for ENG-177 (all recipients):
  admin@orbit.local <- bob@orbit.local COMMENTED "Admin notification on ENG-177" "The staging deploy needs ..." /issues/ENG-177 comment=cmtm1swtv0010lv8pifljrt7p
notification counts: admin 3 -> 5 (two calls), alice 4 -> 4, bob 10 -> 10; no other recipient
```

Every-admin check. BEYON has 2 ADMINs (admin@, alice@). I added qa-upper@ as a MEMBER of BEYON, minted a PAT, and called:

```
$ orbit issue.notify_admins --key QAD-1 --message "verify-M5 two-admin fan-out: sandbox spend cap hit"
{ "ok": true }
notifications for that comment:
  admin@orbit.local <- qa-upper@orbit.local COMMENTED "Admin notification on QAD-1"
  alice@orbit.local <- qa-upper@orbit.local COMMENTED "Admin notification on QAD-1"
```

Both admins got one. The caller (a member) got none.

Code: `server/issues.ts:448 notifyAdmins` writes the comment with `For the admins: ${trimmed}` and calls `notifyWorkspaceAdmins` in `lib/notify.ts`, which selects `workspaceMember` where `role: "ADMIN"`.

### 2. Reuses the COMMENTED fan-out and shows on `/notifications` — HOLDS

- `lib/notify.ts notifyWorkspaceAdmins` calls the same `createNotification` helper as the comment fan-out, with `type: "COMMENTED"`, `commentId` set, `url: /issues/<key>`. It also sends the email through the same `sendEmailIfEnabled` path.
- `app/(app)/notifications/page.tsx` renders `listNotifications(100)` from `server/notifications.ts` (filter: `recipientId = current user`). `components/notifications/notification-item.tsx` has an icon for `COMMENTED`.
- Ran `listNotifications(100)` as admin@ through `runAsActor({ user, source: "cli" })`:

```
listNotifications(100) as admin — rows mentioning ENG-177:
  COMMENTED "Admin notification on ENG-177" "HTTP surface check: spend cap reached on the sandbox account" /issues/ENG-177 read=null actor=Bob Reyes
  COMMENTED "Admin notification on ENG-177" "The staging deploy needs an AWS credential ..." /issues/ENG-177 read=null actor=Bob Reyes
admin total rows: 5 first row: Admin notification on ENG-177
```

The escalation is the newest row on the admin's page.

### 3. All declared checks green on `orbit-6-admins` from `main` — HOLDS

`git merge-base --is-ancestor main HEAD` -> yes. Branch: `orbit-6-admins`.

```
typecheck exit=0
lint exit=0            (0 errors, 4 pre-existing warnings in .factory/cli.mjs, coverage/, lib/import/config.ts, scripts/verify-audit-live.ts)
actions:check exit=0   "Action registry OK — 70 actions, 0 warning(s)."
unit:        Test Files 32 passed, Tests 370 passed
integration: Test Files 18 passed, Tests 212 passed
```

Build: `.next/BUILD_ID` (`gLZh_EdCNrvn-MQWUoFEz`) is dated Sep 4 00:36; `find server lib -newer .next/BUILD_ID` returns 0 files (newest source is 00:34). The running server at :3200 lists and executes `issue.notify_admins`, so the build includes it.

### 4. CLI transcript evidence with a harness ticket id in the filename — HOLDS

`.factory/artifacts/C003-orbit6-notify-admins-transcript.md` exists (3888 bytes). It shows `orbit whoami`, `issue.create` (ENG-176), `issue.notify_admins`, `issue.comments` with the prefixed comment, the empty-message refusal, the DB notification row for admin@, and the admin's `listNotifications` output. My own transcript (`verify-M5-cli-transcript.md`) reproduces it on ENG-177.

## Agent-native contract — HOLDS

- Defined once: `lib/actions/defs/issues.ts:445 issueNotifyAdmins`, registered at line 567. `run` is two lines: `resolveIssueId(key, { write: true })` then `notifyAdmins(id, message)`. No business logic in `run`.
- Same server action: `server/issues.ts notifyAdmins` uses `requireUser` + `assertIssueAccess(write)` like `addComment`.
- Surfaces: `GET /api/v1/actions` lists it; `orbit describe issue.notify_admins` works; `POST /api/v1/actions/issue.notify_admins` returned `{"data":{"ok":true}}` http=200; no token -> http=401.
- No extra privilege:
  - Outsider (Bob on QAD-1, workspace BEYON): `You do not have permission to make changes in this workspace.` exit=1. No comment, no notification written.
  - VIEWER of MAIN on ENG-177: same denial. Nothing written.
  - Bob with a token scoped `issues:read` only: `This token is missing the required scope(s): issues:write.` Nothing written.
  - Unknown key: `Issue "NOPE-999" not found.`
- Audit: each call writes an `issue.comment` audit row with `metadata.notifyAdmins: true`, `source: "http"`.

## Things noticed outside the requirement

1. Edge case: the actor is excluded from the fan-out. When the only admin of a workspace calls the action (admin@ on ENG-177, MAIN has one admin), the comment is posted but zero notifications are created, and the action still returns `{ ok: true }`. Nobody is told. Evidence in `verify-M5-cli-transcript.md` ("admin self-call": `notifications ... 0 []`). Consider returning the recipient count, or not excluding the actor for this action.
2. Unlike `addComment`, `notifyAdmins` does not add the caller as a watcher of the issue, and it ignores `@mentions` in the message (no MENTIONED type). Small difference from `issue.comment`.
3. The notification title is `Admin notification on ENG-177` and the body is the raw message (no `For the admins:` prefix). The prefix appears only in the comment. Wording is acceptable but the two look different.
4. `cli/skill/SKILL.md` (hand-written agent skill) lists `issue.comment` examples but does not mention `issue.notify_admins`. Agents can still find it via `orbit actions`.
5. No UI surface calls this action (grep of `app/` and `components/` finds nothing). The requirement is agent-facing, so this is fine, but a human has no button for the same escalation.
6. Integration test run logs `EMAIL_FROM is not configured.` stack traces from the new tests (swallowed, tests still pass). Noise only.
7. The outsider denial says "permission ... in this workspace" rather than "not found", which confirms the key exists. `issue.comment` behaves the same, so this is a pre-existing convention, not new.
8. Verification side effects left in the dev DB: issue ENG-177 with 3 comments, 1 comment on QAD-1, qa-upper@ added as MEMBER of BEYON, 4 PATs named `verify-M5 *` (qa-upper, viewer, bob read-only, admin). Nothing deleted.

## Summary

All four "Ships when" lines hold. The agent-native contract holds. One edge case worth a decision: a sole admin escalating gets a comment but no notification and no signal that nobody was notified.
