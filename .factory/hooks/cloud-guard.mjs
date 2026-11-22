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
const checksMode = (config.match(/^checks:[ \t]*(\S+)/m)?.[1] || "local").toLowerCase();
const remoteCheck = (config.match(/^remote-check:[ \t]*(.+?)[ \t]*$/m)?.[1] || "").trim();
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

// A direct `plannotator annotate` skips the built-in Harness review viewer: its page standard,
// its fixed address, its .review.json contract, and the hand-off of the address to the user.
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
          './factory review <pages> --title "<title>". That command uses the built-in viewer at one fixed address and gives it to the user.',
      },
    }) + "\n",
  );
  process.exit(0);
}

// When .factory/config sets `checks: remote`, refuse local tests, lint, type checks, builds,
// and test stacks in EVERY mode (local and cloud, before and after handoff). Also guard
// `git push` when the repository's own .githooks/pre-push runs local test/docker commands
// without respecting `checks: remote`.
if (checksMode === "remote") {
  const REMOTE_BINS = new Set(["aws", "ssh", "kubectl", "gh", "curl", "terraform", "tofu", "cdk", "sam"]);
  const PM_BINS = new Set(["npm", "pnpm", "yarn", "bun"]);
  const PM_VALUE_FLAGS = new Set(["-C", "--dir", "--cwd", "--prefix", "--filter", "-F", "--workspace"]);
  const NPX_VALUE_FLAGS = new Set(["-p", "--package", "-c", "--call", "--cache", "--userconfig"]);
  const GIT_VALUE_FLAGS = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--config-env"]);
  const DOCKER_COMPOSE_VALUE_FLAGS = new Set(["-f", "--file", "-p", "--project-name", "--env-file", "--profile", "--project-directory"]);
  const LOCAL_SCRIPT_RE = /^(?:t|(?:test|build|lint|typecheck|type-check|check|check-types|e2e|coverage|dev|start)(?:[:_-].*)?)$/;
  const LOCAL_EXEC_BINS = new Set([
    "vitest", "jest", "mocha", "ava", "playwright", "cypress",
    "tsc", "eslint", "biome", "oxlint", "turbo",
    "pytest", "mypy", "ruff", "flake8", "rspec", "phpunit",
  ]);
  const PYTHON_MOD_BINS = new Set(["pytest", "unittest", "mypy", "ruff", "flake8"]);
  const remoteCheckCommands = remoteCheck
    ? parseShell(remoteCheck).commands.map((c) => program(c)).filter((c) => c.length)
    : [];

  const stripLeadingFlags = (args, valueFlags) => {
    let i = 0;
    while (i < args.length) {
      if (args[i] === "--") { i++; break; }
      if (valueFlags.has(args[i]) && i + 1 < args.length) { i += 2; continue; }
      if (args[i].startsWith("-")) { i++; continue; }
      break;
    }
    return args.slice(i);
  };

  const matchesRemoteCheck = (words, w) => {
    if (!remoteCheck) return false;
    const raw = words.join(" ");
    const norm = w.join(" ");
    if (raw === remoteCheck || raw.startsWith(remoteCheck + " ")) return true;
    if (norm === remoteCheck || norm.startsWith(remoteCheck + " ")) return true;
    return remoteCheckCommands.some(
      (rc) => w.length >= rc.length && rc.every((tok, idx) => w[idx] === tok),
    );
  };

  const isBlockedLocalBinary = (args) => {
    if (!args.length) return false;
    const bin = path.basename(args[0]);
    if (LOCAL_EXEC_BINS.has(bin)) return true;
    if (bin === "next") {
      const sub = args.slice(1).find((a) => !a.startsWith("-"));
      return !sub || sub === "build" || sub === "dev" || sub === "start" || sub === "lint";
    }
    if (bin === "vite") {
      const sub = args.slice(1).find((a) => !a.startsWith("-"));
      return !sub || sub === "build" || sub === "dev" || sub === "preview";
    }
    if (bin === "go") {
      const sub = args.slice(1).find((a) => !a.startsWith("-"));
      return sub === "test" || sub === "build";
    }
    if (bin === "cargo") {
      const sub = args.slice(1).find((a) => !a.startsWith("-"));
      return sub === "test" || sub === "build" || sub === "check";
    }
    if (bin === "mvn" || bin === "mvnw" || bin === "gradle" || bin === "gradlew") {
      return args.slice(1).some((a) => !a.startsWith("-") && (a === "test" || a.endsWith(":test")));
    }
    if (bin === "python" || bin === "python3") {
      for (let i = 1; i < args.length; i++) {
        if (args[i] === "-m" && args[i + 1]) return PYTHON_MOD_BINS.has(args[i + 1]);
        if (!args[i].startsWith("-")) break;
      }
      return false;
    }
    if (bin === "docker") {
      const rest = args.slice(1);
      const sub = rest.find((a) => !a.startsWith("-"));
      if (sub === "build") return true;
      if (sub === "buildx") {
        const idx = rest.indexOf("buildx");
        return rest.slice(idx + 1).find((a) => !a.startsWith("-")) === "build";
      }
      if (sub === "compose") {
        const idx = rest.indexOf("compose");
        const after = stripLeadingFlags(rest.slice(idx + 1), DOCKER_COMPOSE_VALUE_FLAGS);
        return after[0] === "up";
      }
      return false;
    }
    if (bin === "docker-compose") {
      const after = stripLeadingFlags(args.slice(1), DOCKER_COMPOSE_VALUE_FLAGS);
      return after[0] === "up";
    }
    return false;
  };

  const isLocalCheckCommand = (words) => {
    const w = program(words);
    if (!w.length) return false;
    const bin = path.basename(w[0]);
    if (matchesRemoteCheck(words, w)) return false;
    if (REMOTE_BINS.has(bin)) return false;
    if (bin === "factory") return false;
    if (bin === "node" && w[1] && /(?:^|\/)(?:\.factory\/cli|factory)\.mjs$/.test(w[1])) return false;
    if (bin === "npx" || bin === "pnpx" || bin === "bunx") {
      const target = stripLeadingFlags(w.slice(1), NPX_VALUE_FLAGS);
      if (!target.length) return false;
      const pkg = target[0].replace(/^@[^/]+\//, "").replace(/@[^@]+$/, "");
      return isBlockedLocalBinary([pkg, ...target.slice(1)]);
    }
    if (PM_BINS.has(bin)) {
      const rest = stripLeadingFlags(w.slice(1), PM_VALUE_FLAGS);
      if (!rest.length) return false;
      const sub = rest[0];
      if (sub === "run" || sub === "run-script") {
        const script = stripLeadingFlags(rest.slice(1), PM_VALUE_FLAGS)[0];
        return Boolean(script && LOCAL_SCRIPT_RE.test(script));
      }
      if (sub === "exec" || sub === "dlx" || (bin === "bun" && sub === "x")) {
        const target = stripLeadingFlags(rest.slice(1), NPX_VALUE_FLAGS);
        return isBlockedLocalBinary(target);
      }
      if (LOCAL_SCRIPT_RE.test(sub)) return true;
      return isBlockedLocalBinary(rest);
    }
    return isBlockedLocalBinary(w);
  };

  const isGitPushWithoutBypass = (words) => {
    const w = program(words);
    if (!w.length || path.basename(w[0]) !== "git") return false;
    const rest = stripLeadingFlags(w.slice(1), GIT_VALUE_FLAGS);
    if (rest[0] !== "push") return false;
    if (rest.slice(1).includes("--no-verify")) return false;
    if (words.some((tok) => tok === "SKIP_GATE=1")) return false;
    if (/(?:^|[\s;&|()])SKIP_GATE=1(?=$|[\s;&|()])/.test(command)) return false;
    return true;
  };

  const prePushRunsLocalChecks = () => {
    const hookPath = path.join(root, ".githooks", "pre-push");
    if (!fs.existsSync(hookPath)) return false;
    let text = "";
    try {
      text = fs.readFileSync(hookPath, "utf8");
    } catch {
      return false;
    }
    const activeLines = text.split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");
    const hasLocalCmd = /\b(?:npm|pnpm|yarn|vitest|jest|pytest|docker(?:-compose)?|cargo)\b|\bgo\s+test\b/.test(activeLines);
    if (!hasLocalCmd) return false;
    const respectsRemote = /checks:/i.test(activeLines) && /\bremote\b/i.test(activeLines);
    return !respectsRemote;
  };

  if (parsed.commands.some(isLocalCheckCommand)) {
    if (mode === "cloud") {
      const outbox = path.join(root, ".factory", "state", "outbox.jsonl");
      fs.mkdirSync(path.dirname(outbox), { recursive: true });
      fs.appendFileSync(outbox, JSON.stringify({ kind: "refused", command, rule: "checks: remote", at: new Date().toISOString() }) + "\n");
    }
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision: "deny",
          permissionDecisionReason:
            "This project sets checks: remote in .factory/config. Do not run tests, lint, type checks, builds, or local stacks on this laptop. Run them remotely instead" +
            (remoteCheck ? `: ${remoteCheck}.` : " (for example AWS CodeBuild, staging, or CI)."),
        },
      }) + "\n",
    );
    process.exit(0);
  }

  if (parsed.commands.some(isGitPushWithoutBypass) && prePushRunsLocalChecks()) {
    if (mode === "cloud") {
      const outbox = path.join(root, ".factory", "state", "outbox.jsonl");
      fs.mkdirSync(path.dirname(outbox), { recursive: true });
      fs.appendFileSync(outbox, JSON.stringify({ kind: "refused", command, rule: "checks: remote pre-push", at: new Date().toISOString() }) + "\n");
    }
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision: "deny",
          permissionDecisionReason:
            `This project sets checks: remote in .factory/config, and its .githooks/pre-push runs checks on this laptop. Run the remote check first (${remoteCheck || "AWS/CodeBuild/CI"}), then push with SKIP_GATE=1 git push or git push --no-verify.`,
        },
      }) + "\n",
    );
    process.exit(0);
  }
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
