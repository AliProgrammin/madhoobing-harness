#!/usr/bin/env node
// Claude Code's Stop hook: the adapter between Claude Code's payload and the engine's
// decision. It reads the Stop payload, answers the engine's questions from it, and writes
// the decision in the shape Claude Code reads. Everything about the board lives in engine.mjs.
import fs from "node:fs";
import { decide } from "./engine.mjs";

// Hard ceiling on continuations per session. Without it a Stop hook can hold a session open
// indefinitely and the user never gets a turn back. Claude Code force-overrides any Stop hook
// after 8 consecutive continuations, so the ceiling sits below 8 - the polite hand-back must
// print before the forced one.
const MAX_CONTINUATIONS = 6;

// The transcript scan only needs the recent commands, and a long session's file can be
// large, so only this much of its tail is read.
const TRANSCRIPT_TAIL_BYTES = 256 * 1024;

let input;
try {
  input = JSON.parse(fs.readFileSync(0, "utf8"));
} catch {
  process.exit(0);
}

// Did this session run `next` or move a ticket? The agreement's own text contains those
// words, so only commands the session actually ran count: tool calls in Claude Code's
// transcript, never message prose.
function tookWork(transcriptPath) {
  try {
    const fd = fs.openSync(transcriptPath, "r");
    const size = fs.fstatSync(fd).size;
    const len = Math.min(size, TRANSCRIPT_TAIL_BYTES);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, size - len);
    fs.closeSync(fd);
    for (const line of buf.toString("utf8").split("\n")) {
      if (!line.includes('"tool_use"') || !line.includes("factory")) continue;
      let entry;
      try {
        entry = JSON.parse(line);
      } catch {
        continue;
      }
      const blocks = entry?.message?.content;
      if (!Array.isArray(blocks)) continue;
      for (const b of blocks) {
        const cmd = b?.type === "tool_use" ? String(b.input?.command || "") : "";
        // ./factory, factory.mjs, or the vendored .factory/cli.mjs, quoted or not.
        if (/(?:factory|cli)(?:\.mjs)?["']? +(next|ticket +move)/.test(cmd)) return true;
      }
    }
  } catch {}
  return false;
}

const decision = decide({
  // stop_hook_active means a continuation this hook asked for is already running. The fuse
  // against a loop is the engine's budget, so the flag only suppresses the duplicate push.
  inContinuation: Boolean(input.stop_hook_active),
  // agent_id alone: agent_type also marks a session started with --agent, and that session's
  // main thread still owns its board.
  isSubagent: Boolean(input.agent_id),
  sessionId: input.session_id,
  cwd: input.cwd,
  tookWork: tookWork(input.transcript_path),
  backgroundBusy: Array.isArray(input.background_tasks) && input.background_tasks.length > 0,
  maxContinuations: MAX_CONTINUATIONS,
});

// Claude Code's own wait flow: a background task reports back into the session when it ends,
// so a turn that ends while one runs is a pause, and the report is the wake-up. The engine's
// note about background work is host-neutral; on this host it is said in this host's terms.
const CLAUDE_BACKGROUND_NOTE =
  "Waiting on background work is right - its report is the wake-up. One note, said once: the board has open work and has not moved across the last few stops. When the next report lands, collect it, verify it, and check that its ticket moves too.";

// A Stop hook that writes anything at all wakes the agent again, additionalContext included:
// it is softer than decision:"block" but it is still a continuation.
if (decision.kind === "say") {
  const text = decision.key.startsWith("bg:") ? CLAUDE_BACKGROUND_NOTE : decision.text;
  process.stdout.write(
    JSON.stringify({ hookSpecificOutput: { hookEventName: "Stop", additionalContext: text } }) + "\n",
  );
} else if (decision.kind === "push") {
  process.stdout.write(JSON.stringify({ decision: "block", reason: decision.reason }) + "\n");
}
process.exit(0);
