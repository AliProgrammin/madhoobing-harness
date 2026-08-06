#!/usr/bin/env node
// Stop hook. The agent announcing "now starting M2" and then ending its turn is the
// single most common way work stalls, so this checks the board at the moment the turn
// would end and hands the next item back.
//
// It decides nothing about the project: it asks ./factory next and relays the answer.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

// Hard ceiling on continuations per session. Without it a Stop hook can hold a
// session open indefinitely and the user never gets a turn back.
const MAX_CONTINUATIONS = 25;

function allowStop() {
  process.exit(0);
}

// A Stop hook that writes anything at all wakes the agent again, additionalContext
// included: it is softer than decision:"block" but it is still a continuation. Saying
// the same thing every turn therefore loops forever, so anything said once is
// remembered and the repeat is silence.
let sayOnce = () => {};

function speak(text) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: "Stop", additionalContext: text },
    }) + "\n",
  );
  allowStop();
}

let input;
try {
  input = JSON.parse(fs.readFileSync(0, "utf8"));
} catch {
  allowStop();
}

// Never hold a subagent open. A verification subagent finishing its brief must be
// able to return, or verify deadlocks.
if (input.agent_id || input.agent_type) allowStop();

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
if (!root) allowStop();

const cli = path.join(root, ".factory", "cli.mjs");
if (!fs.existsSync(cli)) allowStop();

const run = spawnSync(process.execPath, [cli, "next", "--json"], {
  cwd: root,
  encoding: "utf8",
  timeout: 10_000,
});
if (run.status !== 0 || !run.stdout) allowStop();

let next;
try {
  next = JSON.parse(run.stdout);
} catch {
  allowStop();
}

// Runtime scratch belongs to the harness, not to Claude Code's own directory.
const stateDir = path.join(root, ".factory", "state");
const session = input.session_id || "session";
const counter = path.join(stateDir, `keep-going-${session}`);
const spoken = path.join(stateDir, `keep-going-said-${session}`);

// Speak when the situation has changed since the last thing said, and stay quiet while
// it holds. The key is the situation: same board, same ticket, same status - nothing
// new to say.
sayOnce = (key, text) => {
  let last = "";
  try {
    last = fs.readFileSync(spoken, "utf8");
  } catch {}
  if (last === key) allowStop();
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(spoken, key);
  speak(text);
};

// Anything other than work to do is a legitimate place to stop: an empty board needs
// the user, and a blocked board cannot progress.
if (next.action !== "implement") {
  fs.rmSync(counter, { force: true });
  fs.rmSync(spoken, { force: true });
  allowStop();
}

// Work already in flight is not work being abandoned. A ticket sits in in-progress
// while a delegated agent builds it, and in in-review while the user looks at it, and
// the turn ends so that result can wake the agent. Nudging here asks for work already
// taken, which it can answer only by waiting, so it gets said once and then held.
if (next.status !== "todo") {
  fs.rmSync(counter, { force: true });
  sayOnce(
    `${next.item}:${next.status}`,
    `${next.item} is in ${next.status} and still open. Pick it back up when whatever you are waiting on reports, and carry it to done.`,
  );
}

let count = 0;
try {
  count = Number(fs.readFileSync(counter, "utf8")) || 0;
} catch {}

if (count >= MAX_CONTINUATIONS) {
  // Deliberately leave the counter in place. Clearing it here would restart the
  // budget on the very next turn, so the session would keep being held open with a
  // single release every MAX turns. Once spent, it stays spent until the board
  // drains, which is the only legitimate reset.
  sayOnce(
    `spent:${next.item}`,
    `${MAX_CONTINUATIONS} continuations this session and the board still has work. Stopping to hand control back. ./factory next still returns ${next.item}.`,
  );
}

fs.mkdirSync(path.dirname(counter), { recursive: true });
fs.writeFileSync(counter, String(count + 1));

process.stdout.write(
  JSON.stringify({
    decision: "block",
    reason: [
      `The board still has unblocked work: ${next.item}${next.title ? ` - ${next.title}` : ""}.`,
      next.reason,
      "",
      "AGENTS.md: keep going while next returns an item, and a milestone boundary is not a checkpoint to ask at.",
      `Take it now: ${next.hint}`,
      "",
      "Stop only for a gate in AGENTS.md: destructive or irreversible actions, anything external-facing or security-sensitive, or a decision about what the product should be. Saying so plainly is a valid stop; announcing the next item and then ending the turn is not.",
    ].join("\n"),
  }) + "\n",
);
process.exit(0);
