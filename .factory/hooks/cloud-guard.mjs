#!/usr/bin/env node
// Claude Code PreToolUse adapter for the command guard. All policy lives in guard-engine.mjs.
//
// Claude Code's contract: stdin carries { tool_name, tool_input: { command }, cwd, ... }. To
// deny, print { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision:
// "deny", permissionDecisionReason } } and exit 0. No output means no decision.
import fs from "node:fs";
import { evaluateGuard } from "./guard-engine.mjs";

let input = {};
try {
  input = JSON.parse(fs.readFileSync(0, "utf8")) || {};
} catch {
  process.exit(0);
}

const result = evaluateGuard({
  cwd: input.cwd,
  sessionId: input.session_id,
  toolName: input.tool_name,
  command: input.tool_input?.command,
  transcriptPath: input.transcript_path,
});

if (!result.allowed) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: result.reason,
      },
    }) + "\n",
  );
}
process.exit(0);
