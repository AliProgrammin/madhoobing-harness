#!/usr/bin/env node
// Codex's Stop hook: the adapter between Codex's payload and the engine's decision. It reads
// the Stop payload, answers the engine's questions from it, and writes the decision in the
// shape Codex reads. Everything about the board lives in engine.mjs.
//
// Two things about this host fail quietly, and both are in AGENTS.md: an untrusted hook does
// not fire at all, and a Stop hook that keeps blocking can trap Codex with no host-side cap
// (openai/codex#37937). The budget below is the only guard against the second.
import fs from "node:fs";
import { beat, decide, findRoot, markLimited, scanLines } from "./engine.mjs";
import { lavishDecision } from "./codex-lavish.mjs";

// Codex has no cap of its own on continuations, so this budget is load-bearing here, not a
// politeness before a forced hand-back.
const MAX_CONTINUATIONS = 6;

let input;
try {
  input = JSON.parse(fs.readFileSync(0, "utf8"));
} catch {
  process.exit(0);
}

// Did this session run `next` or move a ticket? Codex's rollout transcript records every
// executed command as an item_completed event whose item is a CommandExecution carrying the
// argv it ran. Only those count - never message prose, which quotes the same words. The whole
// transcript is read: an early `next` is still work taken.
function tookWork(transcriptPath) {
  let took = false;
  scanLines(transcriptPath, (line) => {
    if (!line.includes("CommandExecution") || !line.includes("factory")) return false;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      return false;
    }
    const item = entry?.payload?.item;
    if (item?.type !== "CommandExecution") return false;
    const cmd = Array.isArray(item.command) ? item.command.join(" ") : String(item.command || "");
    // ./factory, factory.mjs, or the vendored .factory/cli.mjs, quoted or not.
    took = /(?:factory|cli)(?:\.mjs)?["']? +(next|ticket +move)/.test(cmd);
    return took;
  });
  return took;
}

// Codex runs no hook of ours on a tool call, so a stop is where this session says it is alive.
// A turn longer than 30 minutes with no factory command in it can still lose its ticket.
beat(findRoot(input.cwd), input.session_id);

// The session log records the account's limits on each token_count line. When the latest one
// says a limit was reached, this session cannot work until the reset: its tickets go free at
// once, and the stop is allowed, because a push into a limited session only fails again. The
// reset time is the latest resets_at of a window that is full.
let limits = null;
scanLines(input.transcript_path, (line) => {
  if (!line.includes('"token_count"')) return;
  try {
    const rl = JSON.parse(line)?.payload?.rate_limits;
    if (rl) limits = rl;
  } catch {}
});
if (limits?.rate_limit_reached_type) {
  const full = [limits.primary, limits.secondary].filter((w) => w && Number(w.used_percent) >= 100 && w.resets_at);
  const until = full.length ? Math.max(...full.map((w) => Number(w.resets_at))) : undefined;
  markLimited(input.cwd, input.session_id, { until, note: input.last_assistant_message });
  process.exit(0);
}

const decision = decide({
  ownedWait: await lavishDecision(input, findRoot(input.cwd)),
  // Codex raises SubagentStop for a subagent's end, never Stop, so a Stop here is the main
  // thread's and never a child's. Recorded rather than assumed: if that changes, a subagent
  // could be held open here.
  isSubagent: false,
  sessionId: input.session_id,
  cwd: input.cwd,
  tookWork: tookWork(input.transcript_path),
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
