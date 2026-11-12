#!/usr/bin/env node
// Cursor's stop hook: the adapter between the payload of cursor-agent and the engine's decision.
// It reads the stop payload, answers the engine's questions from it, and writes the decision in
// the shape Cursor reads. Everything about the board lives in engine.mjs.
//
// Cursor has one channel back: followup_message, which Cursor sends as the next user message.
// There is no line for the user alone, so each thing this hook says costs a whole turn.
import fs from "node:fs";
import { beat, decide, findRoot, markLimited, scanLines } from "./engine.mjs";

// Cursor stops running a stop hook after loop_limit followups in a row, and .cursor/hooks.json
// sets it to Cursor's default of 5. The budget sits below it, so the hand-back is the last
// followup Cursor lets through, not a silent cut-off.
const LOOP_LIMIT = 5;
const MAX_CONTINUATIONS = LOOP_LIMIT - 1;

let input;
try {
  input = JSON.parse(fs.readFileSync(0, "utf8"));
} catch {
  process.exit(0);
}
if (!input || typeof input !== "object") process.exit(0);

// The stop payload has no cwd. Cursor runs a project hook in the workspace root.
const cwd = (Array.isArray(input.workspace_roots) && input.workspace_roots[0]) || process.cwd();
// The same id is CURSOR_CONVERSATION_ID in the shell of the session, so the CLI knows it too.
const session = input.session_id || input.conversation_id;

// Each factory command and each shell call (cloud-guard.mjs, from .claude/settings.json) also
// beats. A stop beats too, for a long turn with neither.
beat(findRoot(cwd), session);

// status is "completed", "aborted" or "error". An aborted turn is the user's stop. An error
// turn ignores the hook's answer, and the payload does not say which error it was: a usage
// limit is the one that keeps the session down, so the tickets go free at once.
if (input.status === "error") markLimited(cwd, session);
if (input.status !== "completed") process.exit(0);

// Did this session run `next` or move a ticket? Cursor's transcript records each tool call as a
// tool_use block, and a Shell call carries the command it ran. Only those count - never message
// prose, which quotes the same words. The whole transcript is read.
function tookWork(transcriptPath) {
  let took = false;
  scanLines(transcriptPath, (line) => {
    if (!line.includes('"tool_use"') || !line.includes("factory")) return false;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      return false;
    }
    const blocks = entry?.message?.content;
    if (!Array.isArray(blocks)) return false;
    took = blocks.some((b) => b?.type === "tool_use" && /(?:factory|cli)(?:\.mjs)?["']? +(next|ticket +(?:move|done))/.test(String(b.input?.command || "")));
    return took;
  });
  return took;
}

const decision = decide({
  // Cursor raises subagentStop for a subagent's end, never stop.
  isSubagent: false,
  sessionId: session,
  cwd,
  tookWork: tookWork(input.transcript_path),
  maxContinuations: MAX_CONTINUATIONS,
});

// A push is the next turn. Of the soft notes, only the hand-back is said: a spent budget must
// reach the agent, so it reports the state it leaves. The other notes and the waiting lines
// would each cost a turn to tell the agent what it can read on the board, so they are dropped.
const handBack = decision.kind === "say" && decision.key.startsWith("spent:");
let text = decision.kind === "push" || handBack ? decision.reason || decision.text : "";
// Progress resets the engine's budget, but Cursor counts each followup until a real user turn.
// When this followup is the last one Cursor lets through, it is the hand-back.
if (decision.kind === "push" && Number(input.loop_count) >= LOOP_LIMIT - 1) {
  text = `${text.split("\n")[0]}\nThis is the last automatic turn Cursor allows. The goal may still be unfinished: collect owned jobs and report the exact remaining state.`;
}
if (text) process.stdout.write(JSON.stringify({ followup_message: text }) + "\n");
process.exit(0);
