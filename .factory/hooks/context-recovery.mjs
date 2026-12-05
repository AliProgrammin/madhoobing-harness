#!/usr/bin/env node
// Claude Code SessionStart adapter for compaction and page-rules recovery.
// All board reading and sizing live in recovery-engine.mjs; this file only wraps the
// returned text in Claude Code's SessionStart JSON envelope.
import fs from "node:fs";
import { buildRecoveryText } from "./recovery-engine.mjs";

let input = {};
try {
  input = JSON.parse(fs.readFileSync(0, "utf8")) || {};
} catch {
  // No payload is not a reason to stay silent: the board is worth printing either way.
}

const text = buildRecoveryText({
  cwd: input.cwd,
  source: input.source,
  sessionId: input.session_id,
});

if (text) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: text },
    }) + "\n",
  );
}
process.exit(0);
