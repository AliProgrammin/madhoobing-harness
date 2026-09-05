# Research: bounded agent memory and skill creation from experience

Date: 2026-09-05. Read-only research. No repository change.

Starting point: `.factory/memory.md` is 394 lines today. Every session reads all of it.
Skills live in `.claude/skills/<name>/SKILL.md` (14 today).

## 1. Hermes Agent (Nous Research)

Sources:
- Memory docs: https://hermes-agent.nousresearch.com/docs/user-guide/features/memory
- Memory doc source: https://github.com/NousResearch/hermes-agent/blob/main/website/docs/user-guide/features/memory.md
- Skills docs: https://hermes-agent.nousresearch.com/docs/user-guide/features/skills
- Curator docs: https://hermes-agent.nousresearch.com/docs/user-guide/features/curator
- Example config: https://github.com/NousResearch/hermes-agent/blob/main/cli-config.yaml.example
- README: https://github.com/NousResearch/hermes-agent

### Memory: two small files, hard caps, no auto-compaction

- Two files in `~/.hermes/memories/`. `MEMORY.md` is the agent's notes: "environment facts,
  conventions, things learned". `USER.md` is the user profile.
- Hard caps: `memory_char_limit: 2200` (about 800 tokens, 8-15 entries) and
  `user_char_limit: 1375` (about 500 tokens, 5-10 entries). Config comment: "~2.75 chars per token".
- Loaded per session: "At the start of every session, memory entries are loaded from disk and
  rendered into the system prompt as a frozen block." The block shows usage percent and character
  counts. It never changes mid-session, to keep the prompt prefix cacheable.
- Tool actions: `add`, `replace` (substring match on `old_text`), `remove`. There is no read
  action, because the file is already in context. Entries are separated by `§`.
- Overflow: "the `memory` tool returns an error instead of silently dropping entries." The error
  lists the current entries. The agent must consolidate or remove with `replace` in the same turn,
  then retry. "Memory does **not** auto-compact." Guidance says consolidate at 80 percent.
- Duplicates are rejected. Entries are scanned for injection and exfiltration patterns.
- History lives outside the cap: all sessions go to SQLite `~/.hermes/state.db` with FTS5
  full-text search. The agent searches past conversations instead of storing them in memory.
- The nudge: `nudge_interval: 10` - "remind the agent to consider saving memories every N user
  turns. Set to 0 to disable." Optional `write_approval: true` stages memory writes for
  `/memory pending` review.

### Skills: procedural memory, created by the agent, gated by an optional approval queue

- Location `~/.hermes/skills/<category>/<name>/SKILL.md`, plus optional `references/`,
  `templates/`, `scripts/`, `examples/`, `assets/`. Frontmatter: `name`, `description`,
  `version`, `platforms`, `metadata.hermes.tags`, `category`, `requires_toolsets`.
- Loading is staged: level 0 `skills_list()` returns name, description, category for all skills
  (about 3k tokens); level 1 `skill_view(name)` loads one SKILL.md; level 2 loads one reference.
- Creation trigger, in the system prompt: record a skill with `skill_manage` when the agent
  "worked out a multi-step workflow worth repeating", "hit errors or dead ends and found the
  working path", or "the user corrected its approach". Config: `creation_nudge_interval: 15` -
  "Every N tool-calling iterations, remind the model to consider saving a skill."
- Actions: `create`, `patch` ("targeted fixes (preferred)"), `edit`, `delete`, `write_file`,
  `remove_file`. Skills are "lessons, not logs": no PR numbers, dates, or quoted chat.
- Review: with `skills.write_approval: true`, every write is staged under
  `~/.hermes/pending/skills/`. Commands: `/skills pending`, `/skills diff <id>`,
  `/skills approve <id>`, `/skills reject <id>`. Default is `false` (write freely).
- Linter: advisory only. Warns on `incident-log-shape` and `references-sprawl` (over 60 files).
  `guard_agent_created` scans agent-written skills for dangerous keyword patterns.
- No automatic test of a skill. Trust comes from the human diff review and from use.

### What "self-improving" means in Hermes

- A background review fork: "Post-turn memory/skill self-improvement review fork. Runs after a
  turn when the nudge intervals fire; writes skills/memories in a daemon thread." Config
  `background_review.enabled: true`. `/refine` runs it by hand.
- The curator: "a background maintenance pass for agent-created skills". It counts views, uses
  and patches per skill and moves unused skills `active -> stale -> archived`. Defaults:
  `interval_hours: 168`, `min_idle_hours: 2`, `stale_after_days: 30`, `archive_after_days: 90`,
  `consolidate: false`. It cannot create skills. Its writes need no approval; they are reversible
  through snapshots and an audit ledger.
- So "self-healing" is three loops: a nudge to save memory, a nudge to save or patch a skill,
  and a slow pass that archives what nobody uses. None of them rewrites decisions on its own.

## 2. Other bounded memory designs

### Claude Code auto memory
Source: https://code.claude.com/docs/en/memory

- Per repository directory `~/.claude/projects/<project>/memory/`. `MEMORY.md` is an index,
  "one line per memory". Each memory is a topic file (`user_role.md`, `feedback_testing.md`).
- Loaded per session: "The first 200 lines of `MEMORY.md`, or the first 25KB, whichever comes
  first." Topic files load on demand only.
- Bound: after a write, "If the file is near a limit, Claude Code reminds Claude to shorten it:
  keep one line per entry, move detail into topic files, and merge or drop stale entries. If the
  file is over a limit, the write still succeeds, but Claude Code returns an error telling Claude
  to rewrite the index, because everything past the limit is dropped on the next load."
- Frontmatter `type` (user, feedback, project, reference) and a `modified` timestamp show how
  current a fact is. CLAUDE.md guidance: "target under 200 lines".

### OpenAI Codex memories
Source: https://developers.openai.com/codex/memories (redirects to learn.chatgpt.com)

- `~/.codex/memories/` holds "summaries, durable entries, recent inputs, and supporting evidence
  from prior chats". Fixed set of markdown files.
- Written in the background, not in the turn: Codex "skips active or short-lived sessions,
  redacts secrets from generated memory fields, and updates memories in the background". It
  waits until a chat "has been idle long enough".
- Files are "generated state": inspect them, do not edit them by hand as the control surface.
  No published size numbers.

### Letta / MemGPT tiers
Sources: https://arxiv.org/abs/2310.08560 and https://docs.letta.com/guides/agents/memory-blocks/

- Main context: read-only system instructions, a fixed-size read-write "working context", and a
  FIFO message queue. External context: recall storage (message database, searchable) and
  archival storage (arbitrary text, searchable).
- In Letta a memory block has `label`, `description`, `value`, `limit` (characters). Blocks
  are "always visible - no retrieval needed". Tools: `memory_insert`, `memory_replace`,
  `memory_rethink`.
- Overflow is handled on the queue, not the block: at 70 percent of context a system warning is
  inserted; at 100 percent the queue "evicts a specific count of messages (e.g. 50% of the
  context window)" into a recursive summary. Evicted messages remain in recall storage.

### Generative agents reflection
Source: https://arxiv.org/abs/2304.03442

- Append-only memory stream. Retrieval score = recency + importance + relevance; recency decays
  by 0.995 per hour; importance is an LLM integer 1-10.
- Reflection trigger: "the sum of the importance scores for the latest events perceived by the
  agents exceeds a threshold (150)", about two or three times a day.
- Reflection method: take the 100 most recent records, generate 3 salient questions, then 5
  insights, each with pointers to its evidence: "Klaus Mueller is dedicated to his research on
  gentrification (because of 1, 2, 8, 15)". Reflections go back into the stream.
- The useful part for us: a consolidated statement keeps citations to the raw entries it came
  from. The reason survives the rewrite.

### Common pattern across all four
- A small always-loaded index with a hard size rule. Detail lives in files that load on demand.
- Bound checks run at write time, and the tool tells the agent to shorten instead of dropping.
- History is never deleted. It moves to a searchable store (SQLite, topic files, recall storage).

## 3. Options for `.factory/memory.md`

Every option keeps the rule "write a decision the moment it is made". They differ in what a
session must read.

### A. Hard cap plus dated archive
- Size rule: `memory.md` stays under 120 lines. `./factory memory check` (or the stop hook)
  warns at 100 and fails at 120.
- Consolidation rule: when the cap is reached, move the oldest decisions that a newer decision
  supersedes into `.factory/memory/archive-YYYY-MM.md`, verbatim. A superseding line keeps a
  pointer: "(replaces 2026-08-19 entry, see archive-2026-08.md)".
- Cost: low. One check, one move. No rewriting of text.
- Risk: the cap fills with still-live decisions and the agent archives something that is still
  true. The move is verbatim, so nothing is lost, but a session no longer sees it.

### B. Periodic consolidation pass
- Size rule: same cap. Consolidation rule: at a milestone end, an agent rewrites related
  decisions into one current statement with a date and the reasons merged.
- Cost: one LLM pass per milestone. Risk: the highest of the four. A rewritten decision can lose
  its reason or drift from what the user said. Generative agents avoid this by citing the source
  entries; Hermes avoids it by not doing it at all ("does not auto-compact").

### C. Current vs history split
- Two files. `memory.md` holds only decisions that are true today, one line each, dated.
  `memory-history.md` is append-only and holds every decision as written, including the ones
  that were later reversed.
- Size rule: `memory.md` under 120 lines. History has no cap and is never loaded at start.
- Consolidation rule: when a new decision changes an old one, the agent edits the old line in
  `memory.md` to the new state and appends both the old and the new text to history. No pass runs
  on a timer; the file is corrected at the moment a decision changes, which is already the rule.
- Cost: one extra append per changed decision. Risk: the agent edits the current line and forgets
  the history append. A git pre-commit check that history grew when memory.md lines were removed
  closes that hole.

### D. One-line index with details elsewhere (Claude Code shape)
- `memory.md` is an index: one line per decision with date, title, and a link to
  `.factory/memory/<slug>.md` that holds the full reason and the quote from the user.
- Size rule: 200 lines or 25 KB, checked at write time as Claude Code does. Detail files load
  only when a ticket touches that area.
- Cost: two files per decision, more discipline. Risk: agents skip the detail file and act on the
  title alone. Today many decisions are three sentences, which fit on an index line, so most
  detail files would be empty.

### Where the current file stands
- 394 lines, 4 decisions dated 2026-09-05 alone, several superseding earlier ones in prose
  ("This supersedes the app-first review proposal below"). Option C turns that prose into a file
  edit. The `# Try it yourself` section is already a current-facts section and fits C unchanged.

## 4. Skill creation from experience in this harness

When to create a skill:
- The same fix or workflow was done twice in different tickets, or once with more than about 15
  tool calls after an error, dead end, or user correction (Hermes uses the same three triggers
  and a nudge every 15 tool iterations).
- The procedure is not derivable from the code and is not already in `AGENTS.md`.
- It is a lesson, not a log: no ticket ids, dates, or quoted chat in the body.

Trigger rule an agent can apply alone:
- At `ticket move <id> done`, the agent answers one question in the ticket: "Did this ticket
  repeat a procedure from another ticket or recover from a dead end?" If yes, it writes
  `.claude/skills/<name>/SKILL.md` with `status: proposed` in frontmatter and a "Learned from"
  line that names the tickets. The stop hook can print this question at `done`, as it prints
  boundary reminders today.
- `.factory/state/pending-skills.md` lists proposals, one line each, until a person acts.

How a person reviews it before it is trusted:
- A proposed skill is not listed in `AGENTS.md` and is not loaded by default. The user reads the
  diff (as Hermes `/skills diff`), then either adds it to the `## Skills` list, which is the
  approval, or deletes the folder, which is the rejection.
- Before approval the skill gets one run: an agent follows it on a fresh ticket of the same kind
  and reports whether it held. Hermes has no test step; this is the one thing worth adding.
- Every 90 days an agent lists skills with no use in ticket notes and proposes archive, as the
  Hermes curator does at `archive_after_days: 90`. Archive means move, not delete.

## Recommendation

Adopt option C: `memory.md` holds only decisions that are true today, one dated line each,
capped at 120 lines and checked by `./factory` at write time, with an append-only
`memory-history.md` that is never loaded at session start and keeps every original text.
When a decision changes, the agent edits the current line in place and appends old and new to
history in the same commit, so a reason is never rewritten, only moved.
Do not run a timed consolidation pass: Hermes refuses to auto-compact for the same reason, and
the one design that rewrites safely (generative agents) does so only with citations to sources.
For skills, the rule is: at `done`, if the ticket repeated a procedure from another ticket or
recovered from a dead end, write `.claude/skills/<name>/SKILL.md` marked `status: proposed`
with a "Learned from" line, and list it in `.factory/state/pending-skills.md`.
A proposed skill becomes trusted only when a person adds it to the `## Skills` list in
`AGENTS.md` after one agent has followed it on a fresh ticket and reported that it held.
