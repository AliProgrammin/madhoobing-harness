#!/usr/bin/env node
// PreToolUse hook on Bash. In cloud mode nobody can say "stop" before a command that cannot
// be undone, so the short list of those is refused here and the attempt is written to the
// outbox. In local mode it does nothing at all: the person at the keyboard is the guard.
//
// Claude Code's contract: stdin carries { tool_name, tool_input: { command }, cwd, ... }. To
// deny, print { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision:
// "deny", permissionDecisionReason } } and exit 0. No output means no decision.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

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

let mode = "local";
try {
  mode = fs.readFileSync(path.join(root, ".factory", "config"), "utf8").match(/^mode:[ \t]*(\S+)/m)?.[1] || "local";
} catch {}
if (mode !== "cloud") process.exit(0);

const command = String(input.tool_input?.command || "");
const cwd = input.cwd || root;

// One shell line is several commands. Each is judged alone, so `cd x && rm -rf y` reads as
// an rm, and a `git push` after a `&&` is still a push.
const segments = command.split(/\s*(?:&&|\|\||;|\||\n)\s*/).filter(Boolean);
const words = (seg) => seg.trim().split(/\s+/).map((w) => w.replace(/^["']|["']$/g, ""));

// The branch a bare `git push` would push: git's answer, or nothing where git has none.
function currentBranch() {
  const r = spawnSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd, encoding: "utf8", timeout: 5_000 });
  return r.status === 0 ? r.stdout.trim() : "";
}

function pushesToMain() {
  for (const seg of segments) {
    const w = words(seg);
    const at = w.indexOf("push");
    if (w[0] !== "git" || at === -1) continue;
    const args = w.slice(at + 1).filter((a) => !a.startsWith("-"));
    if (args.some((a) => /(^|[:/])(main|master)$/.test(a))) return true;
    // `git push`, `git push origin`, `git push origin HEAD`: the current branch goes.
    if (args.length <= 1 || args[1] === "HEAD") return ["main", "master"].includes(currentBranch());
  }
  return false;
}

// `rm -rf <target>` is allowed inside the project and refused anywhere else. A target the hook
// cannot resolve - a shell variable - is refused too, because it could be anywhere.
function removesOutside() {
  for (const seg of segments) {
    const w = words(seg);
    if (w[0] === "sudo") w.shift();
    if (w[0] !== "rm") continue;
    const flags = w.slice(1).filter((a) => a.startsWith("-"));
    const recursive = flags.some((f) => f === "--recursive" || /^-[a-zA-Z]*[rR]/.test(f));
    const force = flags.some((f) => f === "--force" || /^-[a-zA-Z]*f/.test(f));
    if (!recursive || !force) continue;
    for (const target of w.slice(1).filter((a) => !a.startsWith("-"))) {
      if (target.includes("$")) return true;
      const full = path.resolve(cwd, target.replace(/^~(?=$|\/)/, os.homedir()));
      if (full !== root && !full.startsWith(root + path.sep)) return true;
    }
  }
  return false;
}

const RULES = [
  ["git push --force", () => /\bgit\s+push\b[^;&|\n]*\s(?:--force(?:-with-lease)?|-f)\b/.test(command)],
  ["git push to main or master", pushesToMain],
  ["rm -rf outside the project", removesOutside],
  ["DROP TABLE", () => /\bDROP\s+TABLE\b/i.test(command)],
  ["DROP DATABASE", () => /\bDROP\s+DATABASE\b/i.test(command)],
  ["TRUNCATE", () => /\bTRUNCATE\b/i.test(command)],
  ["terraform destroy", () => /\bterraform\s+destroy\b/.test(command)],
  ["sst remove", () => /\bsst\s+remove\b/.test(command)],
  ["a stage called prod or production", () => /(?:--stage|\bstage)[=\s:]+["']?(?:prod|production)\b/i.test(command)],
];

const hit = RULES.find(([, test]) => test());
if (!hit) process.exit(0);

const outbox = path.join(root, ".factory", "state", "outbox.jsonl");
fs.mkdirSync(path.dirname(outbox), { recursive: true });
fs.appendFileSync(outbox, JSON.stringify({ kind: "refused", command, rule: hit[0], at: new Date().toISOString() }) + "\n");

process.stdout.write(
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason:
        `Cloud mode refuses this command: it matches "${hit[0]}", and nobody is at the keyboard to undo it. ` +
        "The attempt is recorded in .factory/state/outbox.jsonl. If the goal truly needs it, record that with " +
        './factory ticket wait <id> "<what you need>" --to admin and go on with the rest of the goal.',
    },
  }) + "\n",
);
process.exit(0);
