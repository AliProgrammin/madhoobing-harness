#!/usr/bin/env node
// Claude Code's Stop hook: the adapter between Claude Code's payload and the engine's
// decision. It reads the Stop payload, answers the engine's questions from it, and writes
// the decision in the shape Claude Code reads. Everything about the board lives in engine.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decide, markLimited, ranWork, scanLines } from "./engine.mjs";

// Hard ceiling on continuations per session. Without it a Stop hook can hold a session open
// indefinitely and the user never gets a turn back. Claude Code force-overrides any Stop hook
// after 8 consecutive continuations, so the ceiling sits below 8 - the polite hand-back must
// print before the forced one.
const MAX_CONTINUATIONS = 6;

// Claude Code's own limit on a background shell whose start names none.
const BACKGROUND_SHELL_TIMEOUT_MS = 30 * 60_000;

// background_tasks clips a shell command to this many characters.
const COMMAND_CLIP = 1000;

// Claude Code's own wait flow: a background task reports back into the session when it ends,
// so a turn that ends while one runs is a pause, and the report is the wake-up. The engine's
// note about background work is host-neutral; on this host it is said in this host's terms.
const CLAUDE_BACKGROUND_NOTE =
  "Waiting on background work is right - its report is the wake-up. One note, said once: the board has open work and has not moved across the last few stops. When the next report lands, collect it, verify it, and check that its ticket moves too.";

function isMain(metaUrl) {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(fileURLToPath(metaUrl)) === fs.realpathSync(path.resolve(process.argv[1]));
  } catch {
    return path.resolve(fileURLToPath(metaUrl)) === path.resolve(process.argv[1]);
  }
}

// Did this session run `next` or move a ticket? The agreement's own text contains those
// words, so only commands the session actually ran count: tool calls in Claude Code's
// transcript, never message prose. The same pass reads the timeout each background shell
// was started with. The whole transcript is read: an early `next` is still work taken.
function readTranscript(transcriptPath) {
  let tookWork = false;
  const timeouts = new Map();
  scanLines(transcriptPath, (line) => {
    if (!line.includes('"tool_use"') || !(line.includes("factory") || line.includes("run_in_background"))) return;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      return;
    }
    const blocks = entry?.message?.content;
    if (!Array.isArray(blocks)) return;
    for (const b of blocks) {
      const cmd = b?.type === "tool_use" ? String(b.input?.command || "") : "";
      // ./factory, factory.mjs, or the vendored .factory/cli.mjs, quoted or not.
      if (ranWork(cmd)) tookWork = true;
      if (b?.name === "Bash" && b.input?.run_in_background === true && cmd) {
        timeouts.set(cmd.slice(0, COMMAND_CLIP), Number(b.input.timeout) || BACKGROUND_SHELL_TIMEOUT_MS);
      }
    }
  });
  return { tookWork, timeouts };
}

export function runClaudeStop(input) {
  if (!input || typeof input !== "object") return null;

  // cursor-agent also runs the hooks in .claude/settings.json, and it adds cursor_version to each
  // payload. Cursor's own adapter, cursor.mjs, answers its stop. A second answer from here would
  // spend the same budget twice.
  if (input.cursor_version) return null;

  // StopFailure with the matcher rate_limit: the session hit its usage limit. The transcript ends
  // in Claude Code's limit line, which carries the reset time as quotaLimits.resetsAt. The note
  // is the last text the agent wrote before it, so the next session knows where this one stopped.
  if (input.hook_event_name === "StopFailure") {
    let resetsAt;
    let said = "";
    scanLines(input.transcript_path, (line) => {
      if (!line.includes('"assistant"')) return;
      let entry;
      try {
        entry = JSON.parse(line);
      } catch {
        return;
      }
      if (entry.isApiErrorMessage) {
        if (entry.quotaLimits?.resetsAt) resetsAt = entry.quotaLimits.resetsAt;
        return;
      }
      const text = (Array.isArray(entry?.message?.content) ? entry.message.content : []).filter((b) => b?.type === "text").map((b) => b.text).join(" ");
      if (entry.type === "assistant" && text.trim()) said = text;
    });
    markLimited(input.cwd, input.session_id, { until: resetsAt, note: said });
    return null;
  }

  const transcript = readTranscript(input.transcript_path);
  const tasks = Array.isArray(input.background_tasks) ? input.background_tasks : [];

  const decision = decide({
    // agent_id alone: agent_type also marks a session started with --agent, and that session's
    // main thread still owns its board.
    isSubagent: Boolean(input.agent_id),
    sessionId: input.session_id,
    cwd: input.cwd,
    tookWork: transcript.tookWork,
    // A shell's timeout is the one it was started with. A subagent or a monitor states none,
    // so the engine's default applies.
    backgroundJobs: tasks.map((t) => ({
      id: String(t.id),
      description: t.description,
      command: t.command,
      shell: Boolean(t.command || t.type === "shell"),
      timeoutMs: t.command ? transcript.timeouts.get(String(t.command).slice(0, COMMAND_CLIP)) : undefined,
    })),
    maxContinuations: MAX_CONTINUATIONS,
  });

  // A Stop hook that writes anything at all wakes the agent again, additionalContext included:
  // it is softer than decision:"block" but it is still a continuation.
  if (decision.kind === "say") {
    const text = decision.key.startsWith("bg:") ? CLAUDE_BACKGROUND_NOTE : decision.text;
    return { hookSpecificOutput: { hookEventName: "Stop", additionalContext: text } };
  }
  if (decision.kind === "push") {
    return { decision: "block", reason: decision.reason };
  }
  if (decision.status) {
    // systemMessage is shown to the user and wakes nothing.
    return { systemMessage: decision.status };
  }
  return null;
}

if (isMain(import.meta.url)) {
  let input;
  try {
    input = JSON.parse(fs.readFileSync(0, "utf8"));
  } catch {
    process.exit(0);
  }
  const out = runClaudeStop(input);
  if (out) process.stdout.write(JSON.stringify(out) + "\n");
  process.exit(0);
}
