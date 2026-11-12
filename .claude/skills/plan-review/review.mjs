#!/usr/bin/env node
// Opens ONE Plannotator review for every page given, at one address, and waits for the reader.
//
//   node .claude/skills/plan-review/review.mjs --title "<title>" <page> [<page> ...]
//
// stdout is the one JSON object of Plannotator: {"decision":"approved"|"annotated","feedback":...}.
// The address goes to stderr and to .factory/state/browser.url (the `browser` skill).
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
let port = null;
for (const p of PORTS) if (await free(p)) { port = p; break; }
if (port === null) {
  say(`Each port from ${PORTS[0]} to ${PORTS.at(-1)} is busy. Close a review that is finished, then run this again.`);
  process.exit(4);
}

const url = `http://localhost:${port}`;
let root = process.cwd();
while (!fs.existsSync(path.join(root, ".factory")) && path.dirname(root) !== root) root = path.dirname(root);
if (fs.existsSync(path.join(root, ".factory"))) {
  fs.mkdirSync(path.join(root, ".factory", "state"), { recursive: true });
  fs.writeFileSync(path.join(root, ".factory", "state", "browser.url"), url + "\n");
}
say(`Review: ${url}`);

const child = spawn(binary, ["annotate", ...files, "--title", title, "--gate", "--json", "--browser", "none"], {
  stdio: "inherit",
  env: { ...process.env, PLANNOTATOR_PORT: String(port), PLANNOTATOR_SHARE: "disabled" },
});
// A timeout that stops this command must also stop the server, or the port stays busy.
for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 1));
