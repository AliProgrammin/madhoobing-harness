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
// session open indefinitely and the user never gets a turn back. Claude Code force-
// overrides any Stop hook after 8 consecutive continuations, so the ceiling sits
// below 8 - the polite hand-back must print before the forced one.
const MAX_CONTINUATIONS = 6;

// How many stops in a row may pass silently on background work before an unmoved
// board earns one quiet mention.
const BG_STOPS_BEFORE_NOTE = 3;

// The transcript scan only needs the recent commands, and a long session's file can
// be large, so only this much of its tail is read.
const TRANSCRIPT_TAIL_BYTES = 256 * 1024;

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

// stop_hook_active means a continuation this hook asked for is already running.
// Blocking again unconditionally would stack continuations and loop, so this used to
// let every such stop pass - which handed the agent a free second stop: end the turn,
// get pushed, do a little, end again, unchallenged. The fuse against the loop is the
// continuation budget below, not this flag, so the flag now only suppresses the
// *duplicate* push. It is checked once the board is read: a stop that left the board
// where the last push found it is still refused.
const inContinuation = Boolean(input.stop_hook_active);

// Never hold a subagent open. A verification subagent finishing its brief must be
// able to return, or verify deadlocks. agent_id alone: agent_type also marks a session
// started with --agent, and that session's main thread still owns its board.
if (input.agent_id) allowStop();

// A session that never took work is not abandoning any. Questions and read-only looks
// end when they end - another session may hold the same board. Only a session that ran
// `next` or moved a ticket has a loop to be held to. The agreement's own text contains
// those words, so only commands the session actually ran count: tool calls in the
// transcript, never message prose.
try {
  const fd = fs.openSync(input.transcript_path, "r");
  const size = fs.fstatSync(fd).size;
  const len = Math.min(size, TRANSCRIPT_TAIL_BYTES);
  const buf = Buffer.alloc(len);
  fs.readSync(fd, buf, 0, len, size - len);
  fs.closeSync(fd);
  const lines = buf.toString("utf8").split("\n");
  let tookWork = false;
  for (const line of lines) {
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
      if (/(?:factory|cli)(?:\.mjs)?["']? +(next|ticket +move)/.test(cmd)) {
        tookWork = true;
        break;
      }
    }
    if (tookWork) break;
  }
  if (!tookWork) allowStop();
} catch {
  allowStop();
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
if (!root) allowStop();

const cli = path.join(root, ".factory", "cli.mjs");
if (!fs.existsSync(cli)) allowStop();

// The user's stop wins over the board, every time. `factory pause` writes this file
// and the next `factory next` clears it - the loop stays quiet in between.
if (fs.existsSync(path.join(root, ".factory", "state", "hook-pause"))) allowStop();

// Runtime scratch belongs to the harness, not to Claude Code's own directory.
const stateDir = path.join(root, ".factory", "state");
const session = input.session_id || "session";
const counter = path.join(stateDir, `keep-going-${session}`);
const spoken = path.join(stateDir, `keep-going-said-${session}`);
const boardSeen = path.join(stateDir, `keep-going-board-${session}`);
const bgStops = path.join(stateDir, `keep-going-bg-${session}`);

// The budget is a fuse against a stuck agent, not a ceiling on a big build. Progress
// resets it: a push that moved the board was a push that worked, and only pushes that
// move nothing count toward the cut-off. The board's shape is its files. todo is left
// out on purpose - filing a ticket is planning, not movement, so new tickets do not
// reset the fuse.
const boardFiles = {};
for (const status of ["in-progress", "in-review", "done"]) {
  const dir = path.join(root, ".factory", "tickets", status);
  try {
    boardFiles[status] = fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort();
  } catch {
    boardFiles[status] = [];
  }
}
const signature = Object.entries(boardFiles)
  .map(([status, files]) => status + ":" + files.join(","))
  .join("|");

let lastSignature = "";
try {
  lastSignature = fs.readFileSync(boardSeen, "utf8");
} catch {}
const boardMoved = signature !== lastSignature;
if (boardMoved) {
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(boardSeen, signature);
  fs.rmSync(counter, { force: true });
  fs.rmSync(bgStops, { force: true });
}

// Inside a continuation this hook asked for, a stop that moved the board is progress
// and gets to end its turn. A stop that moved nothing is the same stop again, so the
// push stands. Without this the budget below could never be spent on a real stall.
if (inContinuation && boardMoved) allowStop();

// Speak when the situation has changed since the last thing said, and stay quiet while
// it holds. The store is a small per-session map of keys already said, so situations
// that alternate are each said exactly once.
sayOnce = (key, text) => {
  let said = {};
  try {
    said = JSON.parse(fs.readFileSync(spoken, "utf8")) || {};
  } catch {}
  if (said[key]) allowStop();
  said[key] = true;
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(spoken, JSON.stringify(said));
  speak(text);
};

// A turn that ends while background work runs is a pause, not a stop: the task's own
// report is the wake-up, and waking the agent here buys a status message and nothing
// else. So these stops pass silently - except when the board has open work and has not
// moved across several of them in a row, which earns one quiet mention. The board's
// shape above is a folder listing, so this path never spawns the CLI.
if (Array.isArray(input.background_tasks) && input.background_tasks.length) {
  let stops = 0;
  try {
    stops = Number(fs.readFileSync(bgStops, "utf8")) || 0;
  } catch {}
  stops += 1;
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(bgStops, String(stops));
  const openWork = boardFiles["in-progress"].length + boardFiles["in-review"].length;
  if (stops >= BG_STOPS_BEFORE_NOTE && openWork) {
    sayOnce(
      `bg:${signature}`,
      "Claude reports background tasks still running. This runtime pause is not task completion. Resume the same goal when the result arrives, collect it, verify it, and move its ticket before the final reply.",
    );
  }
  allowStop();
}
// A stop with no background work breaks the run this counter measures.
fs.rmSync(bgStops, { force: true });

// --peek is the read-only look: plain `next` clears a pause, and this hook must never
// resume a loop the user paused. An older vendored CLI does not know the flag, so a
// failure retries without it - the pause file was already checked above.
const opts = { cwd: root, encoding: "utf8", timeout: 10_000 };
let run = spawnSync(process.execPath, [cli, "next", "--json", "--peek"], opts);
if (run.status !== 0) run = spawnSync(process.execPath, [cli, "next", "--json"], opts);
if (run.status !== 0 || !run.stdout) allowStop();

let next;
try {
  next = JSON.parse(run.stdout);
} catch {
  allowStop();
}

// Anything other than work to do is a legitimate place to stop: an empty board needs
// the user, and a blocked board cannot progress.
if (next.action !== "implement") {
  fs.rmSync(counter, { force: true });
  fs.rmSync(spoken, { force: true });
  allowStop();
}

// The review gates are a per-project switch (the review-gates skill), and they decide
// who in-review waits for. With them on, a ticket may genuinely be parked for the user,
// so the nudge is said once and then held. With them off, nothing on the board waits on
// the user: in-review is work this agent finishes - verify it and move it to done - so
// it is pushed like any other work. in-progress is different either way: a delegated
// agent is building it, and the background_tasks check above already covers that wait.
const gates = fs.existsSync(path.join(root, ".claude", "skills", "review-gates"));
if (next.status === "in-progress" || (next.status === "in-review" && gates)) {
  fs.rmSync(counter, { force: true });
  sayOnce(
    `${next.item}:${next.status}`,
    `${next.item} is in ${next.status} and still open. If it belongs to this goal, collect any owned job with the runtime wait or result tool, then finish its checks and review. An in-progress status alone does not prove a background job will resume you.`,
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
    `${MAX_CONTINUATIONS} automatic continuations are spent. This hook will not force another turn. The goal may still be unfinished: collect owned jobs and report the exact remaining state. ./factory next still returns ${next.item}.`,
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
      "AGENTS.md: finish the current goal and its owned jobs and reviews. Do not take unrelated board work. A milestone boundary does not require another approval.",
      `If this item belongs to the current goal: ${next.hint}`,
      "",
      gates
        ? "The legitimate task stops: the goal is verified, an unapproved plan or review gate needs the user, or every remaining item has a real recorded external blocker. A running child or render still needs its result collected and reviewed."
        : "The legitimate task stops: the goal is verified, a plan awaits approval, or every remaining item has a real recorded external blocker. A running child or render still needs its result collected and reviewed.",
      "",
      `If ${next.item} genuinely needs something only the user can give - a credential, an account, a product decision - that is not a reason to write it in a message and stop. Record it where this hook reads it: ./factory ticket wait ${next.item} "<what you need>". Then next skips that ticket. Finish all other required work and collect owned jobs before ending the task.`,
    ].join("\n"),
  }) + "\n",
);
process.exit(0);
