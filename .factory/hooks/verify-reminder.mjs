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
import { fileURLToPath } from "node:url";
import { safeSession, scanLines } from "./engine.mjs";

// Enough named files to picture the pile; past this the count says it better than a list.
const NAMED = 3;

// git's empty tree. Used as the anchor when no verify report was ever recorded, so the
// diff is "everything" rather than nothing.
const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";

// Test bodies are read whole to answer "does any test name this file". A cap keeps a
// repository with a large fixture from turning a Stop hook into a pause.
const TEST_BYTES = 2 * 1024 * 1024;

function isMain(metaUrl) {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(fileURLToPath(metaUrl)) === fs.realpathSync(path.resolve(process.argv[1]));
  } catch {
    return path.resolve(fileURLToPath(metaUrl)) === path.resolve(process.argv[1]);
  }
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

export function runVerifyReminder(input = {}, { push = false } = {}) {
  try {
    const payload = input && typeof input === "object" ? input : {};

    // What this session did, read from its transcript: the tickets it moved, the files it edited and
    // the shell commands it ran. In a project with several sessions the board and the working tree
    // hold the work of the others too, and the note names only the work of this session.
    const moved = new Set();
    const edited = [];
    const commands = [];
    if (!push) {
      // Never speak into a subagent's turn. Its brief is one ticket; the boundaries here are
      // the main thread's.
      if (payload.agent_id) return "";
      // The id names this hook's store file, so an id that is not one plain word is refused.
      if (payload.session_id && !safeSession(payload.session_id)) return "";
      // A `next` alone is no work: a research session runs it too, and has no pile to verify.
      // A ticket move is work, and its id tells which milestone the work belongs to.
      scanLines(payload.transcript_path, (line) => {
        if (!line.includes('"tool_use"')) return false;
        let blocks;
        try {
          blocks = JSON.parse(line)?.message?.content;
        } catch {
          return false;
        }
        if (!Array.isArray(blocks)) return false;
        for (const b of blocks) {
          if (b?.type !== "tool_use") continue;
          const command = b.input?.command;
          if (typeof command === "string") {
            commands.push(command);
            for (const m of command.matchAll(/(?:factory|cli)(?:\.mjs)?["']? +ticket +move +["']?([A-Z]\d{3,})\b/g)) moved.add(m[1]);
          }
          const file = b.input?.file_path ?? b.input?.notebook_path;
          if (["Edit", "Write", "MultiEdit", "NotebookEdit"].includes(b.name) && typeof file === "string") edited.push(file);
        }
        return false;
      });
    }

    const root = findRoot(payload.cwd);
    if (!root) return "";

    // The user's stop wins over the board here too.
    if (fs.existsSync(path.join(root, ".factory", "state", "hook-pause"))) return "";
    // A session whose goal is done is not woken again (audit HOOK-L6).
    if (fs.existsSync(path.join(root, ".factory", "state", `goal-done-${payload.session_id || "session"}`))) return "";

    // maxBuffer, because the default 1MB is reachable here - a repository-wide diff against the
    // empty tree is the normal case in a project that has never verified anything. Past the
    // buffer spawnSync gives back null rather than throwing, so every read of .stdout below
    // tolerates it.
    const git = (...a) =>
      spawnSync("git", a, { cwd: root, encoding: "utf8", timeout: 10_000, maxBuffer: 32 * 1024 * 1024 });
    if (git("rev-parse", "--git-dir").status !== 0) return "";

    // ─────────────────────────────────────────── the board

    // Use the CLI's single definition of completion, including required tickets, cancelled
    // work, person ownership, and blocked lanes. This command reads without resuming a goal.
    let board;
    try {
      const result = spawnSync(process.execPath, [path.join(root, ".factory/cli.mjs"), "milestone", "list", "--json"],
        { cwd: root, encoding: "utf8", timeout: 10_000, maxBuffer: 4 * 1024 * 1024 });
      if (result.status !== 0) return "";
      board = JSON.parse(result.stdout);
      if (!Number.isInteger(board.open) || !Array.isArray(board.milestones)) return "";
    } catch { return ""; }
    const closed = board.milestones.filter((m) => m.standing?.complete).map((m) => m.id).sort();

    // ─────────────────────────────────────────── which boundary, if any

    // Boundaries are announced once each. The store is per session, so a new session seeds
    // itself silently rather than re-announcing a milestone that closed days ago.
    const stateDir = path.join(root, ".factory", "state");
    const store = path.join(stateDir, `verify-reminder-${payload.session_id || "session"}`);

    let headline = "";
    if (push) {
      headline = "Pushing.";
    } else {
      let seen = null;
      try {
        seen = JSON.parse(fs.readFileSync(store, "utf8"));
      } catch {}

      const drained = board.open === 0;
      const now = { closed, drained };

      // First stop of a session: record where things stand and say nothing. Without this every
      // session would open by announcing whatever was already true.
      if (!seen) {
        fs.mkdirSync(stateDir, { recursive: true });
        fs.writeFileSync(store, JSON.stringify(now));
        return "";
      }

      const fresh = closed.filter((name) => !(seen.closed || []).includes(name));
      if (fresh.length) headline = `${fresh.join(" and ")} closed.`;
      else if (drained && !seen.drained) headline = "The board has no open work left.";

      fs.mkdirSync(stateDir, { recursive: true });
      fs.writeFileSync(store, JSON.stringify(now));
      // The store is kept for every session, so a session that moves its first ticket late still
      // knows what was already true. The note goes only to a session that moved a ticket.
      if (!headline || !moved.size) return "";

      // A milestone that another session closed is news for that session, not for this one.
      if (fresh.length) {
        let tickets = [];
        try {
          const result = spawnSync(process.execPath, [path.join(root, ".factory/cli.mjs"), "ticket", "list", "--json"],
            { cwd: root, encoding: "utf8", timeout: 10_000, maxBuffer: 4 * 1024 * 1024 });
          if (result.status === 0) tickets = JSON.parse(result.stdout).tickets || [];
        } catch {}
        const mine = new Set(tickets.filter((t) => moved.has(t.id)).map((t) => t.milestone));
        const ours = fresh.filter((name) => mine.has(name));
        if (ours.length) headline = `${ours.join(" and ")} closed.`;
        else if (drained && !seen.drained) headline = "The board has no open work left.";
        else return "";
      }
    }

    // ─────────────────────────────────────────── what changed since the last verification

    // Only an explicit repository-wide passing receipt can cover this repository-wide diff.
    // Ticket checks, scoped reports, failed reports and old unscoped prose never advance it.
    // Read committed receipts and use the tested revision, not the later report commit.
    let anchor = null;
    const receipts = (git("ls-tree", "-r", "--name-only", "HEAD", "--", ".factory/artifacts").stdout || "")
      .split("\n").filter((f) => /^\.factory\/artifacts\/verify-[^/]+\.json$/.test(f));
    for (const file of receipts) {
      try {
        const receipt = JSON.parse(git("show", `HEAD:${file}`).stdout);
        if (receipt.scope !== "repository" || receipt.result !== "pass" ||
            !/^[a-f0-9]{40,64}$/.test(receipt.revision || "") ||
            typeof receipt.environment !== "string" || !receipt.environment.trim() ||
            !Array.isArray(receipt.checks) || !receipt.checks.length ||
            !receipt.checks.every((c) => typeof c.command === "string" && c.command.trim() && c.exitCode === 0) ||
            git("merge-base", "--is-ancestor", receipt.revision, "HEAD").status !== 0) continue;
        if (!anchor || git("merge-base", "--is-ancestor", anchor[0], receipt.revision).status === 0) {
          const result = git("show", "-s", "--format=%H%x09%h%x09%ad", "--date=short", receipt.revision);
          if (result.status === 0) anchor = result.stdout.trim().split("\t");
        }
      } catch { /* Invalid proof cannot hide code. */ }
    }

    const from = anchor ? anchor[0] : EMPTY_TREE;

    // The working tree, not HEAD: at a Stop the code that closed the milestone is often still
    // uncommitted, and a note that cannot see it is a note about the wrong pile. Untracked files
    // are left out: scratch output and build products are untracked too, and they are no pile.
    // A new ticket file still names a ticket that rode in the pile, so the board's own are read.
    const lines = (r) => (r.status === 0 ? (r.stdout || "").split("\n").map((f) => f.trim()).filter(Boolean) : []);
    const newTickets = () => lines(git("ls-files", "--others", "--exclude-standard", "--", ".factory/tickets"));
    const changed = new Set();
    if (push) {
      for (const f of [...lines(git("diff", "--name-only", from)), ...newTickets()]) changed.add(f);
    } else {
      // Committed work is in the pile, whoever made it. Uncommitted work can be the work of another
      // session, so a file counts only when this session edited it or named it in a command, and a
      // ticket file only when this session moved that ticket.
      for (const f of lines(git("diff", "--name-only", from, "HEAD"))) changed.add(f);
      const real = (p) => {
        try {
          return fs.realpathSync(p);
        } catch {
          try {
            return path.join(fs.realpathSync(path.dirname(p)), path.basename(p));
          } catch {
            return p;
          }
        }
      };
      const top = real(root);
      const mine = new Set(edited.map((f) => path.relative(top, real(path.resolve(payload.cwd || root, f))).split(path.sep).join("/")));
      for (const f of [...lines(git("diff", "--name-only", "HEAD")), ...newTickets()]) {
        const t = f.match(/^\.factory\/tickets\/[a-z-]+\/([A-Z]\d{3,})/);
        if (t ? moved.has(t[1]) : mine.has(f) || commands.some((c) => c.includes(f))) changed.add(f);
      }
    }

    const isTest = (f) => /(^|\/)(tests?|spec|__tests__)\//.test(f) || /\.(test|spec)\.[a-z]+$/.test(f);
    // Prose and agent skills have no test to name them, and a note about them repeats forever.
    const isProse = (f) => /\.(md|mdx|markdown)$/i.test(f) || /(^|\/)\.[^/]+\/skills\//.test(f);

    const tickets = new Set();
    const code = [];
    for (const f of [...changed].sort()) {
      const t = f.match(/^\.factory\/tickets\/[a-z-]+\/([A-Z]\d{3})/);
      if (t) tickets.add(t[1]);
      if (f.startsWith(".factory/") || isProse(f)) continue;
      code.push(f);
    }
    // A file that .gitattributes marks linguist-generated, or whose first lines say that a tool
    // wrote it, is written by a tool, not by the work.
    const generated = new Set();
    for (const f of code) {
      let head = "";
      try {
        const fd = fs.openSync(path.join(root, f), "r");
        try {
          const buf = Buffer.alloc(4096);
          head = buf.toString("utf8", 0, fs.readSync(fd, buf, 0, buf.length, 0));
        } finally {
          fs.closeSync(fd);
        }
      } catch {}
      if (/@generated|\bDO NOT EDIT\b|\bauto-?generated\b|\bgenerated by\b/i.test(head.split("\n").slice(0, 5).join("\n"))) generated.add(f);
    }
    if (code.length) {
      // Paths on stdin: a diff against the empty tree can name more files than one argv holds.
      const attrs = (spawnSync("git", ["check-attr", "-z", "--stdin", "linguist-generated"],
        { cwd: root, input: code.join("\0"), encoding: "utf8", timeout: 10_000, maxBuffer: 32 * 1024 * 1024 }).stdout || "").split("\0");
      for (let i = 0; i + 2 < attrs.length; i += 3) if (["set", "true"].includes(attrs[i + 2])) generated.add(attrs[i]);
    }
    const touched = code.filter((f) => !isTest(f) && !generated.has(f));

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
    if (!touched.length) return "";

    // ─────────────────────────────────────────── the note

    const list = (files) =>
      files.slice(0, NAMED).join(", ") + (files.length > NAMED ? ` and ${files.length - NAMED} more` : "");
    const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

    const since = anchor
      ? `Since the last verification (${anchor[2]}, ${anchor[1]})`
      : "No repository-wide verification receipt is recorded, so this is everything";

    // Tickets are the better subject when any rode in the pile - they are how the work is
    // named. With none, the files have to speak for themselves.
    const what = tickets.size
      ? `${count(tickets.size, "ticket")} changed ${list(touched)}`
      : `${count(touched.length, "file")} changed with no ticket: ${list(touched)}`;

    return [
      `${headline} ${since}, ${what}.`,
      uncovered.length
        ? `${count(uncovered.length, "changed file")} no test names: ${list(uncovered)}.`
        : "Every changed file is named by some test.",
      "Verify that pile now or carry it further - your call, and nothing here is waiting on the answer.",
    ].join(" ");
  } catch {
    return "";
  }
}

if (isMain(import.meta.url)) {
  const push = process.argv.includes("--push");
  let input = {};
  if (!push) {
    try {
      input = JSON.parse(fs.readFileSync(0, "utf8")) || {};
    } catch {
      process.exit(0);
    }
  }
  const text = runVerifyReminder(input, { push });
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
