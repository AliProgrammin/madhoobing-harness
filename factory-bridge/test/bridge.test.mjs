import { test, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createBridge, isDone, isInReview, loadConfig, safeName } from "../bridge.mjs";
import { createOrbit } from "../orbit.mjs";
import { createTmux } from "../session.mjs";
import { startFakeOrbit, TOKEN } from "./fake-orbit.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const FAKE_TMUX = path.join(here, "fake-tmux.mjs");
const BRIDGE = path.join(here, "..", "bridge.mjs");
const MINUTE = 60 * 1000;

const orbit = await startFakeOrbit();
after(() => orbit.close());

let dir; // one temp dir per test: checkout, state, tmux log
let clock;
let projectKey; // one Orbit project per test, so each starts empty
let n = 0;
beforeEach(() => {
  projectKey = "T" + String.fromCharCode(65 + n++);
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-"));
  fs.mkdirSync(path.join(dir, "checkout", ".factory", "state"), { recursive: true });
  process.env.FAKE_TMUX_LOG = path.join(dir, "tmux.log");
  process.env.FAKE_TMUX_PANE = "";
  delete process.env.FAKE_TMUX_FAIL;
  clock = new Date("2026-09-03T10:00:00Z");
});

const CODEBASE = () => ({ name: "eng", describe: "the eng app", session: "eng", checkout: path.join(dir, "checkout") });

function bridge(extra = {}, options = {}) {
  const config = {
    orbitUrl: orbit.url,
    token: TOKEN,
    tmux: FAKE_TMUX,
    stateFile: path.join(dir, "state.json"),
    inbox: projectKey,
    codebases: options.codebases || [{ ...CODEBASE(), ...extra }],
    ...(options.evidenceBrowser ? { evidenceBrowser: options.evidenceBrowser } : {}),
  };
  return createBridge({
    ...options,
    config,
    orbit: createOrbit({ url: orbit.url, token: TOKEN }),
    tmux: createTmux(FAKE_TMUX),
    now: () => clock,
    hostname: "runner-1",
  });
}

const typed = () =>
  (fs.existsSync(process.env.FAKE_TMUX_LOG) ? fs.readFileSync(process.env.FAKE_TMUX_LOG, "utf8") : "")
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .filter((args) => args[0] === "send-keys" && args[3] === "-l")
    .map((args) => args[4]);

const inboxes = () => [...orbit.issues.values()].filter((i) => i.projectKey === projectKey && i.title === "Factory admin inbox");
const callsSince = (from, name) => orbit.calls.slice(from).filter((c) => !name || c.name === name);

function outbox(...lines) {
  fs.appendFileSync(
    path.join(dir, "checkout", ".factory", "state", "outbox.jsonl"),
    lines.map((l) => JSON.stringify({ at: clock.toISOString(), ...l })).join("\n") + "\n",
  );
}

function harnessTicket(id, title, body = "") {
  const folder = path.join(dir, "checkout", ".factory", "tickets", "in-progress");
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, `${id}-slug.md`), `---\nid: ${id}\ntitle: ${title}\n---\n\n## Goal\n\nx\n${body}`);
}

async function pickedUp() {
  const b = bridge();
  await b.runOnce();
  return b;
}

test("control bytes in Orbit text never reach the session", async () => {
  orbit.create({ projectKey, title: "Esc\x1b[2Jape", description: "stop\x03 now\x7f\x00 please\x1b]0;x\x07", status: "TODO" });
  await pickedUp();
  assert.ok(typed()[0].startsWith("Orbit ticket"), typed()[0]);
  assert.doesNotMatch(typed()[0], /[\x00-\x1f\x7f]/);
  assert.match(typed()[0], /Esc\[2Jape stop now please\]0;x /);
  // The session layer keeps a newline and drops every other control byte.
  createTmux(FAKE_TMUX).type("eng", "a\x1bb\tc\r\nd\x7f");
  assert.equal(typed().at(-1), "abc\nd");
});

test("a new issue is typed into the session and gets the pickup comment", async () => {
  const issue = orbit.create({ projectKey, title: "Fix login", description: "Users loop on Safari.\n\n- step one\n- step two", status: "TODO" });
  const from = orbit.calls.length;
  const b = await pickedUp();

  const keys = fs.readFileSync(process.env.FAKE_TMUX_LOG, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(keys[0].slice(0, 4), ["send-keys", "-t", "eng", "-l"]);
  assert.equal(
    keys[0][4],
    `Orbit ticket ${issue.key}: Fix login Users loop on Safari. - step one - step two This is an Orbit ticket. Grill it against this codebase, write the harness tickets it needs with ./factory ticket new, then build them to done. Put the Orbit key in each ticket's title. Work on a branch, never main, and push the branch when a ticket reaches in-review. Questions go through ./factory ticket wait.`,
  );
  assert.deepEqual(keys[1], ["send-keys", "-t", "eng", "Enter"]);

  const comments = callsSince(from, "issue.comment");
  assert.equal(comments.length, 1);
  assert.deepEqual(comments[0].body, { key: issue.key, body: "Routed to eng: the only codebase. Picked up by the factory runner on runner-1, session eng." });
  assert.deepEqual(orbit.issues.get(issue.key).labels, ["codebase:eng"]);

  const state = JSON.parse(fs.readFileSync(path.join(dir, "state.json"), "utf8"));
  assert.equal(state.issues[issue.key].session, "eng");
  assert.equal(state.issues[issue.key].codebase, "eng");
  assert.equal(state.issues[issue.key].checkout, path.join(dir, "checkout"));
  assert.ok(state.projects[projectKey].updatedSince);

  // The second poll sees nothing new.
  const again = orbit.calls.length;
  await b.runOnce();
  assert.equal(callsSince(again, "issue.comment").length, 0);
  assert.equal(typed().length, 1);
});

test("a done issue, the admin inbox, and another project's ticket are never picked up", async () => {
  orbit.create({ projectKey, title: "Old", status: "DONE" });
  orbit.create({ projectKey, title: "Factory admin inbox", labels: ["factory-admin"] });
  orbit.create({ projectKey: projectKey + "X", title: "Not in the inbox", status: "TODO" });
  const from = orbit.calls.length;
  await bridge().runOnce();
  assert.equal(callsSince(from, "issue.comment").length, 0);
  assert.equal(typed().length, 0);
});

test("each outbox kind becomes its Orbit call", async () => {
  const issue = orbit.create({ projectKey, title: "Add export", status: "TODO" });
  const b = await pickedUp();
  harnessTicket("F001", `${issue.key} export button`, "\n## Evidence\n\n- 2026-09-03 .factory/artifacts/verify-F001.md - the verify report\n- 2026-09-03 .factory/artifacts/F001-shot.png - the button\n");
  outbox(
    { kind: "question", to: "requester", ticket: "F001", text: "CSV or XLSX?" },
    { kind: "question", to: "admin", ticket: "F001", text: "I need the S3 token." },
    { kind: "report", ticket: "F001", asked: "an export button", bullets: ["The button exists.", "Next: the file format."] },
    { kind: "status", ticket: "F001", title: "export button", from: "in-progress", to: "in-review" },
    { kind: "status", ticket: "F001", title: "export button", from: "in-review", to: "done" },
    { kind: "refused", command: "git push --force", rule: "force push" },
  );
  const from = orbit.calls.length;
  await b.runOnce();
  const calls = callsSince(from).filter((c) => !["issue.list", "issue.get", "issue.comments", "project.get"].includes(c.name));
  const inbox = inboxes()[0].key;

  assert.deepEqual(calls.map((c) => [c.name, c.body.key ?? c.body.title, c.body.body ?? c.body.labels ?? c.body.status]), [
    ["issue.comment", issue.key, "Question for the requester: CSV or XLSX?"],
    ["issue.update", issue.key, ["codebase:eng", "waiting-on-requester"]],
    ["issue.comment", issue.key, `Question for the admin (${issue.key}): I need the S3 token.`],
    ["issue.update", issue.key, ["codebase:eng", "waiting-on-requester", "waiting-on-admin"]],
    ["issue.create", "Factory admin inbox", ["factory-admin"]],
    ["issue.comment", inbox, `Question for the admin (${issue.key}): I need the S3 token.`],
    ["issue.comment", issue.key, "Progress: an export button\n- The button exists.\n- Next: the file format."],
    ["issue.update", issue.key, "In Review"],
    [
      "issue.comment",
      issue.key,
      "In review. Evidence:\n- 2026-09-03 .factory/artifacts/verify-F001.md - the verify report\n- 2026-09-03 .factory/artifacts/F001-shot.png - the button",
    ],
    ["issue.comment", issue.key, "Done: 2 evidence files, 1 harness tickets."],
    // The command can hold a secret, even in its first word, so only the rule leaves the machine.
    ["issue.comment", inbox, "Refused in session eng (rule: force push)"],
  ]);
  assert.equal(orbit.issues.get(issue.key).status, "In Review");
});

test("an issue in review or done, by name or by the old code, is never picked up", async () => {
  orbit.create({ projectKey, title: "Reviewing", status: "In Review" });
  orbit.create({ projectKey, title: "Shipped", status: "Done" });
  const from = orbit.calls.length;
  await bridge().runOnce();
  assert.equal(callsSince(from, "issue.comment").length, 0);
  assert.equal(typed().length, 0);

  assert.ok(isDone({ status: "Done", statusCategory: "DONE" }));
  assert.ok(isDone({ status: "DONE" }));
  assert.ok(!isDone({ status: "In Review", statusCategory: "IN_PROGRESS" }));
  assert.ok(isInReview({ status: "In Review", statusCategory: "IN_PROGRESS" }));
  assert.ok(isInReview({ status: "IN_REVIEW" }));
  assert.ok(!isInReview({ status: "In Progress" }));
});

test("a delivery Orbit refuses is given up after one admin note; an outage is retried", async () => {
  const issue = orbit.create({ projectKey, title: "Refuse me", status: "TODO" });
  const b = await pickedUp();
  harnessTicket("F005", `${issue.key} refuse`);
  outbox({ kind: "status", ticket: "F005", title: "refuse", from: "in-progress", to: "in-review" });
  orbit.refuse["issue.update"] = 422;
  let from = orbit.calls.length;
  await b.runOnce();
  const inbox = inboxes()[0].key;
  let comments = callsSince(from, "issue.comment").map((c) => [c.body.key, c.body.body]);
  assert.deepEqual(comments, [[inbox, `Orbit refused the status for F005: orbit issue.update: 422 refused refused issue.update`]]);
  assert.equal(orbit.issues.get(issue.key).status, "To Do");

  // The line is remembered: the next cycle posts nothing more.
  from = orbit.calls.length;
  await b.runOnce();
  assert.equal(callsSince(from, "issue.comment").length, 0);
  assert.equal(callsSince(from, "issue.update").length, 0);

  // Orbit down: nothing goes out, nothing is given up, and the next cycle delivers it.
  harnessTicket("F007", `${issue.key} refuse again`);
  outbox({ kind: "status", ticket: "F007", title: "refuse again", from: "in-progress", to: "in-review" });
  orbit.refuse["issue.update"] = 503;
  from = orbit.calls.length;
  await b.runOnce();
  assert.equal(callsSince(from, "issue.comment").length, 0);
  from = orbit.calls.length;
  await b.runOnce();
  assert.equal(orbit.issues.get(issue.key).status, "In Review");
  assert.deepEqual(callsSince(from, "issue.comment").map((c) => c.body.body), ["In review. Evidence:\n- none listed"]);
});

test("a re-read of an old outbox line does not reset the silence report", async () => {
  const issue = orbit.create({ projectKey, title: "Quiet again", status: "TODO" });
  const b = await pickedUp();
  harnessTicket("F006", `${issue.key} quiet`);
  outbox({ kind: "report", ticket: "F006", asked: "x", bullets: ["one"] });
  await b.runOnce();
  clock = new Date(clock.getTime() + 11 * MINUTE);
  let from = orbit.calls.length;
  await b.runOnce();
  assert.equal(callsSince(from, "issue.comment").length, 1);

  // The outbox is rewritten from the start: the same line is read again, and it is old news.
  const file = path.join(dir, "checkout", ".factory", "state", "outbox.jsonl");
  const line = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file, "");
  fs.writeFileSync(file, line);
  clock = new Date(clock.getTime() + 11 * MINUTE);
  from = orbit.calls.length;
  await b.runOnce();
  assert.equal(callsSince(from, "issue.comment").length, 0);
});

test("the admin inbox is created once", async () => {
  const issue = orbit.create({ projectKey, title: "Thing", status: "TODO" });
  const b = await pickedUp();
  harnessTicket("F002", `${issue.key} thing`);
  outbox({ kind: "refused", command: "rm -rf /", rule: "rm -rf outside the project" });
  await b.runOnce();
  outbox({ kind: "refused", command: "DROP TABLE users", rule: "DROP TABLE" });
  const from = orbit.calls.length;
  await b.runOnce();
  assert.equal(inboxes().length, 1);
  assert.equal(callsSince(from, "issue.create").length, 0);
  assert.equal(callsSince(from, "issue.comment").length, 1);
});

test("the same outbox line is delivered once", async () => {
  const issue = orbit.create({ projectKey, title: "Dedupe me", status: "TODO" });
  const b = await pickedUp();
  harnessTicket("F003", `${issue.key} dedupe`);
  outbox({ kind: "report", ticket: "F003", asked: "x", bullets: ["one"] });
  await b.runOnce();
  outbox({ kind: "report", ticket: "F003", asked: "x", bullets: ["one"] }, { kind: "report", ticket: "F003", asked: "x", bullets: ["two"] });
  const from = orbit.calls.length;
  await b.runOnce();
  const comments = callsSince(from, "issue.comment").map((c) => c.body.body);
  assert.deepEqual(comments, ["Progress: x\n- two"]);

  // A restart with the same state file remembers what went out.
  fs.appendFileSync(path.join(dir, "checkout", ".factory", "state", "outbox.jsonl"), JSON.stringify({ kind: "report", ticket: "F003", asked: "x", bullets: ["two"], at: clock.toISOString() }) + "\n");
  const again = orbit.calls.length;
  await bridge().runOnce();
  assert.equal(callsSince(again, "issue.comment").length, 0);
});

test("a reply on a waiting issue is typed into the session and the label comes off", async () => {
  const issue = orbit.create({ projectKey, title: "Ask me", status: "TODO" });
  const b = await pickedUp();
  harnessTicket("F004", `${issue.key} ask`);
  outbox({ kind: "question", to: "requester", ticket: "F004", text: "Which colour?" });
  await b.runOnce();
  assert.deepEqual(orbit.issues.get(issue.key).labels, ["codebase:eng", "waiting-on-requester"]);

  // The bridge's own question is not an answer.
  let from = orbit.calls.length;
  await b.runOnce();
  assert.equal(typed().length, 1);

  orbit.say(issue.key, "Blue, please.", "Admin");
  from = orbit.calls.length;
  await b.runOnce();
  assert.equal(typed().at(-1), `Answer from the requester on ${issue.key}: Blue, please. Continue: ./factory next.`);
  assert.deepEqual(orbit.issues.get(issue.key).labels, ["codebase:eng"]);
  assert.deepEqual(callsSince(from, "issue.update")[0].body, { key: issue.key, labels: ["codebase:eng"] });

  // Nothing more to read, and no second typing.
  await b.runOnce();
  assert.equal(typed().length, 2);
});

test("an idle session with work is nudged at most once in ten minutes", async () => {
  // The bridge asks the CLI file, not the shim, so the fake is a cli.mjs.
  fs.writeFileSync(path.join(dir, "checkout", ".factory", "cli.mjs"), 'console.log(JSON.stringify({ action: "implement", item: "F001" }));\n');
  process.env.FAKE_TMUX_PANE = "some output\n> \n\n";
  const b = bridge();
  await b.runOnce();
  assert.deepEqual(typed(), ["./factory next - take it."]);
  clock = new Date(clock.getTime() + 5 * MINUTE);
  await b.runOnce();
  assert.equal(typed().length, 1);
  clock = new Date(clock.getTime() + 6 * MINUTE);
  await b.runOnce();
  assert.equal(typed().length, 2);

  // A busy pane is left alone.
  process.env.FAKE_TMUX_PANE = "> ./factory next\nworking on F001...\n";
  clock = new Date(clock.getTime() + 11 * MINUTE);
  await b.runOnce();
  assert.equal(typed().length, 2);
});

test("a session with no outbox line for ten minutes gets one admin comment without the pane", async () => {
  const issue = orbit.create({ projectKey, title: "Quiet", status: "TODO" });
  const b = await pickedUp();
  // The pane can hold a secret, so none of it goes to Orbit.
  process.env.FAKE_TMUX_PANE = "export TOKEN=sk-secret\n> \n";
  clock = new Date(clock.getTime() + 11 * MINUTE);
  const from = orbit.calls.length;
  await b.runOnce();
  const inbox = inboxes()[0].key;
  const comments = callsSince(from, "issue.comment");
  assert.equal(comments.length, 1);
  assert.equal(comments[0].body.key, inbox);
  assert.equal(
    comments[0].body.body,
    "No report and no question from session eng for 10 minutes. Open the session on the runner to see why.",
  );

  clock = new Date(clock.getTime() + 11 * MINUTE);
  const again = orbit.calls.length;
  await b.runOnce();
  assert.equal(callsSince(again, "issue.comment").length, 0);
});

// The fake Orbit lives in this process, so the bridge must run without blocking it.
function runBridge(args, env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [BRIDGE, ...args], { env: { ...process.env, ...env } });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

test("--once runs one cycle and exits 0", async () => {
  const config = path.join(dir, "config.json");
  fs.writeFileSync(config, JSON.stringify({ orbitUrl: orbit.url, orbitTokenEnv: "ORBIT_TOKEN", pollSeconds: 60, tmux: FAKE_TMUX, stateFile: path.join(dir, "state.json"), inbox: projectKey, codebases: [CODEBASE()] }));
  const res = await runBridge(["--once", "--config", config], { ORBIT_TOKEN: TOKEN });
  assert.equal(res.status, 0, res.stdout + res.stderr);
  const events = res.stdout.trim().split("\n").map((l) => JSON.parse(l).event);
  assert.equal(events[0], "start");
  assert.ok(fs.existsSync(path.join(dir, "state.json")));

  const missing = await runBridge(["--once", "--config", config], { ORBIT_TOKEN: "" });
  assert.equal(missing.status, 1);
  assert.match(missing.stdout, /ORBIT_TOKEN is empty/);
});

test("the old per-project config is refused with the new shape named", () => {
  const file = path.join(dir, "old.json");
  fs.writeFileSync(file, JSON.stringify({ orbitUrl: "http://x", projects: [{ orbitProjectKey: "A", session: "a", checkout: "/a" }] }));
  assert.throws(() => loadConfig(file), /`projects` is gone.*inbox.*codebases/);
  fs.writeFileSync(file, JSON.stringify({ orbitUrl: "http://x", inbox: "A", codebases: [{ name: "a", session: "a", checkout: "/a" }] }));
  assert.throws(() => loadConfig(file), /codebase a needs describe/);
});

const TWO = () => [
  { ...CODEBASE() },
  { name: "web", describe: "the web app", session: "web", checkout: path.join(dir, "checkout-web") },
];

test("a confident route posts where it went and types the brief into that codebase's session", async () => {
  const issue = orbit.create({ projectKey, title: "Web thing", description: "On the web.", status: "TODO" });
  const seen = [];
  const router = async (full, codebases) => {
    seen.push([full.key, codebases.map((c) => c.name)]);
    return { codebase: "web", confidence: 0.9, reason: "it says web" };
  };
  const from = orbit.calls.length;
  await bridge({}, { codebases: TWO(), router }).runOnce();
  assert.deepEqual(seen, [[issue.key, ["eng", "web"]]]);
  const keys = fs.readFileSync(process.env.FAKE_TMUX_LOG, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(keys[0].slice(0, 3), ["send-keys", "-t", "web"]);
  assert.match(keys[0][4], /^Orbit ticket .*: Web thing On the web\./);
  const comments = callsSince(from, "issue.comment").map((c) => c.body.body);
  assert.deepEqual(comments, ["Routed to web: it says web. Picked up by the factory runner on runner-1, session web."]);
  assert.deepEqual(orbit.issues.get(issue.key).labels, ["codebase:web"]);
  const state = JSON.parse(fs.readFileSync(path.join(dir, "state.json"), "utf8"));
  assert.equal(state.issues[issue.key].codebase, "web");
  assert.equal(state.issues[issue.key].checkout, path.join(dir, "checkout-web"));
});

test("an unsure route asks on the ticket and starts when a person names the codebase", async () => {
  const issue = orbit.create({ projectKey, title: "Something", status: "TODO" });
  const router = async () => ({ codebase: null, confidence: 0.4, reason: "It could be either." });
  const b = bridge({}, { codebases: TWO(), router });
  let from = orbit.calls.length;
  await b.runOnce();
  assert.deepEqual(callsSince(from, "issue.comment").map((c) => c.body.body), ["Which codebase is this for? Reply with one of: eng, web. It could be either."]);
  assert.deepEqual(orbit.issues.get(issue.key).labels, ["waiting-on-requester"]);
  assert.equal(typed().length, 0);

  // A name nobody knows gets the list again; the bridge's own comments are not answers.
  orbit.say(issue.key, "mobile", "Admin");
  from = orbit.calls.length;
  await b.runOnce();
  assert.deepEqual(callsSince(from, "issue.comment").map((c) => c.body.body), ["I do not know that codebase. Reply with one of: eng, web."]);
  assert.equal(typed().length, 0);

  orbit.say(issue.key, "It is the web one.", "Admin");
  from = orbit.calls.length;
  await b.runOnce();
  assert.deepEqual(callsSince(from, "issue.comment").map((c) => c.body.body), ["Routed to web by Admin. Picked up by the factory runner on runner-1, session web."]);
  assert.deepEqual(orbit.issues.get(issue.key).labels, ["codebase:web"]);
  assert.equal(typed().length, 1);
  assert.match(typed()[0], /^Orbit ticket .*: Something/);

  // Nothing more on the next cycle.
  from = orbit.calls.length;
  await b.runOnce();
  assert.equal(callsSince(from, "issue.comment").length, 0);
  assert.equal(typed().length, 1);
});

test("route to <name> from a person moves an open ticket, before or after work started", async () => {
  const issue = orbit.create({ projectKey, title: "Moving thing", description: "Details.", status: "TODO" });
  const router = async () => ({ codebase: "eng", confidence: 0.9, reason: "eng-ish" });
  const b = bridge({}, { codebases: TWO(), router });
  await b.runOnce();
  assert.deepEqual(orbit.issues.get(issue.key).labels, ["codebase:eng"]);

  // Work started in eng: the session asked a question. Then the person moves the ticket.
  harnessTicket("F009", `${issue.key} moving`);
  outbox({ kind: "question", to: "requester", ticket: "F009", text: "Which colour?" });
  await b.runOnce();
  assert.deepEqual(orbit.issues.get(issue.key).labels, ["codebase:eng", "waiting-on-requester"]);
  orbit.say(issue.key, "Please route it to web.", "Admin");
  let from = orbit.calls.length;
  await b.runOnce();
  const keys = fs.readFileSync(process.env.FAKE_TMUX_LOG, "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((a) => a[3] === "-l");
  assert.deepEqual(keys.at(-2).slice(1, 3), ["-t", "eng"]);
  assert.equal(keys.at(-2)[4], `Orbit ticket ${issue.key} moved to the web codebase. Stop work on it, move its harness tickets to cancelled with the reason "routed to web", and run ./factory next.`);
  assert.deepEqual(keys.at(-1).slice(1, 3), ["-t", "web"]);
  assert.match(keys.at(-1)[4], /^Orbit ticket .*: Moving thing Details\./);
  assert.deepEqual(callsSince(from, "issue.comment").map((c) => c.body.body), ["Re-routed to web by Admin. Picked up by the factory runner on runner-1, session web."]);
  assert.deepEqual(orbit.issues.get(issue.key).labels, ["codebase:web"]);
  const state = JSON.parse(fs.readFileSync(path.join(dir, "state.json"), "utf8"));
  assert.equal(state.issues[issue.key].codebase, "web");
  assert.equal(state.issues[issue.key].waiting, null);

  // An unknown name gets the list; the same name is a no-op.
  orbit.say(issue.key, "route to mobile", "Admin");
  from = orbit.calls.length;
  await b.runOnce();
  assert.deepEqual(callsSince(from, "issue.comment").map((c) => c.body.body), ["I do not know that codebase. Reply with one of: eng, web."]);
  orbit.say(issue.key, "route to web", "Admin");
  from = orbit.calls.length;
  await b.runOnce();
  assert.equal(callsSince(from, "issue.comment").length, 0);
  assert.deepEqual(orbit.issues.get(issue.key).labels, ["codebase:web"]);
});

test("the review comment names the checkout's branch and whether it is pushed", async () => {
  const issue = orbit.create({ projectKey, title: "Branchy", status: "TODO" });
  const b = await pickedUp();
  const checkout = path.join(dir, "checkout");
  const git = (...args) => spawnSync("git", ["-C", checkout, ...args], { encoding: "utf8" });
  git("init", "-q", "-b", "main");
  git("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "start");
  git("checkout", "-q", "-b", "aipick-9-branchy");
  harnessTicket("F010", `${issue.key} branchy`);
  outbox({ kind: "status", ticket: "F010", title: "branchy", from: "in-progress", to: "in-review" });
  let from = orbit.calls.length;
  await b.runOnce();
  assert.deepEqual(callsSince(from, "issue.comment").map((c) => c.body.body), ["In review. Evidence:\n- none listed\n- branch aipick-9-branchy, not pushed"]);
});

test("selected evidence uploads on review, retries independently, and survives a bridge restart", async () => {
  const issue = orbit.create({ projectKey, title: "Screenshot proof", status: "TODO" });
  const checkout = CODEBASE().checkout;
  const relative = ".factory/artifacts/F050-proof.png";
  let uploads = 0;
  const options = {
    evidenceBrowser: { endpoint: "http://127.0.0.1:9333", email: "factory@orbit.app" },
    uploadEvidence: async () => { if (++uploads === 1) throw new Error("Sign in as Factory."); return { id: "proof1", status: "READY" }; },
    readEvidence: () => [{ path: relative }],
  };
  const b = bridge({}, options);
  await b.runOnce();
  assert.match(typed()[0], /select it with .\/factory ticket evidence/);
  harnessTicket("F050", `${issue.key} proof`);
  fs.mkdirSync(path.join(checkout, ".factory/tickets/in-review"), { recursive: true });
  fs.renameSync(path.join(checkout, ".factory/tickets/in-progress/F050-slug.md"), path.join(checkout, ".factory/tickets/in-review/F050-slug.md"));
  fs.mkdirSync(path.join(checkout, ".factory/artifacts"), { recursive: true });
  fs.writeFileSync(path.join(checkout, relative), "selected proof");
  fs.writeFileSync(path.join(checkout, ".factory/artifacts/not-selected.png"), "not evidence");
  outbox({ kind: "status", ticket: "F050", to: "in-review" });
  await b.runOnce();
  assert.equal(uploads, 1);
  assert.equal(orbit.issues.get(issue.key).status, "In Review");
  let from = orbit.calls.length;
  await b.runOnce();
  assert.equal(uploads, 1);
  assert.equal(callsSince(from, "issue.comment").length, 0);
  clock = new Date(+clock + 11 * MINUTE);
  await bridge({}, options).runOnce();
  assert.equal(uploads, 2);
  assert.ok(callsSince(from, "issue.comment").some((c) => /Evidence attached for F050/.test(c.body.body)));
  await bridge({}, options).runOnce();
  assert.equal(uploads, 2);
  // A later selected file revision is not hidden by status-event deduplication.
  fs.appendFileSync(path.join(checkout, relative), "updated");
  await bridge({}, options).runOnce();
  assert.equal(uploads, 3);
});

// ─────────────────────────────────────────── attached files (F032)

const inboxDir = (key) => path.join(dir, "checkout", ".factory", "inbox", key);

test("an attached file is downloaded into the checkout and named in the typed prompt", async () => {
  const issue = orbit.create({ projectKey, title: "Logo is cut off", description: "See the screenshot.", status: "TODO" });
  orbit.attach(issue.key, "shot.png", "PNGBYTES");
  const b = await pickedUp();

  const file = path.join(inboxDir(issue.key), "shot.png");
  assert.equal(fs.readFileSync(file, "utf8"), "PNGBYTES");
  assert.ok(
    typed()[0].includes(`The requester attached a file, already downloaded into this checkout: .factory/inbox/${issue.key}/shot.png (image/png). Read every one of them before you plan.`),
    typed()[0],
  );
  // The folder keeps a person's files out of git.
  assert.equal(fs.readFileSync(path.join(inboxDir(issue.key), ".gitignore"), "utf8"), "*\n");

  // A second cycle downloads nothing again.
  const again = orbit.calls.length;
  await b.runOnce();
  assert.equal(callsSince(again, "raw").length, 0);
  assert.equal(callsSince(again, "attachment.url").length, 0);
});

test("two files are both downloaded, and a duplicate name never overwrites the first", async () => {
  const issue = orbit.create({ projectKey, title: "Two shots", description: "Before and after.", status: "TODO" });
  orbit.attach(issue.key, "shot.png", "FIRST");
  orbit.attach(issue.key, "shot.png", "SECOND");
  await pickedUp();

  const names = fs.readdirSync(inboxDir(issue.key)).filter((n) => n !== ".gitignore").sort();
  assert.deepEqual(names, ["shot-2.png", "shot.png"]);
  const bodies = names.map((n) => fs.readFileSync(path.join(inboxDir(issue.key), n), "utf8")).sort();
  assert.deepEqual(bodies, ["FIRST", "SECOND"]);
  assert.ok(typed()[0].includes("The requester attached 2 files"), typed()[0]);
});

test("a file that is not READY is left alone", async () => {
  const issue = orbit.create({ projectKey, title: "Still uploading", description: "x", status: "TODO" });
  orbit.attach(issue.key, "half.png", "HALF", { status: "PENDING" });
  const from = orbit.calls.length;
  await pickedUp();

  assert.equal(fs.existsSync(inboxDir(issue.key)), false);
  assert.equal(callsSince(from, "attachment.url").length, 0);
  assert.equal(typed()[0].includes("attached"), false);
});

test("a filename cannot write outside the ticket's folder", async () => {
  const issue = orbit.create({ projectKey, title: "Nasty name", description: "x", status: "TODO" });
  orbit.attach(issue.key, "../../../../escaped.png", "OWNED");
  await pickedUp();

  assert.equal(fs.existsSync(path.join(dir, "escaped.png")), false);
  assert.equal(fs.existsSync(path.join(os.tmpdir(), "escaped.png")), false);
  const names = fs.readdirSync(inboxDir(issue.key)).filter((n) => n !== ".gitignore");
  assert.deepEqual(names, ["escaped.png"]);
  assert.equal(fs.readFileSync(path.join(inboxDir(issue.key), "escaped.png"), "utf8"), "OWNED");
});

test("one failed download is reported on the ticket and the ticket still starts", async () => {
  const issue = orbit.create({ projectKey, title: "One good one bad", description: "x", status: "TODO" });
  orbit.attach(issue.key, "good.png", "GOOD");
  orbit.attach(issue.key, "bad.png", "BAD", { rawStatus: 500 });
  const from = orbit.calls.length;
  await pickedUp();

  assert.equal(fs.readFileSync(path.join(inboxDir(issue.key), "good.png"), "utf8"), "GOOD");
  assert.equal(fs.existsSync(path.join(inboxDir(issue.key), "bad.png")), false);
  assert.ok(typed()[0].includes(`.factory/inbox/${issue.key}/good.png`), typed()[0]);
  assert.ok(callsSince(from, "issue.comment").some((c) => /could not download bad\.png/.test(c.body.body)));
  // The pickup happened all the same.
  assert.ok(callsSince(from, "issue.comment").some((c) => /Picked up by the factory runner/.test(c.body.body)));
});

test("the presigned url never reaches the state file or a comment", async () => {
  const issue = orbit.create({ projectKey, title: "Keep the url out", description: "x", status: "TODO" });
  const row = orbit.attach(issue.key, "shot.png", "BYTES");
  const from = orbit.calls.length;
  await pickedUp();

  const state = fs.readFileSync(path.join(dir, "state.json"), "utf8");
  assert.equal(state.includes("sig="), false);
  assert.equal(state.includes("/raw/"), false);
  assert.equal(state.includes(`${row.id}-signed`), false);
  for (const c of callsSince(from, "issue.comment")) assert.equal(c.body.body.includes("sig="), false);
});

test("a file attached with a reply reaches the waiting session", async () => {
  const issue = orbit.create({ projectKey, title: "Which shade of blue", description: "x", status: "TODO" });
  const b = await pickedUp();
  harnessTicket("F040", `Which shade of blue ${issue.key}`);
  outbox({ kind: "question", to: "requester", ticket: "F040", text: "Which blue?" });
  await b.runOnce();

  orbit.attach(issue.key, "palette.png", "PALETTE");
  orbit.say(issue.key, "This one.");
  await b.runOnce();

  const line = typed().at(-1);
  assert.ok(line.includes("Answer from the requester"), line);
  assert.ok(line.includes(`.factory/inbox/${issue.key}/palette.png (image/png)`), line);
  assert.equal(fs.readFileSync(path.join(inboxDir(issue.key), "palette.png"), "utf8"), "PALETTE");
});

test("a re-route downloads the files again into the new checkout", async () => {
  const issue = orbit.create({ projectKey, title: "Move me", description: "Details.", status: "TODO" });
  orbit.attach(issue.key, "shot.png", "BYTES");
  const router = async () => ({ codebase: "eng", confidence: 0.9, reason: "eng-ish" });
  const b = bridge({}, { codebases: TWO(), router });
  await b.runOnce();
  assert.equal(fs.readFileSync(path.join(inboxDir(issue.key), "shot.png"), "utf8"), "BYTES");

  orbit.say(issue.key, "route to web", "Admin");
  await b.runOnce();
  const moved = path.join(dir, "checkout-web", ".factory", "inbox", issue.key, "shot.png");
  assert.equal(fs.readFileSync(moved, "utf8"), "BYTES");
  assert.ok(typed().at(-1).includes(`.factory/inbox/${issue.key}/shot.png`), typed().at(-1));
});

test("safeName keeps a filename inside one folder", () => {
  assert.equal(safeName("../../etc/passwd"), "passwd");
  assert.equal(safeName("/etc/passwd"), "passwd");
  assert.equal(safeName(".gitignore"), "_gitignore");
  assert.equal(safeName(".."), "_");
  assert.equal(safeName(""), "file");
  assert.equal(safeName(null), "file");
  assert.equal(safeName("a b.png"), "a b.png");
  assert.equal(safeName("shot.png", (n) => n === "shot.png"), "shot-2.png");
  assert.equal(safeName("x".repeat(300) + ".png").length, 120);
});

// ─────────────────────────────────────────── what the blind review found (F032)

test("a session that cannot be typed into leaves the ticket to be picked up again", async () => {
  const issue = orbit.create({ projectKey, title: "Typing fails", description: "x", status: "TODO" });
  orbit.attach(issue.key, "shot.png", "BYTES");
  process.env.FAKE_TMUX_FAIL = "eng";
  // runOnce logs a failing step and goes on, so it does not reject.
  await bridge().runOnce();

  // Nothing in state.issues, so the next cycle does not walk past the ticket.
  const state = JSON.parse(fs.readFileSync(path.join(dir, "state.json"), "utf8"));
  assert.deepEqual(state.issues, {});

  // A healthy session gets the brief on the retry, and the file is not fetched twice.
  delete process.env.FAKE_TMUX_FAIL;
  const from = orbit.calls.length;
  await bridge().runOnce();
  // Two send-keys: the attempt that failed, and the retry that landed.
  assert.equal(typed().length, 2);
  assert.ok(typed().at(-1).includes(`.factory/inbox/${issue.key}/shot.png`), typed().at(-1));
  // The file was on disk already, so it is not fetched a second time.
  assert.equal(callsSince(from, "raw").length, 0);
  const after = JSON.parse(fs.readFileSync(path.join(dir, "state.json"), "utf8"));
  assert.equal(after.issues[issue.key].codebase, "eng");
});

test("a refused attachment.list still starts the ticket and says so", async () => {
  const issue = orbit.create({ projectKey, title: "List refused", description: "x", status: "TODO" });
  orbit.attach(issue.key, "shot.png", "BYTES");
  orbit.refuse["attachment.list"] = 403;
  const from = orbit.calls.length;
  await pickedUp();

  assert.equal(typed().length, 1);
  assert.equal(typed()[0].includes("attached"), false);
  const said = callsSince(from, "issue.comment").map((c) => c.body.body);
  assert.ok(said.some((t) => /could not read the files attached/.test(t)), said.join(" | "));
  assert.ok(said.some((t) => /Picked up by the factory runner/.test(t)), said.join(" | "));
});

test("a file over the Orbit cap is skipped and reported, and never downloaded", async () => {
  const issue = orbit.create({ projectKey, title: "Too big", description: "x", status: "TODO" });
  orbit.attach(issue.key, "huge.png", "x", { size: 26 * 1024 * 1024 });
  orbit.attach(issue.key, "small.png", "SMALL");
  const from = orbit.calls.length;
  await pickedUp();

  assert.equal(callsSince(from, "raw").length, 1);
  assert.equal(fs.existsSync(path.join(inboxDir(issue.key), "huge.png")), false);
  assert.equal(fs.readFileSync(path.join(inboxDir(issue.key), "small.png"), "utf8"), "SMALL");
  assert.ok(callsSince(from, "issue.comment").some((c) => /huge\.png \(over 25 MB\)/.test(c.body.body)));
});

test("a re-route there and back does not make a second copy", async () => {
  const issue = orbit.create({ projectKey, title: "There and back", description: "Details.", status: "TODO" });
  orbit.attach(issue.key, "shot.png", "BYTES");
  const router = async () => ({ codebase: "eng", confidence: 0.9, reason: "eng-ish" });
  const b = bridge({}, { codebases: TWO(), router });
  await b.runOnce();
  orbit.say(issue.key, "route to web", "Admin");
  await b.runOnce();
  orbit.say(issue.key, "route to eng", "Admin");
  await b.runOnce();

  const names = fs.readdirSync(inboxDir(issue.key)).filter((n) => n !== ".gitignore");
  assert.deepEqual(names, ["shot.png"]);
  assert.ok(typed().at(-1).includes(`.factory/inbox/${issue.key}/shot.png`), typed().at(-1));
});

test("a lost state file does not make a second copy either", async () => {
  const issue = orbit.create({ projectKey, title: "Lost state", description: "x", status: "TODO" });
  orbit.attach(issue.key, "shot.png", "BYTES");
  await pickedUp();
  fs.rmSync(path.join(dir, "state.json"));
  await bridge().runOnce();

  const names = fs.readdirSync(inboxDir(issue.key)).filter((n) => n !== ".gitignore");
  assert.deepEqual(names, ["shot.png"]);
});

test("a download that never answers gives up instead of holding the bridge", async () => {
  const issue = orbit.create({ projectKey, title: "Hangs", description: "x", status: "TODO" });
  const row = orbit.attach(issue.key, "slow.png", "BYTES", { hang: true });
  const client = createOrbit({ url: orbit.url, token: TOKEN });
  await assert.rejects(() => client.download(row.id, 300), /abort|timeout/i);
  assert.ok(orbit.issues.get(issue.key));
});

test("a missing contentType is named as unknown, not as undefined", async () => {
  const issue = orbit.create({ projectKey, title: "No type", description: "x", status: "TODO" });
  orbit.attach(issue.key, "mystery.bin", "BYTES", { contentType: null });
  await pickedUp();
  assert.ok(typed()[0].includes("mystery.bin (unknown type)"), typed()[0]);
});

test("safeName keeps the letters of every script and the extension", () => {
  assert.equal(safeName("日本語.png"), "日本語.png");
  assert.equal(safeName("ملف الشاشة.png"), "ملف الشاشة.png");
  assert.equal(safeName("résumé.pdf"), "résumé.pdf");
  assert.equal(safeName("a b-c.png"), "a b-c.png");
  assert.equal(safeName("x".repeat(300) + ".png").endsWith(".png"), true);
  assert.equal(safeName("x".repeat(300) + ".png").length, 120);
});
