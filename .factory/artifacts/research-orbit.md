# Orbit audit — external agent as a software factory front door

Read-only audit. Repository: `/Users/alihussain/Documents/Projects/orbit`. Nothing changed.

All paths below are absolute.

---

## 0. How the surfaces are built

One definition makes every surface. Read `/Users/alihussain/Documents/Projects/orbit/docs/AGENT-NATIVE.md`.

- Definition: `/Users/alihussain/Documents/Projects/orbit/lib/actions/define.ts:51` (`defineAction`).
- Catalogue: `/Users/alihussain/Documents/Projects/orbit/lib/actions/defs/index.ts:20` and
  `/Users/alihussain/Documents/Projects/orbit/lib/actions/registry.ts:9`.
- Single funnel: `/Users/alihussain/Documents/Projects/orbit/lib/actions/execute.ts:42`
  (scope check, zod validation, delegate to the server action).
- Generated surfaces:
  - HTTP list `GET /api/v1/actions` — `/Users/alihussain/Documents/Projects/orbit/app/api/v1/actions/route.ts:9`
  - HTTP call `POST /api/v1/actions/<name>` — `/Users/alihussain/Documents/Projects/orbit/app/api/v1/actions/[name]/route.ts:33`
  - MCP `POST /api/mcp` — `/Users/alihussain/Documents/Projects/orbit/app/api/mcp/route.ts:87`
  - Bassam (in-app agent) — `/Users/alihussain/Documents/Projects/orbit/lib/ai/bassam.ts:57`
  - CLI — `/Users/alihussain/Documents/Projects/orbit/cli/bin/orbit.mjs:155`
  - Discovery `/llms.txt` and `/.well-known/orbit-agent.json` —
    `/Users/alihussain/Documents/Projects/orbit/app/api/discovery/llms.txt/route.ts:11`,
    `/Users/alihussain/Documents/Projects/orbit/app/api/discovery/manifest/route.ts:15`,
    rewrites at `/Users/alihussain/Documents/Projects/orbit/next.config.ts:69`.
- Build guard: `/Users/alihussain/Documents/Projects/orbit/scripts/check-actions.ts:1`
  (`npm run actions:check`, part of `npm run ci` — `/Users/alihussain/Documents/Projects/orbit/package.json:22`).

---

## 1. Every action an external agent can call today

70 actions. Names collected from `/Users/alihussain/Documents/Projects/orbit/lib/actions/defs/*.ts`.

### 1.1 Tickets (issues)

| Action | Scope | File:line |
| --- | --- | --- |
| `issue.get` | issues:read | `lib/actions/defs/issues.ts:87` |
| `issue.list` | issues:read | `lib/actions/defs/issues.ts:105` |
| `issue.create` | issues:write | `lib/actions/defs/issues.ts:167` |
| `issue.update` | issues:write | `lib/actions/defs/issues.ts:226` |
| `issue.set_parent` | issues:write | `lib/actions/defs/issues.ts:288` |
| `epic.list` | issues:read | `lib/actions/defs/issues.ts:316` |
| `epic.children` | issues:read | `lib/actions/defs/issues.ts:343` |
| `issue.move` (board column) | issues:write | `lib/actions/defs/issues.ts:370` |
| `issue.delete` (destructive) | issues:write | `lib/actions/defs/issues.ts:394` |
| `issue.comment` | issues:write | `lib/actions/defs/issues.ts:410` |
| `issue.comments` | issues:read | `lib/actions/defs/issues.ts:431` |
| `issue.link` / `issue.unlink` | issues:write | `lib/actions/defs/issues.ts:452`, `:482` |
| `issue.activity` (audit-derived timeline) | issues:read | `lib/actions/defs/issues.ts:496` |
| `issue.link_doc`, `issue.unlink_doc`, `issue.docs`, `page.issues` | issues/pages | `lib/actions/defs/issue-doc-links.ts:89,117,147,168` |

Coverage against the request:

- **Create** — yes. `issue.create` takes `projectKey`, `title`, `type`, `status`, `priority`,
  `assigneeId`/`assigneeEmail`, `sprintId`, `storyPoints`, `parentKey`, `description` (Markdown, with
  ```` ```mermaid ```` fences), `labels`, `dueDate` (`lib/actions/defs/issues.ts:179-213`).
- **Read** — yes (`issue.get`, `issue.list`, `issue.comments`, `issue.activity`).
- **Comment** — yes. `issue.comment` posts plain text and attributes the comment to the token owner
  (`lib/actions/defs/issues.ts:424-427` → `/Users/alihussain/Documents/Projects/orbit/server/issues.ts:393`).
- **Transition** — yes, two ways: `issue.move` (status + `boardOrder`) and `issue.update` with `status`.
  Statuses are a fixed enum: `BACKLOG TODO IN_PROGRESS IN_REVIEW DONE`
  (`lib/actions/defs/issues.ts:22`; schema `prisma/schema.prisma:288`). No custom workflow.
- **Assign** — yes, by user id or by email (`assigneeEmail` resolved workspace-scoped at
  `lib/actions/defs/issues.ts:72-84`).
- **Label** — yes, but `labels` **replaces the whole array** (`lib/actions/defs/issues.ts:266-269`).
  There is no add-one-label action, so a concurrent labeller loses their write.

### 1.2 Attachments

| Action | Scope | File:line |
| --- | --- | --- |
| `attachment.list` | attachments:read | `lib/actions/defs/attachments.ts:13` |
| `attachment.url` (short-lived presigned GET) | attachments:read | `lib/actions/defs/attachments.ts:47` |

**There is no upload action.** The file says so explicitly at
`/Users/alihussain/Documents/Projects/orbit/lib/actions/defs/attachments.ts:1-6`: upload is a
two-step browser-driven presigned-S3 flow, "so it is not modelled as an agent action — an agent has
no file to PUT". The `attachments:write` scope exists (`lib/actions/defs/scopes` →
`/Users/alihussain/Documents/Projects/orbit/lib/actions/scopes.ts:15`) but **no action requires it**.

The real upload path (browser only, session cookie):

- Step 1 `createAttachment` → `/Users/alihussain/Documents/Projects/orbit/server/attachments.ts:22`
  → `/Users/alihussain/Documents/Projects/orbit/lib/attachments-core.ts:72` (creates a `PENDING` row,
  returns a presigned PUT URL).
- Step 2 `confirmAttachment` → `server/attachments.ts:34` → `lib/attachments-core.ts:154` (flips to `READY`).
- Download `getAttachmentDownloadUrl` → `server/attachments.ts:40`; stable redirect route
  `GET /api/attachments/<id>/raw` → `/Users/alihussain/Documents/Projects/orbit/app/api/attachments/[id]/raw/route.ts:22`.
  That route calls `requireUser()` only, and the middleware matcher does **not** exempt it
  (`/Users/alihussain/Documents/Projects/orbit/middleware.ts:161-164` exempts `api/mcp` and `api/v1`
  only), so a Bearer token cannot use it. It is cookie-only.
- Limits: **25 MB** (`lib/attachments-core.ts:18`), allow-list of content types at
  `lib/attachments-core.ts:21-46` — png, jpeg, gif, webp, svg+xml, pdf, doc/docx, xls/xlsx,
  ppt/pptx, text/plain, text/csv, text/markdown, application/json, zip (2 spellings),
  application/xml, text/xml. **No video type is allowed** (no mp4, webm, quicktime).
- Filename sanitized at `lib/attachments-core.ts:65`; storage key `att/<uuid>/<name>`
  (`lib/attachments-core.ts:88`).
- Model: `prisma/schema.prisma:729` (`Attachment`: filename, contentType, size, storageKey,
  status PENDING/READY, issueId or pageId, uploaderId, createdAt).

### 1.3 Projects and workspaces

| Action | Scope | File:line |
| --- | --- | --- |
| `project.list` | projects:read | `lib/actions/defs/projects.ts:17` |
| `project.get` | projects:read | `lib/actions/defs/projects.ts:38` |
| `project.create` | projects:write | `lib/actions/defs/projects.ts:52` |
| `project.update` | projects:write | `lib/actions/defs/projects.ts:81` |
| `workspace.members`, `workspace.add_member`, `workspace.set_member_role`, `workspace.remove_member` | admin | `lib/actions/defs/admin.ts:105,122,141,160` |
| `user.list`, `user.invite` | admin | `lib/actions/defs/admin.ts:42,72` |
| `space.list`, `space.create`, `page.*` (10 actions) | pages:* | `lib/actions/defs/pages.ts:48-338` |
| `portfolio.*` (14 actions) | projects:* | `lib/actions/defs/portfolio.ts:58-345` |
| `sprint.*` (6 actions) | sprints:* | `lib/actions/defs/sprints.ts:20-144` |
| `diagram.create/update/validate/from_drawio` | diagrams:write | `lib/actions/defs/diagrams.ts:90-231` |
| `search.query`, `mention.search` | search:read | `lib/actions/defs/search.ts:9`, `lib/actions/defs/mentions.ts:11` |
| `app.whoami`, `app.navigate` | none | `lib/actions/defs/app.ts:9,45` |

Model:

- `Workspace` — `prisma/schema.prisma:64`. Fields: `key`, `name`, `description`. Holds projects,
  spaces, members, api tokens, stage defs.
- `WorkspaceMember` — `prisma/schema.prisma:88`, role `ADMIN | MEMBER | VIEWER`
  (`prisma/schema.prisma:82`).
- `Project` — `prisma/schema.prisma:248`. Fields: `key` (2-6 letters, unique instance-wide), `name`,
  `description`, `workspaceId`, `leadId`, `issueCounter`. **Nothing external.** No repository URL, no
  git remote, no environment list, no deploy target, no webhook config.
- `ProjectMember` — `prisma/schema.prisma:269`. Has **no role column**; the schema carries a TODO at
  `prisma/schema.prisma:97-98` saying project-level access still falls back to the workspace role.
- A grep for `repository|repoUrl|gitUrl|github|gitlab|environment` across `lib server app prisma cli`
  returns only CI/deploy docs and a Bassam prompt line. **A project maps to nothing external today.**
- The team's real "projects" are wiki pages promoted to `TrackedProject`
  (`prisma/schema.prisma:574`), a portfolio/stage model (IDEA → SCOPING → BUILT → TESTING → LIVE),
  recorded in `/Users/alihussain/Documents/Projects/orbit/memory.md`. Also nothing external.

### 1.4 Notifications

Channels that exist: **in-app rows and email. No webhook, no push, no chat.**

- Fan-out: `/Users/alihussain/Documents/Projects/orbit/lib/notify.ts:59` (`createNotification`
  writes a `Notification` row and then sends one email).
- Email transport: `/Users/alihussain/Documents/Projects/orbit/lib/email.ts:44` (nodemailer/SMTP;
  Mailpit locally, SES in production). Failures are logged and swallowed (`lib/notify.ts:54`).
- Triggers, and only these three:
  - assignment changed — `lib/notify.ts:94` (`notifyAssignment`, type `ASSIGNED`)
  - a comment on an issue — `lib/notify.ts:170`, called from
    `/Users/alihussain/Documents/Projects/orbit/server/issues.ts:415`
  - a comment on a page — `lib/notify.ts:198`; plus a portfolio stage move `lib/notify.ts:234`
    (`WATCHED_UPDATE`).
- Recipients of a comment: watchers + reporter + assignee + `@`-mentions, minus the author
  (`lib/notify.ts:127-154`). Mention token format `@[Name](userId)` —
  `/Users/alihussain/Documents/Projects/orbit/lib/mentions.ts`.
- **No notification fires on issue create, status change, label change, due-date change or
  attachment upload.** Only assignment and comments.
- Types: `ASSIGNED COMMENTED MENTIONED WATCHED_UPDATE` (`prisma/schema.prisma:660`).
- Reading them: `/Users/alihussain/Documents/Projects/orbit/server/notifications.ts:21,26,46,56`.
  Every one of those calls `requireUser()` and **none is registered as an action** — confirmed against
  the full action list. So an external agent cannot read or clear notifications on any surface.
  In-app polling is client-side, roughly every 30 s (comment at `server/notifications.ts:20`).
- Per-user email switch only: `NotificationPreference.emailEnabled` (`prisma/schema.prisma:709`).
  No per-type, per-project or per-channel preference.

### 1.5 Users, roles, and what an agent actor is

- **An agent is not a distinct actor type.** It is a personal access token belonging to a human user.
  `runAsActor` (`/Users/alihussain/Documents/Projects/orbit/lib/actor-context.ts:36`) puts that user
  into an `AsyncLocalStorage`, and `getCurrentUser()` (`/Users/alihussain/Documents/Projects/orbit/lib/session.ts:39`)
  prefers it over the cookie. Every guard and audit row then sees the human.
- Only the `source` field distinguishes them: `"ui" | "agent" | "mcp" | "cli" | "http"`
  (`lib/actor-context.ts:8`), written onto `AuditLog.source` (`prisma/schema.prisma:770-773`).
- Auth: `Authorization: Bearer orbit_pat_…`, verified at
  `/Users/alihussain/Documents/Projects/orbit/lib/api-tokens.ts:130`, entered at
  `/Users/alihussain/Documents/Projects/orbit/lib/api-auth.ts:33`. SHA-256 hash stored, 32 random
  bytes, revoke and expiry supported. Rate limit 240 calls/60 s per token (`lib/api-auth.ts:9`).
- **Scoping to one project: no. Scoping to one workspace: yes.** `ApiToken.workspaceId` pins a token
  to a single workspace (`prisma/schema.prisma:227-231`), enforced centrally in
  `/Users/alihussain/Documents/Projects/orbit/lib/workspace.ts:25,53,64`. There is no project field on
  the token and no per-project role, so a token that can write issues can write them in every project
  of its workspace.
- Scopes: `issues:read/write projects:read/write sprints:read/write pages:read/write
  attachments:read/write diagrams:write search:read admin`
  (`/Users/alihussain/Documents/Projects/orbit/lib/actions/scopes.ts:6-20`). `admin` satisfies
  everything; `:write` implies `:read` (`lib/actions/scopes.ts:51-60`).
- Tokens are minted only for yourself, in the UI at `/settings/tokens`
  (`/Users/alihussain/Documents/Projects/orbit/server/api-tokens.ts:13-16,34`). There is **no
  service-account creation path** and no action to mint a token — so a per-repo agent identity has to
  be a real user account someone logs into once.
- Roles: platform role on `User.role` (`admin | member | viewer`, `prisma/schema.prisma:23`) and
  workspace role on `WorkspaceMember.role` (`prisma/schema.prisma:94`).

---

## 2. How an external system can learn a ticket changed

**Nothing pushes. There is no webhook, no event stream, no MCP resource, and no change feed.**

Evidence:

- A grep for `webhook|eventsource|server-sent|text/event-stream|subscri` across `app lib server cli
  collab docs prisma middleware.ts next.config.ts README.md` returns exactly two hits, both in
  `/Users/alihussain/Documents/Projects/orbit/app/api/bassam/stream/route.ts:45,109` — that is
  Bassam's own chat SSE, authenticated by session cookie, carrying one browser turn. It is not a
  change feed.
- MCP declares no resources and no prompts:
  `/Users/alihussain/Documents/Projects/orbit/app/api/mcp/route.ts:138-139` answers `resources/list`
  and `prompts/list` with empty arrays, and `initialize` advertises only
  `capabilities: { tools: { listChanged: false } }` (`app/api/mcp/route.ts:124`). The server is
  deliberately stateless with no server-initiated messages; `GET /api/mcp` returns 405 "SSE stream
  not offered" (`app/api/mcp/route.ts:204-208`) and `DELETE` returns 405 (`:211`).
- No notification action exists (section 1.4), so the notification table cannot be read by an agent.
- No audit action exists — `/Users/alihussain/Documents/Projects/orbit/lib/audit.ts` exports only
  `recordAudit` and `diffFields` (`lib/audit.ts:122,154`); the audit page is UI-only.
- There is no `Webhook` model in `/Users/alihussain/Documents/Projects/orbit/prisma/schema.prisma`
  (models listed: User, Workspace, WorkspaceMember, Session, Account, Verification, TwoFactor,
  LoginAttempt, RateLimit, AppRateLimit, ApiToken, Project, ProjectMember, Issue, IssueLink,
  IssueDocLink, Sprint, Space, Page, PageVersion, ProjectStageDef, TrackedProject,
  ProjectStageChange, Comment, Notification, Watch, NotificationPreference, Attachment, AuditLog,
  ImportRun, ExternalRef, ImportError, AiUsage).

So the only way to notice a change is **polling the action surface**. Exact routes and payloads:

**Poll route (both are the same funnel):**

```
POST /api/v1/actions/issue.list
Authorization: Bearer orbit_pat_…
Content-Type: application/json

{"projectKey":"ENG","limit":200}
```

Response (`app/api/v1/actions/[name]/route.ts:56`): `{"data": …}`. For `issue.list` the payload is
`{issues: IssueSummary[], count, limit, truncated}` (`/Users/alihussain/Documents/Projects/orbit/lib/queries/issues.ts:457-506`),
each `IssueSummary` being `{id, key, title, type, status, priority, storyPoints, labels, dueDate,
assignee, reporter, sprint, projectKey, projectName, createdAt, updatedAt, url}`
(`lib/queries/issues.ts:30-48`). Sorted `updatedAt desc`, capped at 200
(`lib/queries/issues.ts:499-500`, `lib/queries/issues.ts:17`).

Error shape: `{"error": "...", "code": "unknown_action|invalid_input|forbidden_scope|denied|failed"}`
with status 404/422/403/403/500 (`app/api/v1/actions/[name]/route.ts:9-15`).

MCP equivalent: `POST /api/mcp` with JSON-RPC `tools/call`, tool name `issue_list` (dots become
underscores, `app/api/mcp/route.ts:54-60`); result carries `content[0].text` and
`structuredContent.result` (`app/api/mcp/route.ts:190-193`).

**Three defects in polling, all real:**

1. **`issue.list` has no `updatedSince` filter.** The zod input accepts only `projectKey, status,
   assigneeEmail, reporterEmail, type, priority, sprintId, query, limit`
   (`lib/actions/defs/issues.ts:119-162`). A poller must fetch the page and diff `updatedAt` itself,
   and can silently miss changes past the 200-row cap.
2. **A new comment does not bump `Issue.updatedAt`.** `addComment`
   (`/Users/alihussain/Documents/Projects/orbit/server/issues.ts:393-434`) creates a `Comment` row and
   writes an audit row; it never touches the `Issue`, and `updatedAt` is Prisma `@updatedAt`
   (`prisma/schema.prisma:336`). So a poller watching `issue.list` **cannot see a new comment at
   all** — the requester's reply is invisible until the agent polls `issue.comments` per ticket.
3. **`issue.comments` has no cursor.** Input is `{key, limit}` only, oldest first
   (`lib/actions/defs/issues.ts:438-448`; query `lib/queries/issues.ts:509-528`), so an agent re-reads
   the whole thread and dedupes on `id` client-side. `issue.activity`
   (`lib/actions/defs/issues.ts:496`) is per-issue too and also uncursored.

---

## 3. What is missing, and the smallest change for each

The action layer generates every surface from one definition, so most of these are one `defineAction`
plus one server function. The checklist is `docs/AGENT-NATIVE.md` ("Adding a capability"): server
action in `server/*.ts` → `defineAction` in `lib/actions/defs/` → export in the category array →
`npm run actions:check`.

### Blockers for the described flow

1. **No webhook on any event — the agent cannot be told a ticket was filed.**
   Smallest change: a `Webhook` model in
   `/Users/alihussain/Documents/Projects/orbit/prisma/schema.prisma` (`id, workspaceId, projectId?,
   url, secret, events String[], active, createdAt`), a delivery helper
   `lib/webhooks.ts` (HMAC-SHA256 signature header, `pg-boss` retry — `pg-boss` is already a
   dependency, `package.json:73`, and a worker pattern already exists at
   `/Users/alihussain/Documents/Projects/orbit/import-worker.ts`), and one call beside each existing
   `recordAudit(...)` in `/Users/alihussain/Documents/Projects/orbit/server/issues.ts` (create :?,
   update, move, `addComment` at `:405`). Manage them with `webhook.create/list/delete` actions in a
   new `lib/actions/defs/webhooks.ts` under a new `webhooks:write` scope
   (`lib/actions/scopes.ts:6`). This is the one item that is not a small change; everything else is.

2. **No polling fallback either — `issue.list` cannot ask "what changed since".**
   Smallest change: add `updatedSince: z.string().optional()` to the `issue.list` input at
   `/Users/alihussain/Documents/Projects/orbit/lib/actions/defs/issues.ts:119`, and one
   `updatedAt: { gt: new Date(input.updatedSince) }` clause in the `where` at
   `/Users/alihussain/Documents/Projects/orbit/lib/queries/issues.ts:477`. Two files. Do this even if
   webhooks land — it is the recovery path after downtime.

3. **A comment does not change `Issue.updatedAt`, so no poll sees it.**
   Smallest change: in `addComment`
   (`/Users/alihussain/Documents/Projects/orbit/server/issues.ts:402`), wrap the comment create in a
   transaction with `prisma.issue.update({where:{id:issueId}, data:{}})` to touch `updatedAt`.
   One file, three lines. Without it, item 2 is still blind to the conversation.

4. **The agent cannot attach evidence — no upload action, and the CLI cannot send a file.**
   The gap is stated at `/Users/alihussain/Documents/Projects/orbit/lib/actions/defs/attachments.ts:1-6`.
   Smallest change: add `attachment.create` to
   `/Users/alihussain/Documents/Projects/orbit/lib/actions/defs/attachments.ts` with scope
   `attachments:write` (the scope already exists, `lib/actions/scopes.ts:15`, and no action uses it),
   input `{issueKey|pageId, filename, contentType, size}`, `run` delegating to
   `createAttachmentForUser` (`lib/attachments-core.ts:72`); plus `attachment.confirm` delegating to
   `confirmAttachmentForUser` (`lib/attachments-core.ts:154`). The agent then PUTs the bytes to the
   presigned URL itself — a headless machine can do that with `curl`, unlike a browser-only flow.
   Then teach the CLI a `--file` convenience in
   `/Users/alihussain/Documents/Projects/orbit/cli/bin/orbit.mjs` that does presign → PUT → confirm in
   one command, since flags alone cannot carry bytes.

5. **Video evidence is rejected.** The allow-list at
   `/Users/alihussain/Documents/Projects/orbit/lib/attachments-core.ts:21-46` has no `video/*`, and
   the cap is 25 MB (`lib/attachments-core.ts:18`) — under one screen recording.
   Smallest change: add `video/mp4` and `video/webm` to that set and raise
   `MAX_ATTACHMENT_SIZE`. Same file, two edits. Note the CSP `media-src` in
   `/Users/alihussain/Documents/Projects/orbit/middleware.ts` will need the S3 origin if the video is
   to play in-page.

6. **No way to mark a comment as a question that needs an answer.**
   `Comment` is `{id, body, issueId|pageId, authorId, createdAt}`
   (`prisma/schema.prisma:639-652`) — no kind, no state, no resolved flag, no reply-to.
   Smallest change: add `kind String @default("NOTE")` and `answeredAt DateTime?` to `Comment`
   (`prisma/schema.prisma:639`), expose `kind` on the `issue.comment` input
   (`/Users/alihussain/Documents/Projects/orbit/lib/actions/defs/issues.ts:420`) and on the
   `IssueComment` read type (`/Users/alihussain/Documents/Projects/orbit/lib/queries/issues.ts:96`
   and `:515`), and add `issue.answer_question` writing `answeredAt`. Three files. That makes
   "questions waiting on the requester" a filterable set instead of prose.

7. **No status that means "waiting on requester" or "waiting on admin".**
   `IssueStatus` is the fixed five: `BACKLOG TODO IN_PROGRESS IN_REVIEW DONE`
   (`prisma/schema.prisma:288`; mirrored in `lib/actions/defs/issues.ts:22`).
   Smallest change: add `BLOCKED_ON_REQUESTER` and `BLOCKED_ON_ADMIN` to that enum plus a Prisma
   migration, then to the `ISSUE_STATUSES` const at `lib/actions/defs/issues.ts:22`. Every surface
   updates itself from there — but the board columns in
   `/Users/alihussain/Documents/Projects/orbit/app/(app)/projects/[key]/board/page.tsx` and its
   components render a fixed column set and will need the two new columns in the same pass.
   The cheaper alternative that touches no enum: agree a label convention (`waiting:requester`) —
   but see item 12, labels are replace-whole-array.

8. **No admin inbox, and no notification an admin can be reached by.**
   Notifications fire only on assignment and comments (`lib/notify.ts:94,170,198`), and a
   notification needs a specific `recipientId`. There is no "notify the workspace admins" path and no
   place an access/credential/environment request lands.
   Smallest change, reusing what exists: a `blocker.raise` action whose `run` (a) creates an issue in
   a designated ADMIN project or applies a `needs:admin` label, and (b) calls a new
   `notifyWorkspaceAdmins(workspaceId, …)` in
   `/Users/alihussain/Documents/Projects/orbit/lib/notify.ts` that looks up
   `WorkspaceMember where role = ADMIN` and loops `createNotification` (`lib/notify.ts:59`) — that
   function already writes the in-app row and sends the email. Two files, one new action file. The
   admin's existing `/notifications` page then is the inbox, with no new surface.

9. **A token cannot be scoped to one project.**
   `ApiToken` pins to a workspace only (`prisma/schema.prisma:227-231`), enforced at
   `/Users/alihussain/Documents/Projects/orbit/lib/workspace.ts:25`.
   Smallest change: add `projectId String?` to `ApiToken`, carry it on the `Actor`
   (`/Users/alihussain/Documents/Projects/orbit/lib/actor-context.ts:10`) the way `workspaceId`
   already is, populate it in `lib/api-tokens.ts:170` and `lib/api-auth.ts:68`, and enforce it in one
   place — `assertProjectAccess` / `assertIssueAccess` in
   `/Users/alihussain/Documents/Projects/orbit/lib/authz.ts`. That mirrors the workspace pin exactly,
   so it constrains every surface at once. Expose it on the token form at
   `/Users/alihussain/Documents/Projects/orbit/server/api-tokens.ts:31`.

10. **A project maps to nothing external — no repository, no environments.**
    `Project` (`prisma/schema.prisma:248-267`) has key, name, description, workspace, lead, counter.
    Smallest change: add `repoUrl String?` and `environments Json?` to `Project`, then add the two
    fields to the `project.create` / `project.update` inputs at
    `/Users/alihussain/Documents/Projects/orbit/lib/actions/defs/projects.ts:63` and `:92`, and to
    `getProject` in `/Users/alihussain/Documents/Projects/orbit/lib/queries/projects.ts`. The external
    agent then reads its own target from `project.get` instead of being configured out of band.

11. **No agent identity — an agent is a human's PAT.**
    `runAsActor` carries a real `CurrentUser` (`lib/actor-context.ts:10`) and a token can only be
    minted for yourself (`server/api-tokens.ts:13-16`). Comments the agent writes are attributed to
    that human by name (`lib/queries/issues.ts:519,525`), so a requester sees a colleague replying,
    not a machine.
    Smallest change, cheapest first: create a real user account named for the agent and mint its PAT —
    no code. Properly: add `isService Boolean @default(false)` to `User`
    (`prisma/schema.prisma:17`) and surface it on `authorName` in
    `/Users/alihussain/Documents/Projects/orbit/lib/queries/issues.ts:522-527` so the UI can badge it.
    `AuditLog.source` already records `mcp`/`cli`/`http` (`prisma/schema.prisma:770`) but nothing
    reads it back on a comment.

12. **`labels` replaces the whole array**, so two writers overwrite each other
    (`lib/actions/defs/issues.ts:266-269`).
    Smallest change: add `issue.add_labels` / `issue.remove_labels` in
    `/Users/alihussain/Documents/Projects/orbit/lib/actions/defs/issues.ts`, each reading the current
    array and writing the union/difference in one `updateIssue` call. One file. Needed if item 7 is
    solved with labels rather than statuses.

13. **The agent cannot read its own notifications**, so even the existing in-app fan-out is invisible
    to it. `server/notifications.ts:21-64` is not in the registry.
    Smallest change: a `lib/actions/defs/notifications.ts` with `notification.list` and
    `notification.mark_read` delegating to `listNotifications` (`server/notifications.ts:26`) and
    `markNotificationRead` (`:46`), under a new `notifications:read` / `notifications:write` scope in
    `/Users/alihussain/Documents/Projects/orbit/lib/actions/scopes.ts:6`. One new file, one line in
    `lib/actions/defs/index.ts:20`. **This is the cheapest usable change-feed in the whole list** —
    a notification row already exists for every comment and assignment, carries `issueId`,
    `commentId`, `createdAt` and `readAt`, and the agent could poll unread rows and mark them read.
    It still misses issue create and status change, because nothing notifies on those.

### Not blockers, worth knowing

14. Comments are plain text, not Markdown, and mentions use `@[Name](userId)` —
    `/Users/alihussain/Documents/Projects/orbit/memory.md` records the decision ("Comments are still
    plain text (`MentionText`). A fence in a comment stays literal"). An agent posting a fenced code
    block or a Markdown table into a comment will have it render literally.
15. Issue descriptions **are** Markdown and do render ```` ```mermaid ```` fences
    (`lib/actions/defs/issues.ts:206`).
16. `ProjectMember` has no role (`prisma/schema.prisma:97-98`), so project-level permission does not
    exist yet at all — item 9 has no role model to lean on.
17. Rate limit is 240 calls/minute per token (`lib/api-auth.ts:9`). A per-ticket poll loop across
    many projects will hit it; another reason to prefer items 1, 2 and 13 over per-ticket polling.

---

## 4. Bassam — the in-app agent

- Code: `/Users/alihussain/Documents/Projects/orbit/lib/ai/bassam.ts` (loop at `:126`, system prompt
  at `:21`, tool config at `:57`). Endpoint:
  `/Users/alihussain/Documents/Projects/orbit/app/api/bassam/stream/route.ts:50`. UI page:
  `/Users/alihussain/Documents/Projects/orbit/app/(app)/assistant/page.tsx`.
- **Where it runs:** inside the Orbit Next.js server, on AWS Bedrock
  (`/Users/alihussain/Documents/Projects/orbit/lib/ai/bedrock.ts`), driven over SSE by a **browser
  with a session cookie** (`app/api/bassam/stream/route.ts:47-53`). `maxDuration = 300`
  (`:11`), 8 tool rounds per turn (`lib/ai/bassam.ts:19`), 30 turns/minute per user (`:66`).
- **What it can do:** exactly the action registry, nothing more — `buildToolConfig()` maps every
  registered action to a Bedrock tool (`lib/ai/bassam.ts:57-70`). So it inherits every gap in
  section 3: it cannot upload a file, cannot read notifications, cannot register a webhook.
- **Guards:** destructive actions are refused server-side unless the user confirmed that exact call,
  fingerprinted by `sha256(action:input)` (`lib/ai/bassam.ts:85-90,190-210`) — a prompt is not the
  enforcement. Repeated identical failures stop the loop after 3 (`:137-138,245-251`). Audit rows are
  written with `source: "agent"` (`app/api/bassam/stream/route.ts:92`).
- **Can it hand tickets to an external agent? No.** It has no outbound call, no scheduler and no
  trigger. It only runs when a signed-in human types into `/assistant`, and it dies when the turn
  ends. There is no cron, no queue consumer for it, and no way to reach it with a PAT — the route
  returns 401 without a session cookie (`app/api/bassam/stream/route.ts:51-54`).
- **It must be bypassed.** The external agent talks to `/api/mcp` or `/api/v1/actions/*` with a PAT,
  which is the documented path (`docs/AGENT-NATIVE.md`, "Connecting an external agent"). Bassam is
  the human's assistant inside the product; it is a peer of the external agent, not its dispatcher.

---

## 5. The `orbit` CLI

- Entry: `/Users/alihussain/Documents/Projects/orbit/cli/bin/orbit.mjs:155`. Published as
  `orbit-cli` (`/Users/alihussain/Documents/Projects/orbit/cli/package.json`), packed into
  `public/cli.tgz` at build (`package.json:11,32`), installed with `npm i -g <orbit-url>/cli.tgz`.
- **Commands** (`cli/bin/orbit.mjs:11-26,164-188`):
  `login --url --token`, `logout`, `whoami`, `actions [--category]`, `describe <action>`,
  `run <action> --json '{...}'`, `<action> --field value` (any unknown command is treated as an
  action name, `:184-187`), `skill install [--dir]`, `mcp`.
- **It knows no action names.** The catalogue is fetched from the instance
  (`/Users/alihussain/Documents/Projects/orbit/cli/lib/client.mjs:52-71`), so a new Orbit capability
  is usable from the CLI with no release. Flags are derived from the JSON Schema and coerced
  (`/Users/alihussain/Documents/Projects/orbit/cli/lib/args.mjs:22-115`): `--kebab-case` maps to
  camelCase, arrays are comma-split, `--json` sets the whole payload.
- **Auth:** `ORBIT_URL` + `ORBIT_TOKEN` environment variables take priority, else
  `~/.orbit/config.json` at mode 0600 (`/Users/alihussain/Documents/Projects/orbit/cli/lib/config.mjs:5,16-19,40-45`).
  Environment variables exist precisely so "CI and containers never need a config file on disk"
  (`cli/lib/config.mjs:12-14`). Login verifies the token before persisting (`cli/bin/orbit.mjs:57-66`).
- **Output** is JSON on stdout, errors on stderr with a non-zero exit code
  (`cli/bin/orbit.mjs:29-37`) — scriptable.
- **A headless machine can comment: yes.** `orbit issue.comment --key ENG-123 --body "…"` works with
  environment-variable credentials alone. It is in the shipped skill at
  `/Users/alihussain/Documents/Projects/orbit/cli/skill/SKILL.md:43`.
- **A headless machine can attach a file: no.** There is no `--file` flag, no multipart path, and
  no upload action to call (section 1.2). The CLI only ever POSTs JSON
  (`cli/lib/client.mjs:66-71`). Fix is item 4 in section 3.
- `orbit skill install` copies `/Users/alihussain/Documents/Projects/orbit/cli/skill/SKILL.md` into
  `.claude/skills/orbit/` (`cli/bin/orbit.mjs:121-133`) — that file already teaches a coding agent
  the discover-then-call discipline.

---

## 6. Data model

### Issue — `prisma/schema.prisma:304-346`

`id`, `key` (unique, e.g. `ENG-123`), `number`, `projectId`, `title`, `description` (nullable string,
read as Markdown), `type` (`TASK BUG STORY EPIC`, `:281`), `status` (`BACKLOG TODO IN_PROGRESS
IN_REVIEW DONE`, `:288`), `priority` (`LOWEST LOW MEDIUM HIGH HIGHEST`, `:296`), `assigneeId`,
`reporterId`, `sprintId`, `storyPoints`, `labels String[]`, `parentId` (epic → issue → sub-task),
`boardOrder Float`, `dueDate`, `createdAt`, `updatedAt`, `sourceCreatedAt` (Jira import fidelity).
Relations: comments, attachments, notifications, watches, `linksFrom`/`linksTo`, `docLinks`.

- No custom fields, no JSON metadata column, no external id on the issue itself. Import ids live on a
  separate `ExternalRef` model (`prisma/schema.prisma:838`) keyed by
  `(source, externalType, externalId)` and are not exposed as an action.

### Comment — `prisma/schema.prisma:639-652`

`id`, `body String`, `issueId?`, `pageId?`, `authorId`, `createdAt`. That is all.

- **No `updatedAt`, no kind, no resolved/answered state, no parent for threading, no reply-to, no
  attachment relation.**
- **Authorship by an agent actor: no.** `authorId` is a plain FK to `User`
  (`prisma/schema.prisma:646-647`), and the actor context puts the token's human owner there
  (`server/issues.ts:394,403`). The read shape returns only `authorName`
  (`/Users/alihussain/Documents/Projects/orbit/lib/queries/issues.ts:96-101,522-527`), so a reader
  cannot tell an agent comment from a human one. The surface (`mcp`, `cli`, `http`) is recorded, but
  only on the separate `AuditLog` row (`prisma/schema.prisma:770-773`), which no action reads back.
- Comment bodies are plain text with `@[Name](userId)` mention tokens
  (`/Users/alihussain/Documents/Projects/orbit/lib/mentions.ts`); see item 14 above.

### Waiting states

**Neither exists.** `IssueStatus` (`prisma/schema.prisma:288-294`) has no waiting value, `Comment`
has no question flag, and `Notification` has no admin-directed type
(`prisma/schema.prisma:660-665`). The nearest thing in the codebase is `ProjectStatus`
(`prisma/schema.prisma:553-559`: `ON_TRACK AT_RISK BLOCKED ON_HOLD CANCELLED`), which applies to a
`TrackedProject` — a wiki page promoted to the portfolio (`prisma/schema.prisma:574`) — not to an
issue, and is not usable for ticket-level blocking.

### Supporting models

- `Notification` — `prisma/schema.prisma:667-688`: `recipientId`, `type`, `actorId`, `title`, `body`,
  `url`, `issueId?`, `pageId?`, `commentId?`, `readAt`, `createdAt`. Well shaped for a change feed;
  simply not exposed (item 13).
- `Watch` — `prisma/schema.prisma:695-707`: `userId` + exactly one of `issueId`/`pageId`. Auto-created
  for a commenter and an assignee (`lib/notify.ts:14-20,101,173`). Toggled by
  `/Users/alihussain/Documents/Projects/orbit/server/watch.ts:19` — **also not registered as an
  action**, so an agent cannot subscribe itself to a ticket.
- `AuditLog` — `prisma/schema.prisma:761-784`: append-only, `source` column records the surface. The
  richest change record in the system, readable only in the admin UI.
- `Attachment` — `prisma/schema.prisma:729-747`. See section 1.2.
- `ApiToken` — `prisma/schema.prisma:219-242`. See section 1.5.

---

## Summary of the shortest path to the owner's flow

In dependency order, cheapest first:

1. `notification.list` / `notification.mark_read` actions (item 13) — an immediate change feed for
   comments and assignments, one new file.
2. Touch `Issue.updatedAt` on comment (item 3) + `updatedSince` on `issue.list` (item 2) — makes
   polling correct, three files.
3. `attachment.create` / `attachment.confirm` actions + CLI `--file` (item 4) and video types
   (item 5) — makes verification evidence possible.
4. `notifyWorkspaceAdmins` + a `needs:admin` route (item 8) — the admin inbox, reusing the existing
   notification and email machinery.
5. Comment `kind` (item 6) and the two waiting statuses (item 7) — makes "who is this waiting on"
   a queryable fact.
6. `Project.repoUrl` / `environments` (item 10) and a project-scoped token (item 9).
7. Webhooks (item 1) — the only large piece, and only needed once polling proves too slow.
