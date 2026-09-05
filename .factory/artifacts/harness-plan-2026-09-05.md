# Harness audit and proposed repair plan

Date: 2026-09-05. Status: for discussion. No runtime changes approved by this page.

## Decision

Keep the harness. Repair how it tracks goals, sessions, and pending results. Reduce repeated instructions and process where they do not help. Preserve the working Claude flow. Prove Codex and OpenCode behavior on the installed hosts before claiming support.

The repository was clean at commit `9a0b053` before this audit. This change records research and a plan only. It does not change Orbit, the bridge, cloud configuration, agent instructions, or another project's files.

## What the audit can establish

The board, durable briefs, memory, scoped changes, and checks remain useful. The current rules already call for selective delegation and verification at risk boundaries. Those are implemented instructions, not new proposals.

The work loop has real gaps. Source inspection and the B129 record show that agent claims and ticket selection are separate. This audit does not prove that the B129 process is alive or dead. It does not measure the harness's effect on success, speed, or cost. No new live continuation experiment was run.

The earlier `audit-ai-engineer.md` is historical. Its claim that the loop survives a killed terminal is too broad: durable notes survive, but safe ownership transfer and job recovery are not proved. Its timing figures do not establish that delegation or verification caused the observed delay. This plan supersedes those conclusions.

## Before and after

| Area | Current evidence | Proposed result |
| --- | --- | --- |
| Waiting | Shared prose changed in B010; host wiring remains Claude-only. | An owned job remains pending through timeouts. Its result is collected and checked before goal completion. Each host uses its own supported wait and resume flow. |
| Ownership | `next` does not read agent records. A session name can also excuse a ticket from milestone scope. | Claim a ticket and record its session together. Skip live sibling claims. A session claim never removes required work from the goal. |
| Restart | An unfinished record has no reliable liveness information. | Resume the same session where supported. A new session uses an explicit takeover with evidence and a preserved work record. No silent transfer on terminal close. |
| Finish | An empty board returns `plan`; the CLI has no session goal. | Complete the agreed goal and its required results/reviews. Stop without inventing unrelated work. |
| Instructions | Root AGENTS.md has 313 lines; the template has 282. Skills, memory, and old tickets carry conflicting directions. | A short shared agreement states scope and completion. Detailed procedures load when needed. Current decisions are separate from historical lessons. |
| Multiple hosts | Installed: Claude Code 2.1.260, Codex 0.153.4, OpenCode 1.18.27. Codex reports hooks enabled. | Test actual installed wiring and behavior on all three. An unavailable or untrusted adapter is reported clearly. |
| Friction | Existing rules already reduce delegation and repeated review. Some absolute rules and repeated reporting remain. | Keep useful checks. Remove only measured waste. No new daemon or mandatory app dependency for the core loop. |

## Instruction repairs

1. Resolve the direct conflict between AGENTS.md's requirement to collect owned results and `.claude/skills/verify/SKILL.md:65`, which says never wait on a verifier and that a later pass catches a lost result. Work on independent tasks while it runs, then collect required review before declaring completion.
2. Keep the common completion rule in AGENTS.md. Put Claude background notifications, Codex wait tools/hooks, and OpenCode event handling in their adapters or host guidance. A turn pause is not the same as a completed goal.
3. Change the pre-handoff instruction to take other work from the current goal, not everything on the board. Clarification must not cause unrelated work.
4. Replace B001's old prohibition on reading ownership. Resolve claims once in the shared state reader; hooks must not each parse their own version.
5. Mark older memory rules about ending waits and deferring missing review as superseded. Keep history and reasons. Put active decisions first, with scope and date.
6. Remove duplicate writing sections and historical timing narratives from the always-loaded agreement. Keep a short map to the relevant skills. Do not enforce an arbitrary line count.
7. Audit the effective loaded instructions, not just each file separately: project rules, nested rules, skills, generated copies, and the ccp/ccw global instruction paths. Global and project files may differ. Flag contradictory behavior, not harmless differences. This turn reused the earlier global-account audit; it did not freshly inspect both accounts' complete configuration.
8. Review absolute requirements such as pixel perfection for every touched surface and repeated reports for small changes. Keep acceptance checks tied to the task. Do not automatically turn each prose rule into a blocking hook.

## Small shared state model

Use the existing CLI and board lock. Add a goal reference, a session identity, and linked job/result records. Preserve the existing human owner field separately from a session claim. Retain legacy records as unknown when their liveness cannot be established.

The shared decision reads goal scope, ready tickets, claims, pending results, real blockers, and pause state. Its result distinguishes work ready, await owned work, needs external input, goal complete, and user paused. Names are proposed, not existing CLI commands. Inspection stays read-only. Claim changes are atomic and reject a competing claim.

Wait and restart behavior belongs to the host adapter. Use native job events and result handles. Use bounded waits that return to the same job when needed; do not add sleep loops or repeated model turns just to check elapsed time. A pending job that has failed or lost its host must become a recovery state, not an endless wait.

Keep normal progress and continuation budgets per session. Retain an explicit project-wide pause. A second session's read or progress must not clear another session's stop. Budget exhaustion means unfinished with a named cause; it never means complete.

## If you kill a session

| Observed state | New session action |
| --- | --- |
| Same native session can resume | Reattach and recover its goal, claims, and results. |
| Previous session or child is still running | Keep its claim. Work elsewhere or request a deliberate handoff. |
| Previous session is confirmed dead | Explicit takeover records old/new session and evidence. Inspect files, commits, pending jobs, and partial results before continuing. |
| Host is unreachable or status is unknown | Preserve the claim and report the uncertainty. A stale timestamp alone cannot authorize a duplicate worker. |

On takeover, verify both the parent and any child that can still write. Revoked claims must reject later harness state changes from an old worker. Separate worktrees or checkouts protect file edits when independent sessions work at once. A claim token alone cannot stop an old process from writing files.

Browser ownership is separate. The Playwright profile lock in the screenshot does not clear when a ticket changes owner. Reuse the intended browser connection or use a separate profile for an independent session. Do not kill an unknown browser process. Keep this repair scoped to the harness's browser setup.

## Host evidence and smallest implementation

Codex's current official documentation includes Stop continuation, SubagentStart/Stop, and Interrupt. Non-managed hooks require trust; changed definitions can be skipped until trusted. A background hook does not start a new turn. The installed CLI reports `hooks stable true`. This supports testing a native adapter first, not adding an app-server controller by default. Prior F002 notes describe a live test on 0.148.0; they are historical evidence, not a live test on 0.153.4. [Codex hooks](https://learn.chatgpt.com/docs/hooks)

OpenCode documents `.opencode/plugins/` and events including `session.idle`. Use a small plugin only after verifying its event and prompt behavior on 1.18.27. Prevent duplicate continuation, re-entry, and continuation after user stop. Shared AGENTS.md loading does not install a runtime adapter. [OpenCode plugins](https://opencode.ai/docs/plugins/), [OpenCode rules](https://opencode.ai/docs/rules/)

The app-server API offers thread resume, turn start, and status events. It is a fallback integration option if the chosen host flow needs it, not a reason to add another controller. Native goals must not create a second conflicting goal store or start work without the user's requested scope. [Codex app server](https://learn.chatgpt.com/docs/app-server)

## Implementation order and existing work

| Step | Work | Existing record |
| --- | --- | --- |
| 1 | Save baseline and reproduce premature completion, sibling claim selection, and a completed goal with unrelated work. Capture working Claude behavior. | B011; this audit |
| 2 | Extract the shared decision reader while preserving Claude behavior. Add goal scope, atomic session claims, and distinct pending/blocked/complete results. | Reuse F001 and B001. Add goal/claim criteria before implementation. |
| 3 | Add recovery and explicit takeover. Separate human ownership, session claims, and resource locks. Scope counters and pause. | New recovery ticket after plan agreement; link app F018 rather than duplicating its restart work. |
| 4 | Repair Codex's flow with native capabilities, then add OpenCode's adapter. Retest Claude. | Reuse B011, F002, F004. Cursor F003 remains in M1 but is not part of the first three-host proof. |
| 5 | Align AGENTS.md, skills, active memory, hook messages, and docs. Show installed versus active support. | Reuse C001; add instruction acceptance criteria. |
| 6 | Update create/update/uninstall, app result readers, generated template copies, and the affected Agentic-lab project without overwriting custom edits. | Reuse F005. Report any host trust step; do not bypass it or promise zero setup. |
| 7 | Run the scenario matrix and a small controlled comparison. Keep only changes that improve outcomes or remove a proved defect. | Add outcome-evaluation ticket after agreement. |

M1 is not complete until its own full host scope is proved or the user changes that scope. Existing tickets need the updated criteria before being activated. The old exact engine input fields, payload assumptions, and no-manual-step promise are design notes to revise, not facts to copy forward. Cloud rollout requires its own explicit target scope; this plan does not authorize deployment.

## Proof before calling the repair done

- Claude still receives background results without repeated nags or changed working behavior.
- Codex and OpenCode finish a child-only task and its required review without a user continue message. A timeout does not produce a final success reply.
- A missing key blocks only dependent work. An independent owned render is collected first.
- Two sessions cannot claim the same ticket. A session claim does not excuse it from the goal or milestone.
- Confirmed-dead takeover, live refusal, and unknown status each produce the right result. A surviving child is not duplicated.
- User stop wins, including when a result arrives just after the stop. An empty board does not cause extra planning.
- A finished goal stops even when unrelated tickets remain. A missing required review prevents completion.
- Fresh create, upgrade, custom-file preservation, restart, and uninstall work for each target host. The app renders every new result state.

Run targeted tests during changes and the declared `npm test` at the feature boundary. Use installed-host end-to-end runs for continuation proof. Record host versions, configuration status, result artifacts, and exit codes. A prose diff or a mocked hook test is not live proof.

## Is the harness hobbling the AI?

Some defects here obstruct work the model could otherwise finish. The ownership mismatch and conflicting review rule are concrete examples. Other costs are candidates to measure, not established harm. Hobbling is an informal term, not a standard performance score. [Early use of unhobbling](https://situational-awareness.ai/from-gpt-4-to-agi/)

Anthropic's harness case study removed process one part at a time after broad removal failed. It reduced sprint structure for a newer model and retained evaluation where it caught missing work. Apply that method here: compare small edits, normal features, and a risk-boundary task under fixed model/host/task conditions. Measure acceptance, defects, elapsed time, tokens/cost, user interruptions, and repeated calls. Keep existing scope and access limits fixed. No percentage speed claim is justified yet. [Harness design case study](https://www.anthropic.com/engineering/harness-design-long-running-apps)

## Lighter local review tool

The user reaffirmed the existing agreement: the harness must work on its own from a cloned repo.
The app is optional. This supersedes the earlier app-first review proposal. Keep durable review
state in project files and expose the full review loop through the standalone tool. The app may
provide another interface to the same state and operations; it must not own required behavior.

Preferred design to evaluate: a small standalone review command with a temporary loopback server
only while a review is open. It serves the plan, saves comments and revision-specific approval,
and returns feedback to the agent. No always-running service or app installation is required.
A static page with manual feedback export is an optional reduced mode, not the only standalone
path. Automatic two-way feedback still needs a connection. Avoiding every port is secondary to
preserving the complete standalone workflow.

When the app is already running, it can reuse its existing connection and show the same review
without another server where practical. Keep untrusted plan content isolated from privileged IPC.
Acceptance: on a clean clone with the app absent, using only documented runtime prerequisites,
open a plan, annotate it, deliver feedback to the agent, revise, approve the current revision,
restart and recover saved feedback, then close the review and release its port. Also verify that
opening or closing the optional app does not lose or change the standalone review state.

The user asked whether a tool like Lavish can be ten times lighter. Evaluate this as a separate optional track. Preserve the core review loop: local HTML, a selected element or text, a comment, durable feedback, and one agent command that returns feedback. A small local server and browser script may cover that loop.

Full Lavish feature parity is a separate estimate. Measure installed bytes, transferred bytes, cold/warm startup, and idle/active memory separately. Do not call a smaller package ten times faster. Compare a minimal replacement and reuse of an existing lightweight mode, if one exists. No replacement is built by this plan.

## Audit records

- `harness-loop-audit-2026-09-05.md`: CLI, hook, ownership, recovery, app evidence.
- `harness-hobbling-research-2026-09-05.md`: primary sources and evaluation method.
- `lavish-lightweight-options-2026-09-05.md`: separate local package inspection and options.

This is an engineering audit of the requested behavior and instruction surfaces. It is not a full security audit or proof that all hosts currently work.
