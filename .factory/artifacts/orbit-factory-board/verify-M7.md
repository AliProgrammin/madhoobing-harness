# Verify M7 - "An API token can be scoped to one project" (ORBIT-8)

Blind verification on branch orbit-8-project-token against the production build at http://localhost:3200.
Logs: verify-M7-checks.log, verify-M7-integration.log, verify-M7-cli-transcript.md.
Screenshots: verify-M7-picker-open.png, verify-M7-picker-eng.png, verify-M7-token-list.png.

## Summary
All six "Ships when" lines hold. One small leak outside the strict requirement: an issue link that crosses projects shows the other project's issue key, title and status to a project token (details in "Odd things").

## 1. ApiToken.projectId with a migration; a project token is pinned to its project and workspace - HOLDS
- prisma/schema.prisma line 235: `projectId String?` with `project Project? @relation(... onDelete: Cascade)`.
- prisma/migrations/20260904010000_project_scoped_api_tokens/migration.sql: `ALTER TABLE "api_token" ADD COLUMN "projectId" TEXT`, index `api_token_projectId_idx`, FK to `project` ON DELETE CASCADE. Same shape as the neighbouring migrations.
- lib/api-tokens.ts createToken: when projectId is given it loads the project, refuses a mismatched workspaceId, and sets `workspaceId = project.workspaceId`.
- DB rows (script with @/lib/db): the C005 project token for bob has projectId = ENG.id and workspaceId = MAIN.id. A token minted through the UI (see 3) also had projectIdIsENG=true, workspaceIdIsMAIN=true, with no workspace passed explicitly by me.
- whoami with the ENG token: user bob@orbit.local MEMBER, currentWorkspace MAIN, workspaces = [MAIN].

## 2. A project token acts only on its project's issues, comments, attachments and sprints; everything else is refused with the guards' ForbiddenError - HOLDS
Code: lib/actor-context.ts `assertWithinPinnedProject(projectId | null)` throws `ForbiddenError("This token is scoped to one project.")`. It is called from lib/authz.ts (assertProjectAccess, assertIssueAccess, assertSprintAccess; assertSpaceAccess and assertPageAccess pass null so a pin always refuses), lib/roles.ts assertWorkspaceAdmin (null), server/issues.ts createIssue, lib/queries/pages.ts, lib/queries/portfolio.ts. List queries narrow with pinnedProjectId(): lib/queries/issues.ts (issue.list), projects.ts (project.list), search.ts (search hits filtered to the pinned project's issue key prefix), mentions.ts (issues filtered, pages dropped, people kept). lib/attachments-core.ts routes every attachment through assertIssueAccess/assertPageAccess.

Runtime, ENG token (bob, MEMBER):
- Accepted: issue.get ENG-1; issue.list (ENG-1..ENG-9 only); project.get ENG; project.list (count 1); issue.create in ENG (ENG-11); issue.update ENG-2; issue.comment ENG-2; issue.comments ENG-2.
- Refused with "This token is scoped to one project." (CLI exit 1): issue.get OPS-1, issue.list --project-key OPS, project.get OPS, epic.list OPS, issue.create in OPS, issue.update OPS-1, issue.comment OPS-1, issue.activity OPS-1, space.list, page.list.

Runtime, a second ENG-pinned token with every scope including admin (minted for this run, deleted after):
- Accepted: sprint.list ENG, sprint.board (ENG sprint), attachment.list --issue-key ENG-2, search.query "dashboard" (ENG-2 only), mention.search (4 users + ENG issues, no pages; query "OPS" -> []), issue.link ENG-2->ENG-3, issue.docs ENG-2, project.update ENG.
- Refused, scoped: sprint.list OPS, sprint.create OPS, attachment.list OPS-1, attachment.list --page-id (DOCS page), page.get/page.history/page.issues/page.comment/page.create/page.list --space-key DOCS, diagram.create/update on a page, space.list, space.create, issue.link ENG-2<->OPS-1 (both directions), issue.link_doc to a page and to a space, issue.move OPS-1, issue.set_parent ENG-3 under OPS-1, issue.comments OPS-1, user.list, user.invite, workspace.members, workspace.add_member, project.create, project.update OPS, portfolio.list.
- Surfaces: HTTP `POST /api/v1/actions/issue.get {"key":"OPS-1"}` -> 403 `{"error":"This token is scoped to one project.","code":"denied"}`; ENG-1 -> 200. `page.list` -> 403 denied. MCP `tools/call issue.get OPS-1` -> `{"isError":true,"content":[{"type":"text","text":"This token is scoped to one project."}]}`; ENG-1 returns the issue. CLI shown above. The "denied" code is the same one the existing workspace guards map ForbiddenError to.
- Workspace token (admin, MAIN): issue.get ENG-1 and OPS-1 both succeed; issue.list returns 9 ENG + 1 OPS.

Pages: the model has no page-to-project link, so the implementation treats every page and space as outside any project: assertPageAccess/assertSpaceAccess call assertWithinPinnedProject(null), page.list/space.list/portfolio refuse, search and mention drop page hits, and issue.link_doc/issue.docs cannot attach a page. The dialog text says so ("Pages and workspace administration are out of its reach"). Given that a page belongs to a space and not to a project, "pages that belong to that project" is an empty set today, and refusing all pages is the safe reading. It is reasonable. It does mean a project token with pages:read cannot read a page linked to one of its issues; issue.docs still lists the link ids and titles are not returned.

## 3. Settings token dialog has a project picker; the token list shows the project - HOLDS
- Signed in headlessly as alice@orbit.local with playwright-cli, opened /settings/tokens, clicked "Create token". The dialog shows Workspace "Acme Inc. (MAIN)" and then a "Project" combobox with options: "Whole workspace" (default), "Engineering (ENG)", "Operations (OPS)" (verify-M7-picker-open.png). Help text: "Pinning a token to one project limits it to that project's issues, comments, attachments and sprints. Pages and workspace administration are out of its reach."
- components/settings/create-token-dialog.tsx lines 289-312: the picker only renders when a single workspace is chosen and filters projects by that workspace; app/(app)/settings/tokens/page.tsx loads projects for every workspace the user can reach.
- Picked Engineering (verify-M7-picker-eng.png), named it "verify-M7 UI token", clicked Create token -> "Token created" dialog. After closing, the table row reads `verify-M7 UI token | orbit_pat_... | MAIN / ENG | ...` (verify-M7-token-list.png; components/settings/api-token-list.tsx line 104 renders `workspace.key / project.key`). DB row: projectIdIsENG=true, workspaceIdIsMAIN=true.
- The dialog calls the server action `createApiToken` in server/api-tokens.ts, which refuses a project the owner cannot reach and a project outside the chosen workspace. No route was added for it.
- I deleted the UI-minted token afterwards.

## 4. Tests - HOLDS
- lib/actions/project-token.integration.test.ts (runs under npm run test:integration through executeAction inside runAsActor with a projectId on the actor): "reads and writes its own project" (issue.get, issue.comment, issue.update, issue.create in alpha), "lists only its own project and its issues", "is refused on the other project's issues, and nothing is written" (issue.get/comment/create/list on beta -> code denied, matching /scoped to one project/, DB counts unchanged), "is refused on pages and on workspace administration" (page.get, space.list, page.list, user.list), "a workspace token still reaches both projects".
- verify-M7-integration.log: Test Files 19 passed (19), Tests 212 passed (212), exit=0.

## 5. Checks green on orbit-8-project-token from main; no bespoke API route - HOLDS
- `git rev-parse --abbrev-ref HEAD` -> orbit-8-project-token; `git merge-base --is-ancestor main HEAD` -> yes.
- verify-M7-checks.log: typecheck exit 0; lint exit 0 (0 errors, 4 pre-existing-style warnings about unused vars, none in the token/guard files); actions:check "Action registry OK - 69 actions, 0 warning(s)" exit 0; unit: Test Files 32 passed (32), Tests 374 passed (374).
- Integration: 19 files / 212 tests passed (see 4).
- Build: .next/BUILD_ID dated Sep 4 01:24; `find server lib components app prisma -type f -newer .next/BUILD_ID` prints nothing, so the build is newer than every source file.
- app/api route.ts files: attachments/[id]/raw, auth, bassam/stream, discovery (llms.txt, manifest), health, mcp, ready, v1/actions, v1/actions/[name]. Nothing token- or project-specific. The dialog uses the server action.

## 6. Evidence transcript under .factory/artifacts with the harness ticket id - HOLDS
- .factory/artifacts/C005-orbit8-project-token-transcript.md exists. It shows the ENG project token accepted on ENG-1 (issue.get, issue.comment, issue.list -> ENG only, project.list -> ENG), refused on OPS-1 / OPS create / OPS list / space.list / page.list with "This token is scoped to one project." exit=1, HTTP 403 `{"code":"denied"}`, and the workspace token reaching ENG-1 and OPS-1 (9 ENG + 1 OPS). My own transcript reproducing and extending this is verify-M7-cli-transcript.md.

## Odd things noticed (outside the requirement)
1. Cross-project link leak (small). With the workspace token I linked ENG-3 -> OPS-1. The ENG token then got, from `issue.get ENG-3`, `links[0] = {otherKey:"OPS-1", otherTitle:"Rotate the pager", otherStatus:"BACKLOG"}`, and `issue.activity ENG-3` says "now relates to OPS-1". The token cannot create such a link itself (refused both directions), but it can read the key, title and status of the other project's issue through a link someone else made. Same is likely for parent/children across projects if the UI allows that. Not a "Ships when" breaker; worth a follow-up ticket if project isolation must be strict. I removed the link afterwards.
2. Scope check runs before the project pin. With the ENG token lacking search:read, `search.query` says "missing the required scope(s): search:read" (`code: forbidden_scope`) rather than the project message. Harmless; both are 403.
3. `app.navigate --path /projects/OPS/board` returns the URL string with a project token. It only builds a string and fetches nothing, so no data leaks.
4. Pre-existing token on alice's list named "UI-minted ENG token" (MAIN / ENG, created Sep 4, 2026) - left over from someone's earlier manual test; not mine. Left in place.
5. lint has 4 warnings (unused vars) in files not related to this work.

## Data I changed on the dev DB
- Created and then deleted ENG-11; set ENG-2 priority LOW then back to MEDIUM; created and removed link ENG-2<->ENG-3; with the ws token created and removed link ENG-3->OPS-1.
- One comment "verify-M7 comment from project token" remains on ENG-2 (there is no comment-delete action). Audit/activity rows for the above remain.
- Minted and deleted two tokens ("verify-M7 wide ENG", "verify-M7 UI token"). Scratch token file removed.
