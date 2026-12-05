#!/usr/bin/env node
// Single Stop hook entry point for Claude Code. Reads stdin once, runs the stop decision
// (claude.mjs), commits dirty board files (board-commit.mjs), checks boundary verification
// reminders (verify-reminder.mjs), and merges any outputs into one valid Stop hook JSON.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runClaudeStop } from "./claude.mjs";
import { runBoardCommit } from "./board-commit.mjs";
import { runVerifyReminder } from "./verify-reminder.mjs";

function isMain(metaUrl) {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(fileURLToPath(metaUrl)) === fs.realpathSync(path.resolve(process.argv[1]));
  } catch {
    return path.resolve(fileURLToPath(metaUrl)) === path.resolve(process.argv[1]);
  }
}

export function mergeStopOutputs(claudeOut, verifyText) {
  const note = typeof verifyText === "string" ? verifyText.trim() : "";
  if (!note) return claudeOut || null;
  if (!claudeOut || typeof claudeOut !== "object") {
    return { hookSpecificOutput: { hookEventName: "Stop", additionalContext: note } };
  }
  if (
    claudeOut.hookSpecificOutput &&
    typeof claudeOut.hookSpecificOutput.additionalContext === "string" &&
    claudeOut.hookSpecificOutput.additionalContext
  ) {
    return {
      ...claudeOut,
      hookSpecificOutput: {
        ...claudeOut.hookSpecificOutput,
        hookEventName: claudeOut.hookSpecificOutput.hookEventName || "Stop",
        additionalContext: `${claudeOut.hookSpecificOutput.additionalContext}\n\n${note}`,
      },
    };
  }
  return {
    ...claudeOut,
    hookSpecificOutput: {
      ...(claudeOut.hookSpecificOutput || {}),
      hookEventName: "Stop",
      additionalContext: note,
    },
  };
}

export function runStopRunner(input) {
  if (!input || typeof input !== "object") return null;
  if (input.cursor_version) return null;

  if (input.hook_event_name === "StopFailure") {
    try {
      runClaudeStop(input);
    } catch {}
    return null;
  }

  let claudeOut = null;
  try {
    claudeOut = runClaudeStop(input);
  } catch {}

  try {
    runBoardCommit(input);
  } catch {}

  let verifyText = "";
  try {
    verifyText = runVerifyReminder(input) || "";
  } catch {}

  return mergeStopOutputs(claudeOut, verifyText);
}

if (isMain(import.meta.url)) {
  let input;
  try {
    input = JSON.parse(fs.readFileSync(0, "utf8"));
  } catch {
    process.exit(0);
  }
  const out = runStopRunner(input);
  if (out) process.stdout.write(JSON.stringify(out) + "\n");
  process.exit(0);
}
