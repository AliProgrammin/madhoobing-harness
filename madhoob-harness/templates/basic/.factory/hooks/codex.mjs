#!/usr/bin/env node
// Codex's Stop hook: the adapter between Codex's payload and the engine's decision. It reads
// the Stop payload, answers the engine's questions from it, and writes the decision in the
// shape Codex reads. Everything about the board lives in engine.mjs.
//
// Two things about this host fail quietly, and both are in AGENTS.md: an untrusted hook does
// not fire at all, and a Stop hook that keeps blocking can trap Codex with no host-side cap
// (openai/codex#37937). The budget below is the only guard against the second.
import fs from "node:fs";
import { decide, findRoot } from "./engine.mjs";
import { lavishDecision } from "./codex-lavish.mjs";

// Codex has no cap of its own on continuations, so this budget is load-bearing here, not a
// politeness before a forced hand-back.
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

// Did this session run `next` or move a ticket? Codex's rollout transcript records every
// executed command as an item_completed event whose item is a CommandExecution carrying the
// argv it ran. Only those count - never message prose, which quotes the same words.
function tookWork(transcriptPath) {
  try {
    const fd = fs.openSync(transcriptPath, "r");
    const size = fs.fstatSync(fd).size;
    const len = Math.min(size, TRANSCRIPT_TAIL_BYTES);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, size - len);
    fs.closeSync(fd);
    for (const line of buf.toString("utf8").split("\n")) {
      if (!line.includes("CommandExecution") || !line.includes("factory")) continue;
      let entry;
      try {
        entry = JSON.parse(line);
      } catch {
        continue;
      }
      const item = entry?.payload?.item;
      if (item?.type !== "CommandExecution") continue;
      const cmd = Array.isArray(item.command) ? item.command.join(" ") : String(item.command || "");
      // ./factory, factory.mjs, or the vendored .factory/cli.mjs, quoted or not.
      if (/(?:factory|cli)(?:\.mjs)?["']? +(next|ticket +move)/.test(cmd)) return true;
    }
  } catch {}
  return false;
}

const decision = decide({
  ownedWait: await lavishDecision(input, findRoot(input.cwd)),
  inContinuation: Boolean(input.stop_hook_active),
  // Codex raises SubagentStop for a subagent's end, never Stop, so a Stop here is the main
  // thread's and never a child's. Recorded rather than assumed: if that changes, a subagent
  // could be held open here.
  isSubagent: false,
  sessionId: input.session_id,
  cwd: input.cwd,
  tookWork: tookWork(input.transcript_path),
  // Codex's Stop payload carries no list of background jobs, so the engine never sees one on
  // this host. A wait on an owned job is the agreement's rule here, not the hook's.
  backgroundBusy: false,
  maxContinuations: MAX_CONTINUATIONS,
});

// Codex accepts only the keys its schema names and rejects the rest, so a soft note goes out
// as systemMessage and never as hookSpecificOutput.
if (decision.kind === "say") {
  process.stdout.write(JSON.stringify({ systemMessage: decision.text }) + "\n");
} else if (decision.kind === "push") {
  process.stdout.write(JSON.stringify({ decision: "block", reason: decision.reason }) + "\n");
}
process.exit(0);
