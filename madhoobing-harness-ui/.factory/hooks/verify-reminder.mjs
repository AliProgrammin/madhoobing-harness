#!/usr/bin/env node
// One short note, at a boundary, naming what the work actually touched since the last
// recorded verification. The agent decides whether to verify; this never forces.
//
// "Consider verifying" is worthless - the agent already knows it finished something.
// What it cannot know without looking is the shape of the unverified pile: how many
// tickets rode in it, which files, and which of those files no test even names. That is
// all in git and on the board, so it is read from there and never guessed at.
//
// The boundaries are deliberately few. Per-ticket nagging is what made verification feel
// like a tax, so this fires only when a milestone closes, when the board runs out of open
// work, and on a push. Everything else is silence.
//
// Two ways in, one body of evidence:
//   no flag   Stop hook. Emits the note as additionalContext, once per boundary.
//   --push    .githooks/pre-push. Writes to stderr and exits 0, like commit-msg.
//
// Silent when it has nothing to say. Always exits 0. It can hold nothing up.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const STATUSES = ["todo", "in-progress", "in-review", "done"];

// Enough named files to picture the pile; past this the count says it better than a list.
const NAMED = 3;

// git's empty tree. Used as the anchor when no verify report was ever recorded, so the
// diff is "everything" rather than nothing.
const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";

// Test bodies are read whole to answer "does any test name this file". A cap keeps a
// repository with a large fixture from turning a Stop hook into a pause.
const TEST_BYTES = 2 * 1024 * 1024;

const push = process.argv.includes("--push");

function done(text) {
  if (text) {
    if (push) process.stderr.write(text + "\n");
    else
      process.stdout.write(
        JSON.stringify({
          hookSpecificOutput: { hookEventName: "Stop", additionalContext: text },
        }) + "\n",
      );
  }
  process.exit(0);
}

let input = {};
if (!push) {
  try {
    input = JSON.parse(fs.readFileSync(0, "utf8")) || {};
  } catch {
    done("");
  }
  // Never speak into a subagent's turn. Its brief is one ticket; the boundaries here are
  // the main thread's.
  if (input.agent_id) done("");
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
if (!root) done("");

// The user's stop wins over the board here too.
if (fs.existsSync(path.join(root, ".factory", "state", "hook-pause"))) done("");

// maxBuffer, because the default 1MB is reachable here - a repository-wide diff against the
// empty tree is the normal case in a project that has never verified anything. Past the
// buffer spawnSync gives back null rather than throwing, so every read of .stdout below
// tolerates it.
const git = (...a) =>
  spawnSync("git", a, { cwd: root, encoding: "utf8", timeout: 10_000, maxBuffer: 32 * 1024 * 1024 });
if (git("rev-parse", "--git-dir").status !== 0) done("");

// ─────────────────────────────────────────── the board

function ticketsIn(status) {
  try {
    return fs
      .readdirSync(path.join(root, ".factory", "tickets", status))
      .filter((f) => f.endsWith(".md"));
  } catch {
    return [];
  }
}

// milestone -> {total, open}. The milestone a ticket belongs to is its own frontmatter,
// which is the only place that fact is written down.
const milestones = new Map();
const open = { "in-progress": 0, "in-review": 0 };
for (const status of STATUSES) {
  for (const file of ticketsIn(status)) {
    if (status in open) open[status] += 1;
    let name = "";
    try {
      const text = fs.readFileSync(path.join(root, ".factory", "tickets", status, file), "utf8");
      name = (text.match(/^milestone:[ \t]*(.*)$/m)?.[1] || "").trim();
    } catch {
      continue;
    }
    if (!name) continue;
    const m = milestones.get(name) || { total: 0, open: 0 };
    m.total += 1;
    if (status !== "done") m.open += 1;
    milestones.set(name, m);
  }
}
const closed = [...milestones]
  .filter(([, m]) => m.total && !m.open)
  .map(([name]) => name)
  .sort();

// ─────────────────────────────────────────── which boundary, if any

// Boundaries are announced once each. The store is per session, so a new session seeds
// itself silently rather than re-announcing a milestone that closed days ago.
const stateDir = path.join(root, ".factory", "state");
const store = path.join(stateDir, `verify-reminder-${input.session_id || "session"}`);

let headline = "";
if (push) {
  headline = "Pushing.";
} else {
  let seen = null;
  try {
    seen = JSON.parse(fs.readFileSync(store, "utf8"));
  } catch {}

  const drained = !open["in-progress"] && !open["in-review"];
  const now = { closed, drained };

  // First stop of a session: record where things stand and say nothing. Without this every
  // session would open by announcing whatever was already true.
  if (!seen) {
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(store, JSON.stringify(now));
    done("");
  }

  const fresh = closed.filter((name) => !(seen.closed || []).includes(name));
  if (fresh.length) headline = `${fresh.join(" and ")} closed.`;
  else if (drained && !seen.drained) headline = "The board has no open work left.";

  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(store, JSON.stringify(now));
  if (!headline) done("");
}

// ─────────────────────────────────────────── what changed since the last verification

// The anchor is the last commit that recorded a verification, and there are two ways to
// record one: a verify report under artifacts, and a green check run written into a
// ticket's `## Checks`. Both are tracked text, so git knows when each was last written and
// no scratch state has to be kept.
function lastCommit(...args) {
  const r = git("log", "-1", "--format=%H%x09%h%x09%ad", "--date=short", ...args);
  const line = r.status === 0 ? (r.stdout || "").trim() : "";
  return line ? line.split("\t") : null;
}
// -G asks git for the last commit whose ticket diff added or removed a green check line, so
// a ticket that merely moved since is not mistaken for evidence. Basic regex, which is what
// -G takes without -E.
const CHECK_LINE = "^- [0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9] green:";
const candidates = [
  lastCommit("--", ".factory/artifacts/verify-*.md"),
  lastCommit(`-G${CHECK_LINE}`, "--", ".factory/tickets"),
].filter(Boolean);

// The newest of them. `--is-ancestor` asks git rather than comparing dates, which lie across
// branches and rebases.
let anchor = null;
for (const c of candidates)
  if (!anchor || git("merge-base", "--is-ancestor", anchor[0], c[0]).status === 0) anchor = c;

const from = anchor ? anchor[0] : EMPTY_TREE;

// The working tree, not HEAD: at a Stop the code that closed the milestone is often still
// uncommitted, and a note that cannot see it is a note about the wrong pile.
const changed = new Set();
for (const r of [git("diff", "--name-only", from), git("ls-files", "--others", "--exclude-standard")])
  if (r.status === 0) for (const f of (r.stdout || "").split("\n")) if (f.trim()) changed.add(f.trim());

const isTest = (f) => /(^|\/)(tests?|spec|__tests__)\//.test(f) || /\.(test|spec)\.[a-z]+$/.test(f);

const tickets = new Set();
const code = [];
for (const f of [...changed].sort()) {
  const t = f.match(/^\.factory\/tickets\/[a-z-]+\/([A-Z]\d{3})/);
  if (t) tickets.add(t[1]);
  if (f.startsWith(".factory/")) continue;
  code.push(f);
}
const touched = code.filter((f) => !isTest(f));

// A changed file no test names. Not proof it is untested - a test can exercise a module it
// never spells - but it is the honest cheap signal, and it is the one worth looking at.
let body = "";
try {
  const files = (git("ls-files").stdout || "").split("\n").filter((f) => f && isTest(f));
  let budget = TEST_BYTES;
  for (const f of files) {
    if (budget <= 0) break;
    const text = fs.readFileSync(path.join(root, f), "utf8").slice(0, budget);
    budget -= text.length;
    body += text;
  }
} catch {}
const uncovered = touched.filter((f) => !body.includes(path.basename(f, path.extname(f))));

// Nothing changed since the last verification is the best possible answer, and it needs no
// sentence. Tickets that moved over no code at all are the same answer: there is nothing
// there to verify.
if (!touched.length) done("");

// ─────────────────────────────────────────── the note

const list = (files) =>
  files.slice(0, NAMED).join(", ") + (files.length > NAMED ? ` and ${files.length - NAMED} more` : "");
const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

const since = anchor
  ? `Since the last verification (${anchor[2]}, ${anchor[1]})`
  : "No verification is recorded anywhere in this repository, so this is everything";

// Tickets are the better subject when any rode in the pile - they are how the work is
// named. With none, the files have to speak for themselves.
const what = tickets.size
  ? `${count(tickets.size, "ticket")} changed ${list(touched)}`
  : `${count(touched.length, "file")} changed with no ticket: ${list(touched)}`;

done(
  [
    `${headline} ${since}, ${what}.`,
    uncovered.length
      ? `${count(uncovered.length, "changed file")} no test names: ${list(uncovered)}.`
      : "Every changed file is named by some test.",
    "Verify that pile now or carry it further - your call, and nothing here is waiting on the answer.",
  ].join(" "),
);
