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
// Host-neutral: it reads no hook payload and writes no hook output, so every
// host that can run a command at the end of a turn can run this one.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const PATHS = [".factory", "factory"];
// Every operation git records by leaving a file in the git dir. During any of them a
// pathspec commit is refused ("cannot do a partial commit during a merge"), and the board
// files this hook staged would then ride silently into whatever the user commits next.
const IN_FLIGHT = ["MERGE_HEAD", "rebase-merge", "rebase-apply", "CHERRY_PICK_HEAD", "REVERT_HEAD", "BISECT_LOG"];
const git = (...a) => spawnSync("git", a, { encoding: "utf8" });

try {
  const top = git("rev-parse", "--show-toplevel");
  if (top.status !== 0) process.exit(0);
  process.chdir(top.stdout.trim());

  // Detached HEAD: stay out of the way. The changes are not lost - they ride the
  // next Stop.
  if (git("symbolic-ref", "-q", "HEAD").status !== 0) process.exit(0);

  // And a merge, rebase, cherry-pick, revert or bisect mid-flight, which symbolic-ref
  // cannot see: HEAD is still a branch all through a merge. Asked of the git dir rather
  // than of the working tree, so it is right inside a worktree and a submodule too.
  const gitDir = git("rev-parse", "--absolute-git-dir");
  if (gitDir.status !== 0) process.exit(0);
  if (IN_FLIGHT.some((n) => fs.existsSync(path.join(gitDir.stdout.trim(), n)))) process.exit(0);

  if (!git("status", "--porcelain", "--", ...PATHS).stdout.trim()) process.exit(0);

  git("add", "-A", "--", ...PATHS); // .gitignore keeps images and state/ out
  const staged = git("diff", "--cached", "--name-status", "-M", "--", ...PATHS).stdout.trim();
  if (!staged) process.exit(0);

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
  if (git("commit", "-q", "-m", msg, "--", ...PATHS).status !== 0) git("reset", "-q", "--", ...PATHS);
} catch {
  // Never break the Stop flow.
}
process.exit(0);
