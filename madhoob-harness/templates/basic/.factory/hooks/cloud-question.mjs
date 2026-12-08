#!/usr/bin/env node
// PreToolUse hook on AskUserQuestion. In cloud mode nobody is at the keyboard, so a question
// asked through the tool waits for ever. This refuses the tool, sends the question text out
// through the outbox so nothing is lost, and tells the agent to record it on its ticket with
// `factory ticket wait` and go on. In local mode it does nothing at all.
//
// Claude Code's contract: stdin carries { tool_name, tool_input, cwd, ... }. To deny, print
// { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny",
// permissionDecisionReason } } and exit 0. No output means no decision.
import fs from "node:fs";
import path from "node:path";

let input = {};
try {
  input = JSON.parse(fs.readFileSync(0, "utf8")) || {};
} catch {
  process.exit(0);
}

function findRoot(from) {
  let dir = path.resolve(from || process.cwd());
  for (;;) {
    if (fs.existsSync(path.join(dir, ".factory", "tickets", "todo"))) return dir;
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

const root = findRoot(input.cwd);
if (!root) process.exit(0);

// .factory/config, `key: value` a line. A missing file, or any mode but cloud, is local.
let mode = "local";
try {
  mode = fs.readFileSync(path.join(root, ".factory", "config"), "utf8").match(/^mode:[ \t]*(\S+)/m)?.[1] || "local";
} catch {}
if (mode !== "cloud") process.exit(0);

// The tool takes a list of questions; the text is what a person would have read.
const questions = Array.isArray(input.tool_input?.questions) ? input.tool_input.questions : [];
const text =
  questions.map((q) => String(q?.question || "").trim()).filter(Boolean).join(" ") ||
  JSON.stringify(input.tool_input || {});

// The ticket `next` last handed out is the best guess at which ticket the question belongs to.
let ticket = null;
try {
  ticket = JSON.parse(fs.readFileSync(path.join(root, ".factory", "state", "last-next"), "utf8")).item || null;
} catch {}

const outbox = path.join(root, ".factory", "state", "outbox.jsonl");
fs.mkdirSync(path.dirname(outbox), { recursive: true });
fs.appendFileSync(
  outbox,
  JSON.stringify({ kind: "question", to: "requester", ticket, text, at: new Date().toISOString() }) + "\n",
);

process.stdout.write(
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason:
        "Cloud mode: nobody is at the keyboard, so AskUserQuestion cannot be answered. " +
        "The question is already in .factory/state/outbox.jsonl. Record it on its ticket and go on " +
        `with the rest of the goal: ./factory ticket wait ${ticket || "<id>"} "<the question>" --to requester --needs <reason> --yes "<what occurs on yes>" --context "<what the work is, why it matters>" --recommend "<yes or no> - <why>"`,
    },
  }) + "\n",
);
process.exit(0);
