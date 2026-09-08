// The stop decision. When an agent's turn is about to end, this decides whether the turn may
// end, whether one quiet note is due, or whether the agent is pushed back into board work.
// The agent announcing "now starting M2" and then ending its turn is the single most common
// way work stalls, so the board is read at the moment the turn would end.
//
// It knows the board, the harness state files and the continuation budget. It knows nothing
// about the host that runs the agent: an adapter reads its host's payload into the input
// below, calls decide(), and writes the decision in its host's output shape.
//
//   input  { inContinuation, isSubagent, sessionId, cwd, tookWork, backgroundBusy,
//            maxContinuations }
//   output { kind: "allow" }
//          | { kind: "say", key, text }   // once per situation, soft
//          | { kind: "push", reason }     // hard, steers the next turn
//
// It decides nothing about the project: it asks ./factory next and relays the answer.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";

// How many stops in a row may pass silently on background work before an unmoved board
// earns one quiet mention.
const BG_STOPS_BEFORE_NOTE = 3;

const ALLOW = { kind: "allow" };

// The CLI is a node script. When this decision runs in node, the current runtime runs it. When
// a host imports it into its own single-file binary, process.execPath is that binary, and it
// would answer "unknown command". Anything that is not node or bun hands the CLI to the node
// on PATH.
export function jsRuntime(execPath = process.execPath) {
  const name = path.basename(execPath).toLowerCase();
  return /^(node|bun)(\.exe)?$/.test(name) ? execPath : "node";
}

export function findRoot(from) {
  let dir = path.resolve(from || process.cwd());
  for (;;) {
    if (fs.existsSync(path.join(dir, ".factory", "tickets", "todo"))) return dir;
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

export function decide(input) {
  // Anything said at all wakes the agent again: a soft note is softer than a push, but it is
  // still a continuation. Saying the same thing every turn therefore loops forever, so
  // anything said once is remembered and the repeat is silence.
  const inContinuation = Boolean(input.inContinuation);
  const maxContinuations = Number(input.maxContinuations) || 6;

  // Never hold a subagent open. A verification subagent finishing its brief must be able to
  // return, or verify deadlocks.
  if (input.isSubagent) return ALLOW;

  // A session that never took work is not abandoning any. Questions and read-only looks end
  // when they end - another session may hold the same board. Only a session that ran `next`
  // or moved a ticket has a loop to be held to. The adapter answers this from its host.
  if (!input.tookWork && !input.ownedWait) return ALLOW;

  const root = findRoot(input.cwd);
  if (!root && !input.waitStateDir) return ALLOW;
  if (root && !input.waitStateDir && !fs.existsSync(path.join(root, ".factory", "cli.mjs"))) return ALLOW;

  // The user's stop wins over the board, every time. `factory pause` writes this file and the
  // next `factory next` clears it - the loop stays quiet in between.
  if (root && fs.existsSync(path.join(root, ".factory", "state", "hook-pause"))) return ALLOW;

  // A host with no background wake path must collect its owned wait before Stop.
  // This is independent of board work: a plan review can precede every ticket.
  if (input.ownedWait) {
    const key = createHash("sha256").update(String(input.sessionId)).digest("hex");
    const file = path.join(input.waitStateDir || path.join(root, ".factory", "state"), `owned-wait-${key}.json`);
    let saved = {};
    try { saved = JSON.parse(fs.readFileSync(file, "utf8")); } catch {}
    const signature = input.ownedWait.signature;
    const count = saved.signature === signature ? Number(saved.count) || 0 : 0;
    // A fresh receipt resets the fuse. An unavailable handle cannot loop forever.
    if (count >= 3) return ALLOW;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ signature, count: count + 1 }));
    return { kind: "push", reason: input.ownedWait.reason };
  }

  if (!root || !input.tookWork) return ALLOW;
  const cli = path.join(root, ".factory", "cli.mjs");
  if (!fs.existsSync(cli)) return ALLOW;

  // Runtime scratch belongs to the harness, not to any host's own directory.
  const stateDir = path.join(root, ".factory", "state");
  const session = input.sessionId || "session";

  // A session that declared its goal finished (`factory goal done`) may end its turn while
  // the marker stands, and only that session: the board may still hold another goal's work.
  // A marker with no session name came from a host that gives its shell no session id, so it
  // stands for every unnamed session. Plain `next` by the session clears it.
  if (fs.existsSync(path.join(stateDir, `goal-done-${session}`)) || fs.existsSync(path.join(stateDir, "goal-done-session"))) return ALLOW;
  const counter = path.join(stateDir, `keep-going-${session}`);
  const spoken = path.join(stateDir, `keep-going-said-${session}`);
  const boardSeen = path.join(stateDir, `keep-going-board-${session}`);
  const bgStops = path.join(stateDir, `keep-going-bg-${session}`);

  // The budget is a fuse against a stuck agent, not a ceiling on a big build. Progress resets
  // it: a push that moved the board was a push that worked, and only pushes that move nothing
  // count toward the cut-off. The board's shape is its files. todo is left out on purpose -
  // filing a ticket is planning, not movement, so new tickets do not reset the fuse.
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

  // Inside a continuation this decision asked for, a stop that moved the board is progress
  // and gets to end its turn. A stop that moved nothing is the same stop again, so the push
  // stands. Without this the budget below could never be spent on a real stall.
  if (inContinuation && boardMoved) return ALLOW;

  // Speak when the situation has changed since the last thing said, and stay quiet while it
  // holds. The store is a small per-session map of keys already said, so situations that
  // alternate are each said exactly once.
  const sayOnce = (key, text) => {
    let said = {};
    try {
      said = JSON.parse(fs.readFileSync(spoken, "utf8")) || {};
    } catch {}
    if (said[key]) return ALLOW;
    said[key] = true;
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(spoken, JSON.stringify(said));
    return { kind: "say", key, text };
  };

  // A turn that ends while background work runs is a pause, not a stop: the job's own report
  // is the wake-up, and waking the agent here buys a status message and nothing else. So these
  // stops pass silently - except when the board has open work and has not moved across several
  // of them in a row, which earns one quiet mention. The board's shape above is a folder
  // listing, so this path never spawns the CLI.
  if (input.backgroundBusy) {
    let stops = 0;
    try {
      stops = Number(fs.readFileSync(bgStops, "utf8")) || 0;
    } catch {}
    stops += 1;
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(bgStops, String(stops));
    const openWork = boardFiles["in-progress"].length + boardFiles["in-review"].length;
    if (stops >= BG_STOPS_BEFORE_NOTE && openWork) {
      return sayOnce(
        `bg:${signature}`,
        "Background tasks are still running. This runtime pause is not task completion. Resume the same goal when the result arrives, collect it with the runtime's wait or result tool, verify it, and move its ticket before the final reply.",
      );
    }
    return ALLOW;
  }
  // A stop with no background work breaks the run this counter measures.
  fs.rmSync(bgStops, { force: true });

  // --peek is the read-only look: plain `next` clears a pause, and this decision must never
  // resume a loop the user paused. --session says who is asking, so a ticket another session
  // is building is walked past rather than nagged about. An older vendored CLI knows neither
  // flag, so a failure retries bare - the pause file was already checked above.
  const opts = { cwd: root, encoding: "utf8", timeout: 10_000 };
  const who = input.sessionId ? ["--session", String(input.sessionId)] : [];
  const node = jsRuntime();
  let run = spawnSync(node, [cli, "next", "--json", "--peek", ...who], opts);
  if (run.status !== 0) run = spawnSync(node, [cli, "next", "--json"], opts);
  if (run.status !== 0 || !run.stdout) return ALLOW;

  let next;
  try {
    next = JSON.parse(run.stdout);
  } catch {
    return ALLOW;
  }

  // Anything other than work to do is a legitimate place to stop: an empty board needs the
  // user, and a blocked board cannot progress.
  if (next.action !== "implement") {
    fs.rmSync(counter, { force: true });
    fs.rmSync(spoken, { force: true });
    return ALLOW;
  }

  // The review gates are a per-project switch (the review-gates skill), and they decide who
  // in-review waits for. With them on, a ticket may genuinely be parked for the user, so the
  // nudge is said once and then held. With them off, nothing on the board waits on the user:
  // in-review is work this agent finishes - verify it and move it to done - so it is pushed
  // like any other work. in-progress is different either way: a delegated agent is building
  // it, and the background check above already covers that wait.
  const gates = Boolean(next.reviewGates);
  if (next.status === "in-progress" || (next.status === "in-review" && gates)) {
    fs.rmSync(counter, { force: true });
    return sayOnce(
      `${next.item}:${next.status}`,
      `${next.item} is in ${next.status} and still open. If it belongs to this goal, collect any owned job with the runtime wait or result tool, then finish its checks and review. An in-progress status alone does not prove a background job will resume you.`,
    );
  }

  let count = 0;
  try {
    count = Number(fs.readFileSync(counter, "utf8")) || 0;
  } catch {}

  if (count >= maxContinuations) {
    // Deliberately leave the counter in place. Clearing it here would restart the budget on
    // the very next turn, so the session would keep being held open with a single release
    // every MAX turns. Once spent, it stays spent until the board drains, which is the only
    // legitimate reset.
    return sayOnce(
      `spent:${next.item}`,
      `${maxContinuations} automatic continuations are spent. This hook will not force another turn. The goal may still be unfinished: collect owned jobs and report the exact remaining state. ./factory next still returns ${next.item}.`,
    );
  }

  fs.mkdirSync(path.dirname(counter), { recursive: true });
  fs.writeFileSync(counter, String(count + 1));

  return {
    kind: "push",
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
      "",
      `If the current goal is finished and ${next.item} belongs to another goal, say so where this hook reads it: ./factory goal done "<what you finished>". Then report what you finished and stop. ./factory pause is the user's stop, not an answer to this push.`,
    ].join("\n"),
  };
}
