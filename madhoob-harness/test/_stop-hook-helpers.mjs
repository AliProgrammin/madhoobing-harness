import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const here = path.dirname(fileURLToPath(import.meta.url));
export const CLI = path.resolve(here, "../bin/factory.mjs");
export const TEMPLATE = path.resolve(here, "../templates/basic");
export const FIXTURES = path.join(here, "fixtures");

export function cleanEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "FACTORY_SESSION"]) {
    if (!(k in extra)) delete env[k];
  }
  return env;
}

export function json(args, opts = {}) {
  const r = spawnSync(process.execPath, [CLI, ...args, "--json"], { cwd: opts.cwd, encoding: "utf8", env: cleanEnv(opts.env) });
  return { code: r.status, data: JSON.parse(r.stdout) };
}

export const as = (id) => ({ env: { FACTORY_SESSION: id } });

const cleanupDirs = [];
process.on("exit", () => {
  for (const d of cleanupDirs) {
    try {
      fs.rmSync(d, { recursive: true, force: true });
    } catch {
      // best effort
    }
  }
});

let goldenProject = null;
export function project() {
  if (!goldenProject) {
    const baseRoot = fs.mkdtempSync(path.join(os.tmpdir(), "stop-hook-golden-"));
    cleanupDirs.push(baseRoot);
    const base = path.join(baseRoot, "app");
    assert.equal(json(["create", base, "--hosts", "codex,cursor,opencode"]).code, 0);
    goldenProject = base;
  }
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stop-hook-test-"));
  cleanupDirs.push(root);
  const dir = path.join(root, "app");
  fs.cpSync(goldenProject, dir, { recursive: true, verbatimSymlinks: true });
  return dir;
}

export function gitRepo(dir) {
  const git = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe", encoding: "utf8" });
  git("init", "-q", "-b", "main");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  git("add", "-A");
  git("commit", "-qm", "F000 initial");
  return git;
}

export const WORK_LINE = JSON.stringify({ message: { content: [{ type: "tool_use", name: "Bash", input: { command: "./factory next --json" } }] } });
export const HANDOFF_LINE = JSON.stringify({ type: "assistant", message: { role: "assistant", content: [{ type: "text", text: "Grilling done. Moving to implementing." }] } });

export function transcriptOf(...lines) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stop-hook-transcript-"));
  cleanupDirs.push(root);
  const p = path.join(root, "t.jsonl");
  fs.writeFileSync(p, lines.join("\n") + "\n");
  return p;
}

export function hook(dir, input = {}) {
  const transcript_path = input.transcript_path ?? transcriptOf(WORK_LINE);
  const r = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/claude.mjs")], {
    input: JSON.stringify({ session_id: "test", cwd: dir, transcript_path, ...input }),
    encoding: "utf8",
    env: cleanEnv(),
  });
  return r.trim() ? JSON.parse(r) : null;
}

export async function engine(dir) {
  return (await import(path.join(dir, ".factory/hooks/engine.mjs"))).decide;
}

export const INPUT = { isSubagent: false, sessionId: "eng", tookWork: true, maxContinuations: 6 };

export function backdate(dir, session, ms) {
  const file = path.join(dir, `.factory/state/keep-going-jobs-${session}`);
  const clock = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const id of Object.keys(clock)) clock[id] -= ms;
  fs.writeFileSync(file, JSON.stringify(clock));
}

export function bash(dir, command, transcript_path) {
  const r = execFileSync(process.execPath, [path.join(dir, ".factory/hooks/cloud-guard.mjs")], {
    cwd: dir,
    encoding: "utf8",
    input: JSON.stringify({
      session_id: "test",
      cwd: dir,
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: { command },
      ...(transcript_path ? { transcript_path } : {}),
    }),
  });
  return r.trim() ? JSON.parse(r).hookSpecificOutput : null;
}

export const KILLS = ["pkill -f node", "pkill node", "sudo pkill -9 -f 'next dev'", "killall Chrome", "npm test; killall -9 Docker"];

export const CODEX_WORK = JSON.stringify({ type: "event_msg", payload: { type: "item_completed", item: { type: "CommandExecution", command: ["/bin/zsh", "-lc", "./factory next"] } } });

export function codexStop(dir, session_id) {
  const r = spawnSync(process.execPath, [path.join(dir, ".factory/hooks/codex.mjs")], {
    cwd: dir,
    encoding: "utf8",
    env: cleanEnv(),
    input: JSON.stringify({ session_id, cwd: dir, hook_event_name: "Stop", transcript_path: transcriptOf(CODEX_WORK) }),
  });
  return r.stdout.trim() ? JSON.parse(r.stdout) : null;
}

export function handoffBoard() {
  const dir = project();
  const git = gitRepo(dir);
  json(["ticket", "new", "Parser"], { cwd: dir });
  json(["ticket", "new", "Later"], { cwd: dir });
  json(["ticket", "new", "Last"], { cwd: dir });
  git("add", "-A");
  git("commit", "-qm", "F001 board");
  json(["ticket", "move", "F001", "in-progress"], { cwd: dir, ...as("sess-a") });
  fs.writeFileSync(path.join(dir, "parse.mjs"), "export const parse = () => 1;\n");
  return dir;
}

/** F126: a wait with no reason, so it is not on the question page. `since` sets its start and
 *  `session` the session that asked (the session of hook() is "test"): the wait is new in this
 *  turn. `since: null` leaves both out, as an old CLI wrote a wait with no --undo. */
export function legacyWait(dir, id, text, { since = new Date().toISOString(), context = "", session = "test" } = {}) {
  const d = path.join(dir, ".factory/tickets/todo");
  const file = path.join(d, fs.readdirSync(d).find((n) => n.startsWith(id)));
  const lines = [`waiting-on: ${text}`, ...(since ? [`waiting-since: ${since}`, ...(session ? [`asked-by: ${session}`] : [])] : []), ...(context ? [`context: ${context}`] : [])];
  const body = fs.readFileSync(file, "utf8").replace(/^(?:waiting-since|context|asked-by):.*\n/gm, "").replace(/^waiting-on:.*$/m, () => lines.join("\n"));
  fs.writeFileSync(file, body);
}

export const ticketText = (dir, id) => {
  for (const s of ["todo", "in-progress", "in-review", "done"]) {
    const d = path.join(dir, ".factory/tickets", s);
    const f = fs.existsSync(d) && fs.readdirSync(d).find((n) => n.startsWith(id));
    if (f) return fs.readFileSync(path.join(d, f), "utf8");
  }
  return null;
};
