#!/usr/bin/env node
// Codex PreToolUse adapter for the command guard. All policy lives in guard-engine.mjs.
import fs from "node:fs";
import { evaluateGuard } from "./guard-engine.mjs";

let input = {};
try {
  input = JSON.parse(fs.readFileSync(0, "utf8")) || {};
} catch {
  process.exit(0);
}
if (!input || typeof input !== "object") process.exit(0);

const result = evaluateGuard({
  cwd: input.cwd,
  sessionId: input.session_id,
  toolName: input.tool_name,
  command: input.tool_input?.command ?? input.tool_input?.cmd,
  transcriptPath: input.transcript_path,
});

if (!result.allowed) {
  process.stdout.write(
    JSON.stringify({
      decision: "block",
      reason: result.reason,
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: result.reason,
      },
    }) + "\n",
  );
}
process.exit(0);
