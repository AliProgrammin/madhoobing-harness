#!/usr/bin/env node
// PreToolUse hook on Bash. In cloud mode nobody can say "stop" before a command that cannot
// be undone, so the short list of those is refused here and the attempt is written to the
// outbox. In local mode the person at the keyboard is the guard until the handoff line. After
// it, a narrow local list applies: a kill by process name, and the project's `guard:` lines.
//
// Claude Code's contract: stdin carries { tool_name, tool_input: { command }, cwd, ... }. To
// deny, print { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision:
// "deny", permissionDecisionReason } } and exit 0. No output means no decision.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { beat, scanLines } from "./engine.mjs";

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

// This hook runs on every Bash call, so it is where a working Claude Code session keeps its
// heartbeat - and with it the ticket it builds.
beat(root, input.session_id);

let config = "";
try {
  config = fs.readFileSync(path.join(root, ".factory", "config"), "utf8");
} catch {}
const mode = config.match(/^mode:[ \t]*(\S+)/m)?.[1] || "local";

// Did this session print the handoff line? Before it the user is at the keyboard and is the
// guard. After it nobody watches a local session either, so the local list below applies.
// Only the agent's own text counts, never a user message that quotes the line.
const HANDOFF = "Grilling done. Moving to implementing.";
function handedOff() {
  let found = false;
  scanLines(input.transcript_path, (line) => {
    if (!line.includes(HANDOFF)) return false;
    try {
      const message = JSON.parse(line)?.message;
      found = message?.role === "assistant" && Array.isArray(message.content) &&
        message.content.some((b) => b?.type === "text" && String(b.text).includes(HANDOFF));
    } catch {}
    return found;
  });
  return found;
}
if (mode !== "cloud" && !handedOff()) process.exit(0);

const command = String(input.tool_input?.command || "");
const cwd = input.cwd || root;

// One shell line is several commands. Each is judged alone, so `cd x && rm -rf y` reads as
// an rm, and a `git push` after a `&&` is still a push.
const segments = command.split(/\s*(?:&&|\|\||;|\||\n)\s*/).filter(Boolean);
const words = (seg) => seg.trim().split(/\s+/).map((w) => w.replace(/^["']|["']$/g, ""));

// Text tools only read and print, so a pipeline made of them alone cannot run SQL or a
// deploy: the words it searches for or commits are not a command (audit M5). A command
// substitution can run anything, so a pipeline with one never counts as text.
const TEXT_TOOLS = new Set(["grep", "egrep", "fgrep", "rg", "ag", "truncate", "head", "tail", "wc", "sort", "uniq", "cut", "less"]);
const GIT_TEXT = new Set(["commit", "log", "grep", "show", "diff", "tag", "status"]);
const textOnly = (pipeline) =>
  !/\$\(|`|<\(/.test(pipeline) &&
  pipeline.split("|").every((stage) => {
    const w = words(stage);
    return TEXT_TOOLS.has(w[0]) || (w[0] === "git" && GIT_TEXT.has(w[1]));
  });
const spoken = command.split(/\s*(?:&&|\|\||;|\n)\s*/).filter((p) => p && !textOnly(p)).join("\n");

// A kill by name or pattern reaches every matching process on the machine, the user's own
// apps too: `pkill -f` once closed Docker and Chrome (P7). A kill by PID reaches only that
// process. pkill with no pattern - only -P, -u and the like - is narrow and passes.
const PKILL_VALUE = new Set(["-F", "-G", "-M", "-N", "-P", "-U", "-d", "-g", "-t", "-u", "-s", "--signal", "--parent", "--pgroup", "--session", "--terminal", "--uid", "--euid", "--group", "--pidfile"]);
function killsByName() {
  for (const seg of segments) {
    const w = words(seg);
    if (w[0] === "sudo") w.shift();
    if (w[0] === "killall") return true;
    if (w[0] !== "pkill") continue;
    for (let i = 1; i < w.length; i++) {
      if (PKILL_VALUE.has(w[i])) i++;
      else if (!w[i].startsWith("-")) return true;
    }
  }
  return false;
}

// The project's own list: `guard: <pattern>` lines in .factory/config, each a regular
// expression a command must not match - a demo database, a shared service.
const GUARDS = [...config.matchAll(/^guard:[ \t]*(.+?)[ \t]*$/gm)].map((m) => m[1]);
const guarded = GUARDS.find((p) => {
  try {
    return new RegExp(p).test(command);
  } catch {
    return command.includes(p);
  }
});

const LOCAL_RULES = [
  ["pkill or killall by name", killsByName],
  [`guard: ${guarded}`, () => guarded !== undefined],
];

const local = LOCAL_RULES.find(([, test]) => test());
if (mode !== "cloud") {
  if (!local) process.exit(0);
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason:
          `After the handoff nobody watches this session, and this command matches "${local[0]}": it can reach the user's own apps or data. ` +
          "Stop only a process you started, by its PID: kill <pid>. If the goal truly needs this command, record that with " +
          './factory ticket wait <id> "<what you need>" and go on with the rest of the goal.',
      },
    }) + "\n",
  );
  process.exit(0);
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
  ["git push --force", () => /\bgit\s+push\b[^;&|\n]*\s(?:--force(?:-with-lease)?|-f)\b/.test(spoken)],
  ["rm -rf outside the project", removesOutside],
  ["DROP TABLE", () => /\bDROP\s+TABLE\b/i.test(spoken)],
  ["DROP DATABASE", () => /\bDROP\s+DATABASE\b/i.test(spoken)],
  ["TRUNCATE", () => /\bTRUNCATE\b/i.test(spoken)],
  ["terraform destroy", () => /\bterraform\s+destroy\b/.test(spoken)],
  ["sst remove", () => /\bsst\s+remove\b/.test(spoken)],
  ["a stage called prod or production", () => /(?:--stage|\bstage)[=\s:]+["']?(?:prod|production)\b/i.test(spoken)],
  ...LOCAL_RULES,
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
