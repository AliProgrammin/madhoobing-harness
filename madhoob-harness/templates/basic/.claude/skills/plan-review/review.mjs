#!/usr/bin/env node
// Opens ONE Plannotator review for every page given, at one address, and waits for the reader.
//
//   node .claude/skills/plan-review/review.mjs --title "<title>" <page> [<page> ...]
//
// stdout is the one JSON object of Plannotator: {"decision":"approved"|"annotated","feedback":...}.
// The address goes to stderr and to .factory/state/browser.url (the `browser-qa` skill).
// Exit codes: 0 the reader answered, 2 bad arguments, 3 plannotator is not installed,
// 4 each port of the range is busy. Any other code is the exit code of plannotator.
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const INSTALL = "curl -fsSL https://plannotator.ai/install.sh | bash -s -- --minimal";
// One fixed range, so the reader finds each review at an address they know.
const PORTS = Array.from({ length: 10 }, (_, i) => 4390 + i);

const say = (text) => process.stderr.write(text + "\n");
const args = process.argv.slice(2);
const at = args.indexOf("--title");
const title = at === -1 ? "" : args[at + 1] || "";
const files = args.filter((_, i) => at === -1 || (i !== at && i !== at + 1)).map((f) => path.resolve(f));
const missing = files.filter((f) => !fs.existsSync(f));
if (!title || !files.length || missing.length) {
  say(missing.length ? `No such page: ${missing.join(", ")}` : 'Usage: review.mjs --title "<title>" <page> [<page> ...]');
  process.exit(2);
}

// The installer puts the binary in ~/.local/bin, which is not on each shell's PATH.
const folders = [...(process.env.PATH || "").split(path.delimiter).filter(Boolean), path.join(os.homedir(), ".local", "bin")];
const binary = folders.map((d) => path.join(d, "plannotator")).find((f) => fs.existsSync(f));
if (!binary) {
  say("Plannotator is not installed. The harness installs nothing. The user installs it with:");
  say(`  ${INSTALL}`);
  say("Until then, give the user these pages to open:");
  for (const f of files) say(`  ${f}`);
  process.exit(3);
}

const free = (port) => new Promise((resolve) => {
  const probe = net.createServer();
  probe.once("error", () => resolve(false));
  probe.listen(port, "127.0.0.1", () => probe.close(() => resolve(true)));
});
let root = process.cwd();
while (!fs.existsSync(path.join(root, ".factory")) && path.dirname(root) !== root) root = path.dirname(root);
const state = fs.existsSync(path.join(root, ".factory")) ? path.join(root, ".factory", "state") : null;
// A tab of the last review connects again to its port, and a browser opens only 6 connections
// to one host. So a new review starts at the port after the last one, and takes the last port
// only when each other port is busy. The last port is one record for the user, outside each
// project, because the tab of another project's review takes the connections too (B070).
const record = process.env.FACTORY_REVIEW_PORT_FILE ||
  (process.platform === "win32" ? path.join(os.tmpdir(), "factory-review-port") : `/tmp/factory-review-port-${process.getuid()}`);
let last = -1;
try {
  last = PORTS.indexOf(Number(fs.readFileSync(record, "utf8")));
} catch {}
let port = null;
for (let i = 1; i <= PORTS.length; i++) if (await free(PORTS[(last + i) % PORTS.length])) { port = PORTS[(last + i) % PORTS.length]; break; }
if (port === null) {
  say(`Each port from ${PORTS[0]} to ${PORTS.at(-1)} is busy. Close a review that is finished, then run this again.`);
  process.exit(4);
}

const url = `http://localhost:${port}`;
try {
  fs.writeFileSync(record, port + "\n");
} catch {}
if (state) {
  fs.mkdirSync(state, { recursive: true });
  fs.writeFileSync(path.join(state, "browser.url"), url + "\n");
}
say(`Review: ${url}`);

const child = spawn(binary, ["annotate", ...files, "--title", title, "--gate", "--json", "--browser", "none"], {
  stdio: "inherit",
  env: { ...process.env, PLANNOTATOR_PORT: String(port), PLANNOTATOR_SHARE: "disabled" },
});
// A timeout that stops this command must also stop the server, or the port stays busy.
for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 1));
