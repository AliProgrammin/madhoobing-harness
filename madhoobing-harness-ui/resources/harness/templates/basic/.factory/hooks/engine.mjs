// The stop decision. When an agent's turn is about to end, this decides whether the turn may
// end, whether one quiet note is due, or whether the agent is pushed back into board work.
// The agent announcing "now starting M2" and then ending its turn is the single most common
// way work stalls, so the board is read at the moment the turn would end.
//
// It knows the board, the harness state files and the continuation budget. It knows nothing
// about the host that runs the agent: an adapter reads its host's payload into the input
// below, calls decide(), and writes the decision in its host's output shape.
//
//   input  { isSubagent, sessionId, cwd, tookWork, backgroundJobs: [{ id, description,
//            timeoutMs }], sharedGoalMarker, maxContinuations }
//   output { kind: "allow", status? }   // status: one line for the user, wakes no one
//          | { kind: "say", key, text }   // once per situation, soft
//          | { kind: "push", reason }     // hard, steers the next turn; a target climb is
//                                           // pushed once per new scored run
//
// It decides nothing about the project: it asks ./factory next and relays the answer.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { StringDecoder } from "node:string_decoder";

// How many stops in a row may pass silently on background work before an unmoved board
// earns one quiet mention.
const BG_STOPS_BEFORE_NOTE = 3;

// A background job whose start states no timeout gets this one. A job past its timeout may
// hang, and an agent that waits on it forever is the stall this decision exists to end.
const JOB_TIMEOUT_MS = 60 * 60_000;

const ALLOW = { kind: "allow" };

// The CLI is a node script. When this decision runs in node, the current runtime runs it. When
// a host imports it into its own single-file binary, process.execPath is that binary, and it
// would answer "unknown command". Anything that is not node or bun hands the CLI to the node
// on PATH.
export function jsRuntime(execPath = process.execPath) {
  const name = path.basename(execPath).toLowerCase();
  return /^(node|bun)(\.exe)?$/.test(name) ? execPath : "node";
}

// A session id names files under .factory/state, so it is one plain word by the CLI's own
// rule: no path separator, no `..`, no newline. Anything else is no id at all, and a hook
// given one writes nothing (verify-B032 F6).
export function safeSession(id) {
  const s = String(id ?? "");
  return /^[\w.:-]+$/.test(s) && !s.includes("..") ? s : "";
}

// A session proves it is alive by its heartbeat: `factory next` frees the ticket of a session
// with none for 30 minutes. Each factory command touches it, and so does each hook that runs
// while the session works, so a long build with no factory command keeps its ticket.
export function beat(root, id) {
  const session = safeSession(id);
  if (!root || !session) return;
  try {
    const file = path.join(root, ".factory", "state", "heartbeat", session);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, new Date().toISOString() + "\n");
  } catch {}
}

// An allowed stop that waits on something says so in one fixed line. It goes to the user
// only: it wakes no agent, so it may repeat on every such stop.
const waitLine = (what) => ({ kind: "allow", status: `Waiting on ${what}. No other action is needed.` });

// A session at its usage limit hands its tickets on at once: `factory session limited` frees
// them with a hand-off note. until is the reset time in epoch seconds, when the host says it.
// The note is the last thing the agent said, cut to one line.
export function markLimited(cwd, sessionId, { until, note } = {}) {
  const root = findRoot(cwd);
  const session = safeSession(sessionId);
  const cli = root && path.join(root, ".factory", "cli.mjs");
  if (!session || !cli || !fs.existsSync(cli)) return;
  const args = [cli, "session", "limited", "--session", session, "--json"];
  if (Number(until) > 0) args.push("--until", String(Math.floor(Number(until))));
  const said = String(note || "").replace(/\s+/g, " ").replace(/^[\s-]+/, "").slice(0, 300).trim();
  if (said) args.push("--note", said);
  spawnSync(jsRuntime(), args, { cwd: root, encoding: "utf8", timeout: 10_000 });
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

// Reads a file line by line, all of it, so one large tool output cannot push an earlier line
// out of view. visit returns true to stop early. A file that cannot be read has no lines.
export function scanLines(file, visit) {
  let fd;
  try {
    fd = fs.openSync(file, "r");
  } catch {
    return;
  }
  try {
    const decoder = new StringDecoder("utf8");
    const buf = Buffer.alloc(1 << 20);
    let rest = "";
    for (let n; (n = fs.readSync(fd, buf, 0, buf.length, null)) > 0; ) {
      const parts = decoder.write(buf.subarray(0, n)).split("\n");
      if (parts.length === 1) {
        rest += parts[0];
        continue;
      }
      if (visit(rest + parts[0])) return;
      for (let i = 1; i < parts.length - 1; i++) if (visit(parts[i])) return;
      rest = parts[parts.length - 1];
    }
    visit(rest + decoder.end());
  } finally {
    fs.closeSync(fd);
  }
}

export function decide(input) {
  // Anything said at all wakes the agent again: a soft note is softer than a push, but it is
  // still a continuation. Saying the same thing every turn therefore loops forever, so
  // anything said once is remembered and the repeat is silence.
  const maxContinuations = Number(input.maxContinuations) || 6;

  // Never hold a subagent open. A verification subagent finishing its brief must be able to
  // return, or verify deadlocks.
  if (input.isSubagent) return ALLOW;
  if (input.sessionId && !safeSession(input.sessionId)) return ALLOW;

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
    // A fresh receipt resets the fuse. An unavailable handle cannot loop forever. A wait with
    // one thing left to collect says so with tries.
    if (count >= (Number(input.ownedWait.tries) || 3)) return ALLOW;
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
  // A marker with no session name came from a host that gives its shell no session id. Only
  // such a host reads it, and says so with sharedGoalMarker; a named session never does.
  // Plain `next` by the session clears its marker.
  if (fs.existsSync(path.join(stateDir, `goal-done-${session}`))) return ALLOW;
  if (input.sharedGoalMarker && fs.existsSync(path.join(stateDir, "goal-done-session"))) return ALLOW;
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

  // A pushed turn that moved the board is progress, and progress resets the fuse above. It
  // is not a release: while `next` still returns work, the next stop is pushed again.

  // Speak when the situation has changed since the last thing said, and stay quiet while it
  // holds. The store is a small per-session map of keys already said, so situations that
  // alternate are each said exactly once.
  const sayOnce = (key, text, kind = "say") => {
    let said = {};
    try {
      said = JSON.parse(fs.readFileSync(spoken, "utf8")) || {};
    } catch {}
    if (said[key]) return ALLOW;
    said[key] = true;
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(spoken, JSON.stringify(said));
    return kind === "push" ? { kind: "push", reason: text } : { kind: "say", key, text };
  };

  // A turn that ends while background work runs is a pause, not a stop: the job's own report
  // is the wake-up, and waking the agent here buys a status message and nothing else. So these
  // stops pass silently - except when the board has open work and has not moved across several
  // of them in a row, which earns one quiet mention. The board's shape above is a folder
  // listing, so this path never spawns the CLI.
  //
  // A job is owned work with a timeout, though. Each job's clock starts the first time a stop
  // sees it. A job past its timeout may hang, so the agent is pushed to check it, and the push
  // restarts that job's clock: a slow job is checked once per timeout, never in a loop.
  const jobs = Array.isArray(input.backgroundJobs) ? input.backgroundJobs : [];
  const jobClock = path.join(stateDir, `keep-going-jobs-${session}`);
  if (jobs.length) {
    let seen = {};
    try {
      seen = JSON.parse(fs.readFileSync(jobClock, "utf8")) || {};
    } catch {}
    const now = Date.now();
    const clock = {};
    for (const job of jobs) clock[job.id] = Number(seen[job.id]) || now;
    const limit = (job) => Number(job.timeoutMs) || JOB_TIMEOUT_MS;
    const late = jobs.filter((job) => now - clock[job.id] >= limit(job));
    for (const job of late) clock[job.id] = now;
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(jobClock, JSON.stringify(clock));
    if (late.length) {
      return {
        kind: "push",
        reason: late
          .map((job) => `Background job ${job.description || job.id} has run past its timeout of ${Math.round(limit(job) / 60_000)} min.`)
          .concat("Check its output now. If it hangs, stop it, fix the cause and run it again. If it is healthy, wait for it with the runtime's wait or result tool.")
          .join("\n"),
      };
    }

    let stops = 0;
    try {
      stops = Number(fs.readFileSync(bgStops, "utf8")) || 0;
    } catch {}
    stops += 1;
    fs.writeFileSync(bgStops, String(stops));
    const openWork = boardFiles["in-progress"].length + boardFiles["in-review"].length;
    if (stops >= BG_STOPS_BEFORE_NOTE && openWork) {
      return sayOnce(
        `bg:${signature}`,
        "Background tasks are still running. This runtime pause is not task completion. Resume the same goal when the result arrives, collect it with the runtime's wait or result tool, verify it, and move its ticket before the final reply.",
      );
    }
    return waitLine(`background work: ${jobs.map((job) => job.description || job.id).join(", ")}`);
  }
  // A stop with no background work breaks the run this counter measures.
  fs.rmSync(bgStops, { force: true });
  fs.rmSync(jobClock, { force: true });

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

  // A milestone target that is not met is work with no ticket: one change, then one scored
  // run. The push is keyed to the ledger, so it is said once per new run (D022). An agent
  // that stops without a new run is not pushed again. A target stopped at a regression, a
  // plateau, its run cap or a change comes back from next as a wait on the user, below.
  if (next.action === "climb") {
    return sayOnce(
      `climb:${next.item}:${next.target?.entries ?? 0}`,
      [
        `${next.reason}`,
        next.hint,
        "",
        "Stop only when the target is met, or the climb stops at a regression, its plateau, run cap or a changed target - target run then records the question for the user.",
      ].join("\n"),
      "push",
    );
  }

  // Anything other than work to do is a legitimate place to stop: an empty board needs the
  // user, and a blocked board cannot progress.
  if (next.action !== "implement") {
    fs.rmSync(counter, { force: true });
    fs.rmSync(spoken, { force: true });
    const waiting = Array.isArray(next.waiting) ? next.waiting : [];
    if (!waiting.length) return ALLOW;
    // One line the user reads at a glance. The questions live on the tickets and the
    // milestones: a target that stopped waits as its milestone (kind target).
    const isTarget = (w) => w.kind === "target";
    if (waiting.length === 1) {
      const w = waiting[0];
      let on = String(w.on);
      // A target question starts with its milestone id. Say the id once.
      if (on.startsWith(`${w.item} `)) on = on.slice(w.item.length + 1);
      return waitLine(`your answer: ${isTarget(w) ? "milestone " : ""}${w.item} - ${on.length > 80 ? on.slice(0, 80).trimEnd() + "\u2026" : on}`);
    }
    const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
    const targets = waiting.filter(isTarget).length;
    const tickets = waiting.length - targets;
    const what = [tickets ? count(tickets, "ticket") : "", targets ? count(targets, "milestone") : ""].filter(Boolean).join(" and ");
    const ids = waiting.slice(0, 3).map((w) => w.item).join(", ");
    const more = waiting.length > 3 ? ` and ${waiting.length - 3} more` : "";
    return waitLine(`your answers to ${what}: ${ids}${more}. ./factory status lists them`);
  }

  // The review gates are a per-project switch (the review-gates skill), and they decide who
  // in-review waits for. With them on, a ticket may genuinely be parked for the user, so the
  // nudge is said once and then held. With them off, nothing on the board waits on the user:
  // in-review is work this agent finishes - verify it and move it to done - so it is pushed
  // like any other work. in-progress is pushed too: `next --session` already walked past a
  // ticket another session holds, and a delegated build that runs is a background job above.
  const gates = Boolean(next.reviewGates);
  if (next.status === "in-review" && gates) {
    fs.rmSync(counter, { force: true });
    return sayOnce(
      `${next.item}:${next.status}`,
      `${next.item} is in ${next.status} and still open. If it belongs to this goal, finish its checks and review. If it waits at a review gate, say what you need and stop.`,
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
      `The board still has unblocked work: ${next.item}${next.title ? ` - ${next.title}` : ""}. ${next.reason}`,
      `If this item belongs to the current goal: ${next.hint}`,
      "",
      gates
        ? "Stop only when the goal is verified, an unapproved plan or review gate needs the user, or nothing left in the goal can be built. Collect each running child or render first."
        : "Stop only when the goal is verified, a plan awaits approval, or nothing left in the goal can be built. Collect each running child or render first.",
      "Order, priority and reversible choices are not blockers: pick a default, record it with ./factory memory add, and continue.",
      `Wait only on a ticket that cannot pass without the user's answer, with your default: ./factory ticket wait ${next.item} "<question> - default: <what you do>". Then do the other work.`,
      `If the goal is finished and ${next.item} belongs to another goal: ./factory goal done "<what you finished>". ./factory pause is the user's stop, not an answer to this push.`,
    ].join("\n"),
  };
}
