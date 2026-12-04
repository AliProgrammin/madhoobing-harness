---
name: verify
description: Use at a milestone end, before a push, or for a high-risk ticket involving security, tenant isolation, payments, destructive data work or production. Do not invoke for each low- or normal-risk ticket or start another blind review for each finding.
menu: a subagent that never saw your work checking it against what was asked
order: 4
harness: true
---

# Verify

You are the worst judge of your own work. This skill hands judging to **fresh eyes**: a subagent
that gets the requirement and the running software, and knows nothing about how you built it.

## 1. Pick the moment and scope

Stop at a boundary: a milestone end, before a push, or one high-risk ticket (security, tenant
isolation, payments, destructive data work, production). Not after each ticket. Normal work needs
its own checks plus one review against acceptance criteria. Low-risk work needs its direct check.

In the known mode (`./factory goal mode known`), a normal-risk ticket needs its green checks only,
with no review for the ticket. The one review of the milestone comes at `./factory milestone check
<id>`, with the full tests and the lines of the brief. High risk keeps its blind verification.

## 2. Brief the fresh eyes, and starve them

Read `.factory/verify.md` first. While its recipe is empty, check `# Try it yourself` in
`memory.md` (`./factory memory show try`) and move it into the recipe. A recipe counts only after
one real run from zero: when a step fails, the verifier corrects that step and says so.

Spawn a subagent (pre-authorized by `AGENTS.md`). Pick its model and effort by risk and size.
Give it only:

- The **Goal** and **Done when** lines, quoted into the prompt.
- How to reach the software: the recipe and feature map of `.factory/verify.md` (or the app URL,
  CLI, or API entry point).
- The findings file: `.factory/artifacts/verify-<milestone-id>.md` (or `verify-<ticket-id>.md`).
  Files under `.factory/artifacts/` with the ticket id attach automatically on move to `done`.
  Attach a milestone report with `./factory milestone evidence <id> <path> "<what it shows>"`.

Give it **none** of `.factory/tickets/`, your diff, your plan, your commit messages, or your
reasoning. Spawn it in the background and collect its result before calling the boundary done. If
it stalls, message once, respawn once, then verify yourself and say so.

## 3. Drive the real thing and run security checks

For a UI, drive the running app headlessly with `playwright-cli` (real clicks, form submit,
reload). Otherwise drive the CLI, tests, or API as a user would. Every **Done when** line gets a
verdict backed by a screenshot, trace, or command output. At a milestone end, verify from a clean
start (build, start from zero, health check, user journey, stop and clean up) rather than trusting
an already-warm dev process.

For brownfield or inherited repositories, test against the user's real domain rules and security baseline, not old comments or bug-locking tests.
Prove each bug fix with a test that fails before the fix and passes after it (run it on broken code first; if it passes, the diagnosis is wrong).
After a deploy, check one added and one removed marker on the live response to rule out a stale build. Flag redundant or low-signal tests that add bulk without testing new behavior.

For any high-risk, auth, payment, upload, or public-facing change, check these 6 security items in
the real code and running app:

1. **Auth and tenant boundary** - every read and write checks identity and ownership on the server.
2. **Secrets and env leaks** - no keys, tokens, or PII in client bundles, logs, errors, or git.
3. **Injection** - parameterized SQL, no unsanitized shell interpolation, path traversal blocked.
4. **XSS, CSRF and CORS** - escaped output, safe cookies, strict allowed origins.
5. **Rate limits and budgets** - auth, uploads, and paid API routes enforce limits.
6. **Destructive operations** - deletes, billing, and external writes verify intent and scope.

## 4. Triage findings and cap rounds

Before fixing a finding, state in one sentence what breaks for a real user, with literal steps and
an actor. Dismiss speculative claims that cross no data, auth, or work-loss boundary, and record
disproved findings.

Every finding that breaks a **Done when** line becomes a bug ticket (`./factory ticket new "<bug>" --type bug`)
with evidence in `Notes`. Park polish and non-blockers under `## Parked findings` in the milestone
file (or `.factory/milestones/M000-parked-findings.md`).

Do not start a new full blind review for each finding. Reproduce each accepted defect, fix it, then
rerun the failing check and affected user journey.

A ticket or a milestone gets at most two proof-fix rounds. Do not start a third round. Append
`Proof rounds: N` to the milestone or ticket after each round. After round 2, park remaining
findings and report any failing required outcome as incomplete.

## The new-user pass, at a milestone end

When a milestone is complete, `next` proposes this pass one time. Ask the user once. One fresh
agent gets only the product and its README: no board, no code tour, no feature map. It installs
the product as the README says, uses it, and lists every friction point for step 4.

Where Codex is installed (`codex` on the PATH), run the milestone-end check there too, as an
isolated read-only session (MCP servers and memory off), using the exact `git diff <base>..HEAD`
and `git status` as its subject.

## Turn repeated mistakes into checks

When the user corrects the same mistake a second time, or an architecture rule matters (module
boundary, authorization guard, schema contract), add a fast runnable test or lint rule instead of
adding prompt text. List it under `## Rules and their checks` in `.factory/project.md`.

## Repository receipt

At a boundary, run the full project checks through `./factory verify run` and commit the receipt:

```
./factory verify run --label M4 "npm test" "npm run typecheck" "npm run build"
git add .factory/artifacts/verify-M4.json && git commit -m "Record verification receipt"
```

Do not write that file by hand and do not run it for a ticket or milestone subset with
`--scope repository`; a subset takes `--scope <paths>` and never moves the anchor. Reproduce any
verifier finding before rewriting code around it.
