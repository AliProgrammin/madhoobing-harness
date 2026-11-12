# Marketing workspace

This overlay adds 50 MIT-licensed marketing skills to the basic Madhoob harness. It covers strategy, positioning, content, acquisition, conversion, retention, sales, measurement, and operations.

Open this folder in Codex, Claude Code, OpenCode, Cursor, or another agent. Ask: "Read AGENTS.md and run marketing-setup." Agents that do not discover `.claude/skills/` can read the file paths listed in AGENTS.md. Claude Code gets the same agreement through CLAUDE.md. Hooks depend on the host. Codex requires hook trust through `/hooks`. Cursor gets the shared instructions without a promised stop hook.

Run `marketing-setup` before the first task that needs product or audience facts. It creates `.agents/product-marketing.md` after the user provides the facts. Run `marketing-work` for each request. Use `marketing-operations` when the work includes spend, suppliers, events, public relations, sponsorships, or internal communications.

No company details are prefilled. Setup reads existing material when available and asks for the missing facts. It can start from conversation alone. No account or secret is required. Plans and reviews stay in the project and chat. Plannotator is not required.

The factory CLI needs Node.js 18 or later. Run `./factory help` for board commands. Company facts go in `.agents/product-marketing.md`, decisions in `.factory/memory.md`, plans in `plans/`, brand files in `brand/`, and campaign work in `campaigns/<name>/`. The agent creates these folders as needed.

The installed skills cover the full marketing function. Read only those relevant to the current goal. Connected execution needs the named provider, access, and authorized limits. Drafts do not count as published campaigns or measured results.

Use `marketing-tools` for Firecrawl or Higgsfield setup. The vendor pin and source update procedure are in `VENDOR.md`. For a workspace update, run `factory update <project>` from the source harness or use the app. A project's vendored CLI can run its board without the source template. Company-owned skills stay outside harness ownership and updates preserve company context.
