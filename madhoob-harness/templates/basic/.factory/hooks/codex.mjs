#!/usr/bin/env node
// Codex's Stop hook: the adapter between Codex's payload and the engine's decision. It reads
// the Stop payload, answers the engine's questions from it, and writes the decision in the
// shape Codex reads. Everything about the board lives in engine.mjs.
//
// Two things about this host fail quietly, and both are in AGENTS.md: an untrusted hook does
// not fire at all, and a Stop hook that keeps blocking can trap Codex with no host-side cap
// (openai/codex#37937). The budget below is the only guard against the second.
import fs from "node:fs";
import { beat, decide, findRoot, markLimited, ranWork, scanLines } from "./engine.mjs";

// Codex has no cap of its own on continuations, so this budget is load-bearing here, not a
// politeness before a forced hand-back.
const MAX_CONTINUATIONS = 6;

let input;
try {
  input = JSON.parse(fs.readFileSync(0, "utf8"));
} catch {
  process.exit(0);
}
if (!input || typeof input !== "object" || typeof (input.cwd ?? "") !== "string") process.exit(0);

// Read Codex's rollout transcript in one pass:
// 1. Whether this session ran `next` or moved a ticket (executed CommandExecution items only,
//    never message prose, which quotes the same words).
// 2. The latest account rate-limit snapshot from token_count lines. When the latest one says a
//    limit was reached, this session cannot work until the reset: its tickets go free at once,
//    and the stop is allowed, because a push into a limited session only fails again.
function readTranscript(transcriptPath) {
  let tookWork = false;
  let limits = null;
  scanLines(transcriptPath, (line) => {
    const checkWork = !tookWork && line.includes("CommandExecution") && line.includes("factory");
    const checkLimits = line.includes('"token_count"');
    if (!checkWork && !checkLimits) return;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      return;
    }
    if (checkWork) {
      const item = entry?.payload?.item;
      if (item?.type === "CommandExecution") {
        const cmd = Array.isArray(item.command) ? item.command.join(" ") : String(item.command || "");
        // ./factory, factory.mjs, or the vendored .factory/cli.mjs, quoted or not.
        if (ranWork(cmd)) tookWork = true;
      }
    }
    if (checkLimits) {
      const rl = entry?.payload?.rate_limits;
      if (rl) limits = rl;
    }
  });
  return { tookWork, limits };
}

// Codex runs no hook of ours on a tool call, so a stop is where this session says it is alive.
// A turn longer than 30 minutes with no factory command in it can still lose its ticket.
beat(findRoot(input.cwd), input.session_id);

const { tookWork, limits } = readTranscript(input.transcript_path);
if (limits?.rate_limit_reached_type) {
  const full = [limits.primary, limits.secondary].filter((w) => w && Number(w.used_percent) >= 100 && w.resets_at);
  const until = full.length ? Math.max(...full.map((w) => Number(w.resets_at))) : undefined;
  markLimited(input.cwd, input.session_id, { until, note: input.last_assistant_message });
  process.exit(0);
}

const decision = decide({
  // Codex raises SubagentStop for a subagent's end, never Stop, so a Stop here is the main
  // thread's and never a child's. Recorded rather than assumed: if that changes, a subagent
  // could be held open here.
  isSubagent: false,
  sessionId: input.session_id,
  cwd: input.cwd,
  tookWork,
  // Codex's Stop payload carries no list of background jobs, so the engine never sees one on
  // this host. A wait on an owned job is the agreement's rule here, not the hook's.
  maxContinuations: MAX_CONTINUATIONS,
});

// Codex accepts only the keys its schema names and rejects the rest, so a soft note goes out
// as systemMessage and never as hookSpecificOutput.
if (decision.kind === "say") {
  process.stdout.write(JSON.stringify({ systemMessage: decision.text }) + "\n");
} else if (decision.kind === "push") {
  process.stdout.write(JSON.stringify({ decision: "block", reason: decision.reason }) + "\n");
} else if (decision.status) {
  process.stdout.write(JSON.stringify({ systemMessage: decision.status }) + "\n");
}
process.exit(0);
