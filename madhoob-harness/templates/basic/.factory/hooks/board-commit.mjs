#!/usr/bin/env node
// Stop hook: commit the board so its history survives the machine.
//
// The board is tracked text - tickets, milestones, memory.md, plans, verify
// reports. Without this, that history only grows when somebody remembers to
// commit it, and nobody does: the work is the ticket, not the commit. So the
// board is committed for them, every turn.
//
// It commits ONLY .factory/ and the ./factory launcher - never code, never
// .gitignore. It prints nothing to stdout (Stop-hook stdout wakes the agent
// again) and it always exits 0 (a broken commit must never hold a session open).
//
// Host-neutral: it reads only the session id of the hook payload and writes no
// hook output, so every host that can run a command at the end of a turn can run
// this one.
//
// One board commit for a run of stops: when HEAD is the board commit this hook
// made for the same session, and nothing else came after it, the new board
// changes fold into it. A commit that was pushed, that holds a file outside the
// board, or that this hook did not make is never rewritten: a new commit is made.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The logins of the user never go into a board commit, even when git tracks the file (B070).
const PATHS = [".factory", "factory", ":(exclude).factory/credentials.md"];
// Every operation git records by leaving a file in the git dir. During any of them a
// pathspec commit is refused ("cannot do a partial commit during a merge"), and the board
// files this hook staged would then ride silently into whatever the user commits next.
const IN_FLIGHT = ["MERGE_HEAD", "rebase-merge", "rebase-apply", "CHERRY_PICK_HEAD", "REVERT_HEAD", "BISECT_LOG"];
const git = (...a) => spawnSync("git", a, { encoding: "utf8", timeout: 15_000 });

function isMain(metaUrl) {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(fileURLToPath(metaUrl)) === fs.realpathSync(path.resolve(process.argv[1]));
  } catch {
    return path.resolve(fileURLToPath(metaUrl)) === path.resolve(process.argv[1]);
  }
}

export function runBoardCommit(input) {
  let prevCwd = "";
  try {
    prevCwd = process.cwd();
  } catch {}

  try {
    // The session of this stop, from the hook payload. No session, no fold.
    let session = "";
    if (input && typeof input === "object") {
      const id = String(input.session_id || input.conversation_id || "");
      if (/^[\w.:-]+$/.test(id) && !id.includes("..")) session = id;
      if (typeof input.cwd === "string" && input.cwd) {
        process.chdir(input.cwd);
      }
    }

    const top = git("rev-parse", "--show-toplevel");
    if (top.status !== 0) return;
    process.chdir(top.stdout.trim());

    // Detached HEAD: stay out of the way. The changes are not lost - they ride the
    // next Stop.
    if (git("symbolic-ref", "-q", "HEAD").status !== 0) return;

    // And a merge, rebase, cherry-pick, revert or bisect mid-flight, which symbolic-ref
    // cannot see: HEAD is still a branch all through a merge. Asked of the git dir rather
    // than of the working tree, so it is right inside a worktree and a submodule too.
    const gitDir = git("rev-parse", "--absolute-git-dir");
    if (gitDir.status !== 0) return;
    if (IN_FLIGHT.some((n) => fs.existsSync(path.join(gitDir.stdout.trim(), n)))) return;

    if (!git("status", "--porcelain", "--", ...PATHS).stdout.trim()) return;

    // What the user staged before this hook ran stays staged if the commit fails (audit HOOK-L11).
    const userStaged = new Set(git("diff", "--cached", "--name-only", "--", ...PATHS).stdout.split("\n").filter(Boolean));
    git("add", "-A", "--", ...PATHS); // .gitignore keeps images and state/ out
    if (!git("diff", "--cached", "--name-status", "--", ...PATHS).stdout.trim()) return;

    // The record of the last board commit lives in the git dir of this worktree. HEAD is that
    // commit, of this session, with one parent, only board files, on no remote and on no other
    // branch: then this stop amends it. Any doubt makes a new commit.
    const record = path.join(gitDir.stdout.trim(), "factory-board-commit");
    const head = git("rev-parse", "-q", "--verify", "HEAD").stdout.trim();
    let last = {};
    try {
      last = JSON.parse(fs.readFileSync(record, "utf8")) || {};
    } catch {}
    const branch = git("symbolic-ref", "-q", "HEAD").stdout.trim();
    const fold =
      Boolean(session && head) && last.session === session && last.sha === head &&
      git("rev-list", "--parents", "-n", "1", head).stdout.trim().split(" ").length === 2 &&
      git("log", "-1", "--format=%s", head).stdout.startsWith("board:") &&
      git("diff-tree", "--no-commit-id", "--name-only", "-r", head).stdout.split("\n").filter(Boolean)
        .every((f) => f === "factory" || f.startsWith(".factory/")) &&
      git("for-each-ref", "--contains", head, "--format=%(refname)", "refs/heads", "refs/remotes", "refs/tags").stdout
        .split("\n").filter(Boolean).every((ref) => ref === branch);

    const staged = git("diff", "--cached", "--name-status", "-M", ...(fold ? [`${head}~1`] : []), "--", ...PATHS).stdout.trim();

    // "board: F031 to in-review, C027 new" - read off the staged diff, so the
    // message says what moved without trusting anything but git.
    const parts = [];
    for (const line of staged.split("\n")) {
      const [code, a, b] = line.split("\t");
      const dest = b || a;
      const m = dest && dest.match(/tickets\/(todo|in-progress|in-review|done|cancelled|blocked)\/([A-Z]\d{3})/);
      if (m && code.startsWith("R")) parts.push(`${m[2]} to ${m[1]}`);
      else if (m && code === "A") parts.push(`${m[2]} new`);
      else if (dest && dest.endsWith("memory.md")) parts.push("memory");
      else if (dest && dest.endsWith("progress.md")) parts.push("progress");
    }
    const uniq = [...new Set(parts)];
    const msg = "board: " + (uniq.length ? uniq.slice(0, 3).join(", ") : "update");

    // A pathspec commit takes these paths' state and leaves anything the user
    // staged elsewhere staged and uncommitted. No author flags: the commit is
    // under the user's own git identity, like every other commit here.
    // A commit can still fail - a pre-commit hook, a signing prompt. Then the board files this
    // hook staged go back to unstaged, so they never ride into the user's next commit.
    if (git("commit", "-q", ...(fold ? ["--amend"] : []), "-m", msg, "--", ...PATHS).status !== 0) {
      const ours = git("diff", "--cached", "--name-only", "--", ...PATHS).stdout.split("\n").filter((f) => f && !userStaged.has(f));
      if (ours.length) git("reset", "-q", "--", ...ours);
    }
    else if (session) fs.writeFileSync(record, JSON.stringify({ session, sha: git("rev-parse", "HEAD").stdout.trim() }) + "\n");
    else fs.rmSync(record, { force: true });
  } catch {
    // Never break the Stop flow.
  } finally {
    if (prevCwd) {
      try {
        process.chdir(prevCwd);
      } catch {}
    }
  }
}

if (isMain(import.meta.url)) {
  let input = {};
  try {
    input = JSON.parse(fs.readFileSync(0, "utf8")) || {};
  } catch {}
  runBoardCommit(input);
  process.exit(0);
}
