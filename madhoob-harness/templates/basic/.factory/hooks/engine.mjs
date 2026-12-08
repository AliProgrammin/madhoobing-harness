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
//            timeoutMs, shell, command }], sharedGoalMarker, maxContinuations }
//   output { kind: "allow", status? }   // status: one line for the user, wakes no one
//          | { kind: "say", key, text }   // once per situation, soft
//          | { kind: "push", reason }     // hard, steers the next turn; a target climb is
//                                           // pushed once per new scored run
//
// It decides nothing about the project: it asks ./factory next and relays the answer. A stop
// that ends on open questions (factory ask) also sends the user one system notification for
// each batch.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { StringDecoder } from "node:string_decoder";

// How many stops in a row may pass silently on background work before an unmoved board
// earns one quiet mention.
const BG_STOPS_BEFORE_NOTE = 3;

// The board check (next --peek) must end before the host stops this hook (20 s in settings): a
// hook that the host stops allows the stop. Past this limit the check is no answer.
const PEEK_LIMIT_MS = 12_000;

// A background job whose start states no timeout gets this one. A job past its timeout may
// hang, and an agent that waits on it forever is the stall this decision exists to end.
const JOB_TIMEOUT_MS = 60 * 60_000;

// A shell that the agent kept at this many timeout checks is a service, not work in progress.
const SERVICE_CHECKS = 1;

// Persistent background shells (tunnels, port-forwards, dev servers, watchers) never report
// back, so they are treated as long-lived services from the start.
const SERVICE_COMMAND = /\b(?:ssm|port-forward|http\.server|vite|watch|tunnel|serve)\b|\bssh\b[^\n]*\s-[a-zA-Z]*[LDR]\b|\bnext\s+dev\b|(?:^|[\s:"'=])dev(?=$|[\s:"'])/i;

function isService(job, checks) {
  if (!job.shell) return false;
  if ((checks[job.id] || 0) >= SERVICE_CHECKS) return true;
  const text = `${job.command || ""} ${job.description || ""}`;
  return SERVICE_COMMAND.test(text);
}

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
// The heartbeat lives where the CLI reads it: in the git folder that every worktree of the
// repository shares, under the project's path, or in .factory/state with no git.
export function beat(root, id) {
  const session = safeSession(id);
  if (!root || !session) return;
  try {
    let dir = path.join(root, ".factory", "state");
    const git = spawnSync("git", ["rev-parse", "--git-common-dir", "--show-prefix"], { cwd: root, encoding: "utf8", timeout: 5_000 });
    const [common, prefix = ""] = git.status === 0 ? git.stdout.split("\n").map((s) => s.trim()) : [];
    if (common) dir = path.join(path.resolve(root, common), "factory", encodeURIComponent(prefix.replace(/\/$/, "")) || "root");
    const file = path.join(dir, "heartbeat", session);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, new Date().toISOString() + "\n");
  } catch {}
}

// One line the user reads at a glance for the waits of the board. The questions live on the
// tickets, on the milestones (a target that stopped, kind target) and in factory ask (kind
// question). Board text is cut short and has no control characters.
function waitingLine(waiting) {
  const clean = (t) => String(t ?? "").replace(/[\u0000-\u001f\u007f-\u009f]/g, " ").replace(/\s+/g, " ").trim();
  if (waiting.length === 1) {
    const w = waiting[0];
    let on = clean(w.on);
    // A target question starts with its milestone id. Say the id once.
    if (on.startsWith(`${w.item} `)) on = on.slice(w.item.length + 1);
    // The question first, then what the work is: the user reads this line cold (C046).
    const cut = (s) => (s.length > 80 ? s.slice(0, 80).trimEnd() + "\u2026" : s);
    const context = clean(w.context);
    return waitLine(`your answer: ${w.kind === "target" ? "milestone " : ""}${clean(w.item)} - ${cut(on)}${context ? ` (context: ${cut(context)})` : ""}`);
  }
  const count = (n, word) => (n ? `${n} ${word}${n === 1 ? "" : "s"}` : "");
  const kinds = (k) => waiting.filter((w) => (w.kind || "ticket") === k).length;
  const what = [count(kinds("ticket"), "ticket"), count(kinds("target"), "milestone"), count(kinds("question"), "question")].filter(Boolean).join(" and ");
  const ids = waiting.slice(0, 3).map((w) => clean(w.item)).join(", ");
  const more = waiting.length > 3 ? ` and ${waiting.length - 3} more` : "";
  return waitLine(`your answers to ${what}: ${ids}${more}. ./factory status lists them`);
}

// The user hears about a batch of open questions (factory ask) once, from the stop that ends
// with nothing left to build, only when `.factory/config` opts in with `notify: on` (D194:
// notifications stay off by default). A new question makes a new batch. The text goes to the
// notifier as an argument and never as script source. A notifier that is missing or fails
// changes nothing.
function notify(root, session, waiting) {
  const questions = waiting.filter((w) => w.kind === "question");
  if (!questions.length) return;
  const stateDir = path.join(root, ".factory", "state");
  let config = "";
  try {
    config = fs.readFileSync(path.join(root, ".factory", "config"), "utf8");
  } catch {}
  if (!/^notify:[ \t]*on[ \t]*$/m.test(config)) return;
  const batch = path.join(stateDir, `notified-${session}`);
  const key = questions.map((w) => w.item).join(",");
  try {
    if (fs.readFileSync(batch, "utf8") === key) return;
  } catch {}
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(batch, key);
  const title = `Harness: ${quote(path.basename(root), 60).slice(1, -1)}`;
  const text = `Asks: ${quote(questions[0].on, 160)}${waiting.length > 1 ? ` and ${waiting.length - 1} more` : ""}`;
  const opts = { stdio: "ignore", timeout: 5_000 };
  if (process.platform === "darwin") {
    spawnSync("osascript", ["-e", "on run argv", "-e", "display notification (item 2 of argv) with title (item 1 of argv)", "-e", "end run", title, text], opts);
  } else if (process.platform === "linux") {
    spawnSync("notify-send", [title, text], opts);
  }
}

// Board text is data: a ticket title or a question goes into a push or a notification in
// quotes, on one line, with no control characters, and cut to a short length.
export function quote(text, max = 120) {
  const s = String(text ?? "").replace(/[\u0000-\u001f\u007f-\u009f]/g, " ").replace(/"/g, "'").replace(/\s+/g, " ").trim();
  return `"${s.length > max ? s.slice(0, max).trimEnd() + "\u2026" : s}"`;
}

// An allowed stop that waits on something says so in one fixed line. It goes to the user
// only: it wakes no agent, so it may repeat on every such stop.
const waitLine = (what) => ({ kind: "allow", status: `Waiting on ${what}. No other action is needed.` });

// A session at its usage limit hands its tickets on at once: `factory session limited` frees
// them with a hand-off note. until is the reset time in epoch seconds, when the host says it.
// The note is the last thing the agent said, cut to one line.
// Did this command take board work: the factory launcher itself runs `next` (not `--peek`) or
// moves a ticket? A grep, a cat or a peek that names the same words is not work (audit HOOK-M5).
export function ranWork(command) {
  // A host can run each command as `/bin/zsh -lc "<command>"`: the command is the last argument.
  const text = String(command || "").replace(/^\s*(?:\S*\/)?(?:ba|z)?sh\s+-l?c\s+/, "");
  return text.split(/&&|\|\||[;|\n]/).some((part) => {
    let words = part.trim().replace(/^[("'\s]+|[)"'\s]+$/g, "").split(/\s+/).map((w) => w.replace(/^["']|["']$/g, ""));
    // A launcher in front of the command: VAR=x, env, nice, nohup, time, timeout, exec, command.
    for (;;) {
      if (/^[A-Za-z_]\w*=/.test(words[0] || "")) words = words.slice(1);
      else if (["env", "nohup", "time", "exec", "command"].includes(words[0])) words = words.slice(1);
      else if (words[0] === "nice") words = words.slice(words[1] === "-n" ? 3 : /^-\d+$/.test(words[1] || "") ? 2 : 1);
      else if (words[0] === "timeout") {
        words = words.slice(1);
        while (/^-/.test(words[0] || "")) words = words.slice(1);
        words = words.slice(1);
      } else break;
    }
    const at = /(?:^|\/)factory$/.test(words[0]) ? 1 : words[0] === "node" && /(?:cli|factory)\.mjs$/.test(words[1] || "") ? 2 : -1;
    if (at < 0) return false;
    const rest = words.slice(at);
    return (
      (rest[0] === "next" && !rest.includes("--peek")) ||
      ["start", "done"].includes(rest[0]) ||
      (rest[0] === "ticket" && ["move", "done"].includes(rest[1]))
    );
  });
}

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

// The stop hook is supportive and never traps the user, so any error in the decision allows
// the stop.
export function decide(input) {
  let result = ALLOW;
  try {
    result = decideBoard(input);
  } catch {}
  if (result?.kind === "allow") markTurnEnd(input);
  return result;
}

// F126: the end of the last turn of a session, in .factory/state/keep-going-turn-<session>. Each
// allowed stop ends a turn, so the next turn starts after this time. A question recorded before
// it is old in the next turn. It is host-neutral: each host's stop runs this decision.
function turnFile(root, session) {
  return path.join(root, ".factory", "state", `keep-going-turn-${session}`);
}

function markTurnEnd(input) {
  try {
    if (input.isSubagent || (input.sessionId && !safeSession(input.sessionId))) return;
    const root = findRoot(input.cwd);
    if (!root || !fs.existsSync(path.join(root, ".factory", "cli.mjs"))) return;
    fs.mkdirSync(path.join(root, ".factory", "state"), { recursive: true });
    fs.writeFileSync(turnFile(root, input.sessionId || "session"), new Date().toISOString() + "\n");
  } catch {}
}

function lastTurnEnd(root, session) {
  try {
    const t = Date.parse(fs.readFileSync(turnFile(root, session), "utf8").trim());
    return Number.isFinite(t) ? t : null;
  } catch {
    return null;
  }
}

function decideBoard(input) {
  // F126: the time this stop began. A ready mark from before it was set by an earlier stop.
  const stopStartedAt = Date.now();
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
  if (!input.tookWork) return ALLOW;

  const root = findRoot(input.cwd);
  if (!root) return ALLOW;
  const cli = path.join(root, ".factory", "cli.mjs");
  if (!fs.existsSync(cli)) return ALLOW;

  // The user's stop wins over the board, every time. `factory pause` writes this file. A `next`
  // from the session that set it or from a shell with no session id clears it, and so does
  // `goal continue` - the loop stays quiet in between.
  if (fs.existsSync(path.join(root, ".factory", "state", "hook-pause"))) return ALLOW;

  // Runtime scratch belongs to the harness, not to any host's own directory.
  const stateDir = path.join(root, ".factory", "state");
  const session = input.sessionId || "session";
  const counter = path.join(stateDir, `keep-going-${session}`);
  // M28: a board check that did not finish never allows a stop. It counts against the same budget
  // as each push, so a check that always hangs does not hold the session forever.
  const boardTimeout = (reason = "The board check did not finish. Run ./factory next.") => {
    let used = 0;
    try {
      used = Number(fs.readFileSync(counter, "utf8")) || 0;
    } catch {}
    if (used >= maxContinuations) return { kind: "allow", status: `${reason} The automatic continuations are spent.` };
    fs.mkdirSync(path.dirname(counter), { recursive: true });
    fs.writeFileSync(counter, String(used + 1));
    return { kind: "push", reason };
  };
  const spoken = path.join(stateDir, `keep-going-said-${session}`);
  const boardSeen = path.join(stateDir, `keep-going-board-${session}`);
  const bgStops = path.join(stateDir, `keep-going-bg-${session}`);

  // Speak when the situation has changed since the last thing said, and stay quiet while it
  // holds. The store is a small per-session map of keys already said, so situations that
  // alternate are each said exactly once.
  // remember(key) is true the first time a key is said, and false after.
  const remember = (key) => {
    let said = {};
    try {
      said = JSON.parse(fs.readFileSync(spoken, "utf8")) || {};
    } catch {}
    if (said[key]) return false;
    said[key] = true;
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(spoken, JSON.stringify(said));
    return true;
  };
  const sayOnce = (key, text, kind = "say") => {
    if (!remember(key)) return ALLOW;
    return kind === "push" ? { kind: "push", reason: text } : { kind: "say", key, text };
  };

  // A question of this session that the time limit decided (F120): next --peek takes the
  // default and returns it as decided. The session hears it once, and continues with it.
  // F126: a question with a reason that had no answer in 3 days says it in its own words (message):
  // no, or the default stands, and its ticket is held for the user. It is no order to act. Each
  // decision is told one time for the board: `ask --told` marks it, so no other session hears it.
  const decidedPush = (next) => {
    const list = Array.isArray(next?.decided) ? next.decided : [];
    if (!list.length || !remember(`decided:${list.map((d) => d.item).join(",")}`)) return null;
    spawnSync(jsRuntime(), [cli, "ask", "--told", list.map((d) => d.item).join(","), "--json"], { cwd: root, encoding: "utf8", timeout: 10_000 });
    const short = list.filter((d) => !d.message);
    const long = list.filter((d) => d.message);
    return {
      kind: "push",
      reason: [
        ...short.map((d) => `${d.item}${d.ticket ? ` (${d.ticket})` : ""} was decided without the user: ${quote(d.question)}. The default was taken after ${d.minutes} minutes: ${quote(d.default)}.${d.undo ? ` To reverse: ${quote(d.undo)}.` : ""}`),
        ...(short.length ? ["Continue the work with the default. The user sees the decision in ./factory status. When the user reverses it: ./factory ask --reversed <n> \"<what the user said>\", then do the undo."] : []),
        ...long.map((d) => `${d.item}${d.ticket ? ` (${d.ticket})` : ""} ${quote(d.question)}: ${d.message}`),
        ...(long.length ? ["Do not build a ticket that is held for the user. Do the other work. When the user answers: ./factory ask --reversed <n> \"<what the user said>\" if the user changes the decision, then ./factory ticket own <id> --clear."] : []),
      ].join("\n"),
    };
  };

  // Unreported finished tasks in .factory/changes.json earn one push before any stop, so the
  // user gets the behavior summary before the turn ends.
  const unreportedChanges = () => {
    const file = path.join(root, ".factory", "changes.json");
    if (!fs.existsSync(file)) return [];
    let data;
    try {
      data = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
      return [];
    }
    const entries = Array.isArray(data?.entries) ? data.entries : [];
    return entries.filter((e) => {
      if (!e || e.reported !== false) return false;
      if (input.sharedGoalMarker) return true;
      const owner = String(e.session || "");
      return input.sessionId ? owner === session : !owner || owner === "session";
    });
  };
  const pushUnreportedChanges = () => {
    const list = unreportedChanges();
    if (!list.length) return null;
    const ids = list.map((e) => e.id).filter(Boolean);
    if (!remember("unreported-changes:" + ids.join(","))) return null;
    return {
      kind: "push",
      reason: `You finished ${list.length} task(s) since your last summary (${ids.join(", ")}). Write the behavior summary in your reply (what changed for the user, status, where to try it) and run ./factory changes --mark-reported or ./factory report before stopping.`,
    };
  };

  // A session that declared its goal finished (`factory goal done`) may end its turn while
  // the marker stands, and only that session: the board may still hold another goal's work.
  // A marker with no session name came from a host that gives its shell no session id. Only
  // such a host reads it, and says so with sharedGoalMarker; a named session never does.
  // Plain `next` by the session clears its marker.
  if (
    fs.existsSync(path.join(stateDir, `goal-done-${session}`)) ||
    (input.sharedGoalMarker && fs.existsSync(path.join(stateDir, "goal-done-session")))
  ) {
    const push = pushUnreportedChanges();
    if (push) return push;
    return ALLOW;
  }

  // The budget is a fuse against a stuck agent, not a ceiling on a big build. Progress resets
  // it: a push that moved the board was a push that worked, and only pushes that move nothing
  // count toward the cut-off. The board's shape is its files. todo is left out on purpose -
  // filing a ticket is planning, not movement, so new tickets do not reset the fuse. Only this
  // session's tickets count: a move, a close or a release by another session is not this
  // session's progress, and with it in the shape the fuse never burns. A session move puts the
  // session's id on the ticket. A ticket with no session counts only for a session whose shell
  // has no session id, because its own moves leave none.
  const boardFiles = {};
  for (const status of ["in-progress", "in-review", "done"]) {
    const dir = path.join(root, ".factory", "tickets", status);
    try {
      boardFiles[status] = fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort();
    } catch {
      boardFiles[status] = [];
    }
  }
  const ownerOf = (status, file) => {
    try {
      const head = fs.readFileSync(path.join(root, ".factory", "tickets", status, file), "utf8").slice(0, 2048);
      return (head.match(/^session:[ \t]*(\S*)[ \t]*$/m) || [])[1] || "";
    } catch {
      return "";
    }
  };
  const ours = input.sessionId && !input.sharedGoalMarker ? [session] : [session, ""];
  const signature = Object.entries(boardFiles)
    .map(([status, files]) => status + ":" + files.filter((f) => ours.includes(ownerOf(status, f))).join(","))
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

  // --peek is the read-only look: plain `next` clears a pause, and this decision must never
  // resume a loop the user paused. --session says who is asking, so a ticket another session
  // is building is walked past rather than nagged about. A failed peek allows the stop: a
  // plain `next` here would write state and lift the user's pause. A peek that passes its time
  // limit is no answer: it never allows a stop (M28), so it comes back as timedOut.
  const peek = () => {
    const who = [...(input.sessionId ? ["--session", String(input.sessionId)] : []), ...(input.sharedGoalMarker ? ["--shared"] : [])];
    const run = spawnSync(jsRuntime(), [cli, "next", "--json", "--peek", ...who], { cwd: root, encoding: "utf8", timeout: PEEK_LIMIT_MS });
    if (run.error?.code === "ETIMEDOUT" || (run.status === null && run.signal)) return { timedOut: true };
    // M28: a board check that fails is no reason to stop: it blocks with the first line of the
    // error. One id on 2 tickets names the id.
    if (run.status !== 0) {
      let err = null;
      try {
        err = JSON.parse(run.stdout)?.error || null;
      } catch {}
      if (err?.code === "duplicate-id") {
        const id = (String(err.message).match(/\b([A-Z]\d{3,}) is in/) || [])[1] || "";
        return { broken: `The board has one id on 2 tickets: ${id}. Correct it, then run ./factory next.` };
      }
      const line = String(err?.message || run.stderr || run.stdout || `next exited ${run.status}`).trim().split("\n")[0].replace(/^error:\s*/, "");
      return { broken: `The board check failed: ${line}. Correct it, then run ./factory next.` };
    }
    if (!run.stdout) return null;
    try {
      return JSON.parse(run.stdout);
    } catch {
      return null;
    }
  };

  // F126: the question page. `questions --mark-ready` writes it and marks it ready when it has a
  // card. It returns the cards and the old waits with no reason, each with the time it was asked.
  const questionPage = () => {
    const run = spawnSync(jsRuntime(), [cli, "questions", "--mark-ready", "--json"], { cwd: root, encoding: "utf8", timeout: 10_000 });
    if (run.status !== 0 || !run.stdout) return null;
    try {
      return JSON.parse(run.stdout);
    } catch {
      return null;
    }
  };

  // F129: before the page is marked ready, each card older than 7 days that no agent checked
  // within 7 days gets one check. `questions --json` writes the page and does not mark it ready.
  // The set of cards is kept in its own file, so the same cards push one time only.
  // F128 round 1: a card on disk with no choices from the agent gets one push too: write the real
  // choices with the same text, before the user reads the page.
  const recheckPush = () => {
    const run = spawnSync(jsRuntime(), [cli, "questions", "--json"], { cwd: root, encoding: "utf8", timeout: 10_000 });
    let page = {};
    try {
      page = run.status === 0 ? JSON.parse(run.stdout) : {};
    } catch {}
    const clean = (t) => String(t ?? "").replace(/[\u0000-\u001f\u007f-\u009f]/g, " ").replace(/\s+/g, " ").trim();
    const once = (name, cards) => {
      if (!Array.isArray(cards) || !cards.length) return false;
      const key = cards.map((c) => c.item).sort().join(",");
      const file = path.join(stateDir, `keep-going-${name}-${session}`);
      try {
        if (fs.readFileSync(file, "utf8") === key) return false;
      } catch {}
      fs.mkdirSync(stateDir, { recursive: true });
      fs.writeFileSync(file, key);
      return true;
    };
    if (once("choices", page.noChoices)) {
      return {
        kind: "push",
        reason: [
          "These cards have no choices from the agent. Before the user reads them, write the real choices with the same question text, as a grilling question: 2 to 4 options, each with what occurs, or --yes for one action:",
          ...page.noChoices.map((c) => `- ${clean(c.header)}: ${clean(c.question)}\n  ${c.command}`),
          "Then stop again.",
        ].join("\n"),
      };
    }
    if (once("recheck", page.stale)) {
      return {
        kind: "push",
        reason: [
          "These cards are older than 7 days. Before the user reads them, check each one against the board and the memory. Keep a card that still holds, or close it:",
          ...page.stale.map((c) => `- ${clean(c.header)}: ${clean(c.question)}\n  keep: ${c.keep}\n  close: ${c.close}`),
          "Then stop again.",
        ].join("\n"),
      };
    }
    return null;
  };

  // F126: a stop whose only reason is questions that were all recorded before this turn, on a
  // page that was ready before this turn, gets one push for each set of questions. The set is
  // kept in its own file, because the said-once store is cleared on each stop with no work.
  const oldQuestionsPush = (nextAnswer, page) => {
    const cards = Array.isArray(page.cards) ? page.cards : [];
    const legacy = Array.isArray(page.legacy) ? page.legacy : [];
    if (!cards.length && !legacy.length) return null;
    const otherReason =
      ["heldElsewhere", "ownedElsewhere", "blockedExternally", "cycles", "cancelledBlockers"].some((k) => Array.isArray(nextAnswer[k]) && nextAnswer[k].length) ||
      (Array.isArray(nextAnswer.waiting) ? nextAnswer.waiting : []).some((w) => w.kind === "target");
    if (otherReason) return null;
    const turnStart = lastTurnEnd(root, session);
    const before = (at) => turnStart !== null && Number.isFinite(Date.parse(at)) && Date.parse(at) <= turnStart;
    // A wait from before the gate has no time: it is old. With no turn record (the first stop of
    // a session), a question that another session recorded is old, and the page was ready before
    // this turn when its ready mark is older than this stop.
    // A host whose shell has no session id (sharedGoalMarker) records its questions with none.
    const mine = (q) => String(q.session || "") === String(input.sessionId || "") || (input.sharedGoalMarker && !q.session);
    const old = (q) => !q.asked || (turnStart !== null ? before(q.asked) : !mine(q));
    const allOld = [...cards, ...legacy].every(old);
    const readyAt = Date.parse(page.readyAt);
    const readyBefore = !cards.length || (turnStart !== null ? before(page.readyAt) : Number.isFinite(readyAt) && readyAt < stopStartedAt);
    if (!allOld || !readyBefore) return null;
    const key = [...cards, ...legacy].map((q) => q.item).sort().join(",");
    const file = path.join(stateDir, `keep-going-old-${session}`);
    try {
      if (fs.readFileSync(file, "utf8") === key) return null;
    } catch {}
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(file, key);
    return {
      kind: "push",
      reason: "These questions are old, and none is new in this turn. If work exists that needs no answer, do it now, also work with no ticket that you named in your reply. If no such work exists, stop again.",
    };
  };

  // A turn that ends while background work runs is a pause, not a stop: the job's own report
  // is the wake-up, and waking the agent here buys a status message and nothing else. So these
  // stops pass silently - except when the board has open work and has not moved across several
  // of them in a row, which earns one quiet mention. Unstarted work is no pause: each job can
  // hold one ticket, and a todo ticket beyond them is pushed like any other work, so a dev
  // server never hides the board.
  //
  // A job is owned work with a timeout, though. Each job's clock starts the first time a stop
  // sees it. A job past its timeout may hang, so the agent is pushed to check it, and the push
  // restarts that job's clock: a slow job is checked once per timeout, never in a loop.
  //
  // The push asks the agent to check the job and to stop it when it hangs. A job that still
  // runs at the end of that turn is one the agent checked and kept: a healthy server or
  // tunnel. Each check doubles the time to the next one, so a long-lived job is asked about
  // rarely, and a job that hangs later is still found.
  //
  // A shell matching a persistent tunnel/server/watch pattern, or one that the agent checked
  // and kept SERVICE_CHECKS times, is a service. It never reports back, so it is no reason to
  // wait, never hides the board, and never spams timeout pushes (B074, B079).
  const jobs = Array.isArray(input.backgroundJobs) ? input.backgroundJobs : [];
  const jobClock = path.join(stateDir, `keep-going-jobs-${session}`);
  const jobChecks = path.join(stateDir, `keep-going-checked-${session}`);
  let next = null;
  let unstarted = false;
  let working = jobs;
  if (jobs.length) {
    let seen = {};
    try {
      seen = JSON.parse(fs.readFileSync(jobClock, "utf8")) || {};
    } catch {}
    const now = Date.now();
    const clock = {};
    for (const job of jobs) clock[job.id] = Number(seen[job.id]) || now;
    let pushed = {};
    try {
      pushed = JSON.parse(fs.readFileSync(jobChecks, "utf8")) || {};
    } catch {}
    // The number of checks each job had. Each one doubles the wait for the next.
    const checks = {};
    for (const job of jobs) if (Number(pushed[job.id]) > 0) checks[job.id] = Number(pushed[job.id]);
    const limit = (job) => Number(job.timeoutMs) || JOB_TIMEOUT_MS;
    const late = jobs.filter((job) => !isService(job, checks) && now - clock[job.id] >= limit(job) * 2 ** (checks[job.id] || 0));
    for (const job of late) {
      clock[job.id] = now;
      checks[job.id] = (checks[job.id] || 0) + 1;
    }
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(jobClock, JSON.stringify(clock));
    fs.writeFileSync(jobChecks, JSON.stringify(checks));
    if (late.length) {
      return {
        kind: "push",
        reason: late
          .map((job) => `Background job ${job.description || job.id} has run past its timeout of ${Math.round(limit(job) / 60_000)} min.`)
          .concat("Check its output now. If it hangs, stop it, fix the cause and run it again. If it is healthy, leave it running: this hook asks again only after twice as long.")
          .join("\n"),
      };
    }

    next = peek();
    if (next?.timedOut) return boardTimeout();
    if (next?.broken) return boardTimeout(next.broken);
    const told = decidedPush(next);
    if (told) return told;
    working = jobs.filter((job) => !isService(job, checks));
    if (!working.length) fs.rmSync(bgStops, { force: true });
    unstarted =
      next?.action === "implement" &&
      (working.length === 0 || ((next.status === "todo" || next.review?.waits === "proof") && Number(next.ready) > working.length));
  }
  if (working.length && !unstarted) {
    let stops = 0;
    try {
      stops = Number(fs.readFileSync(bgStops, "utf8")) || 0;
    } catch {}
    stops += 1;
    fs.writeFileSync(bgStops, String(stops));
    // Work that can start while the job runs is named, so the wait is not idle time. The
    // agent gets the full list one time for each list; after that the stop is allowed.
    const ready = [...(next?.action === "implement" && (next.status === "todo" || next.review?.waits === "proof") ? [{ item: next.item, title: next.title, mark: next.mark, overlaps: next.overlaps }] : []), ...(Array.isArray(next?.alsoReady) ? next.alsoReady : [])];
    if (ready.length && remember(`ready:${ready.map((t) => t.item).join(",")}`)) {
      const head = `Background work runs: ${working.map((job) => job.description || job.id).join(", ")}. This work is ready now:`;
      const end = "Then you can stop: the job's report wakes you.";
      const line = (t) => `- ${t.item} ${quote(t.title, 80)}`;
      // A project that names the files of its tickets gets the list in three groups.
      if (ready.some((t) => t.mark)) {
        const group = (mark, text, each = line) => (ready.some((t) => t.mark === mark) ? [text, ...ready.filter((t) => t.mark === mark).map(each)] : []);
        return {
          kind: "push",
          reason: [
            head,
            ...group("free", "Start these now, with a slot for each: ./factory slot take --as <name>."),
            ...group("overlaps", "These wait for the ticket whose files they share:", (t) => `${line(t)} - waits for ${(t.overlaps || []).join(", ")}`),
            ...group("unknown", "You judge these: they name no files. Start each one that touches other files than the running work, or say in one line why it waits."),
            end,
          ].join("\n"),
        };
      }
      return {
        kind: "push",
        reason: [
          head,
          ...ready.map(line),
          `Start each one that touches other files than the running work, with a slot for each: ./factory slot take --as <name>. For each other one, say in one line why it must wait. ${end}`,
        ].join("\n"),
      };
    }
    const openWork = boardFiles["in-progress"].length + boardFiles["in-review"].length;
    if (stops >= BG_STOPS_BEFORE_NOTE && openWork) {
      return sayOnce(
        `bg:${signature}`,
        "Background tasks are still running. This runtime pause is not task completion. Resume the same goal when the result arrives, collect it with the runtime's wait or result tool, verify it, and move its ticket before the final reply.",
      );
    }
    const free = ready[0];
    const line = waitLine(`background work: ${working.map((job) => job.description || job.id).join(", ")}`);
    return free ? { ...line, status: line.status.replace("No other action is needed.", `While this runs: ${free.item} ${quote(free.title, 80)}.`) } : line;
  }
  if (!jobs.length) {
    // A stop with no background work breaks the run this counter measures.
    fs.rmSync(bgStops, { force: true });
    fs.rmSync(jobClock, { force: true });
    fs.rmSync(jobChecks, { force: true });
    next = peek();
    if (next?.timedOut) return boardTimeout();
    if (next?.broken) return boardTimeout(next.broken);
    const told = decidedPush(next);
    if (told) return told;
  }
  if (!next) return ALLOW;

  // F142: no free work, and tickets wait on a login. The hook runs no login check: it pushes one
  // time in this turn, so that a login renewed with no word from the owner is seen. The turn is
  // kept in its own file, because the said-once store is cleared on each stop with no work.
  if (next.action === "stop" && Array.isArray(next.logins) && next.logins.length) {
    const n = next.logins.reduce((sum, l) => sum + (l.items?.length || 0), 0);
    const file = path.join(stateDir, `keep-going-logins-${session}`);
    const turn = String(lastTurnEnd(root, session) ?? "first");
    let said = "";
    try {
      said = fs.readFileSync(file, "utf8");
    } catch {}
    if (said !== turn) {
      fs.mkdirSync(stateDir, { recursive: true });
      fs.writeFileSync(file, turn);
      return { kind: "push", reason: `${n} ${n === 1 ? "ticket waits" : "tickets wait"} on a login. Run ./factory access check. If the login works, ${n === 1 ? "it is" : "they are"} free.` };
    }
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

  // Work outside the brief is not agreed yet (action ask): the push names the ask, never a build.
  const outside = next.action === "ask";

  // Anything other than work to do is a legitimate place to stop: an empty board needs the
  // user, and a blocked board cannot progress.
  if (next.action !== "implement" && !outside) {
    const push = pushUnreportedChanges();
    if (push) return push;
    fs.rmSync(counter, { force: true });
    if (!unreportedChanges().length) fs.rmSync(spoken, { force: true });
    // A wait with a default does not wait on an answer: status shows it (B076).
    const waiting = (Array.isArray(next.waiting) ? next.waiting : []).filter((w) => !w.default);
    // F126: no work that needs no answer is left. The questions with a reason go on one page,
    // the page is marked ready, and the user reads one line. Old questions alone get one push.
    const recheck = recheckPush();
    if (recheck) return recheck;
    const page = questionPage();
    if (page) {
      const old = oldQuestionsPush(next, page);
      if (old) return old;
    }
    if (page?.open) {
      notify(root, session, waiting);
      const count = page.open === 1 ? "1 question" : `${page.open} questions`;
      // A target that stopped, or a wait from before the gate, is not on the page: name it too.
      const onPage = new Set((Array.isArray(page.cards) ? page.cards : []).map((c) => c.item));
      const others = waiting.filter((w) => !onPage.has(w.item));
      if (!others.length) return waitLine(`your answers: ${count} on the question page`);
      const line = waitingLine(others);
      return { ...line, status: line.status.replace("No other action is needed.", `Also ${count} on the question page. No other action is needed.`) };
    }
    if (!waiting.length) return ALLOW;
    notify(root, session, waiting);
    return waitingLine(waiting);
  }

  // F126: an open question of this session (factory ask) blocks no work, as a ticket wait does.
  // While next hands out work, the stop gets the same pushes as for any other work. The stop
  // with questions comes only when no work is left: then the question page is ready.

  // M28: a ticket in review that next hands out waits for a live proof: it is work, with review
  // gates on too, and gets the push like any other work. A ticket for the owner's try is never
  // handed out. in-progress is pushed too: `next --session` already walked past a ticket another
  // session holds, and a delegated build that runs is a background job above.
  const gates = Boolean(next.reviewGates);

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
      `${maxContinuations} automatic continuations are spent. This hook will not force another turn. The goal may still be unfinished: collect owned jobs and report the exact remaining state. ./factory next still returns ${next.item}. Classify why work stalled (project bug, harness/board loop, or env/access blocker) and name the root cause in your reply.`,
    );
  }

  fs.mkdirSync(path.dirname(counter), { recursive: true });
  fs.writeFileSync(counter, String(count + 1));

  // The full text is said once for each board state. A repeat for the same state is one line:
  // the agent already has the rest, and 6 copies of it only fill its context.
  const work = outside
    ? `${next.item}${next.title ? ` - ${quote(next.title)}` : ""} waits for the user's yes.`
    : `The board still has unblocked work: ${next.item}${next.title ? ` - ${quote(next.title)}` : ""}.`;
  if (!remember(`full:${next.item}:${next.status}:${signature}`)) {
    if (outside) {
      return {
        kind: "push",
        reason: `${next.item}${next.title ? ` - ${quote(next.title)}` : ""} is outside the brief and needs the user's yes. Ask: ./factory ticket wait ${next.item} "<question> - default: <what you do>" --needs direction --yes "<what you build>" --context "<what the work is, why it matters>" --recommend "<yes or no> - <why>". The ticket then waits, and you can stop.`,
      };
    }
    return {
      kind: "push",
      reason: `${work} Build it. Record what only the user can give with ./factory ticket wait or ./factory ask. A finished goal is ./factory goal done "<what you finished>".`,
    };
  }
  return {
    kind: "push",
    reason: [
      `${work} ${next.reason}`,
      `If this item belongs to the current goal: ${next.hint}`,
      "",
      gates
        ? "Stop only when the goal is verified, an unapproved plan or review gate needs the user, or nothing left in the goal can be built. Collect each running child or render first."
        : "Stop only when the goal is verified, a plan awaits approval, or nothing left in the goal can be built. Collect each running child or render first.",
      "Order, priority and reversible choices are not blockers: pick a default, record it with ./factory memory add, and continue.",
      `Wait only on a ticket that cannot pass without the user's answer, with your default: ./factory ticket wait ${next.item} "<question> - default: <what you do>" --needs <reason> --yes "<what occurs on yes>" --context "<what the work is, why it matters>" --recommend "<yes or no> - <why>". A question with no ticket, such as a plan approval: ./factory ask "<question>" --needs <reason> --yes "<what occurs on yes>" --context "<what the work is, why it matters>" --recommend "<yes or no> - <why>" --tried "<what you tried>" --blocks-goal. Then do the other work.`,
      `If the goal is finished and ${next.item} belongs to another goal: ./factory goal done "<what you finished>". ./factory pause is the user's stop, not an answer to this push.`,
    ].join("\n"),
  };
}
