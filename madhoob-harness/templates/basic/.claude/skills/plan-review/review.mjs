#!/usr/bin/env node
// Delegates plan review to the built-in `./factory review` Harness Plannotator server.
//
//   node .claude/skills/plan-review/review.mjs --title "<title>" <page> [<page> ...] [--port <n>] [--no-open]
//
// Zero external Plannotator binary required.
// stdout is the review JSON object: {"version":1,"plan":...,"decision":"approved"|"annotated",...}.
// Exit codes: 0 answered, 2 bad arguments, 4 port busy / unexpected error.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const say = (text) => process.stderr.write(text + "\n");
const args = process.argv.slice(2);

let title = "";
let port = "";
let noOpen = false;
const files = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--title") {
    title = args[++i] || "";
  } else if (a === "--port") {
    port = args[++i] || "";
  } else if (a === "--no-open") {
    noOpen = true;
  } else if (a.startsWith("--")) {
    say(`Unknown flag: ${a}`);
    process.exit(2);
  } else {
    files.push(path.resolve(a));
  }
}

const missing = files.filter((f) => !fs.existsSync(f));
if (!title || !files.length || missing.length) {
  say(missing.length ? `No such page: ${missing.join(", ")}` : 'Usage: review.mjs --title "<title>" <page> [<page> ...]');
  process.exit(2);
}

// Prefer the project's vendored CLI; when run from the harness template directly, use bin/factory.mjs.
function findCli() {
  let dir = process.cwd();
  for (;;) {
    const vendored = path.join(dir, ".factory", "cli.mjs");
    if (fs.existsSync(vendored)) return vendored;
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  const here = path.dirname(fileURLToPath(import.meta.url));
  const harnessCli = path.resolve(here, "../../../../../bin/factory.mjs");
  if (fs.existsSync(harnessCli)) return harnessCli;
  return null;
}

const cli = findCli();
if (!cli) {
  say("Could not locate .factory/cli.mjs. Run `./factory review` from inside the project.");
  process.exit(4);
}

const cliArgs = [cli, "review", ...files, "--title", title];
if (port) cliArgs.push("--port", port);
if (noOpen) cliArgs.push("--no-open");

const child = spawn(process.execPath, cliArgs, {
  cwd: process.cwd(),
  env: process.env,
  stdio: "inherit",
});

for (const sig of ["SIGTERM", "SIGINT", "SIGHUP"]) {
  process.on(sig, () => child.kill(sig));
}

child.on("close", (code, signal) => {
  if (signal) process.exit(128);
  process.exit(code ?? 1);
});
