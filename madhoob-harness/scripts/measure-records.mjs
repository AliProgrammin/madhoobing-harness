#!/usr/bin/env node
// Count the record keeping of one scripted journey: the `factory` calls an agent makes and the
// git commits that follow. The journey is 3 tickets from todo to done with checks, one decision,
// one report, and the stops a real session has on the way.
//
//   node madhoob-harness/scripts/measure-records.mjs [--harness <dir>] [--journey classic|short]
//
// --harness names a harness folder with bin/ and templates/ (default: this one), so an older
// version can be measured from a `git archive` copy. --journey picks the commands:
//   classic  ticket checks, move in-review, move done, and a report for each ticket
//   short    ticket done for each ticket, and one report for the goal
// A stop runs the board-commit hook of the project, as the host does at the end of a turn.
// The 3 `ticket new` calls and the first commit are the setup, and they are not counted.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const harness = path.resolve(flag("harness", path.join(path.dirname(fileURLToPath(import.meta.url)), "..")));
const journey = flag("journey", "classic");
if (!["classic", "short"].includes(journey)) {
  console.error("--journey must be classic or short");
  process.exit(2);
}

const SESSION = "measure-1";
const env = { ...process.env, FACTORY_SESSION: SESSION };
for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID"]) delete env[k];

const base = fs.mkdtempSync(path.join(os.tmpdir(), "factory-measure-"));
const dir = path.join(base, "app");
const git = (...a) => execFileSync("git", a, { cwd: dir, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

let calls = 0;
function factory(...a) {
  calls++;
  const r = spawnSync(process.execPath, [path.join(dir, ".factory", "cli.mjs"), ...a], { cwd: dir, env, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`factory ${a.join(" ")} exited ${r.status}: ${r.stderr || r.stdout}`);
  return r.stdout;
}
function stop() {
  spawnSync(process.execPath, [path.join(dir, ".factory", "hooks", "board-commit.mjs")], {
    cwd: dir, env, input: JSON.stringify({ session_id: SESSION, hook_event_name: "Stop", cwd: dir }), encoding: "utf8",
  });
}
function codeCommit(id) {
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src", `${id}.txt`), `${id}\n`);
  git("add", "--", `src/${id}.txt`);
  git("commit", "-q", "-m", `${id} Build the change`, "--", `src/${id}.txt`);
}

try {
  execFileSync(process.execPath, [path.join(harness, "bin", "factory.mjs"), "create", dir], { env, stdio: "ignore" });
  git("init", "-q", "-b", "main");
  git("config", "user.email", "measure@example.com");
  git("config", "user.name", "Measure");
  git("config", "commit.gpgsign", "false");
  const ids = ["One", "Two", "Three"].map((t) => JSON.parse(factory("ticket", "new", t, "--json")).item);
  calls = 0;
  git("add", "-A");
  git("commit", "-q", "-m", "setup");
  const first = git("rev-parse", "HEAD").trim();

  factory("memory", "add", "Use plain files", "The board stays plain text.");
  stop();
  for (const id of ids) {
    factory("next");
    factory("ticket", "move", id, "in-progress");
    stop(); // waits on the build agent
    codeCommit(id);
    if (journey === "classic") {
      factory("ticket", "checks", id, "npm test");
      factory("ticket", "move", id, "in-review");
      stop(); // waits on the review
      factory("ticket", "move", id, "done");
      factory("report", "--ticket", id, "the change", "it works", "the next ticket");
      stop();
    } else {
      stop(); // waits on the review
      factory("ticket", "done", id, "npm test");
      stop();
    }
  }
  if (journey === "short") factory("report", "the three changes", "they work", "nothing is left");
  factory("goal", "done", "the three changes");
  stop();

  const subjects = git("log", "--format=%s", `${first}..HEAD`).split("\n").filter(Boolean);
  const result = {
    journey,
    harness: execFileSync(process.execPath, ["-e", `process.stdout.write(require("fs").readFileSync(${JSON.stringify(path.join(harness, "bin", "factory.mjs"))}, "utf8").match(/^const VERSION = "(\\d+)";/m)[1])`]).toString(),
    factoryCalls: calls,
    commits: subjects.length,
    boardCommits: subjects.filter((s) => s.startsWith("board:")).length,
    clean: !git("status", "--porcelain", "--", ".factory", "factory").trim(),
  };
  process.stdout.write(JSON.stringify(result) + "\n");
} finally {
  fs.rmSync(base, { recursive: true, force: true });
}
