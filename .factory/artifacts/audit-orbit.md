# Orbit audit - code quality and the ECC rules

Read-only. Nothing in the repository was changed or committed. Date: 2026-09-02. Repository: `/Users/alihussain/Documents/Projects/orbit`, HEAD `d8809a9`.

## Verdict

The code is good. Every declared check is green on this machine: typecheck, lint (0 errors, 2 warnings), the action registry check, 370 unit tests, 202 integration tests against the live `orbit_test` Postgres, and `next build`. The architecture the repo describes for itself is the architecture it has: 69 actions are defined once in `lib/actions/defs/`, none of them import the database, and all 10 API routes are infrastructure (auth, health, MCP, the generic action endpoint), so zero routes bypass the action layer. Hygiene is unusually clean for agent-written code: 0 TODO comments, 0 `@ts-ignore`, 0 `console.log` in app code, 4 `any`, 5 `eslint-disable`, 1.1 percent duplication, no hardcoded secrets, only tagged-template raw SQL, and every server action I sampled runs an auth guard first. The weak points are real but ordinary: unit coverage is 41 percent of statements and CI does not gate on it (the server layer is 5 percent by unit tests and is covered only by the integration suite); several React components are 200 to 416 lines in one function; and the dependency list has drifted (5 unused packages, 4 packages imported but not declared). The `.claude/` folder is a different story. It is a 4.77 MB untracked vendored copy of the "Everything Claude Code" plugin. It has no `settings.json`, so none of its 29 hooks run and nothing in it enforces a check. 18 of its 22 language rulesets cover languages the repo does not have, and its wide `paths:` globs load ArkTS, React Native, Vue, Nuxt and Angular rules on every `.ts` edit. It costs about 17,400 tokens on every session start and up to 34,300 more on a test-file edit, contradicts the repo on package manager, formatter, test runner, file naming and API shape, and contains zero repo-specific lines. Drop it, keep `skills/orbit/SKILL.md`, and move the four or five facts that matter into `AGENTS.md`.

## Scorecard

| Dimension | Measurement | Grade | Reason |
|---|---|---|---|
| Size and shape | 310 app files, 39,293 lines (TS 21,979 / TSX 17,025 / mjs 651); plus 938 Prisma, 2,025 Terraform | - | Informational. A mid-size product, one contributor, 22 commits in 47 days. |
| Declared checks | typecheck 0, lint 0 (2 warnings), actions:check 0, unit 0, integration 0, build 0 | A | Every check the project declares passes; CI runs the same set plus a migration drift check. |
| Tests | 50 test files, 8,558 lines, 572 tests (370 unit + 202 integration); test-to-source ratio 0.22 | B | Integration suite runs the real server layer against Postgres with tenant-isolation cases. Component tests: 2 of 153 TSX files. |
| Coverage | 41.0% statements, 31.5% branches, 37.2% functions, 42.7% lines (unit run only) | C | `server/` is 4.9% and `lib/queries/` 6.2% by unit tests; the integration run is not merged into coverage and CI does not gate on a threshold. |
| Hygiene | TODO/FIXME 0, `any` 4, `eslint-disable` 5, `@ts-ignore` 0, `console.log` in app code 0 | A | All four `any` are in a test fake and CLI JSDoc; app code logs through pino. |
| File and function size | Largest file 707 lines; 10 files over 428 lines; largest function `IssueDetail` 416 lines | C | Five React components are 229 to 416 lines in one function; server files are long but flat. |
| Duplication | jscpd: 33 clones, 406 lines, 1.10% of 36,933 | A | Low. The worst is one audit-and-history block repeated four times in `server/portfolio.ts`. |
| Dependencies | 65 deps + 16 devDeps; 5 unused; 4 undeclared (imported transitively) | C | `jose`, `dotenv`, `@smithy/types`, `hast` are imported without being declared; `@aws-sdk/client-ec2`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, `date-fns`, `otplib` are declared and never imported. |
| Architecture adherence | 69 actions, 0 db imports in defs, 10 routes, 0 bypass the action layer, 20 `"use server"` files all under `server/` or `lib/` | A | The doc's rule is true in the code and a build-time check (`actions:check`) keeps it true. |
| Security smell | 0 hardcoded secrets, `.env*` gitignored, 3 raw SQL uses all parameterized, 5 of 5 sampled server files fully guarded | A- | Only smell: `docker-compose.yml` and `prisma/seed.ts` default the admin password to `admin12345` when unset. |
| Git discipline | 22 commits since 2026-07-18; 8 of 22 subjects (36%) mention fix; 11 of 22 (50%) name a test or check run in the message | B- | Commit messages are good and cite test counts. Commits are very large (whole phases), and `.claude/`, `memory.md`, `prototype/` are untracked. |
| ECC rules (`.claude/`) | 4.77 MB, ~740 files; ~69.6 KB (~17,400 tokens) always-on; 18 of 22 rulesets for languages not in the repo; 0 repo-specific lines; 0 active hooks | F | Pure context weight with contradictions. Drop it; keep one skill file; add five lines to `AGENTS.md`. |

---

# Part 1 - the code

## 1.1 Size

Command (source files by language, excluding `node_modules`, `.next`, `coverage`, `dist`, `.claude`, `prototype`, `public`, `docs`, `playwright-videos`, `*.d.ts`, tests):

```
for ext in ts tsx mjs js css prisma tf sh yml; do files=$(find . -type f -name "*.$ext" $EX | grep -vE '\.(test|spec)\.(ts|tsx)$' | grep -v '^./test/'); ...; done
```
Output:
```
ts     files=157 lines=21979
tsx    files=153 lines=17025
mjs    files=7   lines=651     (cli/ 4, scripts/ 1, 2 config files)
js     files=0   lines=0
css    files=1   lines=184
prisma files=1   lines=938
tf     files=14  lines=2025    (aws/terraform)
sh     files=3   lines=306
yml    files=2   lines=361
```

App code only (`app components lib server collab cli scripts middleware.ts import-worker.ts instrumentation*.ts next.config.ts`, `.ts/.tsx/.mjs`, no tests): **310 files, 39,293 lines**.

Tests (`*.test.ts`, `*.test.tsx`, `test/`): **54 files, 8,558 lines** (50 test files + 4 helpers in `test/integration/`). 32 unit test files, 18 integration test files.

Test-to-source ratio: 8,558 / 39,293 = **0.22**.

Note: a first pass counted 154 `.js` files and 35,666 lines. All 154 live in `.claude/scripts/` (the vendored plugin), so they are excluded above.

## 1.2 Declared checks

`package.json` scripts: `lint` = `eslint`, `typecheck` = `tsc --noEmit`, `test` = `vitest run`, `test:coverage`, `test:integration` = `vitest run --config vitest.integration.config.ts`, `actions:check` = `tsx scripts/check-actions.ts`, `build` = `npm run cli:pack && next build`, `ci` = typecheck + lint + actions:check + test:coverage + build. `.github/workflows/ci.yml` runs the same plus `prisma migrate diff` drift check and the integration suite on a Postgres service.

Skipped: `deploy.sh`, `db:deploy`, anything under `aws/` (deploys, needs AWS credentials). I ran `npx next build` instead of `npm run build` because `cli:pack` writes a tarball into `public/`, which would change the tree.

| Command | Exit | Output tail |
|---|---|---|
| `npm run typecheck` | 0 | `tsc --noEmit` - no output |
| `npm run lint` | 0 | `2 problems (0 errors, 2 warnings)`: `lib/import/config.ts:29 '_apiToken' is assigned a value but never used`; `scripts/verify-audit-live.ts:63 'previousMembers' ... never used` |
| `npm run actions:check` | 0 | `Action registry OK — 69 actions, 0 warning(s).` |
| `npm test` | 0 | `Test Files 32 passed (32)  Tests 370 passed (370)  Duration 1.20s` |
| `npm run test:coverage` | 0 | summary below |
| `npm run test:integration` | 0 | `Datasource "db": PostgreSQL database "orbit_test" ... at "localhost:55432"`, `21 migrations found`, `Test Files 18 passed (18)  Tests 202 passed (202)  Duration 70.38s` |
| `npx next build` | 0 | route table printed, `ƒ Proxy (Middleware)`, all app routes dynamic |

The integration tests need a Postgres at `localhost:55432` with database `orbit_test` (`.env.test`). The `orbit-db-1` container was running, so the suite ran for real. `vitest.integration.config.ts` refuses to start unless `DATABASE_URL` contains `orbit_test`, which is a good guard against truncating the dev database.

`git status --short` after all runs is identical to before: `M aws/terraform/.terraform.lock.hcl` (pre-existing) and the same untracked entries.

## 1.3 Coverage

From `npm run test:coverage` (unit run; the integration suite is not included in the coverage report):

```
Statements   : 41.01% ( 1940/4730 )
Branches     : 31.5%  ( 1065/3380 )
Functions    : 37.23% ( 356/956 )
Lines        : 42.71% ( 1780/4167 )
```

Per area (statements): `lib/import` 79.7%, `lib/ai` 77.6%, `lib/wiki` 73.9%, `lib/diagrams` 60.1%, `lib/actions/defs/*` 14 to 67%, `lib/aws` 14.7%, `lib/queries` 6.2%, `server` 4.9%. The server layer's 202 integration tests do exercise `server/` and `lib/queries/`, but that run is not merged into the report. `vitest.config.ts` sets no thresholds; CI uploads the report and does not fail on a number. The `coverage/` folder on disk was from 2026-08-26 (older than HEAD); I regenerated it by running the command.

## 1.4 Hygiene counts

Commands were `grep -rnE --include='*.ts' --include='*.tsx' --include='*.mjs' ...` over `app components lib server collab cli scripts middleware.ts import-worker.ts`.

| Metric | Count | Detail |
|---|---|---|
| TODO/FIXME/HACK/XXX comments | **0** | A naive grep hits 40 lines, all the `TODO` issue status enum. With comment context (`// TODO`, `TODO:`) there are 2 hits and both are still the status key (`issue-badges.tsx:40`, a test). |
| Explicit `any` (non-test) | **4** | `lib/import/test-fake-prisma.ts:15` (a test fake, with a file-level eslint-disable), `cli/lib/args.mjs:19,88,119` (JSDoc in the CLI). 1 more in a test. |
| `eslint-disable` | **5** | 2 `@next/next/no-img-element`, 1 `react-hooks/exhaustive-deps` (`components/issues/description-editor.tsx:98`), 2 `no-explicit-any` in test code. |
| `@ts-ignore` / `@ts-expect-error` | **0** | |
| `console.log` in app code (`app components lib server middleware.ts`) | **0** | `console.error/warn/info` also 0. App code uses `lib/logger.ts` (pino) in 12 files. `collab/` has 14 `console.*`, `scripts/` and `cli/` have the rest of 169 (CLI output and one-off scripts). |

## 1.5 Largest files and function

Ten largest source files (`wc -l`, no tests):

```
707 server/portfolio.ts
696 lib/import/run-import.ts
543 lib/queries/issues.ts
523 lib/actions/defs/issues.ts
516 components/issues/issue-detail.tsx
502 components/ai/bassam-panel.tsx
465 lib/aws/bedrock-pricing.ts
454 server/issues.ts
433 components/settings/connect-guide.tsx
428 components/ai/use-bassam-stream.ts
```

Largest top-level functions (awk over column-0 `function`/`const = () => {` to the matching column-0 `}`):

```
416  components/issues/issue-detail.tsx:84          IssueDetail
334  components/portfolio/project-panel.tsx:49      ProjectPanel
280  components/portfolio/portfolio-board.tsx:30    PortfolioBoard
276  components/issues/create-issue-dialog.tsx:60   CreateIssueDialog
247  app/(app)/admin/audit/page.tsx:28              AdminAuditPage
246  components/settings/create-token-dialog.tsx:99 CreateTokenDialog
242  lib/import/mock-atlassian-server.ts:93         startMockAtlassianServer
229  components/portfolio/stage-manager.tsx:31      StageManager
227  components/ai/use-bassam-stream.ts:199         useBassamStream
```

The largest function is the `IssueDetail` React component: 416 lines, 5 `useState` calls. The pattern is consistent: server code is split into many small guarded functions; UI code concentrates whole screens into one component.

## 1.6 Duplication

```
npx -y jscpd --min-lines 10 --reporters console --format typescript,tsx --ignore '**/*.test.ts,**/node_modules/**' app components lib server collab
```
```
Format      Files  Lines   Clones  Duplicated lines
tsx         150    17006   22      260 (1.53%)
typescript  131    19927   11      146 (0.73%)
Total       281    36933   33      406 (1.10%)
```
Ran in 33 ms. Notable clones: `server/portfolio.ts` lines 193-207 repeated at 258, 369 and 450 (the project-history row plus `recordAudit` call for each field setter); `create-project-dialog.tsx` and `wiki/create-space-dialog.tsx` share 31 lines; `lib/actions/defs/issue-doc-links.ts:21-36` and `defs/pages.ts:28-47` share a schema block.

## 1.7 Dependencies

`package.json`: **65 dependencies, 16 devDependencies**.

```
npx -y depcheck --ignore-dirs=.next,coverage,node_modules,.claude,prototype
```
```
Unused dependencies:    @aws-sdk/client-ec2, @dnd-kit/sortable, @dnd-kit/utilities, @types/jsdom, date-fns, pino-pretty
Unused devDependencies: @tailwindcss/postcss, otplib, tailwindcss
Missing dependencies:   dotenv (vitest.integration.config.ts), @smithy/types (lib/ai/bedrock.ts), hast (components/markdown/markdown-body.tsx), jose (collab/token.ts)
```
Verified by grep: `@aws-sdk/client-ec2`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, `date-fns`, `otplib` appear in 0 source files - truly unused. False positives: `pino-pretty` is loaded by module path at runtime (`lib/logger.ts:12`), `tailwindcss` and `@tailwindcss/postcss` are used by `postcss.config.mjs`, `@types/jsdom` belongs in devDependencies but is used. The four missing packages are real: they are imported directly but only present as transitive dependencies of other packages, so a lockfile refresh could break them.

## 1.8 Architecture - does the code honor its own rule?

`AGENTS.md` (2,189 B, imported by `CLAUDE.md`) and `docs/AGENT-NATIVE.md` say: business logic lives in `server/*.ts`; each capability is described once in `lib/actions/defs/*.ts` with `defineAction`; `run` delegates and never holds logic; no bespoke API route per capability; non-browser surfaces run inside `runAsActor`.

Measurements:

- `defineAction(` count across `lib/actions/defs/*.ts`: 69 (issues 14, portfolio 15, pages 10, admin 6, sprints 6, diagrams 4, projects 4, issue-doc-links 4, app 2, attachments 2, mentions 1, search 1). `actions:check` reports the same 69.
- Files in `lib/actions/defs/` importing `@/lib/db` or calling `prisma.`: **0**. The defs import `@/server/*` (8 files) and `@/lib/queries/*` (12 files) - reads go to the query layer, writes to server actions.
- `"use server"` files: 18 in `server/`, 2 in `lib/` (`attachments-core.ts`, `queries/pages.ts`). 74 exported async functions in `server/*.ts`.
- API routes (`find app/api -name route.ts`): **10**. Each read: `auth/[...all]` (better-auth handler), `health`, `ready` (probes), `discovery/llms.txt` and `discovery/manifest` (capability lists generated from the registry), `mcp` (generated from the registry, calls `executeAction`), `v1/actions` and `v1/actions/[name]` (generic, call `executeAction`), `bassam/stream` (the in-app agent loop, calls `runAsActor`), `attachments/[id]/raw` (a stable redirect to a presigned URL that reuses `getAttachmentDownloadUrlForUser`, the same function as the server action). **Routes that bypass the action layer with their own business logic: 0.**

Three places the code is good:

1. `lib/actions/execute.ts:42-84` - one funnel for every non-UI surface: scope check, zod validation, then `run`; maps thrown `ForbiddenError` to `denied` rather than `failed` so callers do not retry a permanent refusal, with the reason written in a comment.
2. `lib/actor-context.ts:36-38` with `lib/session.ts:39-43` - `runAsActor` puts the authenticated PAT user into `AsyncLocalStorage`, and `getCurrentUser()` reads it before the cookie. Every existing guard works unchanged for MCP, HTTP and CLI, with no second code path.
3. `server/issues.ts` `createIssue` - `requireUser()` first, `assertCanWriteInWorkspace` before any write, the issue counter incremented inside a transaction so keys cannot collide, then `recordAudit`. `vitest.integration.config.ts:12-17` deserves a mention too: it refuses to run unless the URL names `orbit_test`.

Three places the code is not:

1. `components/issues/issue-detail.tsx:84-500` - `IssueDetail` is a 416-line component holding the sidebar, comments, links, watch toggle and epic picker. `ProjectPanel` (334), `PortfolioBoard` (280) and `CreateIssueDialog` (276) repeat the pattern.
2. `server/portfolio.ts:193-207, 258-272, 369-383, 450-463` - the same 15-line "write a history row, then `recordAudit` with `TRACKED_PROJECT_UPDATE`" block is copied for stage, status, target date and owner. jscpd flags all three pairs.
3. `collab/token.ts:9`, `vitest.integration.config.ts:3`, `lib/ai/bedrock.ts:9`, `components/markdown/markdown-body.tsx:5` - direct imports of `jose`, `dotenv`, `@smithy/types` and `hast`, none declared in `package.json`. They resolve today only because other packages pull them in.

## 1.9 Security smell

- Hardcoded secrets: grep for `(api[_-]?key|secret|password|token)\s*[:=]\s*"..."` across `app components lib server collab cli scripts aws prisma docker-compose.yml deploy.sh Dockerfile` (non-test) - **0 hits**. Grep for `AKIA…`, `sk-…`, `ghp_…`, `xox…`, `-----BEGIN` - **0 hits**. `.env`, `.env.orbit`, `.env.test` exist on disk and are all matched by `.gitignore:34 .env*`; `git ls-files` shows none tracked. Smell: `docker-compose.yml:31 ADMIN_PASSWORD: ${ADMIN_PASSWORD:-admin12345}` and `prisma/seed.ts:49` default the seeded admin password when the variable is unset, and `seed.ts:57` seeds a demo user with `password123`.
- Raw SQL: 5 uses. `app/api/ready/route.ts:9` and `lib/aws/observability.ts:36` are `$queryRaw\`SELECT 1\``; `lib/search.ts:90` uses `Prisma.sql` tagged template (parameterized); `test/integration/setup.ts:98,110` use `$queryRawUnsafe`/`$executeRawUnsafe` to truncate tables in the test harness only. **No string-concatenated SQL in app code.**
- Auth on server actions (five files sampled in full):
  - `server/issues.ts` `createIssue`: `requireUser()` then `assertCanWriteInWorkspace` - guarded.
  - `server/pages.ts` `deletePage`: `requireUser()` then `assertPageAccess(user, id, { write: true })` - guarded.
  - `server/users.ts` `updateUserRole`: `requireUser()` then `assertAdmin(actor)` and a self-demotion check; `inviteUserToWorkspace`: `requireCurrentWorkspaceAdmin()` - guarded.
  - `server/portfolio.ts` all 12 exports: 8 go through `requireTracked` (`requireUser` + `assertPageAccess`), 4 stage functions go through `requireStageAdmin = requireCurrentWorkspaceAdmin` - guarded.
  - `server/mentions.ts` `findMentionTargets`: no guard in the file, delegates to `lib/queries/mentions.ts:36-41` which calls `requireUser()` and pins every query to the caller's workspace - guarded one level down.
  - Per-file count of exports vs guard calls across all 18 server files: every file has at least as many guard calls as exports except `mentions.ts` (explained above).
- `middleware.ts` adds an optimistic cookie check and a per-request nonce CSP; the comment correctly states that real auth happens in `requireUser()`.

## 1.10 Git

```
git log --since=2026-07-01 --format='%h %ad %s' --date=short | wc -l   -> 22   (all commits; first commit 2026-07-18, last 2026-09-02)
git shortlog -sn HEAD                                                   -> 22 aliprogrammin
git log --since=2026-07-01 --format='%s' | grep -icE 'fix|bug|revert'  -> 8   (36%)
```
Subjects with fix/bug/revert: 5 start with `fix(...)`/`fix:`, 3 are `feat`/`chore` commits that mention "fixes" in the subject. No reverts.

Commits whose subject or body names a test or check run (per commit): **11 of 22**. Examples from bodies: "163 tests; tsc + build clean", "211 tests (152 unit + 59 integration); tsc + build clean. Live proofs against Postgres + MinIO", "From live QA (3 Sonnet testers, ~170 cases)", "it never grants a member admin rights, which is pinned by a test".

Commit size is the weak point: `c7cc19c feat: agent-native platform — Bassam, MCP/CLI, diagrams, epics, doc links` and `c027b07 feat: enterprise-readiness foundation (security, roles, search, attachments, notifications, collab, auth)` each land a whole phase. Untracked in the working tree: `.claude/` (4.77 MB), `memory.md`, `prototype/`, `docs/PROJECT-VISUALIZATION-OPTIONS.html`, `mobile-board.png`, `playwright-videos/`; `.claude` is not in `.gitignore` either.

---

# Part 2 - the ECC rules in `.claude/`

Method: a separate subagent read `.claude/` in full and `AGENTS.md`, with `find`, `wc -c` and file reads. Its measurements are reproduced here; I checked the totals and the frontmatter claims against the tree.

## 2.1 What is there

`.claude/` is a vendored copy of the "Everything Claude Code" (ECC) plugin v2.0.0, installed 2026-07-18 with profile `developer` (`.claude/ecc/install-state.json`). It is not a hand-written configuration.

```
find .claude -type f -exec wc -c {} + | sort -n     -> 4,772,741 bytes, about 740 files
```
| Directory | Bytes | Files |
|---|---|---|
| `scripts/` (JS hook runtime and libs) | 1,152,358 | 162 |
| `skills/` (`ecc/` 119 skills, `orbit/` 1) | 1,793,590 | 201 |
| `agents/` | 432,288 | 67 |
| `commands/` | 368,934 | 94 |
| `ecc/install-state.json` | 341,568 | 1 |
| `.agents/` (Codex-format duplicates of skills) | 309,411 | 87 |
| `rules/` (all under `rules/ecc/`) | 284,476 | 122 |
| `hooks/` (`hooks.json` 47,745) | 61,981 | 4 |
| `mcp-configs/` | 9,438 | 1 |

Not present: `.claude/settings.json`, `.claude/settings.local.json`, `.claude/CLAUDE.md`. The root `CLAUDE.md` is 11 bytes: `@AGENTS.md`.

`git status --porcelain .claude` -> `?? .claude/`. The whole directory is untracked and not gitignored. `eslint.config.mjs` already ignores `.claude/**` with a comment about "vendored agent-harness tooling", so it has already cost one workaround.

## 2.2 What loads into every session

Claude Code loads `CLAUDE.md` and its `@` imports every session, and every `.claude/rules/**/*.md` file every session unless its frontmatter has a `paths:` glob (then only when a matching file is touched). Skills and agents contribute only their name and description lines until invoked. Hooks run only from a settings file or an enabled plugin.

Always-on:

| Source | Bytes | Tokens (bytes/4) |
|---|---|---|
| `CLAUDE.md` -> `AGENTS.md` | 2,189 | ~550 |
| `.claude/rules/ecc/common/*.md` (10 files, no `paths:`) | 16,371 | ~4,100 |
| `.claude/rules/ecc/README.md` (no `paths:`, install instructions) | 5,694 | ~1,400 |
| Skill listing (name + description of 120 `SKILL.md`) | 29,040 | ~7,300 |
| Agent listing (name + description of 67 agents) | 16,321 | ~4,100 |
| **Total** | **69,615** | **~17,400** |

Commands:
```
for f in $(find .claude/rules -name '*.md'); do grep -q '^paths:' "$f" || wc -c "$f"; done            -> 11 files, 22,065 B
for f in $(find .claude/skills -name SKILL.md); do sed -n '2,/^---$/p' "$f" | grep -E '^(name|description):'; done | wc -c   -> 29040
for f in .claude/agents/*.md; do sed -n '2,/^---$/p' "$f" | grep -E '^(name|description):'; done | wc -c                     -> 16321
```

Path-scoped rules: 111 of 122 rule files carry `paths:`, but the globs are so wide they fire on almost every edit in this repo:

| Edit this | Rulesets that load | Bytes | Tokens |
|---|---|---|---|
| any `*.ts` | typescript + **arkts** + **react-native** + **vue** (all declare `**/*.ts`) | 58,244 | ~14,600 |
| any `*.tsx` | above + react + web | 106,009 | ~26,500 |
| `server/*.ts` | above + **nuxt** (`**/server/**/*.ts`) | 117,196 | ~29,300 |
| any `*.test.ts` | above + **angular** (`**/*.test.ts`) | 137,194 | ~34,300 |

Bold = frameworks the repo does not use. Of the 137 KB loaded on a test-file edit, 82,638 B (60 percent) is ArkTS, React Native, Vue, Nuxt and Angular guidance.

Never loaded by Claude Code at all: `.claude/AGENTS.md` (the plugin's own manifest; Claude Code does not read that path), `hooks/`, `scripts/`, `mcp-configs/`, `ecc/`, `.agents/` - together about 3.9 MB of the 4.77 MB.

## 2.3 The 23 rulesets

22 directories plus `README.md`. Bytes per directory (`cat "$d"*.md | wc -c`):

| Ruleset | Bytes | Covers | Used here |
|---|---|---|---|
| react | 31,709 | React 19, RSC, hooks, RTL | yes |
| dart | 23,272 | Dart / Flutter | no |
| arkts | 22,642 | HarmonyOS / ArkTS | no |
| angular | 19,998 | Angular | no |
| react-native | 18,154 | React Native / Expo | no |
| rust | 16,909 | Rust / Cargo | no |
| common | 16,371 | language-agnostic | always-on |
| web | 16,056 | CSS, HTML, Core Web Vitals | partly |
| java | 15,261 | Java / Spring | no |
| kotlin | 12,878 | Kotlin / Android | no |
| nuxt | 11,187 | Nuxt 4 / Pinia | no |
| fsharp | 10,862 | F# | no |
| vue | 10,657 | Vue 3 | no |
| ruby | 9,259 | Ruby / Rails | no |
| csharp | 7,032 | C# / .NET | no |
| typescript | 6,791 | TS / JS | yes |
| php | 5,812 | PHP / Laravel | no |
| perl | 5,498 | Perl | no |
| swift | 5,415 | Swift | no |
| cpp | 5,330 | C / C++ | no |
| python | 4,799 | Python / FastAPI | no |
| golang | 2,890 | Go | no |
| README.md | 5,694 | install instructions | always-on, no value |

The repo has no Python, Go, Rust, Java, Ruby, PHP, Swift, Kotlin, C, C++, C#, Dart or ArkTS code (`find . -path ./node_modules -prune -o -type f -print | grep -E '\.(py|go|rs|java|rb|php|swift|kt|c|cpp|cs)$'` returns 7 files, all the plugin's own scripts inside `.claude/`). **18 of 22 rulesets (204,974 B, 72 percent of `rules/`) cover something the repo does not use.** The relevant set (common, typescript, react, web) is 70,927 B. The same ratio holds for agents (34 of 67 are for other languages or domains) and skills (54 of 119).

## 2.4 Contradictions

Repo facts: `package-lock.json` only (npm); Vitest with colocated `*.test.ts` and `*.integration.test.ts`; no Prettier, no Jest, no Playwright; `eslint-config-next` only; components are flat kebab-case files (`components/login-form.tsx`); pino for logging; conventional commits already in use.

Rule vs repo:

1. Package manager - `web/hooks.md`: `"command": "pnpm prettier --write ..."`, `"pnpm eslint --fix"`, `"pnpm build"`. Repo: npm, CI runs `npm ci`.
2. Formatter - `typescript/hooks.md`: "**Prettier**: Auto-format JS/TS files after edit". No Prettier in the repo; the plugin's `post-edit-format.js` would find nothing.
3. Test runner - `react/testing.md:18`: "**Jest** — still the default for Next.js / CRA projects." Repo is Next.js on Vitest. `typescript/testing.md`: "Use **Playwright** as the E2E testing framework". No Playwright config.
4. Coverage gate - `common/testing.md`: "Minimum Test Coverage: 80%"; `common/code-review.md`: "Verify coverage >= 80%". Actual: 41 percent, no threshold configured, CI does not gate.
5. Component files - `react/coding-style.md`: "Components: `PascalCase` for both the symbol and the file (`UserCard.tsx`)" and "`components/UserCard/UserCard.tsx ... UserCard.test.tsx, index.ts`". Repo: `components/login-form.tsx`, `components/ui/dialog.tsx`, no per-component folders.
6. API shape - `common/patterns.md`, `typescript/patterns.md`: "Use a consistent envelope for all API responses `ApiResponse<T> { success, data?, error?, meta? }`" and "Repository Pattern ... findAll, findById, create, update, delete". `AGENTS.md`: "Do not add a bespoke API route for a capability." There is no repository layer; the action layer is the contract.
7. Immutability - `common/coding-style.md`: "ALWAYS create new objects, NEVER mutate existing ones". `AGENTS.md`: wiki bodies are owned by Yjs and written through `lib/wiki/page-write.ts`. Yjs and y-prosemirror are mutation-based CRDT APIs.
8. Docs source - `AGENTS.md`: "Read the relevant guide in `node_modules/next/dist/docs/` before writing any code." `common/development-workflow.md`: "Library docs second: Use Context7 or primary vendor docs".
9. Hook config - `typescript/hooks.md`: "Configure in `~/.claude/settings.json`". Nothing is configured there or in the project.

Rule vs rule (both load on the same edit here):

10. `arkts/coding-style.md` (fires on `**/*.ts`): "No `any` or `unknown` types", "No intersection types", "No mapped types", "No `as const` assertions". `typescript/coding-style.md` (same glob): "Use `unknown` for external or untrusted input", "Use `type` for unions, intersections, tuples, mapped types, and utility types". The repo uses `as const` in `lib/queries/projects.ts:38` and elsewhere.
11. `vue/coding-style.md` (fires on `**/*.ts`): "Always `<script setup lang="ts">` with the Composition API." Loaded on every `.ts` edit in a React repo.
12. `nuxt/patterns.md` (fires on `server/**/*.ts`, which is Orbit's server-action directory): "`useFetch(url)` = SSR-safe ... The default." Loaded when editing Next.js server actions.
13. `angular/coding-style.md` (fires on `**/*.test.ts`): "After generating or modifying Angular code, always run `ng build`."
14. Props - `typescript/coding-style.md`: "Use `interface` for object shapes that may be extended". `react/coding-style.md`: "Prefer `type Props = {}` for closed component prop shapes."

Rule vs `AGENTS.md` and the user's global `CLAUDE.md`:

15. `common/patterns.md`: "Search for battle-tested skeleton projects ... Clone best match as foundation"; `common/development-workflow.md`: "Run `gh search repos` and `gh search code` before writing anything new". Global CLAUDE.md: "Minimum code that solves the problem. No speculative features."
16. `common/development-workflow.md`: "Generate planning docs before coding: PRD, architecture, system_design, tech_doc, task_list". The plugin's own `doc-file-warning.js` warns about non-standard `.md` files, and global CLAUDE.md says "NEVER proactively create documentation files".
17. `common/hooks.md`: "Never use dangerously-skip-permissions flag" vs the user's `~/.claude/settings.json` which sets `skipDangerousModePermissionPrompt`.
18. `common/agents.md`: "Located in `~/.claude/agents/`" - they are in the project `.claude/agents/`.

## 2.5 Do the rules say anything a good AGENTS.md does not?

Repo-specific content in `rules/`: **none**. `grep -rn -i 'yjs|prosemirror|prisma|orbit|better-auth|hocuspocus' .claude/rules` returns nothing. The only place the action registry, `runAsActor`, the Yjs ownership trap and the mermaid node-shape trap are written down is the root `AGENTS.md`, outside `.claude/`.

The one repo-specific file inside `.claude/` is `skills/orbit/SKILL.md` (6,565 B): how to drive the `orbit` CLI as a user of the product. Worth keeping.

Rough proportions of the always-on 22 KB of rules: 0 percent repo-specific; about 10 percent non-obvious general guidance; about 90 percent generic filler (KISS/DRY/YAGNI, "80% coverage", "under 50 line functions", agent tables, TodoWrite tips; `common/performance.md` is about Haiku/Sonnet/Opus pricing and the Option+T thinking toggle, not code). Of the 137 KB that fires on a `.test.ts` edit: about 60 percent wrong framework, 30 percent generic, 10 percent useful React 19 / Next guidance the model already knows (`react/hooks.md` on `useEffect` discipline, `react/patterns.md` on the RSC boundary and `import "server-only"`, `react/security.md` on validating server action input and `NEXT_PUBLIC_*`).

## 2.6 Hooks and settings

- No `.claude/settings.json` or `settings.local.json` exists.
- `.claude/hooks/hooks.json` (47,745 B) declares 29 hooks: PreToolUse 8, PostToolUse 10, Stop 6, SessionStart 2, PreCompact 1, PostToolUseFailure 1, SessionEnd 1. Each is a `node -e` shim into `scripts/hooks/*.js`.
- **None is active.** Claude Code runs hooks only from settings files or enabled plugins. `~/.claude.json` has `enabledPlugins: {}` and no orbit entry; `~/.claude/plugins/installed_plugins.json` has 0 mentions of ecc; `~/.claude/settings.json` hooks are unrelated (a sound on AskUserQuestion, a video converter). `hooks/README.md` itself says the file is "meant to be installed through the ECC installer or loaded as a plugin."
- If it were wired, the scripts that block (`exit(2)`) are: `block-no-verify.js` (blocks `git --no-verify`), `config-protection.js` (blocks edits to existing ESLint/Prettier/tsconfig files), `pre-bash-dev-server-block.js` (blocks `npm run dev` outside tmux - this would block the repo's own `npm run dev:all`). The rest warn or log. **Nothing runs vitest, eslint or `actions:check`.** So today `.claude/` enforces no check, runs no test, and blocks nothing.

## 2.7 Verdict on the ECC rules

| Option | Always-on | Extra on a `.test.ts` edit | Disk |
|---|---|---|---|
| A. Keep as is | 69,615 B (~17,400 tokens) | +137,194 B (~34,300 tokens) | 4.77 MB untracked |
| B. Trim to 4 files: `skills/orbit/SKILL.md`, `rules/ecc/react/hooks.md`, `rules/ecc/react/patterns.md`, `rules/ecc/react/security.md` (keep their `**/*.tsx` paths) | ~2,700 B (~700 tokens) | +20,221 B on `.tsx` only (~5,100 tokens); 0 on `.ts` | ~27 KB |
| C. Drop `.claude/` except `skills/orbit/`; add about 10 lines to `AGENTS.md` (npm; Vitest; colocated `*.test.ts`; `*.integration.test.ts` needs `orbit_test` on 55432; `npm run ci` is the gate; pino, not console) | ~2,800 B (~700 tokens) | 0 | ~7 KB |

**Take option C: drop.** Saved per session: 66,815 B (~16,700 tokens) always-on, and up to 137,194 B (~34,300 tokens) per test-file edit. Saved on disk: about 4.76 MB. Reasons: nothing in `.claude/` enforces anything; 72 percent of the rules and 51 percent of the agents are for languages the repo does not have; the four relevant rulesets contradict the repo on package manager, formatter, test runner, file naming and API shape; and the three React files in option B are generic React 19 knowledge, not project knowledge. The one document that matters for agents in this repo, `AGENTS.md`, already lives outside `.claude/` and is good. Two loose ends when acting: decide whether the kept `skills/orbit/` is committed (`.claude/` is untracked and not gitignored today), and the `.claude/**` ignore in `eslint.config.mjs` becomes stale after a drop.

---

## Appendix - commands run, in order

```
cat package.json; git log --oneline; git status --short
find ... -name '*.ts' ... | wc -l                                   (size by language, twice: with and without .claude)
git log --since=2026-07-01 --format='%h %ad %s' --date=short
grep -rnE ... 'TODO|FIXME|HACK|XXX' / ':\s*any\b|<any>|as any' / 'eslint-disable' / '@ts-ignore|@ts-expect-error' / 'console\.log'
find ... | xargs wc -l | sort -rn | head -10                         (largest files)
awk -f bigfn.awk (column-0 function to column-0 closing brace)      (largest functions)
npm run typecheck                                                   -> exit 0
npm run lint                                                        -> exit 0, 2 warnings
npm run actions:check                                               -> exit 0, 69 actions
npm test                                                            -> exit 0, 370 tests
npm run test:coverage                                               -> exit 0, 41.01% statements
npm run test:integration                                            -> exit 0, 202 tests, orbit_test on localhost:55432
npx next build                                                      -> exit 0
npx -y jscpd --min-lines 10 --reporters console ...                 -> 33 clones, 1.10%
npx -y depcheck --ignore-dirs=.next,coverage,node_modules,.claude,prototype   -> 6 unused, 3 unused dev, 4 missing (exit 255 = findings)
find app/api -name route.ts; sed -n 1,40p each
grep -c 'defineAction(' lib/actions/defs/*.ts; grep -l '@/lib/db' lib/actions/defs/*.ts
grep -cE '^export async function' server/*.ts; awk guard scan per export in server/portfolio.ts
grep -rniE '(api[_-]?key|secret|password|token)\s*[:=]\s*"..."' ...; grep -rnE '\$queryRaw|\$executeRaw|RawUnsafe' ...
git check-ignore -v .env .env.orbit .env.test; git ls-files .claude | wc -l
git status --short (after all runs - unchanged)
```
