# verify-M8: An agent can read and clear its notifications (ORBIT-9)

Blind verification. Findings appended as they are found.

## Setup

- Branch: `git rev-parse --abbrev-ref HEAD` -> `orbit-9-notifications`. `git merge-base --is-ancestor main HEAD` -> exit 0 (main is an ancestor).
- Server: http://localhost:3200 answers (GET /api/v1/actions without a token -> 401; with Bob's token the list holds 71 actions including `notification.list` and `notification.read`).
- Users: bob@orbit.local id `f1ebd35e-2195-494e-b815-281018db936d`, alice@orbit.local id `1c2e46e0-...`, admin id `db6b728b-...`. ENG-12 is assigned to Bob. Before my probes Bob had 3 notifications, all read (ASSIGNED, MENTIONED, COMMENTED, all on ENG-12, actor admin).

## Code read (blind)

- `lib/actions/defs/notifications.ts` defines `notification.list` (input: cursor?, limit 1-100 default 20; scope notifications:read; readOnly) and `notification.read` (input: ids[] 1-100; scope notifications:write). Each `run` is a one-line delegate to `queryNotifications` / `markNotificationsRead` in `server/notifications.ts`. Registered through `lib/actions/defs/index.ts`.
- `app/api` holds only `attachments auth bassam discovery health mcp ready v1/actions`. No bespoke notifications route. The only "notification" hit in `app/api/mcp/route.ts` is a comment about JSON-RPC notifications.
- The list row shape (`NotificationEntry`): id, type, title, body, url, issueKey, pageId, actor {name}, createdAt (ISO), readAt (ISO or null).
- Sort order in code: `readAt asc nulls first`, then `createdAt desc`, then `id desc`. Note: among READ rows this orders by readAt ascending (oldest-read first), not by createdAt. The cursor predicate for a read cursor is `readAt not null AND createdAt older than cursor`, which does not match the readAt-first sort. Probed below.
- Tests: `server/notifications.integration.test.ts` covers list (own rows only, issueKey + actor), order, cursor walk with limit 2, foreign cursor refused, read marks own ids only and reports count, and the scope gate. All tests set every read row with the same readAt, so they cannot see the readAt-vs-createdAt order problem.

## Check 4 (partial): static checks

Log: `.factory/artifacts/verify-M8-static-checks.log`
- `npm run typecheck` -> EXIT 0
- `npm run lint` -> EXIT 0 (0 errors, 4 warnings, none in notifications code)
- `npm run actions:check` -> "Action registry OK — 71 actions, 0 warning(s)", EXIT 0
- Build: `.next/BUILD_ID` = WYDZWC6F5a9Vgt2SzWKHB, dated Sep 4 01:37. `find server lib components app prisma -type f -newer .next/BUILD_ID` -> no files. Build is newer than every source file.

## Check 4 (rest): tests

Log: `.factory/artifacts/verify-M8-tests.log`
- `npm run test` -> Test Files 32 passed, Tests 370 passed, EXIT 0
- `npm run test:integration` -> Test Files 19 passed, Tests 212 passed, EXIT 0

## Live probes on http://localhost:3200 (CLI = `node cli/bin/orbit.mjs`)

Setup done with the admin token: two plain comments on ENG-12, one comment that mentions Bob, ENG-12 assigned to Alice and back to Bob. Bob then had 7 notifications: 4 unread, 3 read. An extra Alice PAT (notifications:read/write) was minted with `createToken` and deleted afterwards.

### Own rows only (holds)
Log: `verify-M8-bob-list-default.log`, `verify-M8-read-and-crossuser.log`
- Bob `notification.list` -> 7 rows, every row recipient Bob (ids match the DB rows for recipientId Bob).
- Alice `notification.list` -> 6 rows, all hers (her ASSIGNED on ENG-12, COMMENTED rows on ENG-12, one on ENG-2). No Bob row appears.
- Alice `notification.read --ids <two of Bob's unread ids>` -> `{ ok: true, marked: 0 }`. Bob's list afterwards still showed both rows unread.
- Bob `notification.list --cursor <Alice's row id>` -> `Cursor "cmtm3zs9i..." is not one of your notifications.` exit 1.
- Bob `notification.read --ids <mid>,<old>,<Alice's id>,<mid again>` -> `marked: 2`. Same call again -> `marked: 0`. Alice's row stayed unread.

### Row shape (holds)
Each row has: id, type (ASSIGNED / COMMENTED / MENTIONED seen), title, body, url, issueKey (e.g. "ENG-12"), pageId, actor { name }, createdAt, readAt.
- Page case (`verify-M8-page-notification.log`): a page comment mentioning Bob gave a MENTIONED row with `issueKey: null`, `pageId: "cmtm42en7004ulvy8fxpktqce"`, `url: "/wiki/DOCS/cmtm42en7..."`. `page.get --page-id <that id>` resolves it. Pages have no key column, so the id is the page's identifier.
- Remark: actor carries only `name`, not an id or email. Two users with the same name cannot be told apart.

### Scopes (holds)
- Admin PAT (issues:read, issues:write only): `notification.list` -> `This token is missing the required scope(s): notifications:read.` exit 1. `notification.read --ids abc` -> `... notifications:write.` exit 1.

### Input limits (holds)
HTTP `POST /api/v1/actions/notification.list` with Bob's token:
- `{"limit":101}` -> 422 `limit: Too big: expected number to be <=100`
- `{"limit":0}` -> 422 `limit: Too small: expected number to be >=1`
- `{"limit":100}` -> 200, 7 rows
- `notification.read {"ids":[]}` -> 422 `ids: Too small: expected array to have >=1 items`
- `notification.read {"ids":["does-not-exist"]}` -> 200 `{ ok: true, marked: 0 }`

### MCP (holds)
`POST /api/mcp` tools/list with Bob's token -> 71 tools, including `notification_list` (cursor, limit default 20 max 100) and `notification_read` (ids, 1-100 items).

### Order: unread first, newest first (DOES NOT HOLD for read rows)
Log: `verify-M8-bob-cursor-walk-mixed.log`. Bob's full list after marking two new rows read:
```
1 cmtm3zt5n ASSIGNED   created 22:41:03  read null
2 cmtm3zdsp COMMENTED  created 22:40:43  read null
3 cmtm3w5l6 MENTIONED  created 22:38:12.811  read 22:38:13
4 cmtm3w5g6 COMMENTED  created 22:38:12.631  read 22:38:13
5 cmtm3wjjz ASSIGNED   created 22:38:30  read 22:38:31
6 cmtm3zb5r MENTIONED  created 22:40:39  read 22:42:07
7 cmtm3za96 COMMENTED  created 22:40:38  read 22:42:07
```
Unread rows come first and are newest first. Read rows are ordered by readAt ascending (oldest-read first), so the newest read rows (created 22:40:39 and 22:40:38) sit last, after rows created at 22:38. "Newest first" is not true within the read rows. Cause in `server/notifications.ts`: `queryOrder` = `readAt asc nulls first, createdAt desc, id desc`; readAt's value is a sort key, not only its null-ness. The integration test "orders unread first, then newest first" gives every read row the same readAt, so it cannot catch this.

### Cursor walk with limit 1 (DOES NOT HOLD: skips and repeats)
Logs: `verify-M8-bob-cursor-walk.log` (before marking), `verify-M8-bob-cursor-walk-mixed.log` (after).
- Before marking (4 unread, 3 read): the walk returned 6 rows and `nextCursor: null`. Row 7 (`cmtm3wjjz`, read ASSIGNED, created 22:38:30) was never returned. Skipped 1 of 7.
- After marking (2 unread, 5 read): the walk returned rows 1, 2, 3, 4 then `nextCursor: null`. Rows 5, 6, 7 were never returned. Skipped 3 of 7.
- `--cursor cmtm3wjjz` (row 5) returned rows 3 and 4, which come before it in the list order: repeats.
- `--cursor cmtm3zb5r` (row 6) returned rows 3, 4, 5, 7: three repeats.
Cause: `afterCursor` for a read cursor filters `readAt not null AND createdAt older than the cursor row`, but the sort among read rows is by readAt, not createdAt. The predicate and the sort disagree, so the page after a read cursor drops rows that were read later and re-includes rows that were read earlier. The integration test's cursor walk uses one shared readAt for all read rows, so it passes.
Net effect for an agent: a poller that walks with a cursor misses read rows and sees others twice. Unread rows (the ones an agent mostly needs) walk correctly, because among unread rows the sort and the predicate both use createdAt.

## Verdicts

1. Defined once in `lib/actions/defs/notifications.ts`, delegate to `server/notifications.ts`, no bespoke route: HOLDS. Evidence: file contents above; `app/api` has no notifications route; the action list, MCP tools/list and `orbit describe` all show both actions from the one definition. But the "unread first, newest first" and "cursor" parts of this line do not fully hold: read rows are not newest first, and the cursor skips and repeats read rows (evidence in the two sections above).
2. The list returns type, issue key or page id, actor, text, createdAt, readAt: HOLDS. Evidence: Bob's rows show `type`, `issueKey: "ENG-12"` or `pageId`, `actor: { name: "Admin" }`, `title` + `body`, `createdAt`, `readAt`.
3. Tests cover both actions and that a token only sees its own user's notifications: HOLDS. Evidence: `server/notifications.integration.test.ts` has list (own rows only, foreign cursor refused), order, cursor walk, read (foreign ids ignored, count), scope gate; all 212 integration tests pass. Weakness: every read row in the tests shares one readAt, so the order and cursor bugs above are not covered.
4. Every declared check green on `orbit-9-notifications` from main: HOLDS. Evidence: branch `orbit-9-notifications`, main is an ancestor; typecheck 0, lint 0 errors, actions:check OK (71 actions), unit 370/370, integration 212/212, `.next/BUILD_ID` newer than every file in server/ lib/ components/ app/ prisma/.
5. CLI transcript evidence under .factory/artifacts with the harness ticket id: HOLDS. Evidence: `.factory/artifacts/C006-orbit9-notifications-transcript.md` (4737 bytes) shows a local run listing with limit 2, a cursor page, `notification.read` marking 2 then 0, a scope refusal, and an ASSIGNED row after a reassignment.

Overall: the milestone does NOT fully ship. Lines 2-5 hold. Line 1 is broken on "newest first" for read rows and on the cursor, which skips and repeats read rows. Fix: make the sort key for read rows `createdAt desc` (sort on `readAt IS NULL`, not on the readAt value), and make the cursor predicate match that order. Add a test where read rows have different readAt values in an order that differs from createdAt.

## Odd things outside the requirement

- `orbit issue.update --key ENG-12 --assignee-id null` failed with a Prisma `issue_assigneeId_fkey` foreign key error. The CLI seems to send the string "null" instead of JSON null, and the server passed it to the DB. The described contract says null unassigns.
- `notification.list` with an unknown or foreign cursor answers HTTP 500 with code `failed` over `/api/v1/actions`. It is a caller error and should be a 4xx.
- The actor object has only `name`. An agent cannot tell which user acted when names repeat.
- Alice received COMMENTED rows for admin's comments on ENG-12 while Bob was the assignee (she is likely the reporter or a watcher), and a COMMENTED row on ENG-2 from an earlier M7 run. Not a bug, noted for context.
- The transcript notes that creating an issue with an assignee sends no ASSIGNED notification; only a later assignee change does. Pre-existing.
- Lint has 4 pre-existing warnings (unused vars) in other files.

## Data left behind

- Comments on ENG-12 from this run ("verify-M8 plain comment 1/2", one mention comment) and the notifications they created for Bob and Alice. ENG-12 is assigned to Bob again.
- Two rows of Bob's were marked read by my probes.
- The probe page in DOCS was deleted; the two PATs I minted were deleted.

## Logs
- verify-M8-static-checks.log, verify-M8-tests.log, verify-M8-bob-list-default.log, verify-M8-bob-cursor-walk.log, verify-M8-bob-cursor-walk-mixed.log, verify-M8-read-and-crossuser.log, verify-M8-page-notification.log

## Round 2

Blind re-check of the one requirement round 1 broke: unread first and newest first (by createdAt within the unread rows and within the read rows), cursor and limit up to 100, a cursor walk with any limit visits every row exactly once and ends with nextCursor null, a foreign cursor is refused.

### Code read (blind)
`server/notifications.ts` `queryNotifications` now runs two queries: unread rows, then read rows, both ordered `createdAt desc, id desc` (`newestFirst`). The cursor predicate `olderThan` uses the same keys (createdAt, then id). A read cursor skips the unread query. One extra row decides nextCursor. The sort and the predicate now agree.

### Setup
Log: `verify-M8-round2-setup.log`. Admin added 3 comments and 1 mention on ENG-12 (4 new unread rows for Bob, 11 rows total). Bob then marked read, one call each with a pause: the oldest new row (created 22:47:11), then the newest new row (created 22:47:15), then an old unread row (created 22:40:43). So the readAt order (22:47:29, 22:47:30, 22:47:31) differs from the createdAt order among the read rows, on top of the round 1 rows that already differed.

### Expected order (read straight from the database, `verify-M8-round2-expected-order.log`)
Unread by createdAt desc, then read by createdAt desc:
```
1  cmtm47rb6 COMMENTED created 22:47:14  read null
2  cmtm47q9j COMMENTED created 22:47:12  read null
3  cmtm3zt5n ASSIGNED  created 22:41:03  read null
4  cmtm47sch MENTIONED created 22:47:15  read 22:47:30
5  cmtm47p7o COMMENTED created 22:47:11  read 22:47:29
6  cmtm3zdsp COMMENTED created 22:40:43  read 22:47:31
7  cmtm3zb5r MENTIONED created 22:40:39  read 22:42:07
8  cmtm3za96 COMMENTED created 22:40:38  read 22:42:07
9  cmtm3wjjz ASSIGNED  created 22:38:30  read 22:38:31
10 cmtm3w5l6 MENTIONED created 22:38:12.811 read 22:38:13
11 cmtm3w5g6 COMMENTED created 22:38:12.631 read 22:38:13
```

### Walks (Bob's PAT, CLI, each page followed nextCursor until null)
- limit 1 (`verify-M8-round2-walk-limit1.log`): 11 pages, 11 rows, in the exact expected order 1..11, no repeat, last nextCursor null.
- limit 2 (`verify-M8-round2-walk-limit2.log`): 6 pages (2,2,2,2,2,1), 11 rows, exact expected order, no repeat, last nextCursor null.
- limit 3 (`verify-M8-round2-walk-limit3.log`): 4 pages (3,3,3,2), 11 rows, exact expected order, no repeat, last nextCursor null. Page 2 (rows 4-6) crosses the unread/read boundary correctly.
Each walk's id list was compared by script to the database list: `matches expected: true, unique: true, count 11/11` for all three.

### Probes (`verify-M8-round2-probes.log`)
- cursor = an Alice row id (from the DB): `Cursor "cmtm3hxms..." is not one of your notifications.`, CLI exit 1. Over HTTP the status is still 500 (round 1 remark, unchanged; not part of this requirement).
- cursor = unknown id: same refusal.
- cursor = the last row (row 11): `notifications: []`, `nextCursor: null`.
- cursor = the last unread row (row 3), limit 2: returns rows 4 and 5 (the first read rows), nextCursor = row 5.
- limit 100: all 11 rows in expected order, nextCursor null. limit 11 (exact count): nextCursor null. limit 10: nextCursor = row 10. HTTP limit 101 -> 422 `limit: Too big: expected number to be <=100`.

### Checks (`verify-M8-round2-checks.log`)
- `npm run typecheck` -> EXIT 0
- `npm run actions:check` -> "Action registry OK — 71 actions, 0 warning(s)", EXIT 0
- `npm run test:integration -- server/notifications.integration.test.ts` -> 1 file, 5 tests passed, EXIT 0. The order test and the cursor-walk test now use read rows whose readAt order differs from their createdAt order (the gap round 1 named).
- Build: `.next/BUILD_ID` = BXT6Mb1YbhB1_-uRDsjn6, Sep 4 01:45. `find server lib components app prisma -type f -newer .next/BUILD_ID` -> no files.

### Verdict
HOLDS. Unread rows come first, newest first; read rows follow, newest first by createdAt, not by readAt. Walks with limit 1, 2 and 3 each visit all 11 rows exactly once in the database order and end with nextCursor null. A foreign or unknown cursor is refused. Limit is capped at 100. The round 1 defects (readAt sort, skipped and repeated rows) are gone.

### Data left behind
Four more comments on ENG-12 ("verify-M8 round2 comment A/B/C" and one mention) and their notifications; three of Bob's rows marked read. No tokens minted this round.
