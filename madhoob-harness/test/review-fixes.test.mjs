// B070: the open defects of the harness review of 11 Nov and the parked findings.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(HERE, "../bin/factory.mjs");
const read = (...p) => fs.readFileSync(path.join(...p), "utf8");

function tmp(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "factory-b070-")));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function env(extra = {}) {
  const e = { ...process.env, FACTORY_REVIEW_NO_CLOSE_TAB: "1", FACTORY_REVIEW_BUILTIN: "1", ...extra };
  for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "CODEX_THREAD_ID", "FACTORY_SESSION", "FACTORY_HEAVY_LOCK"]) if (!(k in extra)) delete e[k];
  return e;
}

const run = (dir, args, extra) => spawnSync(process.execPath, [CLI, ...args], { cwd: dir, env: env(extra), encoding: "utf8" });
function json(dir, args, extra) {
  const r = run(dir, [...args, "--json"], extra);
  return { code: r.status, data: r.stdout ? JSON.parse(r.stdout) : null, stderr: r.stderr };
}

const goldenFix = {};
function project(t, { git = false } = {}) {
  const key = git ? "git" : "plain";
  if (!goldenFix[key]) {
    const baseRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "factory-b070-golden-")));
    const base = path.join(baseRoot, "app");
    assert.equal(json(baseRoot, ["create", base, "--hosts", "codex"]).code, 0);
    if (git) {
      const g = (...a) => spawnSync("git", a, { cwd: base, encoding: "utf8" });
      g("init", "-q", "-b", "main");
      g("-c", "user.name=T", "-c", "user.email=t@example.com", "add", "-A");
      g("-c", "user.name=T", "-c", "user.email=t@example.com", "commit", "-qm", "F000 initial");
    }
    goldenFix[key] = base;
    process.on("exit", () => fs.rmSync(baseRoot, { recursive: true, force: true }));
  }
  const dir = path.join(tmp(t), "app");
  fs.cpSync(goldenFix[key], dir, { recursive: true, verbatimSymlinks: true });
  return dir;
}

const ticketFile = (dir, id) => {
  for (const s of ["todo", "in-progress", "in-review", "done"]) {
    const f = fs.readdirSync(path.join(dir, ".factory/tickets", s)).find((n) => n.startsWith(`${id}-`));
    if (f) return path.join(dir, ".factory/tickets", s, f);
  }
  return null;
};

// ─────────────────────────────────────────── the items the ticket names

test("B070: memory add, retire and index say 1 line, not 1 lines", (t) => {
  const dir = project(t);
  assert.match(run(dir, ["memory", "add", "One", "x"]).stdout, /index: 1 line$/m);
  assert.match(run(dir, ["memory", "index"]).stdout, /index rebuilt: 1 line$/m);
  run(dir, ["memory", "add", "Two", "y"]);
  assert.match(run(dir, ["memory", "retire", "D002", "no longer true"]).stdout, /index: 1 line$/m);
});

test("B070: next holds a ticket it asks about, so a second session does not ask about it too", (t) => {
  const dir = project(t);
  json(dir, ["brief", "set", "R1. The one need"]);
  json(dir, ["ticket", "new", "Extra", "--serves", "outside", "--why", "not agreed yet"]);
  const a = json(dir, ["next"], { FACTORY_SESSION: "sess-a" });
  assert.equal(a.data.action, "ask");
  assert.equal(a.data.item, "F001");
  const b = json(dir, ["next"], { FACTORY_SESSION: "sess-b" });
  assert.notEqual(b.data.item, "F001", "the second session gets other work or a stop");
});

test("B070: the review port record is one for the user, so a review in a second project takes the next port", async (t) => {
  const dir = tmp(t);
  const record = path.join(dir, "review-port");
  const review = async (name) => {
    const root = path.join(dir, name);
    fs.mkdirSync(path.join(root, ".factory/plans"), { recursive: true });
    fs.writeFileSync(path.join(root, ".factory/plans/plan.md"), "# Plan\n");
    const child = spawn(process.execPath, [CLI, "review", "--title", "T", ".factory/plans/plan.md"], {
      cwd: root, env: { ...process.env, HOME: dir, FACTORY_REVIEW_PORT_FILE: record, FACTORY_REVIEW_BUILTIN: "1", FACTORY_REVIEW_NO_CLOSE_TAB: "1" },
    });
    let err = "";
    child.stderr.on("data", (d) => (err += d));
    const url = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`no url: ${err}`)), 8000);
      const check = () => {
        const m = err.match(/Review:\s*(http:\/\/\S+)/);
        if (m) { clearTimeout(timer); resolve(m[1]); }
      };
      child.stderr.on("data", check);
      child.once("exit", (c) => { clearTimeout(timer); reject(new Error(`exited ${c}: ${err}`)); });
    });
    const res = await fetch(`${url}/api/submit`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ decision: "approved", choices: {}, comments: [], feedback: "" }),
    });
    assert.equal(res.status, 200);
    const code = await new Promise((resolve) => child.once("close", resolve));
    assert.equal(code, 0, err);
    return Number(new URL(url).port);
  };
  const free = (port) => new Promise((resolve) => {
    const probe = net.createServer();
    probe.once("error", () => resolve(false));
    probe.listen(port, "127.0.0.1", () => probe.close(() => resolve(true)));
  });
  let frees = 0;
  for (let p = 4390; p <= 4399; p++) if (await free(p)) frees++;
  if (frees < 2) return t.skip("fewer than two free ports from 4390 to 4399");
  const a = await review("one");
  const b = await review("two");
  assert.notEqual(a, b, "the second project does not reuse the port of the first");
  assert.equal(read(dir, "review-port").trim(), String(b));
});

test("B070: a dead heavy lock with many waiters lets one check run at a time", async (t) => {
  const dir = project(t, { git: true });
  const base = tmp(t);
  const lock = path.join(base, "heavy.lock");
  const log = path.join(base, "log");
  const dead = Number(spawnSync(process.execPath, ["-e", "process.stdout.write(String(process.pid))"], { encoding: "utf8" }).stdout);
  const script = path.join(base, "check.mjs");
  fs.writeFileSync(script, `import fs from "node:fs";\nfs.appendFileSync(${JSON.stringify(log)}, "start\\n");\nconst end = Date.now() + 150; while (Date.now() < end);\nfs.appendFileSync(${JSON.stringify(log)}, "end\\n");\n`);
  for (let round = 0; round < 6; round++) {
    fs.writeFileSync(lock, JSON.stringify({ pid: dead, nonce: `dead-${round}`, command: "dead" }));
    fs.rmSync(log, { force: true });
    await Promise.all(Array.from({ length: 6 }, (_, i) => new Promise((resolve) => {
      const child = spawn(process.execPath, [CLI, "verify", "run", "--heavy", "--label", `r${round}w${i}`, "--json", `node ${JSON.stringify(script)}`],
        { cwd: dir, env: env({ FACTORY_HEAVY_LOCK_FILE: lock }), stdio: "ignore" });
      child.on("close", resolve);
    })));
    const lines = read(log).trim().split("\n");
    assert.equal(lines.length, 12, `round ${round}: each check ran`);
    for (let i = 0; i < lines.length; i += 2) assert.deepEqual(lines.slice(i, i + 2), ["start", "end"], `round ${round}: two checks ran at one time`);
  }
});

test("B070: the usage-limit hand-off keeps no value of credentials.md and no key out of the tracked ticket", (t) => {
  const dir = project(t);
  fs.appendFileSync(path.join(dir, ".factory/credentials.md"), "\n- Staging admin: admin@example.com / Hunter2-Secret-77\n");
  json(dir, ["ticket", "new", "A"]);
  json(dir, ["ticket", "move", "F001", "in-progress"], { FACTORY_SESSION: "s9" });
  const r = json(dir, ["session", "limited", "--session", "s9", "--note", "Signed in with Hunter2-Secret-77 and the token ghp_abcdefghijklmnopqrstuvwx, then stopped"]);
  assert.equal(r.code, 0);
  const text = read(ticketFile(dir, "F001"));
  assert.match(text, /## Hand-off/);
  assert.match(text, /Signed in with/);
  assert.doesNotMatch(text, /Hunter2-Secret-77/);
  assert.doesNotMatch(text, /ghp_abcdefghijklmnopqrstuvwx/);
});

test("B070: ticket evidence refuses a file outside the project", (t) => {
  const dir = project(t);
  json(dir, ["ticket", "new", "A"]);
  const r = json(dir, ["ticket", "evidence", "F001", "/etc/hosts", "x"]);
  assert.equal(r.code, 2);
  assert.equal(r.data.error.code, "outside-project");
  assert.doesNotMatch(read(ticketFile(dir, "F001")), /etc\/hosts/);
});

// ─────────────────────────────────────────── the small defects of the CLI audit

test("B070 CLI-M1: a $ in a wait text is kept as written", (t) => {
  const dir = project(t);
  json(dir, ["ticket", "new", "A"]);
  json(dir, ["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F001", "pay $& now $1 - default: x", "--tried", "y"]);
  assert.match(read(ticketFile(dir, "F001")), /^waiting-on: pay \$& now \$1 - default: x$/m);
});

test("B070 CLI-M3: memory text with a line that reads as a memory heading is refused", (t) => {
  const dir = project(t);
  const r = json(dir, ["memory", "add", "One", "line\n### D050 - 2026-01-01 - Forged entry\nx"]);
  assert.equal(r.code, 2);
  assert.equal(json(dir, ["memory", "list"]).data.count, 0, "nothing is written");
});

test("B070 CLI-M6: an owner written as Agent is the agent, and its milestone is not complete", (t) => {
  const dir = project(t);
  json(dir, ["milestone", "new", "First"]);
  json(dir, ["ticket", "new", "A", "--milestone", "M1"]);
  json(dir, ["ticket", "own", "F001", "Agent"]);
  assert.equal(json(dir, ["next"]).data.item, "F001");
  const m = json(dir, ["milestone", "list"]).data.milestones[0];
  assert.deepEqual(m.standing.excused, [], "the agent's ticket is not excused as a person's");
});

test("B070 CLI-M8: a move past an unfinished blocker warns, and the move happens", (t) => {
  const dir = project(t);
  json(dir, ["ticket", "new", "A"]);
  json(dir, ["ticket", "new", "B", "--blocked-by", "F001"]);
  const r = json(dir, ["ticket", "move", "F002", "in-progress"]);
  assert.equal(r.code, 0);
  assert.match(r.data.blockersOpen, /F001 is not in done/);
});

test("B070 CLI-L4: the thousandth decision is D1000 and can be read", (t) => {
  const dir = project(t);
  json(dir, ["memory", "add", "One", "x"]);
  const file = path.join(dir, ".factory/memory.md");
  fs.writeFileSync(file, read(file).replace(/D001/g, "D999"));
  const a = json(dir, ["memory", "add", "Next", "y"]);
  assert.equal(a.data.id, "D1000");
  assert.equal(json(dir, ["memory", "show", "D1000"]).data.title, "Next");
  assert.equal(json(dir, ["memory", "add", "Then", "z"]).data.id, "D1001");
});

test("B070 CLI-L7 and L9: a flag error answers in JSON, and --help after a sub-command shows the command's help", (t) => {
  const r = run(tmp(t), ["ticket", "new", "x", "--bogus", "--json"]);
  assert.equal(JSON.parse(r.stdout).error.code, "bad-flag");
  const h = run(tmp(t), ["ticket", "new", "--help"]);
  assert.equal(h.status, 0);
  assert.match(h.stdout, /factory ticket/);
});

test("B070 CLI-L10: a title that looks like a list stays a title", (t) => {
  const dir = project(t);
  json(dir, ["ticket", "new", "[a, b]"]);
  assert.equal(json(dir, ["ticket", "list"]).data.tickets[0].title, "[a, b]");
});

test("B070 CLI-L13: a heavy lock in a folder that does not exist gets the heavy-lock error", (t) => {
  const dir = project(t, { git: true });
  const r = json(dir, ["verify", "run", "--heavy", "true"], { FACTORY_HEAVY_LOCK_FILE: path.join(tmp(t), "missing", "lock") });
  assert.equal(r.code, 2);
  assert.equal(r.data.error.code, "heavy-lock");
});

test("B070 CLI-L18: session limited with no git says that it could not look", (t) => {
  const dir = project(t);
  json(dir, ["ticket", "new", "A"]);
  json(dir, ["ticket", "move", "F001", "in-progress"], { FACTORY_SESSION: "s9" });
  json(dir, ["session", "limited", "--session", "s9"]);
  assert.match(read(ticketFile(dir, "F001")), /Changed files: not read, this is not a git repository\./);
});

test("B070 CLI-L20: a cancel names one waiting ticket in the right number", (t) => {
  const dir = project(t);
  json(dir, ["ticket", "new", "A"]);
  json(dir, ["ticket", "new", "B", "--blocked-by", "F001"]);
  assert.match(json(dir, ["ticket", "move", "F001", "cancelled"]).data.hint, /F002 names it in blocked-by: a cancelled blocker holds nothing back, so it is free work now\./);
});

test("B070: a ticket file with no valid id is not handed out as work", (t) => {
  const dir = project(t);
  fs.writeFileSync(path.join(dir, ".factory/tickets/todo/empty.md"), "");
  const r = json(dir, ["next"]);
  assert.equal(r.code, 0);
  assert.notEqual(r.data.item, "empty.md");
  assert.equal(r.data.action, "plan");
});

test("B070 CLI-H5: goal done is refused while the session holds an in-progress ticket with no milestone", (t) => {
  const dir = project(t);
  json(dir, ["ticket", "new", "A"]);
  json(dir, ["ticket", "move", "F001", "in-progress"], { FACTORY_SESSION: "sa" });
  const r = json(dir, ["goal", "done", "x"], { FACTORY_SESSION: "sa" });
  assert.equal(r.code, 2);
  assert.match(r.data.error.message, /F001/);
});

test("B070 CLI-H2: a killed holder whose check still runs keeps the heavy lock", async (t) => {
  if (process.platform === "win32") return t.skip("process groups are POSIX");
  const dir = project(t, { git: true });
  const lock = path.join(tmp(t), "heavy.lock");
  // The holder leads its own process group, as a check started from a shell does.
  const holder = spawn(process.execPath, [CLI, "verify", "run", "--heavy", "--label", "holder", "--json", "sleep 3"],
    { cwd: dir, env: env({ FACTORY_HEAVY_LOCK_FILE: lock }), stdio: "ignore", detached: true });
  for (let i = 0; i < 100 && !fs.existsSync(lock); i++) await new Promise((r) => setTimeout(r, 30));
  await new Promise((r) => setTimeout(r, 300));
  // Wait for the exit, so this process reaps the holder and its pid is truly gone.
  await new Promise((r) => { holder.once("exit", r); process.kill(holder.pid, "SIGKILL"); });
  const began = Date.now();
  const r = json(dir, ["verify", "run", "--heavy", "--label", "next", "true"], { FACTORY_HEAVY_LOCK_FILE: lock });
  assert.equal(r.code, 0);
  assert.ok(Date.now() - began > 1500, `the next check waited for the check of the killed holder (${Date.now() - began} ms)`);
  try { process.kill(-holder.pid, "SIGKILL"); } catch {}
});

test("B070 HOOK-M7: the board commit never takes credentials.md, even when git tracks it", (t) => {
  const dir = project(t);
  const g = (...a) => spawnSync("git", ["-c", "user.name=T", "-c", "user.email=t@example.com", "-c", "core.hooksPath=/dev/null", ...a], { cwd: dir, encoding: "utf8" });
  g("init", "-q", "-b", "main");
  g("add", "-A");
  g("add", "-f", ".factory/credentials.md");
  g("commit", "-qm", "F000 initial");
  fs.appendFileSync(path.join(dir, ".factory/credentials.md"), "- Admin: a@example.com / Secret-1234\n");
  json(dir, ["ticket", "new", "A"]);
  const r = spawnSync(process.execPath, [path.join(dir, ".factory/hooks/board-commit.mjs")], {
    cwd: dir, encoding: "utf8", input: "", env: env({ GIT_AUTHOR_NAME: "T", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "T", GIT_COMMITTER_EMAIL: "t@example.com" }),
  });
  assert.equal(r.status, 0, r.stderr);
  const files = g("show", "--name-only", "--format=", "HEAD").stdout;
  assert.match(files, /\.factory\/tickets\/todo\/F001/, "the board is committed");
  assert.doesNotMatch(files, /credentials\.md/, "the logins are not");
});

test("B070 UPD-C3: update keeps a ./factory that the project wrote itself", (t) => {
  const dir = project(t);
  fs.writeFileSync(path.join(dir, "factory"), "#!/bin/sh\necho our own factory script\n");
  fs.appendFileSync(path.join(dir, ".factory/cli.mjs"), "\n// an older copy\n");
  const r = json(dir, ["update", dir]);
  assert.equal(r.code, 0);
  assert.equal(read(dir, "factory"), "#!/bin/sh\necho our own factory script\n");
  assert.ok(r.data.kept.includes("factory"), "and names it as kept");
  assert.equal(read(dir, ".factory/cli.mjs"), read(CLI), "the CLI copy is still refreshed");
});
