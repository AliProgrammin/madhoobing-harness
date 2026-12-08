// The working agreement and the rules around it: one question rule, the credentials file kept
// out of git, no model named anywhere the harness ships, and root copies equal to the template.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(HERE, "../bin/factory.mjs");
const REPO = path.resolve(HERE, "../..");
const BASIC = path.resolve(HERE, "../templates/basic");
const MARKETING = path.resolve(HERE, "../templates/marketing");
const read = (...p) => fs.readFileSync(path.join(...p), "utf8");

// A test's session is the one it names, never the terminal's.
function env() {
  const e = { ...process.env };
  for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "CODEX_THREAD_ID", "FACTORY_SESSION"]) delete e[k];
  return e;
}

function factory(args, cwd) {
  const r = spawnSync(process.execPath, [CLI, ...args, "--json"], { cwd, env: env(), encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return JSON.parse(r.stdout);
}

function git(cwd, ...args) {
  return spawnSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args], {
    cwd,
    env: env(),
    encoding: "utf8",
  });
}

function tmp(t) {
  // realpath: git answers with symlinks resolved, and a temp directory on macOS is reached
  // through one.
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "factory-agreement-")));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** A project made by `init` on an existing repository, so core.hooksPath is set. */
function initProject(t) {
  const dir = tmp(t);
  assert.equal(git(dir, "init", "-q").status, 0);
  fs.writeFileSync(path.join(dir, "README.md"), "An existing project.\n");
  factory(["init", dir], dir);
  return dir;
}

const SKILLS_OPEN = "<!-- factory:skills -->";
const SKILLS_CLOSE = "<!-- /factory:skills -->";
function withoutRegion(text) {
  const open = text.indexOf(SKILLS_OPEN);
  const close = text.indexOf(SKILLS_CLOSE);
  const body = open !== -1 && close > open ? text.slice(0, open) + text.slice(close + SKILLS_CLOSE.length) : text;
  return body.replace(/\n{3,}/g, "\n\n").replace(/\n*$/, "\n");
}

// ─────────────────────────────────────────── F048: secrets stay out of git

test("F048: create and init both gitignore .factory/credentials.md", (t) => {
  const created = path.join(tmp(t), "app");
  factory(["create", created], path.dirname(created));
  assert.ok(fs.existsSync(path.join(created, ".factory/credentials.md")));
  assert.equal(git(created, "init", "-q").status, 0);
  assert.equal(git(created, "check-ignore", "-q", ".factory/credentials.md").status, 0, "create ignores it");

  const adopted = initProject(t);
  assert.equal(git(adopted, "check-ignore", "-q", ".factory/credentials.md").status, 0, "init ignores it");
});

test("F048: the pre-commit hook refuses a commit that stages .factory/credentials.md", (t) => {
  const dir = initProject(t);
  assert.equal(git(dir, "config", "--get", "core.hooksPath").stdout.trim(), ".githooks");
  assert.ok(fs.statSync(path.join(dir, ".githooks/pre-commit")).mode & 0o111, "git runs pre-commit itself");

  fs.writeFileSync(path.join(dir, ".factory/credentials.md"), "Staging token: s3cret-value\n");
  assert.equal(git(dir, "add", "-A").status, 0);
  assert.equal(git(dir, "commit", "-q", "-m", "F001 First commit").status, 0, "an ignored file stays out of a plain add");
  const head = git(dir, "rev-parse", "HEAD").stdout;

  assert.equal(git(dir, "add", "-f", ".factory/credentials.md").status, 0);
  const refused = git(dir, "commit", "-q", "-m", "F001 Add the token");
  assert.notEqual(refused.status, 0, "the commit is refused");
  assert.match(refused.stderr, /credentials\.md/);
  assert.doesNotMatch(refused.stderr + refused.stdout, /s3cret-value/, "the refusal never prints the secret");
  assert.equal(git(dir, "rev-parse", "HEAD").stdout, head, "nothing was committed");

  assert.equal(git(dir, "rm", "-q", "--cached", ".factory/credentials.md").status, 0);
  // Only the project's own file is guarded: a template copy in a subfolder is a placeholder.
  fs.mkdirSync(path.join(dir, "templates/basic/.factory"), { recursive: true });
  fs.writeFileSync(path.join(dir, "templates/basic/.factory/credentials.md"), "# Credentials\n");
  fs.writeFileSync(path.join(dir, "notes.md"), "A normal change.\n");
  assert.equal(git(dir, "add", "notes.md", "templates").status, 0);
  assert.equal(git(dir, "commit", "-q", "-m", "F001 A normal change").status, 0, "other commits pass");
  assert.doesNotMatch(git(dir, "log", "--all", "--name-only", "--format=").stdout, /^\.factory\/credentials\.md$/m);
});

test("F048: the agreement follows D107 on pasted secrets", () => {
  const agreement = read(BASIC, "AGENTS.md");
  assert.match(agreement, /When the user tells you to,\nwrite a secret they pasted into this file/);
  assert.match(agreement, /Never print a value/);
  assert.match(agreement, /Never commit or push the file/);
  assert.doesNotMatch(agreement, /do not read it, do not print it, do not write to it/);
});

// ─────────────────────────────────────────── F045, F046, B031, F049: the rules in the agreement

test("F045 C027: the question rule lives in one section and the file is shorter", () => {
  const agreement = read(BASIC, "AGENTS.md");
  assert.equal(agreement.match(/^## Questions and defaults$/gm)?.length, 1);
  assert.equal(agreement.match(/reversible choices/g)?.length, 1, "said once, pointed to elsewhere");
  assert.match(agreement, /Take a default, record it with\n {2}`\.\/factory memory add`, and continue/);
  assert.match(agreement, /Record a wait only for a ticket whose "Done when" cannot pass without the answer/);
  assert.match(agreement, /default: <what you do>/);
  assert.match(agreement, /"Decide yourself" or "I go to sleep" from the user holds for the rest of the session/);
  // C044 shrunk AGENTS.md to <= 8 KB (template without skills region <= 8,500 bytes, whole template <= 8,000 bytes).
  assert.ok(Buffer.byteLength(withoutRegion(agreement)) <= 8500, `AGENTS.md without skills region is ${Buffer.byteLength(withoutRegion(agreement))} bytes`);
  // Raised by 33 bytes on 2026-12-08 for the approved wireframe-rounds line in step 3 (D230).
  assert.ok(Buffer.byteLength(agreement) <= 8033, `AGENTS.md is ${Buffer.byteLength(agreement)} bytes`);
});

test("D108 F046 B031 C027: continue, job timeouts, heartbeats and live reports", () => {
  const agreement = read(BASIC, "AGENTS.md");
  assert.match(agreement, /"cont" or "continue", run `\.\/factory goal continue`/);
  assert.match(agreement, /The goal is then every active milestone/);
  assert.match(agreement, /Give each background job a timeout/);
  // C038: the default timeouts and the lost-ticket rule moved to the harness-cli skill.
  assert.match(read(BASIC, ".claude/skills/harness-cli/SKILL.md"), /30 minutes, and a subagent gets 60 minutes/);
  assert.doesNotMatch(agreement, /stale timestamp/);
  assert.match(agreement, /no heartbeat for 30 minutes is dead/);
  assert.match(agreement, /"live on <environment>" or "not live yet"/);
  // B041: how a ticket is lost is in the agreement. What refreshes a heartbeat on each host
  // moved to the harness-cli skill in version 34.
  const cliSkill = read(BASIC, ".claude/skills/harness-cli/SKILL.md");
  assert.match(cliSkill, /over 30\s+minutes with no Bash call, edit or factory command can lose its ticket/);
  assert.match(cliSkill, /Under Claude Code, each Bash\s+call and each file edit also refreshes it/);
  assert.match(cliSkill, /OpenCode never holds a ticket/);
  // F047: the one line the stop hook shows on an allowed stop, as the engine writes it.
  assert.match(agreement, /"Waiting on\n<what>\. No other action is needed\."/);
  assert.match(read(REPO, ".factory/hooks/engine.mjs"), /`Waiting on \$\{what\}\. No other action is needed\.`/);
  for (const skill of [".claude/skills/harness-cli/SKILL.md"]) {
    assert.doesNotMatch(read(BASIC, skill), /stale timestamp/);
    assert.match(read(BASIC, skill), /no\nheartbeat for 30 minutes holds nothing/);
  }
});

test("F049: load defaults, clean-up, model choice and the two-round limit", () => {
  const agreement = read(BASIC, "AGENTS.md");
  assert.match(agreement, /Run checks under `nice`/);
  assert.match(agreement, /Cap the test workers/);
  assert.match(agreement, /On this machine, run a heavy check through `\.\/factory verify run --heavy`/);
  assert.match(agreement, /Run the full suite only at a boundary/);
  assert.match(agreement, /deletes the build folders and test databases it made/);
  // C038: the detail of the heavy setting, the slot and the end-to-end stack moved to the
  // config, parallel-agents and browser-qa.
  assert.match(read(BASIC, ".factory/config"), /^# heavy: 1 {5}how many heavy checks/m);
  assert.match(agreement, /When the dev or staging environment\n  can run it, run it there/);
  assert.match(agreement, /It waits its turn\n  with the heavy checks of every project here/);
  assert.match(agreement, /Start it in the background, with a timeout/);
  const qa = read(BASIC, ".claude/skills/browser-qa/SKILL.md").replace(/\s+/g, " ");
  assert.match(qa, /It starts the stack, runs the suite and stops the stack/);
  assert.match(qa, /When the app or its end-to-end stack already runs for you, use it/);
  assert.match(agreement, /It stops the\n {2}containers and processes it started, but not a stack that other agents still use/);
  assert.match(agreement, /list it under\n`## Known red checks` in `\.factory\/project\.md`/);
  assert.match(agreement, /run\s+`\.\/factory memory retire <id> "<why>"`/);
  assert.match(read(BASIC, ".claude/skills/harness-cli/SKILL.md"), /Do\s+not merge unrelated decisions to free a line/);
  assert.match(read(BASIC, ".claude/skills/parallel-agents/SKILL.md"), /Give each agent a slot: `\.\/factory slot take --as <agent-name>`\. Put the number in its\n {3}brief/);
  assert.match(read(BASIC, ".factory/project.md"), /^## Known red checks$/m);
  assert.match(read(BASIC, ".claude/skills/browser-qa/SKILL.md"), /## 7\. Stop what you started/);
  assert.match(read(BASIC, ".claude/skills/parallel-agents/SKILL.md"), /Never kill by pattern/);
  assert.match(agreement, /The orchestrator picks the model and the effort for each subagent/);
  assert.match(read(BASIC, ".claude/skills/verify/SKILL.md"), /A ticket or a milestone gets at most two proof-fix rounds\. Do not start a third round/);
  assert.match(read(MARKETING, ".claude/skills/verify/SKILL.md"), /at most two proof-fix rounds\. Do not start a third/);
});

test("D109: no model name in the rules, skills or hooks the harness ships", () => {
  const MODEL = /\b(?:opus|sonnet|haiku|gpt-?\d[\w.-]*|gemini|claude-(?:\d|opus|sonnet|haiku)[\w.-]*)\b/i;
  const vendorManifest = JSON.parse(read(BASIC, ".factory/vendor-skills.json"));
  const vendorDirs = new Set(Object.keys(vendorManifest.skills));
  const files = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      const relFromSkills = path.relative(path.join(BASIC, ".claude/skills"), full);
      if (e.isDirectory() && !relFromSkills.startsWith("..") && vendorDirs.has(relFromSkills)) continue;
      if (e.isDirectory()) walk(full);
      else files.push(full);
    }
  };
  walk(BASIC);
  files.push(path.join(MARKETING, "AGENTS.md"));
  // The marketing skills the harness wrote. The 50 vendored upstream skills teach marketing
  // tools by name, an image model among them, and pick no agent's model.
  for (const name of fs.readdirSync(path.join(MARKETING, ".claude/skills"))) {
    const dir = path.join(MARKETING, ".claude/skills", name);
    if (!read(dir, "SKILL.md").includes("upstream: coreyhaines31/marketingskills@")) walk(dir);
  }
  const hits = files.filter((f) => MODEL.test(fs.readFileSync(f, "utf8"))).map((f) => path.relative(REPO, f));
  assert.deepEqual(hits, []);
});

// ─────────────────────────────────────────── C027: one copy, inside the house rules

test("C027: the root agreement and skills equal the template", () => {
  assert.equal(withoutRegion(read(REPO, "AGENTS.md")), withoutRegion(read(BASIC, "AGENTS.md")));
  for (const name of fs.readdirSync(path.join(BASIC, ".claude/skills"))) {
    const root = path.join(REPO, ".claude/skills", name);
    // Only an optional skill can be off here; a missing required skill fails (B070, test audit).
    const isOptional = /^optional: true$/m.test(read(BASIC, ".claude/skills", name, "SKILL.md")) || name === "install-anti-slop" || name === "migrate-oxlint-config";
    if (!fs.existsSync(root) && isOptional) continue;
    for (const file of fs.readdirSync(path.join(BASIC, ".claude/skills", name), { recursive: true })) {
      const from = path.join(BASIC, ".claude/skills", name, file);
      if (fs.statSync(from).isDirectory()) continue;
      assert.equal(read(root, file), read(from), `.claude/skills/${name}/${file}`);
    }
  }
  assert.equal(read(REPO, ".githooks/pre-commit"), read(BASIC, ".githooks/pre-commit"));
});

test("C027: the simple-english linter finds nothing in the template agreement", () => {
  const lint = path.join(BASIC, ".claude/skills/simple-english/lint.mjs");
  const r = spawnSync(process.execPath, [lint, path.join(BASIC, "AGENTS.md")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout);
});

test("C027: skill fixes from the rules audit", () => {
  const skill = (name) => read(BASIC, ".claude/skills", name, "SKILL.md");
  assert.doesNotMatch(skill("harness-cli"), /It does not run your\nchecks/, "R4");
  assert.match(skill("harness-cli"), /Take it when it belongs to the session goal/, "R8");
  assert.match(skill("browser-qa"), /playwright-cli screenshot --filename=/, "R5");
  assert.match(skill("browser-qa"), /playwright-cli click <ref>/, "R5");
  assert.match(skill("adopt"), /\.\/factory memory add "Keep Postgres, not Mongo"/, "R2");
  assert.doesNotMatch(skill("adopt"), /- 2026-08-05: Keep Postgres/, "R2");
});

test("C027: the marketing agreement carries the question and credentials rules", (t) => {
  const dir = path.join(tmp(t), "company");
  factory(["create", dir, "--template", "marketing"], path.dirname(dir));
  const agreement = read(dir, "AGENTS.md");
  assert.match(agreement, /^## Questions and defaults$/m);
  assert.match(agreement, /When the user tells you to,\nwrite a secret they pasted into this file/);
  assert.doesNotMatch(agreement, /The user enters secrets directly/);
  assert.doesNotMatch(agreement, /pipeline\nbelow/, "R1: no pointer to a section marketing does not carry");
  assert.ok(fs.existsSync(path.join(dir, ".githooks/pre-commit")));
});

test("B045: the marketing agreement carries the machine load rules and the two-round proof limit", (t) => {
  const dir = path.join(tmp(t), "company");
  factory(["create", dir, "--template", "marketing"], path.dirname(dir));
  const agreement = read(dir, "AGENTS.md");
  assert.match(agreement, /^## Machine load$/m);
  assert.match(agreement, /Run checks under `nice`/);
  assert.match(agreement, /On this machine, run a heavy check through `\.\/factory verify run --heavy`/);
  assert.match(agreement, /deletes the build folders and test databases it made/);
  assert.match(agreement, /limit of\stwo proof-fix rounds/);
});

// ─────────────────────────────────────────── F059: AGENTS.md is harness-only

// The agreement as version 11 shipped it, read from the history of the template.
const V11 = execFileSync("git", ["show", "ade1418674b7dbd9b105c1adc7e868247df66b24:madhoob-harness/templates/basic/AGENTS.md"], { cwd: path.dirname(fileURLToPath(import.meta.url)), encoding: "utf8" });
const NEXTJS = "<!-- BEGIN:nextjs-agent-rules -->\n\n# This is NOT the Next.js you know\n\nRead the guide in `node_modules/next/dist/docs/`.\n\n<!-- END:nextjs-agent-rules -->\n";
const OWN = ["## Our secrets", "", "Keep the SST state in the vault. Never print it."];

function newProject(t) {
  const dir = path.join(tmp(t), "app");
  factory(["create", dir], path.dirname(dir));
  return dir;
}

test("F059: create and init write .factory/project.md, and AGENTS.md imports it near the top", (t) => {
  const created = newProject(t);
  const adopted = initProject(t);
  for (const dir of [created, adopted]) {
    assert.match(read(dir, ".factory/project.md"), /^# Project rules/m);
    const head = read(dir, "AGENTS.md").split("\n").slice(0, 12).join("\n");
    assert.match(head, /^@\.factory\/project\.md$/m, "the import Claude Code follows");
    assert.match(head, /`\.factory\/project\.md`/, "and the pointer the other runtimes read");
  }
  assert.match(read(created, "CLAUDE.md"), /^@AGENTS\.md$/m, "Claude Code reaches AGENTS.md, and through it project.md");
});

test("F059: update brings a shipped AGENTS.md to the current version and leaves project.md alone", (t) => {
  const dir = newProject(t);
  const rules = "# Project rules\n\nUse pnpm here.\n";
  fs.writeFileSync(path.join(dir, ".factory/project.md"), rules);
  fs.writeFileSync(path.join(dir, "AGENTS.md"), V11);
  const r = factory(["update", dir], dir);
  assert.equal(r.surfaces.agreement, "refreshed");
  assert.equal(withoutRegion(read(dir, "AGENTS.md")), withoutRegion(read(BASIC, "AGENTS.md")));
  assert.equal(read(dir, ".factory/project.md"), rules, "project.md is never touched");
});

test("F059: update gives a project with no project.md the scaffold", (t) => {
  const dir = newProject(t);
  fs.rmSync(path.join(dir, ".factory/project.md"));
  const r = factory(["update", dir], dir);
  assert.ok(r.files.includes(".factory/project.md"));
  assert.equal(read(dir, ".factory/project.md"), read(BASIC, ".factory/project.md"));
});

test("F059: update keeps an AGENTS.md with extra lines, names them, and refreshes it after they move", (t) => {
  const dir = newProject(t);
  const file = path.join(dir, "AGENTS.md");
  // An old shipped base: the lines it changed since are harness lines, not extra lines.
  const edited = V11.replace("## The factory CLI", OWN.join("\n") + "\n\n## The factory CLI").replace("# Working Agreement\n", "# Working Agreement\n\nWe deploy with make ship.\n");
  assert.notEqual(edited, V11);
  fs.writeFileSync(file, edited);
  const r = factory(["update", dir], dir);
  assert.equal(r.surfaces.agreement, "kept-yours");
  assert.deepEqual(r.extraLines, ["We deploy with make ship.", ...OWN.filter(Boolean)]);
  assert.match(r.divergence, /\.factory\/project\.md/);
  assert.equal(read(dir, "AGENTS.md"), edited, "never overwritten");

  const text = spawnSync(process.execPath, [CLI, "update", dir], { cwd: dir, env: env(), encoding: "utf8" }).stdout;
  assert.match(text, /move these lines to \.factory\/project\.md/i);
  assert.match(text, /We deploy with make ship\./);

  // The person moves the lines. The next update refreshes the file.
  fs.appendFileSync(path.join(dir, ".factory/project.md"), "\nWe deploy with make ship.\n\n" + OWN.join("\n") + "\n");
  // A harness line taken out is not an extra line either.
  fs.writeFileSync(file, V11.replace("1. The user's latest instruction.\n", ""));
  const again = factory(["update", dir], dir);
  assert.equal(again.surfaces.agreement, "refreshed");
  assert.match(read(dir, ".factory/project.md"), /Keep the SST state in the vault/);
});

test("F059: the Next.js block and the skills region survive an update and are not extra lines", (t) => {
  const dir = newProject(t);
  const file = path.join(dir, "AGENTS.md");
  fs.writeFileSync(file, V11.trimEnd() + "\n\n" + NEXTJS);
  const r = factory(["update", dir], dir);
  assert.equal(r.surfaces.agreement, "refreshed");
  assert.equal(r.extraLines, undefined);
  const after = read(dir, "AGENTS.md");
  assert.ok(after.includes(NEXTJS.trimEnd()), "the Next.js block is kept whole");
  assert.match(after, /<!-- factory:skills -->[\s\S]*- `verify` - [\s\S]*<!-- \/factory:skills -->/, "the skills region is rendered");
  assert.equal(after.split("BEGIN:nextjs-agent-rules").length - 1, 1);
  const again = factory(["update", dir], dir);
  assert.equal(again.surfaces.agreement, "already-current", "the block is not an edit");
});

test("F059: an adopted repository keeps its AGENTS.md, and project.md is made once", (t) => {
  const dir = tmp(t);
  fs.writeFileSync(path.join(dir, "AGENTS.md"), "# Their agreement\n\nTheir rules.\n");
  factory(["init", dir], dir);
  const beside = read(dir, ".factory/working-agreement.md");
  // Claude Code resolves an import from the file that holds it.
  assert.match(beside, /^@project\.md$/m);
  assert.doesNotMatch(beside, /^@\.factory\/project\.md$/m);
  fs.writeFileSync(path.join(dir, ".factory/project.md"), "# Project rules\n\nMine.\n");
  const r = factory(["update", dir], dir);
  assert.equal(r.surfaces.agreement, "already-current");
  assert.equal(read(dir, ".factory/project.md"), "# Project rules\n\nMine.\n");
  assert.match(read(dir, "AGENTS.md"), /Their rules/);
  assert.equal(fs.readdirSync(path.join(dir, ".factory")).filter((f) => f === "project.md").length, 1);
});

test("F059: the marketing agreement imports project.md too", (t) => {
  const dir = path.join(tmp(t), "company");
  factory(["create", dir, "--template", "marketing"], path.dirname(dir));
  assert.match(read(dir, "AGENTS.md").split("\n").slice(0, 12).join("\n"), /^@\.factory\/project\.md$/m);
  assert.ok(fs.existsSync(path.join(dir, ".factory/project.md")));
});

test("B065: a stopped subagent does not stop the goal", () => {
  const agreement = read(BASIC, "AGENTS.md").replace(/\s+/g, " ");
  assert.match(agreement, /When a subagent stalls, dies or is stopped, send it one message to resume/);
  assert.match(agreement, /Then respawn it once with the same brief\. Then do the work yourself and say so\./);
  assert.match(agreement, /A stopped agent does not stop the goal: only the user's word or `\.\/factory pause` does/);
  assert.match(read(BASIC, ".claude/skills/parallel-agents/SKILL.md"), /Do not wait to ask the user about it/);
});

test("F089: the agreement points to grilling, product-discovery, spec, impeccable, and Interrogator via ./factory review", () => {
  const agreement = read(BASIC, "AGENTS.md").replace(/\s+/g, " ");
  assert.match(agreement, /Grill with `\.claude\/skills\/grilling\/`/);
  assert.match(agreement, /run `product-discovery` and `spec` in `\.claude\/skills\/`/);
  assert.match(agreement, /lock the frame with `wireframe-rounds`, then make the look with `impeccable`/);
  assert.match(agreement, /Review in Interrogator: `\.\/factory review`\. One plan holds all that the user reviews: `:::question` blocks, research, diagrams, mocks\./);
  assert.ok(!agreement.includes("plannotator annotate"), "the agreement names no raw Plannotator command");
});

test("a browser task goes to a headless browser, never to a browser extension", () => {
  const agreement = read(BASIC, "AGENTS.md").replace(/\s+/g, " ");
  assert.match(agreement, /try your own tools: CLI, API, headless browser/);
  assert.match(agreement, /Never ask the user to connect a browser extension/);
  const skill = read(BASIC, ".claude/skills/browser-qa/SKILL.md").replace(/\s+/g, " ");
  assert.match(skill, /never ask the user to connect one/);
});

test("shipped harness skill descriptions stay within budget so hosts never truncate triggers", (t) => {
  const base = path.join(BASIC, ".claude/skills");
  const vendorDirs = new Set(Object.keys(JSON.parse(read(BASIC, ".factory/vendor-skills.json")).skills));
  let total = 0;
  let coreTotal = 0;
  const names = fs.readdirSync(base).sort();
  assert.ok(names.includes("retro"), "retro ships in the template catalog");
  for (const name of names) {
    if (vendorDirs.has(name)) continue;
    const text = read(base, name, "SKILL.md");
    const desc = (text.match(/^description:[ \t]*(.*)$/m) || [])[1]?.trim() || "";
    assert.ok(desc.length > 0, `${name} has a description`);
    assert.ok(desc.length <= 350, `${name} description is ${desc.length} chars (limit 350)`);
    total += desc.length;
    if (!/^optional:[ \t]*true$/m.test(text)) coreTotal += desc.length;
  }
  assert.ok(coreTotal <= 1400, `core skill descriptions total ${coreTotal} chars (limit 1400)`);
  assert.ok(total <= 5500, `all skill descriptions total ${total} chars (limit 5500)`);

  // retro is optional and off by default, and can be enabled per project
  const dir = newProject(t);
  assert.ok(!fs.existsSync(path.join(dir, ".claude/skills/retro")), "retro is off on default create");
  const listed = factory(["skills", "list"], dir).skills;
  const retro = listed.find((s) => s.name === "retro");
  assert.ok(retro && retro.optional && !retro.installed, "retro appears in optional skills list");
  assert.doesNotMatch(read(BASIC, ".claude/skills/security-check/SKILL.md"), /The `secrets` skill/, "retired secrets skill pointer removed");
  assert.match(read(BASIC, ".claude/skills/security-check/SKILL.md"), /## 8\. Intended vs\. implemented/);
});
