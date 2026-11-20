#!/usr/bin/env node
// PreToolUse hook on Bash and on the file edit tools. Each call keeps the session's heartbeat.
// A kill by process name or pattern is refused in every mode: it reaches the processes of other
// agents. In cloud mode nobody can say "stop" before a command that cannot be undone, so the
// short list of those is refused here and the attempt is written to the outbox. In local mode
// the person at the keyboard is the guard until the handoff line. After it, the project's
// `guard:` lines apply too.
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

// This hook runs on every Bash call and every file edit, so it is where a working Claude Code
// session keeps its heartbeat - and with it the ticket it builds. A session that edits for an
// hour with no Bash call is still alive.
beat(root, input.session_id);
if (input.tool_name && input.tool_name !== "Bash") process.exit(0);

let config = "";
try {
  config = fs.readFileSync(path.join(root, ".factory", "config"), "utf8");
} catch {}
const mode = config.match(/^mode:[ \t]*(\S+)/m)?.[1] || "local";
const command = String(input.tool_input?.command || "");

// The simple commands and heredocs that a shell line runs, each command as its words with the
// quotes taken off. Text inside quotes is one word and never a command: `git commit -m "fix;
// pkill no longer hangs"` runs git only, and `python3 -c "..."` / `node -e "..."` stays one
// command whose script is not parsed as shell commands. Heredoc bodies (`<<EOF ... EOF`) are
// captured separately and skipped so their lines are never parsed as shell commands. A command
// substitution and the script of `bash -c` do run, so they are read too. A command that reads
// the output of a pipe carries the command before the pipe as `after`.
function parseShell(text, depth = 0) {
  const commands = [];
  const heredocs = [];
  const pending = [];
  const inner = [];
  let words = [];
  let word = "";
  let has = false;
  let quote = "";
  let pipeFrom = null;
  const endWord = () => {
    if (has) words.push(word);
    word = "";
    has = false;
  };
  const endCommand = () => {
    endWord();
    if (words.length) {
      if (pipeFrom) words.after = pipeFrom;
      commands.push(words);
    }
    words = [];
  };
  // The end of a substitution that starts at text[i]: the matching ")" or "`".
  const close = (i) => {
    if (text[i] === "`") {
      const end = text.indexOf("`", i + 1);
      return end < 0 ? text.length : end;
    }
    let open = 0;
    for (let j = i + 1; j < text.length; j++) {
      if (text[j] === "(") open++;
      else if (text[j] === ")" && --open === 0) return j;
    }
    return text.length;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote === "'") {
      if (c === "'") quote = "";
      else word += c;
      continue;
    }
    if (c === "\\") {
      word += text[i + 1] ?? "";
      has = true;
      i++;
      continue;
    }
    if ((c === "$" && text[i + 1] === "(") || c === "`") {
      const start = c === "`" ? i : i + 1;
      const end = close(start);
      inner.push(text.slice(start + 1, end));
      word += text.slice(i, end + 1);
      has = true;
      i = end;
      continue;
    }
    if (quote === '"') {
      if (c === '"') quote = "";
      else word += c;
      continue;
    }
    if (c === "'" || c === '"') {
      quote = c;
      has = true;
    } else if (c === "#" && !has) {
      const end = text.indexOf("\n", i);
      i = end < 0 ? text.length : end - 1;
    } else if (c === "<" && text[i + 1] === "<" && text[i + 2] !== "<") {
      endWord();
      let j = i + 2;
      let stripTabs = false;
      if (text[j] === "-") {
        stripTabs = true;
        j++;
      }
      while (j < text.length && (text[j] === " " || text[j] === "\t")) j++;
      let delim = "";
      let quoted = false;
      let dQuote = "";
      while (j < text.length) {
        const ch = text[j];
        if (dQuote) {
          if (ch === dQuote) {
            dQuote = "";
            j++;
          } else if (dQuote === '"' && ch === "\\" && j + 1 < text.length) {
            delim += text[j + 1];
            j += 2;
          } else {
            delim += ch;
            j++;
          }
        } else if (ch === "'" || ch === '"') {
          quoted = true;
          dQuote = ch;
          j++;
        } else if (ch === "\\" && j + 1 < text.length) {
          quoted = true;
          delim += text[j + 1];
          j += 2;
        } else if (/[\s;&|()<>#]/.test(ch)) {
          break;
        } else {
          delim += ch;
          j++;
        }
      }
      if (delim) {
        pending.push({ delim, stripTabs, quoted });
        i = j - 1;
      } else {
        word += "<<";
        has = true;
        i++;
      }
    } else if (/[;&|()\n]/.test(c)) {
      endCommand();
      pipeFrom = c === "|" && text[i + 1] !== "|" && text[i - 1] !== "|" ? commands.at(-1) : null;
      if (c === "\n" && pending.length) {
        let pos = i + 1;
        for (const hd of pending) {
          const bodyLines = [];
          while (pos < text.length) {
            const nl = text.indexOf("\n", pos);
            const lineEnd = nl < 0 ? text.length : nl;
            const rawLine = text.slice(pos, lineEnd);
            const checkLine = (hd.stripTabs ? rawLine.replace(/^\t+/, "") : rawLine).replace(/\r$/, "");
            pos = nl < 0 ? text.length : nl + 1;
            if (checkLine === hd.delim) break;
            bodyLines.push(rawLine);
          }
          heredocs.push({ ...hd, body: bodyLines.join("\n") });
        }
        pending.length = 0;
        i = pos - 1;
      }
    } else if (/\s/.test(c)) endWord();
    else {
      word += c;
      has = true;
    }
  }
  endCommand();
  if (depth < 3) {
    for (const sub of inner) {
      const parsed = parseShell(sub, depth + 1);
      commands.push(...parsed.commands);
      heredocs.push(...parsed.heredocs);
    }
    for (const w of [...commands]) {
      const script = w.indexOf("-c");
      if (/^(ba|z|da|k)?sh$/.test(path.basename(w[0])) && script > 0 && w[script + 1]) {
        const parsed = parseShell(w[script + 1], depth + 1);
        commands.push(...parsed.commands);
        heredocs.push(...parsed.heredocs);
      }
    }
  }
  return { commands, heredocs };
}
const commandsOf = (text) => parseShell(text).commands;

// A kill by name or pattern reaches every matching process on the machine: the checks and
// servers of other agents, and the user's own apps. `pkill -f` once closed Docker and Chrome
// (P7), and a build agent once stopped the test run of another agent. A kill by PID reaches
// only that process. pkill with no pattern - only -P, -u and the like - is narrow and passes.
// A kill of the PIDs that pgrep or pidof finds by name is a kill by pattern too: through a
// pipe into kill or xargs kill, or through $(...) or backticks.
const PKILL_VALUE = new Set(["-F", "-G", "-M", "-N", "-P", "-U", "-d", "-g", "-t", "-u", "-s", "--signal", "--parent", "--pgroup", "--session", "--terminal", "--uid", "--euid", "--group", "--pidfile"]);
const WRAPPERS = new Set(["sudo", "env", "nohup", "command", "exec", "time", "nice", "timeout", "xargs", "caffeinate"]);
// The words of the program that a command runs, with its wrappers and their options removed.
function program(words) {
  const w = [...words];
  while (w.length) {
    if (/^\w+=/.test(w[0]) || (w[0].startsWith("-") && w.length > 1) || /^\d+[smhd]?$/.test(w[0]) || w[0] === "{}") w.shift();
    else if (WRAPPERS.has(path.basename(w[0]))) w.shift();
    else break;
  }
  return w;
}
// pkill or pgrep with a name or -f: it selects processes by pattern.
function byPattern(w) {
  for (let i = 1; i < w.length; i++) {
    if (PKILL_VALUE.has(w[i])) i++;
    else if (/^-[a-zA-Z]*f/.test(w[i]) || !w[i].startsWith("-")) return true;
  }
  return false;
}
function findsByPattern(words) {
  const w = program(words);
  const name = path.basename(w[0] || "");
  return name === "pidof" || (name === "pgrep" && byPattern(w));
}
function killsByPattern(words) {
  const w = program(words);
  const name = path.basename(w[0] || "");
  if (name === "killall") return true;
  if (name === "pkill") return byPattern(w);
  if (name !== "kill") return false;
  if (words.after && findsByPattern(words.after)) return true;
  return w.slice(1).some((arg) => /\$\(|`/.test(arg) && commandsOf(arg).some(findsByPattern));
}

const parsed = parseShell(command);

if (parsed.commands.some(killsByPattern)) {
  if (mode === "cloud") {
    const outbox = path.join(root, ".factory", "state", "outbox.jsonl");
    fs.mkdirSync(path.dirname(outbox), { recursive: true });
    fs.appendFileSync(outbox, JSON.stringify({ kind: "refused", command, rule: "pkill or killall by name", at: new Date().toISOString() }) + "\n");
  }
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason:
          "This command stops processes by name or pattern (pkill -f, pkill <name>, killall, or kill of the PIDs that pgrep or pidof finds). That reaches the checks and servers of other agents and the user's own apps. " +
          "Stop only a process you started, by its PID: kill <pid>. Get the PID when you start the process, for example with $!.",
      },
    }) + "\n",
  );
  process.exit(0);
}

// Claude Code prompts the user on Bash heredocs that contain backticks, $( or ${, even in
// bypass mode (D195). Refuse those in every mode and point the agent to the Write tool.
if (parsed.heredocs.some((h) => /`|\$\(|\$\{/.test(h.body))) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason:
          "Do not put code with backticks, $(...) or ${...} in a Bash heredoc (<<). Claude Code asks the user on those heredocs even in bypass mode. " +
          "Write the file with the Write tool, then run it (for example, python3 /abs/path/script.py).",
      },
    }) + "\n",
  );
  process.exit(0);
}

// A direct `plannotator annotate` skips the plan-review skill: its page standard, its fixed
// address, its closed share setting and the hand-off of the address to the user. An agent once
// joined four board files into one page on a random port this way. The skill command runs
// Plannotator itself, without Bash, so it passes.
const REVIEW = ".claude/skills/plan-review/review.mjs";
if (fs.existsSync(path.join(root, REVIEW)) && parsed.commands.some((words) => {
  const w = program(words);
  return path.basename(w[0] || "") === "plannotator" && w[1] === "annotate";
})) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason:
          "Do not run plannotator annotate directly. Read .claude/skills/plan-review/SKILL.md, make the page to its standard, then run: " +
          `node ${REVIEW} --title "<title>" <pages>. That command uses one fixed address and gives it to the user.`,
      },
    }) + "\n",
  );
  process.exit(0);
}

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

const LOCAL_RULES = [[`guard: ${guarded}`, () => guarded !== undefined]];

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
