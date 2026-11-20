---
name: red-team-review
description: An adversarial review of a repo by a fresh reviewer that assumes the work is not ready. Only the user starts it.
disable-model-invocation: true
optional: true
harness: true
---

# Red-team review

Only the user starts this skill: `/red-team-review` in Claude Code, `$red-team-review` in Codex.
An agent never starts it. `verify`, `adopt` and `grill` do not call it.

The user can add the claim to test and the project type, for example
`/red-team-review ready to ship, web app`. Arguments: $ARGUMENTS

## 1. Collect three inputs

- **Repo path**: the absolute path of the repo root.
- **Claim**: the claim to test. Default: "ready to ship".
- **Project type**: web app, infra/IaC, AI/agent app, docs/KB, or other. When the user gives no
  type, read the repo files and select one.

## 2. Start a fresh reviewer

Give the reviewer the full text of `reviewer-brief.md` and the three inputs. Give it nothing
more. Do not give it your plan, your diff, your reasoning, the tickets or the parts you think are
weak.

- Claude Code: start the `red-team-reviewer` subagent.
- Codex and other runtimes: start a subagent with the subagent tool of the runtime.
- No subagent tool: do the brief yourself. Write `NOT FRESH CONTEXT` as the first line of the
  report.

## 3. Save the report

The reviewer cannot write files. Save its report without changes as
`.factory/artifacts/red-team-<YYYY-MM-DD>.md`. Give the user the path, the "Ready:" line and the
critical and high findings.

Do not fix the findings in the same turn. The user selects what to fix.
