# Agent instruction research and the early-stop fix

Researched on 2026-09-05. The user's transcript is the failure case. Before this work, pending changes were committed as 3aa9a14.

## Findings from official sources

- Keep one project agreement and make its entry points explicit. Codex loads AGENTS.md through the directory chain. It prefers AGENTS.override.md when present, and its default combined instruction budget is 32 KiB. Check the effective chain, not just the file you edited. [Codex instruction discovery](https://learn.chatgpt.com/docs/agent-configuration/agents-md).
- Claude Code supports a CLAUDE.md import of AGENTS.md. This avoids maintaining two copies. Its personal and project instructions are combined, so conflicting global instructions can still affect a project. [Claude memory and imports](https://code.claude.com/docs/en/memory).
- OpenCode uses AGENTS.md, with CLAUDE.md as a fallback. Its global file is ~/.config/opencode/AGENTS.md. It does not automatically expand file references inside AGENTS.md; use its instructions configuration or an explicit instruction to read a local file. [OpenCode rules](https://opencode.ai/docs/rules/).
- Put concrete setup, test, and project constraints in the agreement. Use local scope for package-specific rules. The format is plain Markdown, not an enforcement engine. [AGENTS.md guidance](https://agents.md/).
- Delegation is not completion. Codex's documented workflow collects child results in the main response. Tool availability and orchestration differ between runtimes. [Codex subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents), [OpenCode agents](https://opencode.ai/docs/agents/).

## What was already implemented

AGENTS.md was already shared with Claude through an import. The installer already preserved a project's own agreement and placed the harness agreement beside the board with a read instruction. Update already used shipped hashes to preserve user edits. The app already had a generated copy of the harness. These mechanisms did not need replacements.

## What caused this failure

The shipped agreement explicitly told the orchestrator to end the turn when only an agent wait remained. That assumed the host would resume it from a background notification. The transcript shows that assumption did not meet the user's completion goal. A generic next-stop rule also treated the board as if it knew about live renders. It does not.

The Stop hook had matching ambiguous messages. Its Claude background-task path is a runtime pause, not evidence that the result was collected. The hook also has a continuation budget; it cannot guarantee task completion.

## Changes in version 12

- Await owned children and command jobs through the current runtime's result tools. A timeout is not completion. Collect and verify each required result before the final reply.
- Keep independent work moving while a child runs. Missing service access blocks its own ticket, not unrelated children. Work owned by another session is not work to seize just because next lists it.
- Treat next as a board query. A stop result does not prove all jobs and reviews have finished.
- Use runtime-neutral delegation instructions. Read a referenced skill directly if that runtime does not discover it. Do not claim Claude settings hooks run in Codex or OpenCode.
- Align the workflow skill and Claude hook messages. Preserve the existing hook control flow and continuation budget.
- Register the old agreement and hook hashes, bump the template version, and regenerate the app's bundled harness. Exercise a real version 11 agreement in the update test, including dry run, repeat update, and preservation of a user edit.

## Limits and next improvements

This is an instruction and distribution fix. It is not a new Codex or OpenCode hook/plugin integration. Tests prove installation and update behavior. A separate review checks the decision paths; it does not prove that every model follows them on every long run.

The agreement remains long: the pre-fix template was 265 lines and about 17 KB, while this project's rendered file was 296 lines and about 19 KB. A later focused edit can move historical measurements and detailed procedures to references, keep the completion rule near the top, and evaluate a small set of real transcripts. Do not replace the whole agreement with generated generic rules.

Existing projects need update and a new session to load it. Custom agreements reported as kept-yours need a targeted merge. Other repositories and deployed runners were not changed by this task. The supplied transcript's repository was not identified, so its local copy has not been silently rewritten.

## Attachment preview

The independent live check confirmed Orbit downloads the valid PNG on AIPICK-5 with Content-Disposition: attachment. It has no inline attachment preview. A download inside the remote browser stays on the runner. This behavior is in Orbit's existing UI and download route, not the bridge upload. Open the issue in a local browser to download locally. See attachment-preview-audit.md. Orbit source remains unchanged.
