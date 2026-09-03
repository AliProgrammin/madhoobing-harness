# Runner research: Agentic-lab and the factory harness CLI

Read-only audit, 2026-09-03. Nothing was changed, nothing was committed, no `sst` command ran,
nothing was deployed. No credentials file was opened in either repository.

Target shape, for reference: a ticket filed in Orbit is picked up by an AI coding agent on its own
machine, broken into tasks, built, deployed to dev or staging, verified in a real browser, evidenced
with screenshots and test output, and reported back through ticket comments. Product questions go to
the requester, technical blockers to an admin. It controls cost, falls back between models, keeps an
audit trail, and never breaks production.

---

# Section 1 - Repository A: Agentic-lab

`/Users/alihussain/Documents/Projects/Agentic-lab`. Next.js 15, Drizzle, Postgres with pgvector,
deployed by SST. About 171,000 lines across 693 files under `src/`.

## What it is, in plain words

"A platform where teams create AI agents over their own documents, and everything those agents do is
visible and auditable" (`README.md:3`). The fuller framing is `PRODUCT.md:25`: teams create agents and
agentic systems without writing code, and everything is visible and auditable.

The product draws one line that matters here (`PRODUCT.md:40,46,55`):

- "An AI agent is a conversation. You talk to it. It has tools and knowledge bases and no awareness
  of any interface."
- "An agentic system is an application. It has its own views - its own tabs, its own furniture - and
  the agent works inside that surface rather than merely answering about it."
- "The short version: an agent answers, a system operates."

The first audience is internal teams at Beyon/Batelco plus marketing teams making branded assets
(`PRODUCT.md:21`). The two things that must work are RAG with citations that open the source page,
and a marketing system that runs skills, writes and runs its own code in a sandbox, and produces
real files (`PRODUCT.md:29-30`).

This is not a software factory. It is a platform for agentic systems, one of which happens to have
most of the runner machinery a software factory needs.

## Engines

The docs say "framework", the milestones say "engine". Same thing. The registry is
`src/systems/runtime/frameworks.ts:30-34`:

```
const LOOPS: Record<SystemFramework, SystemAgentRun> = {
  native: runSystemAgent,
  deep:   runDeepSystemAgent,
  sdk:    runSdkSystemAgent,
  harness: runHarnessSystemAgent,
};
```

The enum is closed (`src/db/schema/studio.ts:65-70`). **There is no `codex` engine.** A
case-insensitive grep for `codex` across `src/` returns zero hits.

Which engine a system runs is a column on that system, not a deployment switch
(`frameworks.ts:63-71`, `runnerFor`). `env.SYSTEM_RUNTIME` survives only as the default for a system
that names none, and it accepts only `native` or `deep` (`src/lib/env.ts:190`). That is what lets two
systems on one deployment be compared directly (`.factory/memory.md:31-32`).

Which engines a given model may use is settled in one place, `frameworksForModel`
(`src/lib/models.ts:118-126`): an OpenAI id reaches `deep` only; an Anthropic id reaches all four;
any other Bedrock id reaches `native` and `deep`. The runtime guards
(`src/systems/runtime/model.ts:36`, `:72`, `:93`) throw `UnsupportedModelError` before a container
starts rather than switching model - a refusal, not a fallback.

All four satisfy one contract - same `RunOptions` in, same `RunResult` out, same `AgentStep` events
through `onStep` - so the run route, the stored timeline, the live UI and spend reporting need no
branch for any of them (`src/systems/runtime/contracts.ts`, and the comment at
`src/systems/runtime/harness/loop.ts:60-66`).

### 1. `native` - hand-rolled Bedrock Converse

No CLI and no SDK - a direct AWS Bedrock call. The loop is `src/systems/runtime/loop.ts:96-250`; the
call site is `src/systems/runtime/converse.ts:58-81`
(`bedrock.send(new ConverseCommand({modelId, system, messages, toolConfig, inferenceConfig}))`),
wrapped in `withRetry`, over the client in `src/lib/bedrock.ts`. `maxTokens: 4096`. Bedrock only - the
gate `assertBedrockRuntimeCanRun` (`src/systems/runtime/model.ts:36-54`) refuses a GPT model before
the first step. The container runs `--network=none`. Seven tools, no `Read`, no subagents. A
cache-point rejection falls back once to an uncached call (`converse.ts:86-97`).

### 2. `deep` - deepagents on LangGraph

`src/systems/runtime/deep/agent.ts`, `deep/loop.ts`. The model is chosen from the model's own
provider at `src/systems/runtime/deep/model.ts:50` (`ChatBedrockConverse`) or `:64`
(`ChatOpenAIThatCanSee`, a subclass that translates a tool result carrying pictures). This is the
only engine that serves an OpenAI model, which is why staging runs it
(`.factory/memory.md:18`). Guardrails and a step budget live in `deep/guardrails.ts` and
`deep/agent.ts:92`.

### 3. `sdk` - the Claude Agent SDK driving the real `claude` CLI

`src/systems/runtime/sdk/loop.ts:1` imports `query` from `@anthropic-ai/claude-agent-sdk`; the call
is at `:441`. The loop runs on the host, and the SDK's executable is overridden so the `claude` CLI
is spawned inside the run's own container: the custom spawner at `sdk/loop.ts:372-388` calls
`sandbox.execStreamingStdio`, which lands on
`spawn("docker", ["exec","-i",...envArgs,"-w",cwd,container,...argv])`
(`src/sandbox/docker.ts:246-250`). The binary is pinned to `/usr/local/bin/claude`
(`sdk/loop.ts:739`), wired through `pathToClaudeCodeExecutable` and `spawnClaudeCodeProcess`
(`:436-437`).

The options block is `sdk/loop.ts:390-438`: model, `maxTurns`, `settingSources`, `allowedTools`,
`mcpServers`, env, and `permissionMode: "bypassPermissions"`. Bypass is safe here only because the
container is the boundary - read-only root, no published port, per-run token, disposed at the end.

The image is `sandbox/agent/Dockerfile`. It pins `@anthropic-ai/claude-agent-sdk@0.3.232` beside
`@anthropic-ai/claude-code@2.1.232` and asserts the pairing in
`src/systems/runtime/sdk/sdk-version-pairing.test.ts`, because a silent skew breaks the stdio control
protocol at run time rather than at install time. It sets `CLAUDE_CODE_USE_BEDROCK=1`,
`DISABLE_TELEMETRY=1`, `DISABLE_ERROR_REPORTING=1`, `DISABLE_AUTOUPDATER=1` and
`CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`. Skills reach it through `<cwd>/.claude/skills` with
`settingSources: ["project"]` (`.factory/memory.md:38`).

This is the engine that matches Beyon Studio's output, at the cost of a container with egress.

### 4. `harness` - the DeepSeek Harness

`@deepseek-ai/dsh@0.1.1-rc.2`, pinned in `sandbox/harness/dsh/package.json`. It runs inside the run's
container and is driven over loopback by `sandbox/harness/bridge.mjs`, which speaks the harness's
documented HTTP wire and writes one JSON line per event to stdout;
`src/systems/runtime/harness/loop.ts:448` reads those lines and `:855-891` parses them.

The spawn is `sandbox.execStreamingStdio([BRIDGE_PATH], {cwd, env})` (`harness/loop.ts:397-438`),
with `BRIDGE_PATH = "/usr/local/bin/qmk-harness-bridge"` (`:995`). The env carries
`QMK_HARNESS_PROMPT_FILE`, `_MODEL`, `_LLM_BASE_URL`, `_RUN_TOKEN`, `_API_KEY`, `_MAX_STEPS`, `_CWD`,
`_DSH_HOME`, `_ACTIONS_FILE`, `_ACTIONS_URL` (`:406-436`). The vendor profile is patched, not plugged
(`sandbox/harness/patch.yml`).

The reasoning is written out at `harness/loop.ts:41-53`: the harness has no authentication, no user
identity, treats loopback as full privilege, and cannot attribute a cost to a person - and there is
exactly one place where none of that matters, which is one run, one tenant, a container with a
read-only root outside `/work` and no published port. A bridge rather than a plugin because there is
no plugin API version across its 195 packages (`harness/loop.ts:54-59`).

The platform's own actions reach it through its MCP client over streamable HTTP
(`sandbox/harness/patch.yml`); the model sees `mcp__product-actions__<name>`
(`.factory/memory.md`, B114).

### Image chain

Strict superset, always: `qmk-sandbox` -> `sandbox/motion` -> `sandbox/agent` -> `sandbox/harness`.
Selecting an engine must only ever add capability, never remove python-pptx, LibreOffice, Pillow,
Chromium, ffmpeg or HyperFrames (the comment at the top of `sandbox/agent/Dockerfile`).

### Measured comparison

One brief, four engines (`.factory/memory.md:112`): native 20 steps / 2m28s / $0.3250 / 6 files;
deep 36 / 3m28s / $0.7543 / 8; sdk 29 / 3m46s / $0.7191 / 5; harness 30 / 2m46s / $0.5553 / 8.

## Harness engine versus sdk engine

The docs never state the pair. Both spawn a vendor agent binary inside the same hardened container
over `docker exec -i`, and both keep the same contract. What differs:

| | `sdk` | `harness` |
|---|---|---|
| Vendor | Claude Agent SDK spawning the `claude` CLI | DeepSeek Harness (`dsh`) behind a bridge |
| Wire the host reads | The SDK's own message stream (`sdk/loop.ts:441`) | Newline JSON off the bridge's stdout (`harness/loop.ts:448`, parser `:855-891`) |
| How the model is reached | `CLAUDE_CODE_USE_BEDROCK=1` plus signer env (`sdk/loop.ts:337-342`) | pi-ai's `anthropic` route pointed at the proxy's `/v1/messages` (`model.ts:93-98`, `sandbox/egress-signer/anthropic.mjs:39`) |
| Frames reported | **None.** `lookedFramesReported: false` (`looked-images.ts:10-18`, `contracts.ts:308`) - the agent reads images inside the container and the host never sees the bytes | **Yes**, recovered by content hash from `$DSH_HOME/attachments` (`harness/looked-images.ts:1-70`) |
| Trajectory | none | full session log copied out (`harness/trajectory.ts:1-43`) |
| Workspace MCP connectors | offered | **not** offered (`harness/loop.ts:73-76`) |
| Workspace scope | per-conversation snapshot | the **system's** workspace, serialised to one run at a time (`run/route.ts:355-370`, `:548-552`) |

Note the distinction on tools: the platform's own bound actions do reach the harness, over its MCP
client via the bridge (B114). What it does not get is a workspace's third-party MCP connectors.

Both are container engines. `native` and `deep` execute host-side with `--network=none` in the
container.

## Workspaces, systems, runs, deep runs

- **Workspace** is the tenant. `workspace_id` on 27 of 38 tables, row-level security enabled and
  forced (`roadmap.md:202`, `src/db/rls.ts`). Object model at `PRODUCT.md:100`:
  "Workspace > (Agents | Agentic Systems)". Knowledge bases sit at workspace level.
  M8 gave the word a second meaning: the harness system's `/work` file tree, restored at run start
  and synced to object storage at run end (`.factory/memory.md:529`).
- **System** is `agenticSystem` (`src/db/schema/studio.ts:72`). A system *type* is a folder of code
  owning views, renderers, skills, prompt and tools (`src/systems/registry.ts`); a system *instance*
  is a database row owning name, icon, skill subset, brand, MCP selection and engine
  (`PRODUCT.md:61-66`).
- **Run** is `agent_run` (`src/db/schema/agent.ts:185`). It is one turn of a conversation with a
  bounded step budget; the working directory is carried between turns as a snapshot
  (`workspaceSnapshot`, `src/systems/runtime/contracts.ts:279`). The `run` tool's own description
  says it "runs on the request the user is waiting on, so it is for work measured in seconds or a
  couple of minutes" (`src/systems/runtime/tool-schemas.ts:57-64`).
- **Deep run** is not a defined term. It means a run on the `deep` engine.

## What a run records

`agent_run` columns (`src/db/schema/agent.ts:185-270`):

`workspaceId`, `agentId`, `conversationId`, `userId`, `shareId`, `guestId`, `status`, `modelId`,
`inputTokens`, `outputTokens`, `cacheReadTokens`, `cacheWriteTokens`, `costUsd numeric(12,6)`,
`latencyMs`, `detail jsonb`, `error`, `startedAt`, `heartbeatAt`, `finishedAt`. `status` is the enum
`running | succeeded | failed | step_limit` (`agent.ts:165-170`).

The writer is `src/app/api/systems/[id]/run/route.ts`: the insert on start with status `running` at
`:379-389`; the terminal update at `:1072-1108`, which writes the token counts,
`costUsd: costColumn(...)`, `latencyMs`, `finishedAt` and
`detail.{steps, artifacts, stopReason, truncatedBy, trajectoryBytes, trajectoryPath}`; the failure
update at `:1145-1156`; and an `audit_event` row `system.run` carrying the prompt prefix, artifact
count, cost and stop reason at `:1110-1122`. Steps are appended durably by `RunRecorder`
(`src/lib/runs.ts:40`), which also keeps the heartbeat warm (`:92`); the route drains it before
flipping status (`:1067`).

The cache halves are stored separately on purpose: a cached read costs about a tenth of a fresh input
token and a cache write about a quarter more, so on a long run the cache split is most of what
decides the price (`agent.ts:229-238`). `heartbeatAt` exists because a server that dies mid-run
cannot write its own failure (`agent.ts:252-256`).

**Steps** append one row each to `run_step` (`agent.ts:282`) with `seq` and an `event` jsonb. A row
per step rather than a growing array on the run: appending is a constant-cost insert, and `seq` gives
readers a stable cursor, which is what makes reconnecting to a live run produce no gaps and no
duplicates (`agent.ts:270-281`).

**Stop reason**: `StopReason = "completed" | "step_limit" | "error"`
(`src/systems/runtime/contracts.ts:17`), plus a separate
`TruncatedBy = "steps" | "clock" | "output-tokens" | "context"` (`contracts.ts:48`) naming which bound
bit. The two are kept apart deliberately, because `StopReason` is the run's outcome class
(`contracts.ts:22-30`). The mapping to a database status is `statusForStopReason`
(`src/lib/runs.ts:576`). A run past its wall-clock budget is recorded as `step_limit`
with no artifact, "not as a success and not as a failure" (`.factory/memory.md:42`). A run that
passes the context window stops cleanly and names the bound rather than trimming or summarising old
turns, because both hide the cause (`.factory/memory.md:458-463`).

**Trajectory** is the harness's own session record (`src/systems/runtime/harness/trajectory.ts`),
adopted as the cost and step surface rather than a rebuilt one (`.factory/memory.md:557-559`) and
gated behind the `admin.cost` permission (`.factory/memory.md:579-584`). Only the harness produces
one. It is uploaded to object storage at `run/route.ts:1038-1045` under the key from `trajectoryKey`
(`src/artifacts/verify-store.ts:61-63`).

**Cost** is priced message by message from one rate card, `src/lib/model-pricing.json`, via
`estimateCostUsd` (`src/systems/runtime/pricing.ts:1-50`). A provider's own dollar figure is refused:
the Claude Agent SDK reports the Anthropic list price, about 9 percent under what Bedrock charges for
the same tokens, and a dollar recorded on one engine has to mean the same as a dollar on another. One
unpriced message untracks the whole run and records nothing, never 0 - because a total that quietly
leaves three messages out "is a wrong number wearing a right one's clothes" (`pricing.ts:24-35`).

## The look check and the rest of the evidence

There is no term "look check" in the docs. What exists is the `look` tool and the evidence chain
around it.

- **`look`** (`src/systems/runtime/tool-schemas.ts:78`): up to `LOOK_MAX_IMAGES = 6` paths come back
  as real image blocks the multimodal model inspects. Resizing happens inside the sandbox with
  Pillow and the bytes return over stdout, so the host needs nothing new
  (`src/systems/runtime/vision.ts:1-24`).
- **Automatic looking**: `AUTO_MAX_IMAGES = 2` frames are attached without being asked for after a
  command writes new images. That is "the mechanism that makes skipping the looking impossible rather
  than merely discouraged" (`vision.ts:42-49`).
- The reason it exists (`vision.ts:5-12`): every defect that matters in visual work is invisible to an
  exit code - a headline clipped by its own box, a logo on a busy part of a photo, an overlay that
  outlives its line. Each of those renders successfully.
- **Frames are returned, not merely logged** (`contracts.ts:284-291`): the container is disposed in
  the loop's `finally`, so this is the only moment the bytes exist. `canReportFrames` distinguishes
  "no frames" from "this engine cannot see frames" - the `sdk` engine returns none because its agent
  reads images inside the container.
- **`run_check`** (`src/db/schema/studio.ts:521`): one lane of a verification - `name`
  (`validate` | `preview` | `build` | `probe` | `core-value`), `passed`, a one-line `detail` a person
  can read, and `evidenceKeys`, "the storage keys of the frames that were actually looked at. This is
  the difference between a receipt and a claim - an admin can open them."
- **Verdicts**: `artifact_verdict` is `unchecked | pass | partial | fail`
  (`studio.ts:508-516`). `partial` is deliberately available, because collapsing a run that rendered
  something real but could not prove one of its claims into either success or failure "is how a
  broken deck gets a green tick". Default is `unchecked`, "because an artifact nobody verified is
  exactly that".
- **Check lanes**: `checksForArtifact` (`src/artifacts/verification.ts:161-200`) runs `build`,
  `preview` and `look` (`LOOK_LANE` at `:128`), plus brand-gate, brief-fact and glyph-box lanes.
  **`look` is the only lane that can produce a pass.** Frames are matched to an artifact by stem,
  prefix or directory (`verification.ts:95-118`).
- **Storage**: frames are uploaded to object storage *before* the row is written
  (`src/artifacts/verify-store.ts:454-456`), key shape
  `workspaces/<ws>/evidence/<runId>/<uuid>.png` (`:44-47`) - "evidence is as private as the file it
  proves". The lane is then re-decided from what actually landed (`withStoredEvidence`,
  `verification.ts:260-290`), and `evidenceKeys` are written on `run_check` (`verify-store.ts:482`).
- **Frame extraction is not host-side.** It happens inside the sandbox: ffmpeg is baked into the base
  image (`sandbox/Dockerfile:18,25-28`) and the skill instructs `ffmpeg -ss <t> -frames:v 1` to prove
  a video (`skills/marketing-motion/SKILL.md:197`).
- **Uploads and artifacts**: anything written to the artifacts directory is collected and shown to
  the user (`tool-schemas.ts:62`); `artifact` rows carry `unitId`, `round` and `verdict`
  (`studio.ts:564`). `unit.coreValue` is "what a viewer must come away with", declared before the
  work and checked against the artifact afterwards (`studio.ts:490-495`).
- **Video**: a `render_video` tool plus a pg-boss render queue for long encodes
  (`src/lib/render-queue.ts:11-31`).
- **Browser**: there is no Playwright in the run engine. Playwright is QA-only
  (`playwright.config.ts`, `tests/qa/*.spec.ts`), tests Agentic-lab's own UI, and is excluded from CI
  because it needs AWS credentials. The agent's browser is Debian Chromium driven by HyperFrames
  through puppeteer-core inside the motion image (`sandbox/motion/Dockerfile:32-44,135-136`) - it
  exists to render compositions, not to drive a web app.

The recorded lessons are worth keeping: every mechanical check passed on an image whose logo wordmark
was navy on navy and invisible (`.factory/memory.md:66`), and a composition that animates with CSS
keyframes instead of a paused GSAP timeline still captures to a plausible MP4
(`.factory/memory.md:53`). "The checks catch what a person cannot see, and a person catches what no
check will."

## Where it runs

**Local**: `docker compose up -d` raises postgres+pgvector, minio, docling-serve and an egress-signer
(`docker-compose.yml:9,29,61,75,116`). App on port 3900, worker in a second terminal. There is no
signup; `pnpm seed` creates accounts (`README.md:12-30`).

**AWS via SST** (`sst.config.ts`):

| Component | Line |
|---|---|
| VPC with EC2 NAT instances | `:303` owned, `:302` borrowed |
| S3 `Documents` | `:335` |
| Aurora Serverless v2, PG16, pgvector | `:349` |
| S3 `ImageSource` + 1-object lifecycle | `:466`, `:479` |
| CodeBuild `ImageBuilder` and its role | `:608`, `:504` |
| ECS cluster, one per stage | `:699` |
| Sandbox EC2 Docker host, SG, role, profile | `:1325`, `:812`, `:835`, `:887` |
| Fargate `Docling` | `:1513` |
| Fargate `OnlyOffice` | `:1634` |
| Lambda `DatabaseBootstrap` | `:1753`, `:1805` |
| Secrets Manager, one per app secret | `:1960` |
| Fargate `Web` behind an ALB | `:2241` |
| Fargate `Worker` (pg-boss consumer, runs migrations) | `:2280` |
| CloudFront `Cdn`, `OfficeCdn` | `:2390`, `:2410` |

No SQS. The queue is pg-boss inside Postgres (`README.md:265`). Lambda is used once, for bootstrap.

**Stages**: four names, two real.

- `isProduction = stage === "prod" || stage === "pilot"` (`sst.config.ts:38`, `:213`).
- `isFullScale = stage === "prod"` (`:214`). Only `prod` gets the full-size stack.
- `borrows = !isProduction` (`:217`): a non-production stage borrows the VPC, Aurora and the sandbox
  host by hard-coded id (`:286-299`). Staging costs about $55 against $182 for a second full stack
  (`:259-261`).
- Production is `pilot`. `prod` "exists in `sst.config.ts` as a full-size shape and has never been
  deployed" (`README.md:116-122`). `dev` appears only as an example command (`:11`) and a
  decommissioned hand-made stack (`:6-9`).
- Stage comes from the CLI flag (`scripts/deploy.sh:143`, `:650`). App-level scripts read
  `process.env.STAGE`, defaulting to `staging` (`scripts/target.mjs:19-39`).
- Two guards refuse a bad start: `ALLOW_PRODUCTION` required for `pilot`/`prod` (`:73`), and a throw
  when the stage is missing a required secret, before any resource is declared (`:238-252`).

## How a run is started

| Entry point | Where | Auth |
|---|---|---|
| HTTP - the only route that starts a system run | `POST /api/systems/[id]/run` (`run/route.ts:179`, call at `:554`) | session, `requirePermission("artifact.write")` (`:181`) |
| UI | the chat rail posts to it (`src/app/(app)/systems/[id]/use-run-stream.ts:373`, button `start-run-button.tsx`) | session |
| Reattach (starts nothing) | `GET /api/systems/[id]/runs/[runId]/stream` (`stream/route.ts:38`) | session |
| Agent chat (older RAG path, writes `agent_run` too) | `POST /api/agents/[id]/chat` (`:192,280,326`, loop `src/agents/loop.ts`) | session |
| Guest | `/api/guest/[token]/session` | share-link token |
| CLI | `pnpm try:marketing [--deep\|--sdk\|--harness] [--model=<id>] [--continue] "<brief>"` (`src/scripts/try-marketing.ts:149`, flags `try-marketing-engines.ts:25-52`), plus `verify-briefing.ts:122`, `verify-image-set.ts:190`, `verify-brand-pack.ts:100`, `verify-motion-run.ts:119` | local env |
| Webhook | none | - |

**There is no queue, no webhook and no worker for system runs.** The run executes inline inside the
POST request, with `maxDuration = 800` seconds on the route (`run/route.ts:56`; the reattach GET has
the same ceiling and `MAX_ATTACH_MS = 800_000`, `stream/route.ts:12,17`). The background worker
(`src/worker/index.ts`) handles document ingestion and video renders only.

`try-marketing.ts` reaches the engine through the same `runnerFor` lookup the run route uses, "so what
this script measures is the engine a real run would get rather than a second wiring of it"
(`src/scripts/try-marketing.ts:30-33`). It is the only headless way to start a run today.

Machine bearer tokens exist - `alt_`-prefixed, hashed, with a clear prefix so a secret scanner can
match the shape (`src/lib/api-token.ts:26-40`) - but they authenticate `/api/ingest` and nothing else
(the only consumer is `src/app/api/ingest/route.ts:11`). So an external system cannot start a run.

While a run is in flight, asking again is refused rather than queued (`.factory/memory.md:101`).

## Tenancy and auth

better-auth with the Drizzle adapter (`src/lib/auth.ts:1,14`), email and password, admin-created
accounts, no signup. SSO/SAML/OIDC deferred until the pilot converts (`roadmap.md:197-199`).

Tenancy is two layers:

1. `src/lib/access.ts` returns SQL predicates. "It only works while every future query remembers to
   apply it."
2. Postgres row-level security (`src/db/rls.ts`) inside the wrapper in `src/db/tenancy.ts`, which
   opens a transaction and sets `set_config('app.workspace_id', <id>, true)` plus
   `SET LOCAL ROLE app_tenant` - both transaction-scoped, both undone by Postgres at COMMIT or
   ROLLBACK. Session-scoped `SET` was rejected because one pooled connection would carry the value to
   whoever borrowed it next, "which is worse than having no policy: the leak is invisible and the code
   looks safe" (`rls.ts:31-38`).

`CLOSED_TO_UNSCOPED` names 33 of 41 tenant tables; on those, an unscoped read raises and names the
table. The eight still open are by-design reads that discover which workspace a request belongs to,
or reapers that are about every workspace on purpose. Policies are attached per table by
`workspaceRls` - on `agent_run` at `agent.ts:268` and `run_step` at `:298`.

The code writes down its own honest caveat (`src/db/tenancy.ts:47-68`): RLS here is a floor, not a
sandbox. A statement can `RESET ROLE`, or `SET LOCAL ROLE db_unscoped`, and escape the scope from
inside. That was measured on 2026-08-28/29.

`src/middleware.ts` does no auth at all - it only sets a per-request CSP for `/systems/:path*`
(`:23-43`). The run route's own check is `requirePermission("artifact.write")` (`run/route.ts:181`,
defined at `src/lib/session.ts:134` and `src/lib/policy.ts:27-135`), with per-system reach on top via
`systemScope`/`viaSystem` (`src/lib/access.ts`, used at `run/route.ts:199`). Member roles are admin,
power and user (`src/db/schema/workspace.ts:89-112`).

The honest gap: the policies only bite inside `withWorkspace`, and F029 is open - about 23 of 85 call
sites, 1 of 40 API route files, no server component (`roadmap.md:202`). Six tables hold tenant data
with no `workspace_id` at all (F028). Billing, per-tenant quotas, tenant encryption keys and an
org-above-workspace hierarchy are all deferred.

The agent's own authority is settled: it acts as the person who submitted the brief and can never
exceed what that user could do in the UI; a system identity with its own grants was rejected
(`.factory/memory.md:81`). Settings, sharing, move and deletion stay human-only
(`.factory/memory.md:75-76`).

## Cost tracking, budgets, fallback

**Tracking**: have, and unusually careful. `estimateCostUsd` (`src/lib/bedrock.ts:357-372`) prices
four token buckets against `modelPricing` (`src/lib/models.ts:69`). Null is recorded, never 0, when a
model has no rate (`bedrock.ts:351-355`; written through `costColumn` at `run/route.ts:1086`).
Accumulators are `newRunUsage` / `addResponseUsage` / `settleCost`
(`src/systems/runtime/usage.ts:13,33,54`), with per-message pricing for `sdk` and `harness` in
`pricing.ts:1-50`. The `sdk` engine deliberately ignores the SDK's own `costUSD` because it is
Anthropic list price, about 9-10 percent under Bedrock (`src/systems/runtime/sdk/usage.ts:47-53`).

Rate-card provenance is worth knowing: the root `bedrock-models.json` and `openai-models.json` are
**audit outputs, not runtime inputs**, written by `scripts/audit-bedrock-models.mjs:216` and
`scripts/audit-openai-models.mjs:150`. `scripts/fetch-model-pricing.mjs:52-53` reads them as filters,
merges LiteLLM rates, and writes `src/lib/model-pricing.json` (`:26,147`). Only that generated file
is imported at runtime, by `src/lib/models.ts`. Nothing in `src/` imports the two root files.

A runs page and a cost console exist, gated by `admin.cost`.

**Budgets**: bounds on the run, none of them in dollars.

- `maxSteps`, owned by the system type rather than defaulted in the loop, "because a budget is a
  spend decision, and the loop has no business guessing one" (`contracts.ts:268-270`). It comes from
  `MARKETING_MAX_STEPS`, default 60 (`src/lib/env.ts:164`, used at
  `src/systems/marketing/definition.ts:95` and `campaign-factory/definition.ts:107`); it was raised
  from 32, "a ceiling and not a target - a deck run takes 21 to 23 - but it does raise worst-case
  spend per run" (`.factory/memory.md:64`). `deep` adds a LangGraph `recursionLimit: maxSteps * 8 + 50`
  (`deep/loop.ts:238`).
- **A wall clock exists only for `sdk` and `harness`**: `SDK_RUN_TIMEOUT_MINUTES`, default 30
  (`src/lib/env.ts:141`), armed at `sdk/loop.ts:359-363` and `harness/loop.ts:391-394`, both
  SIGKILLing the `docker exec`. `native` and `deep` have **no** wall clock - they are bounded by steps
  alone, under the route's 800-second ceiling.
- Per-command exec timeout is 120 seconds (`src/sandbox/docker.ts:201`); tar transfers and snapshots
  get five minutes (`:61-62`).

Other bounds live in `src/systems/runtime/limits.ts`, each paid for by a real failure: transcript and
event output limits (one deck run burned 388,962 input tokens re-sending full tool outputs every
round), history turn and char limits, a rewrite-warning threshold after one loop wrote the same file
24 times, and `MAX_EVIDENCE_FRAMES = 24` / `MAX_EVIDENCE_BYTES = 24MB`.

**A dollar cap exists in exactly one place**: guest share links. `share_link.spend_cap_usd`
(`src/db/schema/share.ts:73`), enforced by summing `cost_usd` over that link's runs rather than
keeping a running total, "because a total drifts the first time a run dies between charging the model
and writing its own completion, and it drifts in the direction that quietly raises the ceiling"
(`agent.ts:208-215`). `spentOn` does the summing (`src/lib/share-limits.ts:64-80`). It fails closed: a
link refuses the next guest message when any finished run under it has no price
(`src/lib/share.ts:108-111`, `share-limits.ts:109-148`).

There is **no per-run cost ceiling, no per-workspace spend limit, and no cost-based abort mid-run.**

**Model fallback: absent.** I grepped `fallback` across `src` filtered to model, engine, retry and
degrade contexts and got nothing. Routing is fixed - Sonnet 4.5 for reasoning, Nova Micro for cheap
high-volume calls - and per-task routing is deferred until the bill justifies it
(`roadmap.md:61-63`). The recorded practice when a model fails is manual: four builder agents died on
`API Error: 529 Overloaded` in one hour, all on Opus, and the remedy written down is a person
checking the progress file and respawning on the other model (`.factory/memory.md:626-630`).

Related and worth knowing: Claude Opus 4.x, Sonnet 5, Sonnet 4.6 and Haiku 4.5 are all blocked at the
API on this AWS channel-program account. "Listing is not entitlement - do not read
`list-foundation-models` as availability again" (`.factory/memory.md:33`, `:91`).

## Concurrency, cancellation, retries

**Concurrency.** System runs are unbounded and inline - there is no pool, semaphore or queue in front
of `runnerFor`. The only serialisation is per-system for the `harness` engine:
`claimSystemWorkspace` runs in the same transaction as the run insert and returns HTTP 409 when the
workspace is held (`run/route.ts:355-370`, `src/lib/runs.ts:546-566`). The blast radius is bounded by
the container instead: `--pids-limit=256 --memory=2g --cpus=2 --read-only`, and `--network=none`
unless egress is allowed (`src/sandbox/docker.ts:142-166`). Worker-side concurrency is separate -
`INGEST_CONCURRENCY` default 4, `RENDER_CONCURRENCY` default 1 (`src/worker/index.ts:33,44`).

**Cancellation.** There is **no user-facing cancel or abort** for a run. The only `cancel()` stops a
keepalive when the stream reader disconnects (`run/route.ts:1167-1169`); the run keeps going. Internal
aborts are timeout-driven only (`AbortController` at `sdk/loop.ts:354`, `SIGKILL` at `:362` and
`harness/loop.ts:393`). Dead runs are cleaned up by heartbeat rather than cancellation:
`RUN_STALE_MS` is 12 minutes and `reapStaleRuns` is called from the stream route
(`src/lib/runs.ts:26,126`, `stream/route.ts:50`).

**Retries.** At the model call: `withRetry`, 5 attempts, exponential backoff with jitter, retryable set
including `ThrottlingException` (`src/lib/bedrock.ts:316-338`); timeouts are deliberately **not**
retried (`:50-51`). At the job level: ingest `retryLimit: 2`, `expireInSeconds: 1800`
(`src/ingest/queue.ts:35-38`); renders `retryLimit: 0` (`src/lib/render-queue.ts:94`). **There is no
whole-run retry.** A failed run is written `failed` and stays failed.

For a factory this matters more than it looks: a ticket-driven runner needs to cancel a run gone
wrong, retry a run that died on an overloaded model, and cap what a single ticket may spend. None of
those three exists.

## Deploy pipeline and gates

**The gate is five commands**, run by a git hook, not by CI (`.githooks/pre-push:74-90`,
`README.md:67-75`): `pnpm lint`, `pnpm typecheck`, `pnpm test:cov`, `pnpm build`, and `bash -n` plus
`shellcheck` over `scripts/*.sh`, `factory` and `.githooks/*`. It runs cheapest-fails-first, starts
the project's postgres itself, and can be skipped with `SKIP_GATE=1`, which prints "Nothing has been
checked". It is `pre-push` and not `pre-commit` on purpose: the gate takes minutes, and blocking every
commit teaches people to pass `--no-verify` (`.githooks/pre-push:16-21`).

`.github/workflows/checks.yml` declares the same five, with actions pinned to commit SHAs. **It has
never produced a green run** - the job dies in three seconds without reaching a runner, blamed on
Actions minutes on a private repo, ticket B041 (`README.md:103-106`). So the hook is the only defence.
`.githooks/commit-msg` only warns when a message names no `[BCF]000` ticket id; it never blocks.

**Deployment is manual at every stage. Nothing deploys on a push.**

1. `./scripts/build-image.sh [stage]` zips the checkout, uploads it, and starts the
   `agentic-lab-<stage>-image-builder` CodeBuild project. arm64 only, verified against the pushed
   manifest.
2. `buildspec.yml:48` calls one thing, `./scripts/push-image.sh`, so laptop and CodeBuild share one
   implementation. `buildspec.yml:18-24` states plainly that the build runs no lint, typecheck or
   tests: "Adding them here would put the gate on the path of a release rather than on the path of a
   change".
3. Staging: `APP_IMAGE_TAG=$(./scripts/build-image.sh | tail -1) ./scripts/deploy.sh staging`.
4. Production: `./scripts/promote.sh` moves staging's exact image **by digest** onto pilot's ECS
   services. It takes no tag of its own and refuses when staging is unhealthy or mid-rollout.
   `--rollback <tag>` exists.
5. An SST deploy to production additionally needs `ALLOW_PRODUCTION=1`.

Pre-deploy refusals in `scripts/deploy.sh`: a sandbox run in flight (`ACCEPT_SANDBOX_OUTAGE=1`), a
missing ECR image tag (no override), a stale signing proxy (`ACCEPT_STALE_PROXY=1`), missing Bedrock
grants. Every consent is an environment variable rather than a prompt, and only `1/y/yes/true/on`
counts - "because the deploy has to stay runnable unattended" (`.factory/memory.md:106`). The deploy
refuses equally when it *cannot tell* whether a run is in flight.

## Credentials - the strongest piece

`src/systems/runtime/sdk/egress-signer.ts:1-45` is the best answer either repository has to the
credential problem, and it is directly reusable by a factory.

Earlier shapes put an AWS credential in the container, first as environment variables and then as a
file behind a `credential_process`. The agent has a shell, so it could read either, and what it read
was the platform's own credential - good for the bucket every workspace's uploads live in, not only
for Bedrock. "Narrowing that credential would have made the hole smaller. Removing it makes there be
no hole."

So the container signs nothing. `CLAUDE_CODE_SKIP_BEDROCK_AUTH=1` makes the CLI send Bedrock calls
unsigned - measured as zero `authorization`, `x-amz-date` and `x-amz-content-sha256` headers - and
`ANTHROPIC_BEDROCK_BASE_URL` points them at the signing proxy on the sandbox host, which signs with
the host's instance profile. A run can outlive any credential because it never depended on one.

What the agent can still read is a per-run token that buys model tokens on an allowlisted model until
the run ends. `revoke()` tells the proxy the run is over, called wherever the loop disposes the
container, after one token was replayed eight seconds past disposal with 1,972 seconds still on its
clock. MCP secrets go the same way (B059), because the pinned SDK puts the whole `mcpServers` option
on the command line as one JSON `--mcp-config` argument and `/proc/<pid>/cmdline` is world-readable
inside the container.

Counterweight: the `sdk` container runs with **open egress**, chosen over an allowlist for output
quality, with the concern that an agent-authored script can then reach anything raised and accepted
(`.factory/memory.md:28`). `EGRESS_ALLOWLIST` never existed as a control - it sat in `.env.example`
read by nothing while `roadmap.md` claimed it as shipped fact (B012). The real controls are
`--network=none` on `native` and `deep`, and the signing proxy. The sandbox host's unauthenticated
Docker daemon on port 2375 is reachable from a container across the bridge, and is named as open work
(`roadmap.md:109-113`).

## Milestone state

| File (`.factory/milestones/`) | Status |
|---|---|
| M1 staging runs correctly | done, 22 tickets |
| M2 Campaign Factory v1 | done, 80 tickets |
| M3 agent-native systems | done, 15 tickets |
| M4 the marketing studio runs on the platform | done, 12 tickets |
| M5 the DeepSeek Harness runs as a fourth engine | done, all 11 ship lines ticked |
| M6 a campaign is a place you can open | **cancelled**, all 7 tickets cancelled, replaced by M8 |
| M7 managed structured data sources | mostly done, 10 done, 2 cancelled |
| M8 a harness system shows its file system | done 2026-09-03, three blind proof rounds |
| M9 the harness system is demonstrable | **in progress**, C035 (end-to-end video) open |

## Which factory pieces Agentic-lab already provides

**Have.**

- A run engine with four interchangeable model runtimes behind one contract
  (`src/systems/runtime/frameworks.ts:30`).
- Per-run container isolation: read-only root outside `/work`, no published port, per-stage container
  namespacing (`src/sandbox/docker.ts`).
- Credentials that cannot leave or outlive a run (`src/systems/runtime/sdk/egress-signer.ts`).
- A real audit trail: `agent_run` + `run_step` + `audit_event`, all under RLS
  (`src/db/schema/agent.ts:185,282`, `src/db/schema/workspace.ts:132`).
- Per-message cost and four token counts against one rate card, with honest unpriced handling
  (`src/systems/runtime/pricing.ts`).
- Evidence that is a receipt rather than a claim: `run_check.evidence_keys`, stored frames, artifact
  verdicts including `partial` (`src/artifacts/verify-store.ts`, `src/db/schema/studio.ts:521`).
- Multi-tenant workspaces with two enforcement layers, and auth.
- Stages with production guards, promotion by digest, and a manual rollback.
- An async human-approval queue for staged writes: `change_proposal`
  (`src/db/schema/studio.ts:222`), surfaced at `/systems/[id]/pending`.
- Honest stopping: a bound is named, never dressed as success.

**Half there.**

- **Deploy.** It deploys *itself* very carefully. Nothing deploys code an agent wrote, and there is no
  agent tool for git, branch, PR or deploy - the surface is `open_skill`, `write_file`, `run`, `look`,
  `list_artifacts`, `open_artifact`, `render_video` (`src/systems/runtime/tool-schemas.ts:21-151`).
  `run` is a shell, so it is reachable, but nothing models it and the tool's own description bounds it
  to "seconds or a couple of minutes".
- **Browser verification.** Chromium is in the image and `look` gives genuine vision over rendered
  frames, but it is aimed at decks, images and video, not at driving a deployed web app. Playwright
  here is the platform's own QA.
- **Cost cap.** Real, enforced and fail-closed - but only on guest share links.
- **Programmatic start.** A CLI script and an HTTP route exist; the route needs a browser session, and
  machine tokens reach only `/api/ingest`.
- **Long jobs.** pg-boss and a Worker service exist but carry renders and ingest. A system run
  executes **inline inside the POST**, under an 800-second route ceiling (`run/route.ts:56`), with a
  snapshot carried between turns. A build-test-deploy cycle does not fit that shape.
- **Tenancy.** RLS is on for 27 tables but reached from about 23 of 85 call sites (F029 open).

**Absent.**

- Any ticketing integration. No Orbit, Jira, GitHub Issues; no inbound webhook, no outbound comment.
  Grepping `webhook|slack|jira|linear|orbit` across `src` returns only the ingest route and the render
  queue.
- Task breakdown. A run is one turn against one brief. Nothing decomposes a ticket.
- Model fallback of any kind.
- A requester-versus-admin split, and any channel for routing a question to either. `change_proposal`
  carries actions, not questions, and it lands in the app.
- A dollar cap on an internal run, a per-workspace spend limit, or a cost-based abort mid-run.
- Any way to cancel a run, and any whole-run retry. A failed run stays failed.
- Source control as a first-class concept in a run.
- A `codex` engine. The task asked; it does not exist here.

---

# Section 2 - Repository B: the factory harness CLI

`/Users/alihussain/Documents/Projects/Madhoobing-harness/madhoob-harness`. A Node CLI
(`bin/factory.mjs`, 3,605 lines) plus a project template (`templates/basic/`). It runs *inside* a
Claude Code session. It never launches an agent.

## The command surface

Dispatch at `bin/factory.mjs:3534`. Exit codes at `:51` - 0 ok, 2 usage, 3 not-a-project, 4
unexpected. `--project <path>` works on any command; otherwise the root is found by walking up for
`.factory/tickets/todo` (`findRoot`, `:116`).

| Command | What it does | Line |
|---|---|---|
| `create <dir>` | New project from `templates/basic`. Copies the CLI to `.factory/cli.mjs`, writes a `./factory` shim, sets `core.hooksPath` | `:1428` |
| `init [dir]` | Adds the harness to an existing repo, merging rather than overwriting | `:2225` |
| `update [dir] [--dry-run]` | Refreshes the vendored CLI, skills, hooks, settings and agreement body only where content hashes match a shipped version (`PRIOR_HOOK_HASHES:1682`, `PRIOR_AGREEMENT_HASHES:1710`). Board and memory never touched | `:2045` |
| `uninstall [dir] [--force]` | Removes the harness, keeps project-written files | `:1537` |
| `next [--as <owner>] [--peek] [--json]` | Read-only board scan; clears the pause unless `--peek` | `:3198` |
| `ticket new/move/own/wait/block/list/show/checks/renumber` | Board writes. `move` targets: todo, in-progress, in-review, done, cancelled, blocked | `:2354-2785` |
| `milestone new/list/show/requires` | Milestones with no dates and no estimates | `:2864-3064` |
| `agent start/done/list` | Records a spawned subagent's brief in `.factory/agents/<name>.md` so a compaction cannot lose it | `:3120-3186` |
| `report [--ticket <id>] "<asked>" "<bullet>"...` | Prepends a dated block to `.factory/progress.md` | `:2798` |
| `pause` | Writes `.factory/state/hook-pause`; the Stop hook honours it | `:3188` |
| `skills list/drift/enable/disable` | Per-project skill switch, rewriting the agreement's `factory:skills` region | `:563` |
| `help [command] [--json]` | HELP table at `:3412` | `:3481` |

## The board

Layout (`PATHS`, `:34`): `.factory/` holds `cli.mjs`, `version`, `tickets/`, `milestones/`,
`memory.md`, `progress.md`, `artifacts/`, `plans/`, `agents/`, `state/`, `credentials.md`. Only
`./factory`, `AGENTS.md`/`CLAUDE.md` and `.claude/` sit outside it.

Statuses are folders (`:13-25`): `todo -> in-progress -> in-review -> done`, with `cancelled` and
`blocked` off the flow. `blocked` counts as open; `cancelled` is neither open nor done.

Ticket format (`.claude/skills/harness-cli/FORMATS.md:29-52`): frontmatter `id`, `title`,
`milestone`, `blocked-by: [..]`, `waiting-on`, `owner` (default `agent`), then `## Goal`,
`## Done when` checkboxes, `## Notes`. The CLI also writes `## Checks` (dated green lines) and
`## Commits`. There is no `status:` field - the folder is the status. Ids are `F`/`B`/`C` plus three
digits.

`next` (`:3198-3410`) reads every ticket, refuses an ambiguous board, then partitions the open ones:
`blocked/` is stalled outside, a non-agent owner is theirs (unless `--as` matches), a set `waiting-on`
is waiting, an unsatisfied `blocked-by` is blocked, the rest is unblocked. Sort is `STATUS_RANK`
(in-progress, in-review, todo) then id. Milestones do not affect order. Empty board gives `plan`;
open but nothing unblocked gives `stop`. Writers take a `mkdir` lock at `.factory/state/board.lock`
(`withBoardLock`, `:1004`).

## Hooks

Registered in `templates/basic/.claude/settings.json`: three `Stop` entries, one `SessionStart`, each
`timeout: 20`, plus `"outputStyle": "simple-english"`.

| Hook | Event | What it does |
|---|---|---|
| `.claude/hooks/keep-going.mjs` | Stop | The autonomy engine. Runs `.factory/cli.mjs next --json --peek`; if the action is `implement` it returns `{"decision":"block", reason}` so the turn continues. Allows the stop when JSON is unparsable, `agent_id` is set (`:63`, it never holds a subagent), the transcript tail shows no `factory next`/`ticket move` call (`:70-102`), there is no factory root or CLI, `hook-pause` exists (`:122`), background tasks are running (`:187`), or the action is not `implement`. `MAX_CONTINUATIONS = 6` (`:15`), reset only when the board signature over in-progress/in-review/done changes |
| `.factory/hooks/board-commit.mjs` | Stop | Commits only `.factory` and `factory`, message `board: F031 to in-review, ...`. Skips detached HEAD and any merge/rebase/cherry-pick/revert/bisect in flight. Never blocks |
| `.factory/hooks/verify-reminder.mjs` | Stop, and `--push` from the git hook | Speaks only at a boundary - a milestone whose tickets all reached done, or a drained board. Emits `additionalContext` naming what changed since the last recorded verification and which changed files no test names. Silent on a session's first stop and under pause. Never blocks |
| `.factory/hooks/context-recovery.mjs` | SessionStart, `matcher: "compact"` | Prints the board, in-flight agent briefs, the last green check line, and `next --peek`'s hint |
| `.githooks/commit-msg` | git | Warns to stderr when the subject has no `[BCF]\d{3}`. Exempts `board:`. Always exit 0 |
| `.githooks/pre-push` | git | Runs `verify-reminder.mjs --push`. Always exit 0 |

Nothing here blocks a tool call. There is no `PreToolUse` and no `UserPromptSubmit` hook anywhere.
The only lever the harness has on a session is a Stop hook returning `decision: "block"`.

## What it needs from a human today

The whole design pivots on one human moment.

`templates/basic/AGENTS.md:138-142`:

> "**Grill and agree** - while the user is at the keyboard. ... End with the plan in front of the
> user as a page they can annotate (the `plan-review` skill has the how) and one approval. When they
> say go, print one line: `Grilling done. Moving to implementing.` That line tells the user they can
> leave."

`.claude/skills/grill/SKILL.md:96-108` repeats it and adds "From it on, the user can leave".

`templates/basic/AGENTS.md:63-66`:

> "Before the grilling handoff, asking the user a question ends your turn: take everything else on
> the board first, and once the answer is the only thing left, ask it and stop. After the handoff,
> the user is gone."

Other human dependencies:

- `grill/SKILL.md:63-71` - batch every remaining product decision into one message and wait.
- `grill/SKILL.md:78` - "Ask once and offer: *'This has a UI. Want a mock before I build it?'*"
- `design-mock/SKILL.md:88` - "**Done when:** the user has walked the journey and agrees the design."
- `plan-review/SKILL.md:86-105` - serve a Lavish page, then run
  `npx -y lavish-axi poll ... --agent-reply`: "The poll stays silent until the user acts. Leave it
  running; never kill it. Run it in the foreground." That is a blocking wait on a human.
- `review-gates/SKILL.md` (optional, off by default) - four cases wait for the user: destructive or
  irreversible, external-facing (push, deploy, publish, email), security-sensitive, and product
  decisions. Line 54: "One sentence, then stop - before the handoff."
- `ticket wait` is the post-handoff substitute for a question (`AGENTS.md:145-149`,
  `harness-cli/SKILL.md:79-82`).

**`AskUserQuestion` is not used anywhere in the repository.** Every human interaction is prose in the
transcript, a Lavish page, or `ticket wait`. That is lucky, because the tool hangs or is denied under
`-p`.

## What happens when nobody is there

Trace it:

1. The turn ends. `keep-going.mjs` runs `next --json --peek`. If the action is `implement`, it blocks
   the stop with the item, the reason and the exact next command. Claude Code continues. There is no
   scheduler and no process outside the session - this hook is the entire autonomy engine.
2. The fuse is 6 continuations per session (`keep-going.mjs:15`), reset whenever the
   in-progress/in-review/done file signature changes. So a build that keeps moving is never capped,
   and a stall gets at most 6 pushes and then one "Stopping to hand control back". Once spent it stays
   spent until the board drains.
3. A `ticket wait` ticket is filtered out of `unblocked` (`:3252`). With nothing else open, `next`
   answers `stop` with the hint "Nothing here is yours until the user answers." The Stop hook sees a
   non-implement action and lets the turn end. The session goes quiet and stays quiet.
4. The review gate: with `review-gates` installed, `keep-going.mjs:236-243` treats an `in-review`
   ticket as a legitimate park and says its nudge once, then stays silent. Without the skill,
   `in-review` is pushed like any other work. The gate itself is prose - nothing enforces it.
5. `pause` ends the loop entirely until someone runs `next`.

Net: unattended, the agent runs until the board drains, everything is blocked, everything waits on a
person, or 6 fruitless continuations pass. There is no way to answer a `ticket wait` without a human
and no path to ask one.

## How a session is started, and whether `claude -p` is viable

Today: interactive only. Grepping `claude -p`, `--print`, `stream-json`, `permission-mode`,
`--dangerously`, `headless`, `nonInteractive`, `daemon`, `cron`, `unattended` across the repository
returns only "headless" describing playwright-cli in `browser-qa/SKILL.md:3,4,13` and prose uses of
"CI". Nothing launches an agent.

Headless **is** viable, and the hook design happens to survive it. Verified against the locally
installed CLI, version 2.1.259, and the docs at https://code.claude.com/docs:

- `claude -p "<prompt>"` runs one agent loop non-interactively and exits. `--continue` and
  `--resume <session-id>` carry a session on. `--session-id <uuid>` lets a caller pick the id.
- `--output-format stream-json` gives line-delimited JSON: `system/init`, `assistant`, `user`,
  `tool_use` and `tool_result` blocks, `stream_event` deltas, and a final `result` carrying
  `total_cost_usd` and usage. `--verbose`, `--include-partial-messages` and `--include-hook-events`
  extend it. `--input-format stream-json` accepts realtime streaming input.
- **Hooks fire under `-p`**, including `Stop`, and a Stop hook can still return `decision: "block"`.
  The loop guard is `stop_hook_active` in the hook's input JSON, with a consecutive-block cap
  (`CLAUDE_CODE_STOP_HOOK_BLOCK_CAP`). `Notification` does not fire headless. So `keep-going.mjs`
  works as written.
- `--permission-mode` accepts `manual` (the `-p` default), `acceptEdits`, `auto`, `dontAsk`, `plan`,
  `bypassPermissions`. **In the default manual mode a tool needing approval simply hangs** - nobody
  auto-denies it. `--permission-prompts none` denies anything that would prompt; `host` routes it to
  an SDK host or `--permission-prompt-tool`. `--allowedTools` / `--disallowedTools` and
  `permissions.allow`/`deny` narrow the surface. `--dangerously-skip-permissions` is
  `bypassPermissions` and belongs only in a container.
- `--max-budget-usd <amount>` caps spend on a `--print` run.
- `--fallback-model <model>` exists and works only with `--print`: it takes a comma-separated list,
  tries each in order when the primary is overloaded or unavailable, and re-tries the primary at the
  start of each user turn.
- There is **no `--max-turns` CLI flag** in 2.1.259; `maxTurns` is an Agent SDK option. (The doc
  reported otherwise; the installed binary's `--help` does not carry it.)
- `--bare` skips hooks, plugin sync, auto-memory and CLAUDE.md discovery - useful in CI, and exactly
  wrong for this harness, which depends on its hooks. Use `--settings` and `--setting-sources`
  instead.
- Sessions are stored under `CLAUDE_CONFIG_DIR`; several can run concurrently on one machine, keyed
  by session id and project directory. `--add-dir` widens the working set.
- `AskUserQuestion` hangs in manual mode and is denied under `dontAsk` and `bypassPermissions`.

So the mechanism is there. What is missing is anything in this repository that uses it.

## Credentials policy

Described only; no credentials file was opened.

`templates/basic/AGENTS.md:250-254`:

> "`.factory/credentials.md` is the user's own file, gitignored, and where their test logins sit.
> Leave it alone: do not read it, do not print it, do not write to it. A credential the user pastes in
> chat is theirs too: never write it into a file and never echo it back - name where it belongs and
> let them place it. Credentials are placed by the user, and you use them without ever reading them."

`AGENTS.md:199`, under External state: "Credentials grant access. They do not grant scope." Then the
rule not to create, delete, deploy or reconfigure cloud, VPS, production, DNS, registry or
third-party state unless the current ticket explicitly requires it, and then only the exact service
the user named.

`.factory/memory.md` carries a `# Try it yourself` section for names and urls only; a value goes in
`credentials.md` beside it. The file is gitignored by `IGNORE_RULES` (`bin/factory.mjs:443`) and by
`templates/basic/gitignore:21`. `create` ships an empty one; `init` appends the ignore rule.

The retired `secrets` skill record (`bin/factory.mjs:724-736`) states the replacement policy: "A
credential is placed by the user: they run the command themselves, or they put the login in
`.factory/credentials.md`, which is gitignored and which no agent reads."

The whole policy assumes a person at the keyboard who can place a secret.

## Cost and model fallback

**Neither exists.** I had `bin/`, `templates/` and `test/` grepped for: cost, budget, token, spend,
model, fallback, haiku, sonnet, opus, price, max_tokens, input_tokens, usd, and a dollar-figure
pattern. Every hit is unrelated:

- "budget" is the keep-going continuation counter (`keep-going.mjs:15,132,252`) and a 2 MB test-file
  read cap (`verify-reminder.mjs:212`).
- "token" appears once, as an example of a thing to ask a user for:
  `ticket wait F001 "an admin token from /settings/api-tokens"` (`bin/factory.mjs:2555`).
- "model" appears twice as prose (`simple-english/SKILL.md:63`, `AGENTS.md:102`).
- "cost" is prose about round trips and agent hours.

There is no token accounting, no dollar figure, no model id, no model selection, no fallback ladder,
and nothing that reads an API. The only measured-cost facts are hand-written observations in
`AGENTS.md:97-98` (median 14 minutes for a one-agent ticket, 54 for two or more) and
`AGENTS.md:177-178` (verification and rework took 59 percent of 59 agent hours).

## Multi-project operation

- One install can create many projects, but nothing is installed globally. `create` copies
  `bin/factory.mjs` to `<project>/.factory/cli.mjs` and writes a `./factory` shim (`installCli:1379`,
  `SHIM:1375`). Each project is self-contained on Node 18+.
- The board is strictly per-project. No cross-project index, no global config, no `~/.factory`.
- The only global-ish state is `.factory/state/source` (`:1335`), a path recording which harness a
  project was installed from, so `harnessBehind()` can say the project is behind.
- No daemon, no cron, no watcher, no server. Every command and every hook is a one-shot process.
- Concurrency between sessions is handled by `withBoardLock` (`:1004`) and by `ticket own` /
  `next --as <name>`, added after a 2026-08-31 incident where one session took another's claim
  (`bin/factory.mjs:2573`). Per-session hook scratch files are keyed by `session_id`.
- Install: `node <harness>/bin/factory.mjs create my-app`, or `factory init` in an existing repo.
  `package.json` declares `bin: {factory: bin/factory.mjs}` so `npx` would work, but the stated model
  is copy-the-CLI-into-the-project.

## Documentation drift found

- `madhoob-harness/README.md` documents an older harness: tickets at `tickets/` not
  `.factory/tickets/`, four statuses with no `cancelled`/`blocked`, and no `report`, `pause`, `agent`,
  `ticket own`, `ticket checks`, `ticket renumber`, `milestone requires` or `uninstall`. It claims
  "25 continuations per session"; `keep-going.mjs:15` sets 6. Anyone automating from the README will
  build against the wrong thing.
- `factory help skills` omits `drift` from its usage lines although the command works
  (dispatch at `bin/factory.mjs:591`).
- `security-check/SKILL.md:104` points at the `secrets` skill, which is retired
  (`bin/factory.mjs:724`).

## What would have to change to run unattended on a VM

Concrete items, each with the file it touches.

**Getting a session to start at all**

1. **A launcher.** New file, `bin/run-headless.mjs` (or a `factory run` subcommand in
   `bin/factory.mjs`). It takes a ticket id, builds the opening prompt, and invokes
   `claude -p --output-format stream-json --verbose --session-id <uuid> --permission-mode dontAsk
   --allowedTools <list> --max-budget-usd <n> --fallback-model <a,b>`, then loops with `--resume`
   while the board still has unblocked work. Nothing in the repository does this today.
2. **Permission mode must be explicit.** `-p` defaults to manual, where a tool needing approval
   hangs forever with nobody to answer. The launcher must pass `dontAsk` (plus a considered
   `--allowedTools`) or, inside a hardened container, `bypassPermissions`. Touches the launcher and
   `templates/basic/.claude/settings.json` (`permissions.allow`/`deny`).
3. **Do not use `--bare`.** It skips hooks, and the Stop hook is the entire autonomy engine. Use
   `--settings` and `--setting-sources` to control what loads. Touches the launcher.

**Making the loop survive without a person**

4. **Raise or externalise the continuation fuse.**
   `templates/basic/.claude/hooks/keep-going.mjs:15` sets `MAX_CONTINUATIONS = 6`, tuned for a person
   who notices and restarts. Unattended, the sixth stall ends the run silently. Make it configurable
   and have the hook emit a machine-readable exhaustion signal the launcher can act on.
5. **Bound the whole run.** Add a wall clock and a spend ceiling per ticket. Touches the launcher
   (`--max-budget-usd`) and `templates/basic/.factory/hooks/keep-going.mjs` (stop when either is hit).

**Removing the human gates**

6. **The handoff gate.** `templates/basic/AGENTS.md:138-142` and
   `templates/basic/.claude/skills/grill/SKILL.md:96-108` make one human approval mandatory before
   implementing. Unattended, the ticket must *be* the approval. `AGENTS.md` already half-says it -
   "An approved ticket that is clear is already a plan: build it" - so this is a mode flag plus an
   edit to both files.
7. **The blocking Lavish poll.** `templates/basic/.claude/skills/plan-review/SKILL.md:86-105` tells
   the agent to run `lavish-axi poll --agent-reply` in the foreground and never kill it. Unattended
   that hangs forever. It must be skipped, or bounded by a timeout, when no user is present.
8. **Design mocks.** `templates/basic/.claude/skills/design-mock/SKILL.md:88` makes "the user has
   walked the journey and agrees" a done condition. Needs an unattended path.
9. **Questions before the handoff.** `templates/basic/AGENTS.md:63-66` says a question ends the turn.
   Unattended there is no turn to end - every question must become a `ticket wait` from the first
   moment, not only after a handoff that never happens.
10. **`AskUserQuestion`.** Absent today, and it must stay absent: it hangs in manual mode and is
    denied under `dontAsk`. Write that into `templates/basic/AGENTS.md` as a standing rule.

**Routing questions out as comments**

11. **`ticket wait` must post.** `bin/factory.mjs` `cmdTicketWait` (around `:2555`) writes
    `waiting-on` into the ticket and `next` skips it. Nothing sends it anywhere. Add an outbound hook
    - a new `templates/basic/.factory/hooks/notify.mjs` plus a `notify` command - that posts the
    question as a ticket comment, tagged for the requester or an admin.
12. **Answers must come back in.** New inbound path: a poller or webhook receiver that reads comments
    and clears `waiting-on` by calling `ticket move`. Touches `bin/factory.mjs` (a new command) and
    the launcher.
13. **Split requester from admin.** The ticket format
    (`templates/basic/.claude/skills/harness-cli/FORMATS.md:29-52`) has one `waiting-on` string. It
    needs an audience - product questions to the requester, access and environment blockers to an
    admin.
14. **Review gates become escalations.** `templates/basic/.claude/skills/review-gates/SKILL.md` is
    prose that says stop and ask, for destructive, external-facing, security-sensitive and product
    decisions. Unattended, each must become an escalation that records the question and moves on, not
    a stop. `--permission-prompts host` with `--permission-prompt-tool` is the mechanism for routing
    an approval to an external service without ending the run.

**Cost, models, credentials**

15. **Record cost per ticket.** The `result` event carries `total_cost_usd` and usage. Add a hook
    under `templates/basic/.factory/hooks/` that writes it into the ticket, and a field to
    `FORMATS.md:29-52`. Agentic-lab's `src/systems/runtime/pricing.ts` is the model for doing this
    honestly.
16. **Model fallback.** Pass `--fallback-model` from the launcher. This is the cheapest single fix
    for the 529 failures recorded in Agentic-lab's own memory.
17. **Credentials.** `templates/basic/AGENTS.md:250-254` assumes a person places secrets in a
    gitignored file. On a VM there is no person. Add a second path: the runner injects them from a
    secret store as environment variables, and the agreement says the agent uses them without reading
    them. Copy the shape of Agentic-lab's `src/systems/runtime/sdk/egress-signer.ts` - a per-run,
    revocable, narrowly scoped token beats any file.

**Operating many projects**

18. **A supervisor.** Each project vendors its own `.factory/cli.mjs` (`bin/factory.mjs:1379`) and
    there is no global index. A VM serving many repositories needs something above the boards to pick
    which project to run next and how many at once. New, in neither repository.
19. **Push the board.** `templates/basic/.factory/hooks/board-commit.mjs` commits on every Stop but
    never pushes. Unattended it needs a push and a git identity on the VM.
20. **Fix the README.** `madhoob-harness/README.md` describes an older harness. Anyone building
    automation from it will target the wrong paths and the wrong continuation cap.

---

# Closing table

Each cell: **have** / **partial** / **none**, with a pointer. "Neither" names what is absent from both
and would have to be built.

| Capability | Agentic-lab | harness CLI | neither |
|---|---|---|---|
| **pick up a ticket** | **none** - no tracker anywhere; `webhook\|jira\|linear\|orbit` grep across `src` finds only the ingest route | **partial** - `./factory next` reads a local file board (`bin/factory.mjs:3198`); no external tracker | the Orbit bridge: inbound ticket to board item |
| **break it down** | **none** - a run is one turn against one brief (`src/systems/runtime/contracts.ts:279`) | **have** - `plan` action, `ticket new`, `milestone` (`bin/factory.mjs:2354`, `:2864`) | - |
| **build** | **partial** - sandbox with a shell, but the tool surface is `open_skill/write_file/run/look/list_artifacts/open_artifact/render_video` (`src/systems/runtime/tool-schemas.ts:21-151`); no git, branch or PR tool | **have** - a full Claude Code session with every tool | - |
| **test** | **partial** - `run_check` lanes `validate\|preview\|build\|probe\|core-value` (`src/db/schema/studio.ts:521`); the five-command gate is the platform's own (`.githooks/pre-push:74-90`) | **have** - "a check is green only when you ran the command and saw it exit 0" (`templates/basic/AGENTS.md`), plus `.factory/hooks/verify-reminder.mjs` | - |
| **deploy dev/staging** | **partial** - deploys itself well (`scripts/deploy.sh`, `promote.sh` by digest, `sst.config.ts:73` production guard); nothing deploys agent-written code | **none** - `AGENTS.md:199` External state forbids it unless the ticket requires it | a deploy step an agent owns, per branch or ticket |
| **browser verify** | **partial** - `look` gives real vision over rendered frames (`src/systems/runtime/vision.ts:42-49`); the agent's Chromium is puppeteer-core under HyperFrames, for compositions (`sandbox/motion/Dockerfile:32-44`); Playwright is platform QA only (`tests/qa/`) | **partial** - `browser-qa` skill drives playwright-cli (`templates/basic/.claude/skills/browser-qa/SKILL.md`) | driving a freshly deployed app at its dev/staging url |
| **evidence** | **have** - `run_check.evidence_keys` plus stored frames (`src/artifacts/verify-store.ts:36-45`) and `artifact.verdict` incl. `partial` (`src/db/schema/studio.ts:508`) | **partial** - dated `## Checks` lines in the ticket and `.factory/artifacts/`; text only, no screenshots or video | attaching evidence to a ticket comment |
| **ask requester** | **partial** - `change_proposal` approval queue (`src/db/schema/studio.ts:222`), but it carries actions, not questions, and lives in the app | **partial** - `ticket wait` records the question (`bin/factory.mjs:2555`) and routes it nowhere | the outbound comment channel and the inbound answer |
| **escalate to admin** | **none** - no requester/admin split; `admin.cost` gates a view only | **none** - `review-gates/SKILL.md` is prose that stops and asks a person | a second audience, and an escalation that does not halt the run |
| **cost cap** | **partial** - `share_link.spend_cap_usd` fails closed on share links only (`src/db/schema/share.ts:73`, `src/lib/share-limits.ts:64-80,109-148`); no per-run ceiling, no per-workspace limit, no cost-based abort; internal runs bounded by `maxSteps` (`src/lib/env.ts:164`) and, on `sdk`/`harness` only, a 30-minute clock (`env.ts:141`) | **none** - no cost, token, spend or price anywhere in `bin/` or `templates/` | a per-ticket dollar cap (`--max-budget-usd` exists and is unused) |
| **model fallback** | **none** - no engine-level fallback in `src`; the recorded 529 remedy is a human respawn (`.factory/memory.md:626-630`) | **none** - no model id anywhere | both; `claude --fallback-model` exists and neither repo calls it |
| **audit trail** | **have** - `agent_run` + `run_step` + `audit_event` under RLS (`src/db/schema/agent.ts:185,282`, `workspace.ts:132`) | **partial** - git-committed board and `progress.md` (`.factory/hooks/board-commit.mjs`); commits, no tokens or cost | one trail spanning ticket, run, cost and evidence |
| **multi-project** | **have** - workspaces with two enforcement layers (`src/db/rls.ts`, `src/db/tenancy.ts`) | **partial** - per-project vendored CLI, board lock, `ticket own`; no global index (`bin/factory.mjs:1379`) | a supervisor scheduling many boards on one VM |
| **credentials** | **have** - no credential in the container; per-run revocable token via a signing proxy (`src/systems/runtime/sdk/egress-signer.ts:1-45`) | **partial** - policy only: a person places them in a gitignored file no agent reads (`templates/basic/AGENTS.md:250-254`) | machine-placed secrets for a VM with no person on it |

---

## The biggest gap

Neither repository has the ticket boundary, and that single missing seam is what keeps two strong
halves from being a factory.

Agentic-lab is a genuinely good runner. Four interchangeable engines behind one contract, per-run
containers whose credentials cannot outlive them, honest per-message cost, and evidence that is a
receipt rather than a claim. It has no way in and no way out: no tracker, no webhook, no comment
channel, and its only machine-authenticated endpoint is `/api/ingest`. Starting a run needs a browser
session.

The harness CLI is a genuinely good loop. It plans, sequences, keeps a board in git, and drives
itself forward through a Stop hook. But a person must start it, a person must approve the plan before
it builds, and every question it cannot answer lands in `ticket wait`, which writes a line in a file
and tells nobody. It has no cost accounting and no model id at all.

So the work is a two-way ticket channel plus a machine-authenticated entry point: an inbound path that
turns an Orbit ticket into a board item and starts a headless session, and an outbound path that turns
`ticket wait` into a comment addressed to the requester or an admin, with evidence attached. The
mechanism for the session half already exists and is simply unused - `claude -p` with
`--output-format stream-json`, `--permission-mode dontAsk`, `--max-budget-usd` and
`--fallback-model` - and the Stop hook that drives the loop already fires headless. What has to be
built is the seam, the audience split behind it, and a per-ticket dollar cap; Agentic-lab's signing
proxy is the pattern to copy for the secrets an unattended VM will need.
