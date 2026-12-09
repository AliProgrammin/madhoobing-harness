// B072: the defects that the check of version 47 found on copies of the 9 real projects.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = process.env.FACTORY_TEST_CLI || path.resolve(HERE, "../bin/factory.mjs");
const BASIC = path.resolve(path.dirname(CLI), "../templates/basic");
const read = (...p) => fs.readFileSync(path.join(...p), "utf8");
const has = (dir, rel) => fs.existsSync(path.join(dir, rel));

function tmp(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "factory-v48-")));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function env(extra = {}) {
  const e = { ...process.env, ...extra };
  for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "CODEX_THREAD_ID", "FACTORY_SESSION", "FACTORY_HEAVY_LOCK"]) if (!(k in extra)) delete e[k];
  return e;
}
const run = (dir, args, extra, cli = CLI) => spawnSync(process.execPath, [cli, ...args], { cwd: dir, env: env(extra), encoding: "utf8" });
function json(dir, args, extra, cli) {
  const r = run(dir, [...args, "--json"], extra, cli);
  return { code: r.status, data: r.stdout ? JSON.parse(r.stdout) : null, stderr: r.stderr };
}
function project(t, hosts = "codex") {
  const dir = path.join(tmp(t), "app");
  assert.equal(json(path.dirname(dir), ["create", dir, "--hosts", hosts]).code, 0);
  return dir;
}
const ticketText = (dir, id) => {
  for (const s of ["todo", "in-progress", "in-review", "done"]) {
    const f = fs.readdirSync(path.join(dir, ".factory/tickets", s)).find((n) => n.startsWith(`${id}-`));
    if (f) return read(dir, ".factory/tickets", s, f);
  }
  return "";
};

// ─────────────────────────────────────────── 1. the start-up facts of an older project

const TRY = "# Try it yourself\n\n- Staging: https://staging.example.test\n- Sign in as the Seeded user of credentials.md\n- Start: docker compose up -d && npm run dev\n";

test("B072: an older project's start-up facts are named by next one time, and memory show try prints them", (t) => {
  const dir = project(t);
  fs.appendFileSync(path.join(dir, ".factory/memory.md"), "\n" + TRY);
  const first = json(dir, ["next"], { FACTORY_SESSION: "s1" });
  assert.match((first.data.install || []).join("\n"), /start-up facts of this project are in the "# Try it yourself" section of \.factory\/memory\.md/);
  assert.equal((json(dir, ["next"], { FACTORY_SESSION: "s2" }).data.install || []).join("\n").includes("start-up facts"), false, "one time for the project, not per session");
  const shown = json(dir, ["memory", "show", "try"]);
  assert.equal(shown.code, 0);
  assert.match(shown.data.text, /docker compose up -d/);
  assert.match(run(dir, ["memory", "show", "try"]).stdout, /^# Try it yourself\n\n- Staging/);
});

test("B072: a project with a filled recipe or no such section hears nothing", (t) => {
  const dir = project(t);
  assert.equal((json(dir, ["next"]).data.install || []).join("").includes("start-up facts"), false);
  fs.appendFileSync(path.join(dir, ".factory/memory.md"), "\n" + TRY);
  fs.writeFileSync(path.join(dir, ".factory/verify.md"), "# Verify\n\n## Recipe\n\n- Start from zero: npm ci && npm start\n");
  assert.equal((json(dir, ["next"]).data.install || []).join("").includes("start-up facts"), false);
});

test("B072: verify and browser-qa name the old section while the recipe is empty, and AGENTS.md stays slim", () => {
  for (const file of [".claude/skills/verify/SKILL.md", ".claude/skills/browser-qa/SKILL.md"]) {
    const text = read(BASIC, file).replace(/\s+/g, " ");
    assert.match(text, /While its recipe is empty.*`# Try it yourself`.*`memory\.md`.*`\.\/factory memory show try`.*recipe\./, file);
  }
  assert.ok(Buffer.byteLength(read(BASIC, "AGENTS.md")) <= 8033);
});

// ─────────────────────────────────────────── 2. no secret in a tracked file

const CREDENTIALS = [
  "# Credentials",
  "",
  "STRIPE_KEY=fakeStripeValue123",
  "Admin password: FakeAdminPass456",
  "Staging login: someone@example.com / FakeLoginPw789",
  "",
  "| Account | User | Password |",
  "|---|---|---|",
  "| staging | demo@example.com | FakeTablePw321 |",
  "",
  "The token is `fakeInlineToken654`.",
  "",
  "```",
  "export DB_URL=postgres://u:FakeFencedPw987@db/app",
  "```",
  "",
].join("\n");

test("B072: each value of credentials.md, in each shape, and each key shape are hidden in the hand-off note, a wait and a report", (t) => {
  const dir = project(t);
  fs.writeFileSync(path.join(dir, ".factory/credentials.md"), CREDENTIALS);
  const secrets = ["fakeStripeValue123", "FakeAdminPass456", "FakeLoginPw789", "FakeTablePw321", "fakeInlineToken654", "FakeFencedPw987",
    "sk-abcdefghijklmnop1234", "ghp_abcdefghijklmnopqrst", "AKIAABCDEFGHIJKLMNOP", "zq8Yt3Lk9Wm2Pv7Rx4Nc"];
  const said = `I signed in with ${secrets.slice(0, 6).join(", ")}; keys ${secrets[6]} ${secrets[7]} ${secrets[8]} and bearer ${secrets[9]}.`;
  json(dir, ["ticket", "new", "A"]);
  json(dir, ["ticket", "new", "B"]);
  json(dir, ["ticket", "move", "F001", "in-progress"], { FACTORY_SESSION: "s9" });
  assert.equal(json(dir, ["session", "limited", "--session", "s9", "--note", said]).code, 0);
  json(dir, ["ticket", "wait", "--needs", "direction", "--context", "The test needs a context of twelve words or more, so this line gives it.", "--recommend", "yes - the test recommends this choice", "--yes", "I do it", "F002", `the token - default: use ${secrets[0]}`, "--tried", `the API with ${secrets[1]}`]);
  json(dir, ["report", "Sign in", `works with ${secrets[3]}`]);
  const tracked = ticketText(dir, "F001") + ticketText(dir, "F002") + read(dir, ".factory/progress.md");
  for (const v of secrets) assert.ok(!tracked.includes(v), `${v} is hidden`);
  assert.match(tracked, /\[hidden\]/);
});

test("B072: a normal sentence passes the filter unchanged", (t) => {
  const dir = project(t);
  fs.writeFileSync(path.join(dir, ".factory/credentials.md"), CREDENTIALS);
  json(dir, ["ticket", "new", "A"]);
  json(dir, ["ticket", "move", "F001", "in-progress"], { FACTORY_SESSION: "s9" });
  const note = "The password reset form works on staging: the token expires after 30 minutes, see docs/auth.md.";
  json(dir, ["session", "limited", "--session", "s9", "--note", note]);
  assert.ok(ticketText(dir, "F001").includes(`- Note: ${note}`));
});

test("B083: words from the prose of credentials.md stay on a card, and the values stay hidden", (t) => {
  const dir = project(t);
  const prose = [
    "Note: the staging account and the session cookie belong to the shared tester.",
    "| Service | Notes |",
    "|---|---|",
    "| staging | the account resets every Monday morning |",
    "Run `./factory session limited` after the browser closes.",
    "",
  ].join("\n");
  fs.writeFileSync(path.join(dir, ".factory/credentials.md"), CREDENTIALS + prose);
  json(dir, ["ticket", "new", "A"]);
  json(dir, ["ticket", "move", "F001", "in-progress"], { FACTORY_SESSION: "s9" });
  const note = "The staging account resets on Monday, the session cookie is shared, and the browser closes. Pass FakeAdminPass456.";
  json(dir, ["session", "limited", "--session", "s9", "--note", note]);
  const text = ticketText(dir, "F001");
  assert.ok(text.includes("- Note: The staging account resets on Monday, the session cookie is shared, and the browser closes. Pass [hidden]."), text);
});

test("B083: a plain word stays hidden where the file says it is a value", (t) => {
  const dir = project(t);
  const shapes = [
    "Password: swordfishy (rotate monthly, ask ops)",
    "**Admin password:** bluewhale",
    "Login with `factory login --password hunterpass`",
    "- staging: tester@example.com / Fakepass / admin / eu-west",
    "Wallet seed: apple banana cherry orange grape",
    "Password (staging): Swordfishy",
    "ADMIN=Grayheron",
    "- staging: tester, Redkestrel",
    "| Service | Password |",
    "|---|---|",
    "| staging | purple monkey dishwasher |",
    "",
    "```",
    "psql postgres://admin:Fakedbpass@db.example.com:5432/app",
    "curl -H \"Authorization: Bearer fakebearer\" https://api.example.com",
    "```",
    "",
  ].join("\n");
  fs.writeFileSync(path.join(dir, ".factory/credentials.md"), shapes);
  json(dir, ["ticket", "new", "A"]);
  json(dir, ["ticket", "move", "F001", "in-progress"], { FACTORY_SESSION: "s9" });
  const secrets = ["swordfishy", "bluewhale", "hunterpass", "Fakepass", "banana", "cherry", "orange", "purple", "monkey", "dishwasher", "Fakedbpass", "fakebearer", "Swordfishy", "Grayheron", "Redkestrel"];
  json(dir, ["session", "limited", "--session", "s9", "--note", `I tried ${secrets.join(" and ")} on the service.`]);
  const text = ticketText(dir, "F001");
  for (const v of secrets) assert.ok(!text.includes(v), `${v} is hidden`);
  assert.match(text, /on the service/);
});

// ─────────────────────────────────────────── 3. a link out of the project

test("B072: ticket evidence refuses a link in the project that points out of it", (t) => {
  const dir = project(t);
  const outside = path.join(tmp(t), "secret.txt");
  fs.writeFileSync(outside, "x\n");
  fs.symlinkSync(outside, path.join(dir, ".factory/artifacts/F001-proof.txt"));
  json(dir, ["ticket", "new", "A"]);
  const r = json(dir, ["ticket", "evidence", "F001", ".factory/artifacts/F001-proof.txt", "x"]);
  assert.equal(r.code, 2);
  assert.equal(r.data.error.code, "outside-project");
});

// ─────────────────────────────────────────── 4. skills in a project

test("B072: skills list in a project shows the optional skills with a space, and enable works there", (t) => {
  const dir = project(t);
  const list = run(dir, ["skills", "list"], {}, path.join(dir, ".factory/cli.mjs")).stdout;
  assert.match(list, /off {3}database-migrations optional/);
  assert.doesNotMatch(list, /\S(optional)/);
  const r = json(dir, ["skills", "enable", "database-migrations"], {}, path.join(dir, ".factory/cli.mjs"));
  assert.equal(r.code, 0, JSON.stringify(r.data));
  assert.ok(has(dir, ".claude/skills/database-migrations/SKILL.md"));
});

test("B072: with no harness on the machine, enable says in one line where to run it", (t) => {
  const dir = project(t);
  fs.writeFileSync(path.join(dir, ".factory/state/source"), "/nowhere/bin/factory.mjs\n");
  const r = run(dir, ["skills", "enable", "database-migrations"], {}, path.join(dir, ".factory/cli.mjs"));
  assert.equal(r.status, 2);
  assert.equal(r.stderr.trim().split("\n").length, 1, r.stderr);
  assert.match(r.stderr, /run factory skills enable database-migrations from the harness, or reopen this project in the app/);
});

// ─────────────────────────────────────────── 5. the stop hook reads a launcher

const claudeLine = (command) => JSON.stringify({ message: { content: [{ type: "tool_use", name: "Bash", input: { command } }] } });
function stop(t, dir, command) {
  const transcript = path.join(tmp(t), "t.jsonl");
  fs.writeFileSync(transcript, claudeLine(command) + "\n");
  const r = spawnSync(process.execPath, [path.join(dir, ".factory/hooks/claude.mjs")], {
    cwd: dir, encoding: "utf8", env: env(), input: JSON.stringify({ session_id: "s-hook", cwd: dir, hook_event_name: "Stop", transcript_path: transcript }),
  });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}

for (const command of ["nice ./factory next", "timeout 30 ./factory next", "env A=1 ./factory next", "(cd p && ./factory next)"]) {
  test(`B072: the stop hook counts \`${command}\` as a call that takes work`, (t) => {
    const dir = project(t);
    json(dir, ["ticket", "new", "A"]);
    assert.match(stop(t, dir, command), /block/);
  });
}

// ─────────────────────────────────────────── 6. no removal by detection

test("B072: an update with no --hosts and no hosts line keeps the wiring of a host that is not on the PATH", (t) => {
  const dir = project(t, "codex");
  fs.writeFileSync(path.join(dir, ".factory/config"), "mode: local\n");
  const bin = path.join(tmp(t), "bin");
  fs.mkdirSync(bin);
  const r = json(dir, ["update", dir], { PATH: [bin, "/usr/bin", "/bin"].join(path.delimiter) });
  assert.equal(r.code, 0);
  for (const rel of [".codex/hooks.json", ".factory/hooks/codex.mjs"]) assert.ok(has(dir, rel), `${rel} stays`);
  assert.deepEqual(r.data.surfaces.hosts.removed, []);
  assert.match(r.data.surfaces.hosts.note, /To choose them: factory update --hosts claude,codex/);
  assert.match(run(dir, ["update", dir, "--hosts", "claude"]).stdout, /removed - not a host of this project/, "--hosts still removes");
});

// ─────────────────────────────────────────── 8. one gitignore note

test("B072: update adds its .gitignore note once, when the note is already in another place", (t) => {
  const dir = project(t);
  const file = path.join(dir, ".gitignore");
  const note = "# The board's text is this project's history and is tracked: tickets, milestones,\n# memory.md, plans and verify reports. Only what is transient, private or regenerable\n# stays out - the agents' scratch state, your test logins, and captured images.\n";
  fs.writeFileSync(file, "node_modules/\n\n" + note + ".factory/state/\n.factory/credentials.md\n\ndist/\n");
  json(dir, ["update", dir]);
  assert.equal(read(file).split("# The board's text is this project's history").length - 1, 1);
  assert.match(read(file), /\.factory\/\*\*\/\*\.mp4/);
});
