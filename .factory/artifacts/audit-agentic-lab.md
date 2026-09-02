# Audit - Agentic-lab

Repository: /Users/alihussain/Documents/Projects/Agentic-lab
Date: 2026-09-02. Read-only. Nothing in the repository was changed or committed. No sst command ran. The test and build runs wrote only to gitignored `coverage/`, `.next/` and `tsconfig.tsbuildinfo`.

Note: another session was working ticket B104 in this repository during the audit. Two commits landed while it ran (`da25a8f B104`, `c4f1e1a F054`). The measurements below were taken at `fbe0e5c`.

## Verdict

The code is in good shape for a product written by agents in 23 days: all five declared gate commands exit 0, 3,512 tests pass, the core libraries carry a 90 percent coverage floor and a 71 percent mutation score, there are zero TODOs, one `any`, no hardcoded secrets, and tenant isolation is enforced by Postgres row-level security rather than by application code alone. Its weak points are shape, not correctness: a 1,132-line route handler, three React components and two engine loops above 500 lines each, and three verbatim clones between the sdk and harness engines. The harness did not mostly ship plumbing, but it did not mostly ship features either: 39 of 175 done tickets (22 percent) are user-facing capability, 54 are fixes, 51 are deploy and AWS work (44 of them in one milestone), and only 2 are harness plumbing - though 28 percent of all commits are `board:` bookkeeping. The evidence says the project would be worse without the harness's verification step: 29 of 64 blind reports failed, and 22 of those caught real defects that would have reached users - production pages down, data loss in a reaper, a 500 on any push above 21,845 rows, a fourth engine that could not reach a model, cost figures priced off the wrong rate card, and 39 bypasses of a secret guard. The cost is real too: one ticket took seven verification rounds, the last four on wording in a record, and CI has never been green so the local hook is the only gate. Keep the checks and the blind verification; cut the per-ticket rounds and the board commits.

## Scorecard

| Dimension | Measurement | Grade | Reason |
|---|---|---|---|
| Size and test ratio | 97,751 source lines in 473 files; 70,022 test lines in 214 files; test:source 0.79 | B | Large for its age, but the test body is nearly as big as the code |
| Declared checks | lint 0, typecheck 0, test:cov 0, build 0, bash -n and shellcheck 0 | A | Every gate command green on first run |
| Coverage | 59.09 lines, 58.67 stmts, 49.91 branches, 56.05 funcs; floor 50/45 global, 90/85 on src/lib and src/ingest | B- | Floors hold, but UI, pages and components are excluded from the measurement |
| Mutation score | 71.49 total, 77.17 covered (2026-08-31, break 65) | B+ | Measured and enforced on the trusted scope, not in the gate |
| Code smells | TODO 0, real `any` 1, eslint-disable 11 (8 are no-img-element), ts-ignore 0, console.log 11 in app code | A | Clean; the console.log calls are worker and migration logs |
| File and function size | largest file 1,745 lines; largest function 749 lines; 8 functions above 490 lines | D | Orchestration and UI are not decomposed |
| Duplication | 98 clones, 1,595 lines, 1.79 percent | B | Low overall; the sdk and harness loops share three verbatim blocks |
| Dependencies | 38 deps, 23 dev; depcheck: 3 unused deps, 6 unused dev (4 are false positives) | B | `@ai-sdk/react`, `ai`, `docling-sdk`, `esbuild` look dead |
| Architecture | RLS and SQL-predicate access are strong; HTTP layer holds run orchestration | B | Right ideas at the data layer, too much in the route layer |
| Security | no secrets in code, 18 sql.raw all whitelisted or server-generated, 7 of 7 sampled handlers check auth | A- | The one handler without an in-file check delegates to a store that checks |
| Git hygiene | 513 commits since 2026-08-10: fix 173 (34 percent), board 146 (28 percent), feat 83 (16 percent) | C | Two fix commits for each feature commit; a quarter of history is bookkeeping |
| Feature share of tickets | 39 feature / 54 fix / 51 infra / 29 quality / 2 plumbing | C | Only 22 percent of done work is a capability a user can touch |
| Verification yield | 64 reports, 29 FAIL, 22 real defects caught | A- | Catches production-level defects; the loop overruns on wording rounds |
| CI | `.github/workflows/checks.yml` has never produced a green run | D | The pre-push hook is the only gate, and `SKIP_GATE=1` disables it |

## Part 1 - the code

### Size

Command: `find src tests scripts drizzle -type f ... ! -name '*.test.ts' | sed 's/.*\.//' | sort | uniq -c` and `cat | wc -l` per extension.

| Language | Files | Lines |
|---|---|---|
| TypeScript (.ts) | 290 | 62,378 |
| TSX | 114 | 26,067 |
| Shell (.sh) | 11 | 4,011 |
| Node scripts (.mjs) | 15 | 3,638 |
| SQL migrations | 42 | 1,386 |
| CSS | 1 | 271 |
| Total | 473 | 97,751 |

Root config not counted above: `sst.config.ts` 2,233 lines, `eslint.config.mjs` 184, `stryker.config.mjs` 190, `vitest.config.mts` 147.

Tests: 214 files (`*.test.ts`, `*.test.tsx`, `*.spec.ts`), 70,022 lines. Test-to-source ratio against TS+TSX source (88,445 lines): 0.79.

### Declared checks

package.json scripts: `lint` (eslint), `typecheck` (tsc twice), `test` (vitest run), `test:cov`, `build` (next build), `mutate` (stryker), `qa` (playwright). README names the gate as lint, typecheck, test:cov, build, and `bash -n && shellcheck scripts/*.sh`.

The postgres container `agentic-lab-postgres` was already up (`docker start` returned its name, `docker ps` showed "Up 24 hours (healthy)").

| Command | Exit | Output tail |
|---|---|---|
| `pnpm lint` | 0 | `38 problems (0 errors, 38 warnings)` - mostly `vitest/no-conditional-expect` and unused vars in tests |
| `pnpm typecheck` | 0 | no output |
| `pnpm test:cov` | 0 | `Test Files 208 passed (208)`, `Tests 3512 passed (3512)`, `Duration 170.84s` |
| `pnpm build` | 0 | route table printed, no warnings |
| `bash -n scripts/*.sh` | 0 | - |
| `shellcheck scripts/*.sh` | 0 | - |

### Coverage and mutation

From `pnpm test:cov`: `All files | 58.67 stmts | 49.91 branch | 56.05 funcs | 59.09 lines`. Thresholds in `vitest.config.mts:138-143`: lines 50, functions 50, branches 45, statements 50; `src/lib/**` and `src/ingest/**` at 90/90/85/90. Coverage excludes `src/components/**`, pages, layouts, `src/lib/env.ts` and `src/lib/auth*.ts` (`vitest.config.mts:76`).

Mutation: `.factory/tickets/done/C028-...md:75` records "71.49 total, 77.17 covered" on 2026-08-31 over 66 files and 5,988 mutants (2,610 killed, 778 survived, 271 NoCoverage, 1,753 CompileError). By directory: artifacts 66.50, ingest 68.92, lib 76.54. `stryker.config.mjs:187` sets `break: 65`. `verify-C028.md:55` recomputed the same number independently. Not in the gate; the GitHub `mutation.yml` workflow is manual.

### Smells

Commands: `grep -rnE '\b(TODO|FIXME|HACK)\b' src scripts` and similar.

- TODO/FIXME/HACK: 0
- `any` in non-test TS: 1 real (`src/mcp/connect.ts:350`, `as any` on a Bedrock schema, with a disable comment) plus 1 English word in a comment
- `eslint-disable`: 11 (8 `@next/next/no-img-element`, 1 `no-explicit-any`, 1 `exhaustive-deps`, 1 `set-state-in-effect`)
- `@ts-ignore` / `@ts-expect-error`: 0
- `console.log` in app code (excluding tests and `src/scripts`): 11, in `src/worker/index.ts`, `src/db/migrate.ts`, `src/db/bootstrap-role.ts` and `src/lib/docling.ts:154,182`. All `console.*`: 105.

### Largest files and functions

Ten largest non-test source files (`wc -l | sort -rn`):

| Lines | File |
|---|---|
| 1,745 | src/datasets/query.ts |
| 1,132 | src/app/api/systems/[id]/run/route.ts |
| 902 | src/artifacts/brief-facts.ts |
| 858 | src/db/bootstrap-role.ts |
| 844 | src/systems/marketing/brand/tokens-editor.tsx |
| 826 | src/systems/runtime/sdk/loop.ts |
| 823 | src/systems/runtime/harness/loop.ts |
| 822 | src/systems/runtime/sdk/egress-signer.ts |
| 811 | src/lib/move-server.ts |
| 789 | src/app/(app)/systems/new/system-form.tsx |

Largest top-level functions (heuristic scan of function start to the next column-0 closing brace):

| Lines | Function | Location |
|---|---|---|
| 749 | BrandTokensEditor | src/systems/marketing/brand/tokens-editor.tsx:51-799 |
| 621 | runSdkSystemAgent | src/systems/runtime/sdk/loop.ts:82-702 |
| 603 | SystemForm | src/app/(app)/systems/new/system-form.tsx:187-789 |
| 584 | runHarnessSystemAgent | src/systems/runtime/harness/loop.ts:68-651 |
| 544 | Chat | src/components/chat/chat.tsx:53-596 |
| 537 | DataSourcesView | src/app/(app)/settings/data-sources/data-sources-view.tsx:52-588 |

### Duplication

Command: `npx -y jscpd --min-lines 10 --reporters console --ignore '**/*.test.ts,**/*.test.tsx' src`. Exit 0, 68 ms.

Total: 394 files, 98 clones, 1,595 duplicated lines (1.79 percent), 7,821 tokens (2.13 percent). TS 1.77 percent, TSX 1.93 percent. Notable: three clones between `src/systems/runtime/harness/loop.ts` and `src/systems/runtime/sdk/loop.ts` (327-338 vs 375-387, 561-579 vs 587-615, 808-823 vs 811-826).

### Dependencies

38 dependencies, 23 devDependencies. `npx -y depcheck` (exit 0):

- Unused dependencies: `@ai-sdk/react`, `ai`, `docling-sdk`
- Unused devDependencies: `@stryker-mutator/typescript-checker`, `@stryker-mutator/vitest-runner`, `@tailwindcss/postcss`, `esbuild`, `tailwindcss`, `tw-animate-css` (the stryker and tailwind ones are loaded by config and CSS, so false positives; `esbuild` looks real)
- Missing: `puppeteer-core` in `skills/motion-graphics/categories/maps/bake-basemap.mjs`

### Architecture

README describes: CloudFront to ALB to ECS Fargate (web, worker, docling), Aurora PG 16 with pgvector, S3, Bedrock, a Docker sandbox host. Two products: RAG agents with citations, and a marketing agentic system with four engines (native, deep, sdk, harness). AGENTS.md is the working agreement (24 sections, including "Secrets and state" and "Two sessions, one board").

Three places where the code is good:

1. `src/db/tenancy.ts:1-60` with `src/db/rls.ts` and migrations `0026`, `0030-0034`, `0039`. Tenant scope is set with `set_config(..., true)` and `SET LOCAL ROLE app_tenant` inside a transaction, so the pool cannot leak a workspace across requests, and forced RLS binds every table with a `workspace_id`. The comment names the two doors out (`RESET ROLE`, re-scoping) instead of claiming a sandbox.
2. `src/lib/access.ts:1-30`. Access is a SQL predicate that is part of the row fetch, not a boolean checked after. Admin short-circuits to `true` only within the workspace; `power` is bound exactly like `user`. 33 files import it.
3. `src/datasets/query.ts:30-31, 1196, 1391-1398, 1470-1484` and `src/app/api/ingest/route.ts:29-35`. Every `sql.raw` in the query builder takes a server-generated alias (`r`, `j1`, `g0`) or a value from a fixed map of operators and aggregate names; user input is always bound. The ingest route refuses cookie sessions on purpose so a public write endpoint cannot be a CSRF hole, and the test asserts it.

Three places where it is not:

1. `src/app/api/systems/[id]/run/route.ts` - 1,132 lines. A Next.js route file imports 30 modules and holds run orchestration, artifact libraries, brand loading and gate wiring. This belongs in a service under `src/systems/`, with the route a thin caller.
2. `src/systems/runtime/sdk/loop.ts:82-702` and `src/systems/runtime/harness/loop.ts:68-651`. Two functions above 580 lines, and the fourth engine was written by copying the third: jscpd finds three verbatim blocks (artifact collection, step reporting, summary). A shared post-run stage would remove them.
3. `src/systems/marketing/brand/tokens-editor.tsx:51-799`, `src/app/(app)/systems/new/system-form.tsx:187-789`, `src/components/chat/chat.tsx:53-596`. Single React components of 540 to 750 lines. They are excluded from coverage (`vitest.config.mts:76`), so the largest UI surfaces are the least tested.

### Security smell

- Hardcoded secrets: `grep` for key/secret/password/token literals of 12+ chars and for `sk-`, `AKIA`, `ghp_` patterns across `src`, `scripts`, `sst.config.ts`, `docker-compose.yml`, `Dockerfile`, `buildspec.yml`: no hits. `.env` exists in the working tree and is gitignored.
- Raw SQL: 18 `sql.raw(` uses in non-test code, 17 in `src/datasets/query.ts` (aliases and whitelisted words, see above) and 1 in `src/ingest/reaper.ts:386` (a compile-time constant). `src/app/api/search/route.ts:87` binds the query as a parameter.
- Auth on sampled handlers (7 of 57 route files):
  - `documents/[id]/file/route.ts`: `getViewer` plus a guest-link branch, 403 on an expired link (line 116), read inside `withWorkspace`.
  - `members/[id]/route.ts`: `requirePermission`, `withWorkspace`.
  - `admin/usage/route.ts`: `requirePermission`.
  - `share-links/route.ts`: `requirePermission`.
  - `artifacts/[id]/file/route.ts`: `requireViewer` plus `viaSystem` predicate.
  - `ingest/route.ts`: `authenticateApiToken`, bearer only by design.
  - `systems/[id]/rules/[ruleId]/route.ts`: no check in the file; `reviseRule` in `src/systems/marketing/rules-store.ts:249-250` calls `requirePermission("system.write")` and `requireSystem`. Works, but a reader of the route cannot see it.
- Known and documented: the README says the RLS wrapper once covered 23 of 85 call sites; F029 closed that and `src/db/unscoped.ts` names what stays outside.

### Git

Commands: `git log --since=2026-07-01 --format='%s' | wc -l`, `grep -ciE '\b(fix|fixes|fixed|bug|bugs|revert|reverted|hotfix)\b'`, `grep -c '^board:'`, `grep -oE '^[a-z]+:' | sort | uniq -c`.

- 513 commits since 2026-07-01; history starts 2026-08-10, one author.
- 175 subjects (34 percent) mention fix, bug or revert; 173 are `fix:` prefixed.
- 146 (28 percent) are `board:` commits.
- Prefix counts: fix 173, board 146, feat 83, docs 25, test 20, chore 8, memory 2, revert 1, refactor 1, harness 1.

## Part 2 - what the harness shipped

175 tickets in `.factory/tickets/done/`. Classification by the ticket's title, Goal and Done when. Milestone from the ticket's `milestone:` field; 29 have none. M6 has no done tickets.

### Counts

| Class | Count | Share |
|---|---|---|
| product feature | 39 | 22 percent |
| product fix | 54 | 31 percent |
| infrastructure/deploy | 51 | 29 percent |
| quality | 29 | 17 percent |
| harness plumbing | 2 | 1 percent |
| total | 175 | |

Harness plumbing is small here because the board, hooks and CLI live in the Madhoobing-harness repository. The plumbing cost shows in git instead: 146 `board:` commits.

### By milestone

| Milestone | Feature | Fix | Infra/deploy | Quality | Plumbing | Total |
|---|---|---|---|---|---|---|
| M1 staging runs correctly | 0 | 10 | 3 | 9 | 0 | 22 |
| M2 campaign factory v1 | 7 | 20 | 44 | 9 | 0 | 80 |
| M3 agent-native systems | 9 | 4 | 0 | 2 | 0 | 15 |
| M4 marketing studio on the platform | 9 | 0 | 1 | 1 | 0 | 11 |
| M5 deepseek harness as fourth engine | 4 | 1 | 1 | 2 | 0 | 8 |
| M6 a campaign is a place you can open | 0 | 0 | 0 | 0 | 0 | 0 |
| M7 managed structured data sources | 4 | 6 | 0 | 0 | 0 | 10 |
| none | 6 | 13 | 2 | 6 | 2 | 29 |
| total | 39 | 54 | 51 | 29 | 2 | 175 |

M2 is 46 percent of all done work, and 44 of its 80 tickets are AWS, SST, secrets, sandbox host and deploy fixes (B019-B073). M3, M4, M5 and M7 are where features landed.

### Full classification

```
B001 fix M1 | B002 fix M1 | B003 infra M1 | B004 fix M1 | B005 fix M1 | B006 infra M1
B007 fix M1 | B008 fix M1 | B009 fix M1 | B010 fix M1 | B011 fix M1
B012 infra M2 | B013 infra M2 | B014 infra M2 | B015 fix M2 | B016 fix M2 | B017 fix M2
B018 fix M2 | B019 infra M2 | B020 infra M2 | B021 fix M2 | B022 infra M2 | B023 infra M2
B024 infra M2 | B025 fix M2 | B026 fix M2 | B027 infra M2 | B028 infra M2 | B029 infra M2
B030 fix M2 | B031 infra M2 | B032 quality M2 | B033 infra M2 | B034 fix M2 | B035 fix M2
B036 fix M2 | B037 infra M2 | B038 infra M2 | B039 infra M2 | B040 infra M2 | B041 infra M2
B042 fix M2 | B043 fix M2 | B044 fix M2 | B045 feature M3 | B046 fix M2 | B047 quality M2
B048 quality M2 | B049 infra M2 | B050 infra M2 | B051 infra M2 | B052 infra M2 | B053 infra M2
B054 infra M2 | B055 infra M2 | B056 infra M2 | B057 fix M2 | B058 infra M2 | B059 infra M2
B060 fix M2 | B061 infra M2 | B062 infra M2 | B063 infra M2 | B064 infra M2 | B065 infra M2
B066 infra M2 | B067 infra M2 | B068 infra M2 | B069 fix M2 | B070 quality M2 | B071 quality M2
B072 infra M2 | B073 infra M2 | B074 fix M3 | B075 fix M3 | B076 fix M3 | B077 fix M3
B078 fix - | B079 fix - | B080 fix - | B081 fix - | B082 quality - | B083 fix M7
B084 fix - | B085 fix - | B086 fix M7 | B087 fix M7 | B088 quality - | B089 fix M7
B090 fix M7 | B091 quality M4 | B092 infra - | B093 infra - | B094 plumbing - | B095 fix M7
B096 fix - | B097 fix - | B098 fix - | B099 fix - | B100 fix - | B102 fix M5 | B103 fix -
C001 infra M1 | C002 quality M1 | C003 quality M1 | C004 quality M1 | C005 quality M1
C006 quality M1 | C007 quality M1 | C008 quality M1 | C009 quality M1 | C010 quality M1
C011 quality M2 | C012 infra M2 | C013 fix M1 | C014 infra M2 | C015 infra M2 | C016 fix M2
C017 fix M2 | C018 quality M2 | C019 quality M2 | C020 infra M2 | C021 quality M2
C022 quality M3 | C023 infra M2 | C024 quality M3 | C025 infra M4 | C026 plumbing -
C027 quality - | C028 quality - | C029 quality - | C030 fix - | C031 quality -
F001 feature M2 | F002 feature M2 | F003 feature M2 | F004 feature M2 | F005 feature M2
F006 feature M2 | F007 infra M2 | F008 feature M2 | F009 feature M3 | F010 feature M3
F011 feature M3 | F012 feature M3 | F013 feature M3 | F014 feature M3 | F015 feature M3
F016 feature M3 | F017 feature - | F018 feature - | F019 feature - | F020 feature -
F021 feature - | F022 feature M4 | F023 feature M4 | F024 feature M4 | F025 feature M4
F026 feature M4 | F027 feature M4 | F028 feature M4 | F029 feature M4 | F030 feature M4
F031 feature M7 | F032 feature M7 | F033 feature M7 | F034 feature M7 | F036 feature M5
F037 feature M5 | F038 feature M5 | F039 feature M5 | F040 quality M5 | F041 quality M5
F050 feature - | F051 infra M5
```

### The ten features that matter most to an end user

Deploy state used, read-only: production (`pilot`) last promoted 2026-09-01 (`.factory/artifacts/deploy-B092.md`, `deploy-F050-C032.md`); staging last deployed 2026-09-02 (`.factory/memory.md:111`). Tickets closed on 2026-09-02 are not in the production image.

1. Ask an agent and get answers with citations that open the source page. Tickets B057, B060, B081, B084-B089. Working: yes. `src/agents/loop.test.ts`, `src/retrieval/answer.test.ts`; shipped to production 2026-08-31 (`.factory/memory.md:337-359`).
2. Upload documents into knowledge bases, with version detection and a page viewer. Tickets B011, B036, B076, B077. Working: yes. `src/ingest/pipeline.test.ts`, `src/lib/versioning.test.ts`; production `/agents` verified in `deploy-B092.md`.
3. Give a marketing brief and get real assets from an agentic system on any of four engines. Tickets F001-F003, F006, F007, F036-F039, F051, B007-B010, B099, B102, B103. Working: partly. Engine tests exist for all four loops; four-engine comparison ran locally (`.factory/artifacts/compare-F041.md`); harness ran on staging (F051); no record of a studio run in production (`.factory/memory.md:71`).
4. Bring your own brand: brand PDF or brief, values with source and gaps, logos reach the sandbox. Tickets F004, F008, F013, F023, B018, B026. Working: partly. `src/scripts/brand-import.test.ts`; loaded locally and on staging (`.factory/memory.md:139-146`); two logo variants missing at source.
5. Brand gate on every delivered file with a signed verdict. Tickets F024, F025, F026, B091, B100. Working: partly. `src/artifacts/brand-gate.test.ts`, `verdict-seal.test.ts`; M4 milestone file has no "Ships when" box ticked; font check not enforced by platform code.
6. Delivering again keeps every earlier version. Tickets F027, C016, C017. Working: partly. `src/api/artifacts/versions.test.ts`; memory records it seen "Local only".
7. The agent works inside the system: reads tabs, edits brand context and rules, deletions wait for the user, false claims are caught. Tickets F009-F014, B045, B074, B075. Working: partly. `src/systems/actions/*.test.ts`; B075 "staging is checked" unticked; M3 has no "Ships when" box ticked.
8. Push data from an automation and ask an agent about it: token endpoint, batches, managed sources, admin page. Tickets F015-F018, F021, F030-F034, B083, B087, B090, B095. Working: yes. `src/app/api/ingest/ingest-api.test.ts` (1,717 lines); staging holds 18 datasets from a Power Automate flow with an agent answering from them (`.factory/memory.md:125`); F050/C032 production deploy passed.
9. Choose any verified model from a searchable picker, and never see model reasoning in an answer. Tickets F019, F020, B030, B069, B079-B081, B085, B086, B089. Working: yes. `src/lib/models.test.ts`, `src/agents/thinking.test.ts`; B085-B089 live in production (`.factory/memory.md:359`).
10. Share an agent or system with a guest under a spend cap, with runs, cost and audit trail. Tickets C018, F006, F030, F037, F050, B090, B095, B097, B098. Working: partly. `src/lib/share-server.test.ts`, `guest-share-api.test.ts`; sharing in production, spend-cap fixes B097 and B098 landed after the last promotion.

Two gaps: M6 (a campaign page) has no done tickets. CI has never been green, so the local pre-push hook is the only gate.

## Part 3 - what verification caught

64 files `.factory/artifacts/verify-*.md`.

### Tally

| Verdict | Count |
|---|---|
| PASS | 30 |
| FAIL | 29 |
| Other (2 mixed, 2 blocked by the verifier sandbox, 1 self-report with no verdict) | 5 |
| Findings named across all reports | about 282 (84 in PASS, 185 in FAIL, 13 in other) |

Of the 29 FAIL reports: 22 caught a real defect, 7 caught nits.

### FAIL reports

| Report | What the verifier caught | Would reach a user |
|---|---|---|
| verify-B086-blind | nested or round-spanning thinking tags leak reasoning into the customer's answer; tag-shaped prose deletes the rest of the answer | real defect (became B089, C029) |
| verify-B092 | promote.sh cannot gate Web behind a Worker migration on the live production task definition | real defect (release safety) |
| verify-B094 | 19 ways past the sst secret guard (`$SHELL -c`, `xargs`, heredoc, env-printing children) | real defect (secret exposure) |
| verify-B094-round2 | 20 more bypasses, five created by the round-one fix; two false positives block normal work | real defect |
| verify-B099 | a finished sdk run relabelled as clock-truncated, pinned by a wrong test | real defect (wrong stop reason shown) |
| verify-C030 | production `/agents`, agent page and `/conversations` return a Server Components error | real defect (production down, became B092) |
| verify-C031 | `.update(table!)` hides a statement from the predicate control | nit (test-only guard gap) |
| verify-F019 | no run on the three new models can start, Bedrock refuses `temperature` | real defect (became B080, B081) |
| verify-F021 | any set above about 21,845 rows dies with a 500 (65,535 bind params); abandoned set shows "0 of 3" | real defect |
| verify-F026 | 8 false passes (hidden slide, off-canvas, white 1pt text, invisible PDF text) and 2 false failures in the brief-facts check | real defect (the check passes the exact incident it exists for) |
| verify-F026-round2 | 7 new false passes (alpha 0, white on white, covered shape) | real defect |
| verify-F026-round3 | a fact split across two docx paragraphs reports absent | real defect (false failure on correct work) |
| verify-F030 | three of five refusal shapes write no audit row; flood bound is 3 rows not 1 | real defect (Done-when unticked, carried to F049) |
| verify-F032 | reaper ages on caller-supplied capturedAt, deletes an in-flight refresh and a run still answering | real defect (data loss) |
| verify-F034 | the Power Automate example fails when pasted (property selection on an integer, undefined variables) | real defect (a Done-when item) |
| verify-F034-round2 | example hardcodes the dataset inside the loop so the second iteration gets 409 | real defect |
| verify-F036 | no harness run can reach Bedrock (`eager_input_streaming` gives 400); harness never prices a run | real defect (feature dead end to end) |
| verify-F036-round2 | `ask_user_question` stalls until the wall clock; step-budget end throws and loses files and cost | real defect |
| verify-F040 | `toContain("npm ci")` satisfied by a comment, so `npm install` ships green; base image unpinned | nit (test-only guard) |
| verify-F041 | sdk priced on Anthropic's list card, 9 percent under the platform card; steps have four definitions | real defect (wrong cost figures, became B102) |
| verify-F041-round2 | sdk trace prints `undefinedms` 29 times | real defect (visible trace output) |
| verify-F041-round3 | sdk counts content blocks not turns (61 vs 35) | real defect (step count) |
| verify-F041-round4 | record states a mean its own cells do not give; "twelve" vs 13 rows | nit (record arithmetic) |
| verify-F041-round5 | record says "three failed" where four did | nit (record wording) |
| verify-F041-round6 | logo positions described wrongly; a claim contradicted by its next paragraph | nit (record wording) |
| verify-F041-round7 | one bullet compares across the prompt variable; verifier could not find the raw logs | nit (record wording) |
| verify-flow | Power Automate HTTP action fails with RequestEntityTooLarge | real defect |
| verify-flow-batching | no batch logic in the flow; bearer visible in the designer | real defect |
| verify-staging-flow | 413 at the 5 MiB CloudFront limit | real defect |

### What the rounds show

- Round one nearly always catches a real defect in code. Later rounds catch a smaller class in the same area, then the written record. F026 went 10 findings, then 7 new false passes, then one paragraph-join bug. B094 went 19 holes, then 20 new holes, five of them made by the fix; memory.md records "the author's probe set is not evidence about a guard".
- F041 is the loop overrunning: rounds 1 to 3 caught the wrong rate card, `undefinedms`, and a wrong step count; rounds 4 to 7 caught arithmetic and wording in `compare-F041.md`. Seven rounds and 32 findings for a comparison record. The "at most two proof-fix rounds" rule applies to milestones and was not applied to this ticket.
- The verifier fails too: F031's two workers could not bind a port (blocked), F041 round 7's first verifier died before a verdict, F040's verifier read past the Done-when list by accident.
- A repeated pattern: tests green with the guard removed (B083, C028, C031, F032-round2, F040). That is what mutation testing (C028) and the predicate control (C031) were opened for.

### Mutation score records

- `.factory/tickets/done/C028-...md:75,105-108`: 71.49 total, 77.17 covered; 66 files, 5,988 mutants; artifacts 66.50, ingest 68.92, lib 76.54; break 65.
- `.factory/artifacts/verify-C028.md:55`: recomputed independently to 71.49 / 77.17.
- `stryker.config.mjs:156,174,187`: the same numbers and `thresholds: { high: 80, low: 60, break: 65 }`.

## Would the project be better without the harness

Evidence for keeping it: 22 real defects caught by blind verification, including production down (C030), data loss (F032), a hard 500 on large pushes (F021), a dead engine (F036), wrong money (F041, B102), and 39 bypasses of a secret guard (B094). The gate is green, the mutation score is measured, and the trusted libraries sit at 90 percent coverage. None of that exists by default in agent-written code.

Evidence against the shape it has now: 28 percent of commits are `board:` bookkeeping; the fix-to-feature commit ratio is 2.1 to 1; only 22 percent of done tickets are user-facing capability; M2 spent 44 tickets on AWS and SST; F041 spent four verification rounds on prose; CI has never run green, so the gate is a local hook that `SKIP_GATE=1` turns off.

Recommendation: keep the five-command gate, the coverage floors, the mutation score and the blind verification at milestone boundaries. Cap verification at two rounds per ticket as well as per milestone. Squash `board:` commits or move the board state out of the commit stream. Make CI run, so the gate does not depend on one laptop.
