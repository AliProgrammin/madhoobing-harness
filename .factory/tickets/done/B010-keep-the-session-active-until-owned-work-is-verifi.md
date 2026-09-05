---
id: B010
title: Keep the session active until owned work is verified across agent runtimes
milestone:
blocked-by: []
waiting-on:
owner: agent
---

## Goal

Fix the shared harness instructions that told an agent to end its turn while its own render or child agent was still running. Make the same completion rule usable in Claude Code, Codex, and OpenCode. Research official instruction guidance and distinguish Orbit download behavior from a bridge upload failure.

## Done when

- [x] The shared agreement requires collection and review of owned jobs before a final reply, including when next returns stop or a wait times out.
- [x] The agreement and harness-cli skill agree on real external waits, ticket dependencies, and the session goal boundary.
- [x] The instructions name each runtime's instruction entry point and do not claim Claude hooks enforce Codex or OpenCode behavior.
- [x] New projects and the app's embedded harness carry the fix. Updating an unedited version 11 agreement carries it forward and preserves project edits.
- [x] Official research sources and the preview diagnosis are recorded. Relevant checks pass and one review finds no open requirement defects.

## Plan

The user supplied the failing behavior and asked for a fix. Keep AGENTS.md as the shared source, replace the early-end rule, align its workflow skill, register the old template hash for safe upgrades, and regenerate the app bundle. Change no Orbit code. Do not rewrite personal global instructions or other projects. Broader instruction shortening can follow as a separate product choice.

## Implementation

Version 12 replaces the early-end rule and aligns the shared agreement, harness-cli skill, and Claude Stop hook messages. Hook control flow and its continuation budget are unchanged. The old agreement and hook hashes are registered for safe refresh. The app bundle and this repository were refreshed through their generators. The original transcript was the behavioral reproduction. An independent reviewer checked all three completion cases and approved the corrected hook text. Orbit preview was diagnosed read-only as download-only UI, with a valid PNG.

## Checks

- 2026-09-05 green: npm test, git diff --check, node madhoob-harness/test/template-lock.mjs, node madhoobing-harness-ui/scripts/embed-harness.mjs

## Evidence

- 2026-09-05 .factory/artifacts/B010-verification.md - Final checks and resolved failures
- 2026-09-05 .factory/artifacts/B010-review.md - Independent completion-rule review
- 2026-09-05 .factory/artifacts/B010-agent-instructions-research.md - Official sources and local findings
- 2026-09-05 .factory/artifacts/attachment-preview-audit.md - Orbit download behavior proved live

## Commits

- 5590d7d B010: Wait for owned jobs across agent runtimes

## Later user correction

2026-09-05: the user clarified that Claude Code already handled this wait correctly and Codex did not. The broad Claude-specific wording changes were unnecessary. B011 supersedes that part of this approach and records preservation of the working Claude flow. B010 remains the record of what was changed and checked; its passing tests do not prove Codex runtime enforcement.
