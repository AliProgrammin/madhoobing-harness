# AI hobbling and harness design

Research date: 2026-09-05. Scope: primary sources on the term, Anthropic harness work, and OpenCode runtime support. This note does not test this project's performance.

## Meaning

AI hobbling is an informal way to describe limits that keep a model from doing work it could otherwise do. In harness design, the useful question is whether the surrounding tools, context, and process reduce task success or add cost without enough benefit. It is not a standard score in the sources below.

Leopold Aschenbrenner used "unhobbling" in his June 2024 essay to mean unlocking model capabilities through tools, context, scaffolding, and post-training. The essay is a clear early source for this use. It does not establish that he coined the term. It also treats RLHF and scaffolding as possible improvements. It does not define all controls as damage. [From GPT-4 to AGI](https://situational-awareness.ai/from-gpt-4-to-agi/)

## What the evidence supports

- Keep the process simple unless extra steps improve results. Anthropic says agent systems trade time and cost for performance. Its patterns are options, not a required pipeline. Frameworks can also hide prompts and responses, which makes faults harder to find. Date: 2024-12-19. [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents)
- Keep instructions clear and relevant. Anthropic warns against brittle process logic inside prompts, vague guidance, and tools with overlapping uses. It recommends starting with the minimum information that fully states the required behavior, then adding guidance for observed failures. "Minimum" does not mean an arbitrary word limit. Date: 2025-09-29. [Effective context engineering](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- Some structure solves real problems. For work across context windows, Anthropic used setup, a feature list, progress records, and incremental coding. Compaction alone did not produce a complete application from a broad request. This supports useful memory and completion checks. It does not prove that every small edit needs a large workflow. Date: 2025-11-26. [Effective harnesses for long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)
- Re-test structure after model changes. Anthropic removed sprint structure when moving its application harness to Opus 4.6. It moved evaluation from each sprint to the end of a run, while keeping planning and evaluation where they added value. Removing many parts at once initially reduced results. The author then removed one part at a time. The case study still found core features missing during QA. It supports selective removal, not the claim that verification is always waste. Date: 2026-03-24. [Harness design for long-running application development](https://www.anthropic.com/engineering/harness-design-long-running-apps)

Inference for this project: conflicting instructions, repeated approval requests, duplicated context, forced delegation, and repeated checks are candidates for removal. Their presence alone does not prove that they lower success. Controls for scope, user ownership, secret handling, or destructive actions serve separate requirements. Keep those requirements fixed when comparing harness variants.

## What OpenCode actually supports

The current public docs were checked on 2026-09-05. They are live docs, not proof of the installed version.

- Rules: OpenCode loads project and global AGENTS.md files. CLAUDE.md is a fallback in the documented cases. The config `instructions` field can load other rule files and combine them with AGENTS.md. Therefore, shared prose can be reused, but its total loaded context must be checked. [OpenCode rules](https://opencode.ai/docs/rules/)
- Runtime plugins: local JavaScript or TypeScript files can load from `.opencode/plugins/`. Plugins can also come from the config. The docs list `tool.execute.before`, `tool.execute.after`, `session.idle`, and other events. They show a before-tool hook throwing an error to block a read. Plugin hooks run in sequence. A plugin can add custom tools. [OpenCode plugins](https://opencode.ai/docs/plugins/)
- Permissions: the host has a separate permission system. Use the installed version's supported permission controls for access policy. A prose instruction and an event notification are not equivalent to an enforced permission. [OpenCode permissions](https://opencode.ai/docs/permissions/)

Inference: a shared factory CLI can hold state and checks while a small adapter connects to the actual host. A Claude Code hook file does not itself connect OpenCode events. No new framework is needed to test whether a thin adapter is enough. Verify event behavior on the installed version before making enforcement claims.

## A small comparison plan

This is a proposed method, not a measured result.

1. Select a fixed set of representative tasks. Include a small edit, a normal feature, and work with a real risk boundary.
2. Save the baseline model, host version, permissions, repository state, task text, and resource limits.
3. Remove one suspected source of waste at a time. Start with duplicate rules or repeated checks. Keep the required output and risk controls fixed.
4. Repeat each variant on fresh copies. Record acceptance results, elapsed time, tokens or cost, user interruptions, extra tool calls, and defects found after completion.
5. Keep a removal only when it saves time or cost without an unacceptable loss of quality. Record task type and model version with the result.

The local ticket timing figures can identify where to look. They cannot establish that delegation caused a slowdown unless task difficulty and other differences are controlled. These vendor case studies also do not measure this project. The next useful work is a small comparison on this harness, not another layer of general rules.
