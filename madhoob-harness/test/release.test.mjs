// F079 (audit R6, M5): one release command, and a read-only check that fails on a half
// release. The audit planted five release mistakes and each one passed the tests. Each test
// here plants one mistake in a copy of this repository and sees the check exit 1. No test
// edits the real tree.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(here, "../..");
const RELEASE = "madhoob-harness/scripts/release.mjs";
const CLI = "madhoob-harness/bin/factory.mjs";
const TEMPLATE = "madhoob-harness/templates/basic";
const BUNDLE = "madhoobing-harness-ui/resources/harness";
const LEDGER = "madhoob-harness/test/release.lock";
const HOOK = ".factory/hooks/engine.mjs";

const env = { ...process.env };
for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "FACTORY_SESSION"]) delete env[k];

const node = (dir, ...args) => {
  const r = spawnSync(process.execPath, args, { cwd: dir, encoding: "utf8", env });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
};
const release = (dir, ...args) => node(dir, RELEASE, ...args);
const git = (dir, ...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: "pipe" });
const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), "utf8");
const write = (dir, rel, text) => fs.writeFileSync(path.join(dir, rel), text);
const append = (dir, rel, text = "\n// planted\n") => fs.appendFileSync(path.join(dir, rel), text);
const versionIn = (dir) => read(dir, CLI).match(/^const VERSION = "(\d+)";/m)[1];
const problems = (out) => out.split("\n").filter((l) => l.startsWith("problem: "));

/** Each file and link of a folder with its bytes, without .git. */
function hashTree(dir) {
  const hash = crypto.createHash("sha256");
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const full = path.join(d, e.name);
      if (e.name === ".git") continue;
      if (e.isDirectory()) walk(full);
      else hash.update(path.relative(dir, full)).update("\0").update(e.isSymbolicLink() ? fs.readlinkSync(full) : fs.readFileSync(full)).update("\0");
    }
  };
  walk(dir);
  return hash.digest("hex");
}

/** The hash a line of the release lock holds: each file of bin/ and templates/, sorted. */
function shippedHash(dir) {
  const hash = crypto.createHash("sha256");
  for (const part of ["bin", "templates"]) {
    const root = path.join(dir, "madhoob-harness", part);
    const files = fs.readdirSync(root, { recursive: true, withFileTypes: true }).filter((e) => !e.isDirectory())
      .map((e) => path.relative(root, path.join(e.parentPath, e.name))).sort();
    for (const file of files) hash.update(`${part}/${file}`).update("\0").update(fs.readFileSync(path.join(root, file))).update("\0");
  }
  return hash.digest("hex");
}

const copies = [];
after(() => copies.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

/** A copy of this repository as it is on disk now: a clone, plus each change that is not
 *  committed. Then one release in the copy and a commit, so the copy starts with a complete,
 *  committed release whatever the state of the real tree is. */
function copyOfRepo() {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "release-test-")), "repo");
  copies.push(path.dirname(dir));
  execFileSync("git", ["clone", "-q", "--local", REPO, dir], { stdio: "pipe" });
  for (const rel of git(REPO, "ls-files", "-z", "-m", "-o", "-d", "--exclude-standard").split("\0").filter(Boolean)) {
    const from = path.join(REPO, rel);
    const to = path.join(dir, rel);
    fs.rmSync(to, { recursive: true, force: true });
    const stat = fs.lstatSync(from, { throwIfNoEntry: false });
    if (!stat) continue;
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (stat.isSymbolicLink()) fs.symlinkSync(fs.readlinkSync(from), to);
    else if (stat.isFile()) fs.copyFileSync(from, to);
  }
  const next = String(Number(versionIn(dir)) + 1);
  const made = release(dir, next, "a release made by the test");
  assert.equal(made.code, 0, made.out);
  commit(dir);
  return dir;
}

function commit(dir) {
  git(dir, "add", "-A");
  git(dir, "-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "core.hooksPath=/dev/null", "commit", "-q", "--no-verify", "-m", "F079 release in the copy");
}

let shared = null;
/** One copy for the tests that plant a mistake. Each test gets it back as it was committed. */
function cleanCopy() {
  shared ||= copyOfRepo();
  git(shared, "reset", "-q", "--hard");
  git(shared, "clean", "-fdq");
  return shared;
}

/** The check exits 1, names the planted mistake, and writes nothing. */
function fails(dir, pattern) {
  const before = hashTree(dir);
  const r = release(dir, "--check");
  assert.equal(r.code, 1, r.out);
  assert.match(problems(r.out).join("\n"), pattern);
  assert.equal(hashTree(dir), before, "the check changed nothing");
  return problems(r.out);
}

/** Each manual step of a release except a new version: what the audit did in E3c. */
function manualSteps(dir) {
  assert.equal(node(dir, "madhoob-harness/scripts/shipped-hashes.mjs").code, 0);
  assert.equal(node(dir, "madhoob-harness/test/template-lock.mjs").code, 0);
  const update = node(dir, CLI, "update", dir);
  assert.equal(update.code, 0, update.out);
  for (const part of ["bin", "templates"]) fs.cpSync(path.join(dir, "madhoob-harness", part), path.join(dir, BUNDLE, part), { recursive: true });
}

test("npm test runs the check: this repository has no half release", () => {
  const r = release(REPO, "--check");
  assert.equal(r.code, 0, r.out);
});

test("the check is green after a release, and it changes nothing", () => {
  const dir = cleanCopy();
  const before = hashTree(dir);
  const r = release(dir, "--check");
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /release check: ok/);
  assert.equal(hashTree(dir), before);
  assert.equal(git(dir, "status", "--porcelain"), "");
});

test("check: a shipped template file changed with VERSION unchanged, after each manual step", () => {
  const dir = cleanCopy();
  append(dir, `${TEMPLATE}/${HOOK}`);
  manualSteps(dir);
  const found = fails(dir, new RegExp(`a shipped file changed and VERSION is still ${versionIn(dir)}`));
  assert.equal(found.length, 1, "each mirror is in step, so only the version is wrong: " + found.join("\n"));
});

test("check: a change of CLI behavior with VERSION unchanged, mirrored by hand", () => {
  const dir = cleanCopy();
  append(dir, CLI);
  fs.copyFileSync(path.join(dir, CLI), path.join(dir, ".factory/cli.mjs"));
  fs.copyFileSync(path.join(dir, CLI), path.join(dir, BUNDLE, "bin/factory.mjs"));
  const found = fails(dir, /a shipped file changed and VERSION is still/);
  assert.equal(found.length, 1, found.join("\n"));
});

test("check: the release lock rewritten by hand at the same version", () => {
  const dir = cleanCopy();
  append(dir, `${TEMPLATE}/${HOOK}`);
  manualSteps(dir);
  write(dir, LEDGER, read(dir, LEDGER).replace(new RegExp(`^${versionIn(dir)} .*$`, "m"), `${versionIn(dir)} ${shippedHash(dir)}`));
  const found = fails(dir, /a shipped file changed after version \d+ was committed/);
  assert.equal(found.length, 1, found.join("\n"));
});

test("check: a stale CLI mirror", () => {
  const dir = cleanCopy();
  append(dir, ".factory/cli.mjs");
  const found = fails(dir, /the CLI mirror \.factory\/cli\.mjs is not equal/);
  assert.equal(found.length, 1, found.join("\n"));
  write(dir, ".factory/version", "1\n");
  fails(dir, /\.factory\/version is not \d+/);
});

test("check: stale root hooks", () => {
  const dir = cleanCopy();
  // An older harness copy, which update replaces.
  const older = git(dir, "log", "--format=%H", "-n", "2", "--", `${TEMPLATE}/.githooks/commit-msg`).trim().split("\n").pop();
  write(dir, ".githooks/commit-msg", git(dir, "show", `${older}:${TEMPLATE}/.githooks/commit-msg`));
  assert.notEqual(read(dir, ".githooks/commit-msg"), read(dir, `${TEMPLATE}/.githooks/commit-msg`));
  // A hand edit, which update keeps.
  append(dir, HOOK);
  fs.rmSync(path.join(dir, ".factory/hooks/claude.mjs"));
  const found = fails(dir, /stale in this repository.*\.githooks\/commit-msg/);
  assert.match(found.join("\n"), /update keeps it as an edited file: \.factory\/hooks\/engine\.mjs/);
  assert.match(found.join("\n"), /stale in this repository.*\.factory\/hooks\/claude\.mjs/);
  assert.equal(found.length, 3, found.join("\n"));
});

test("check: a stale harness skill, subagent and agreement in this repository", () => {
  const dir = cleanCopy();
  append(dir, ".claude/skills/grill/SKILL.md", "\nplanted\n");
  fs.rmSync(path.join(dir, ".claude/agents/red-team-reviewer.md"));
  // B070 UPD-C4: an edited harness skill is kept, and the check names the edited file.
  const found = fails(dir, /update keeps it as an edited file: \.claude\/skills\/grill\/SKILL\.md/);
  assert.match(found.join("\n"), /stale in this repository.*\.claude\/agents\/red-team-reviewer\.md/);
  write(dir, "AGENTS.md", read(dir, "AGENTS.md").replace("# Working Agreement\n", "# Working Agreement\n\nA planted rule that the harness never shipped.\n"));
  fails(dir, /update keeps it as an edited file: AGENTS\.md/);
});

test("check: a stale app bundle", () => {
  const dir = cleanCopy();
  append(dir, `${BUNDLE}/bin/factory.mjs`);
  fs.rmSync(path.join(dir, BUNDLE, "templates/basic/AGENTS.md"));
  write(dir, `${BUNDLE}/templates/basic/extra.md`, "planted\n");
  const found = fails(dir, /the app bundle is stale: .*bin\/factory\.mjs \(differs\)/);
  assert.match(found.join("\n"), /templates\/basic\/AGENTS\.md \(missing\)/);
  assert.match(found.join("\n"), /templates\/basic\/extra\.md \(only in the bundle\)/);
  assert.equal(found.length, 3, found.join("\n"));
});

test("check: a VERSION with no VERSION_NOTES line", () => {
  const dir = cleanCopy();
  const version = versionIn(dir);
  const source = read(dir, CLI);
  const without = source.replace(new RegExp(`^  ${version}: ".*",\\n`, "m"), "");
  assert.notEqual(without, source);
  write(dir, CLI, without);
  fails(dir, new RegExp(`VERSION ${version} has no VERSION_NOTES line`));
});

test("check: a stale template lock", () => {
  const dir = cleanCopy();
  const lock = "madhoob-harness/test/template.lock";
  const right = read(dir, lock);
  write(dir, lock, `${versionIn(dir)} ${"0".repeat(64)}\n`);
  const found = fails(dir, /the template lock madhoob-harness\/test\/template\.lock is stale/);
  assert.equal(found.length, 1, found.join("\n"));
  // The lock of an older version with the right hash is stale too.
  write(dir, lock, right.replace(/^\d+/, "1"));
  fails(dir, /the template lock/);
});

test("the release refuses a version that is not higher, and a missing note, and writes nothing", () => {
  const dir = cleanCopy();
  const version = Number(versionIn(dir));
  const before = hashTree(dir);
  for (const [args, pattern] of [
    [[String(version - 1), "a note"], /not higher than the current version/],
    [[String(version), "another note"], /not higher than the committed version/],
    [[String(version + 1)], /the note is missing/],
    [[String(version + 1), "  "], /the note is missing/],
    [["next", "a note"], /whole number/],
    [[], /whole number/],
  ]) {
    const r = release(dir, ...args);
    assert.equal(r.code, 1, args.join(" "));
    assert.match(r.out, pattern);
    assert.equal(hashTree(dir), before, `${args.join(" ")} wrote nothing`);
  }
  // A committed version with a changed shipped file is refused too, with its own note.
  append(dir, `${TEMPLATE}/${HOOK}`);
  const r = release(dir, String(version), "a release made by the test");
  assert.equal(r.code, 1);
  assert.match(r.out, /not higher than the committed version/);
});

test("a release does each step, and a second run of the same release changes nothing", () => {
  const dir = copyOfRepo();
  const version = String(Number(versionIn(dir)) + 1);
  append(dir, `${TEMPLATE}/${HOOK}`);
  append(dir, `${TEMPLATE}/.claude/skills/grill/SKILL.md`, "\nplanted\n");
  write(dir, `${BUNDLE}/templates/basic/extra.md`, "planted\n");
  assert.equal(release(dir, "--check").code, 1);

  const first = release(dir, version, 'the planted "release" with $1 in its note');
  assert.equal(first.code, 0, first.out);
  for (const step of ["VERSION and VERSION_NOTES", "shipped hashes", "template lock", "release lock", "update of this repository", "CLI mirror", ".factory/version", "app bundle"])
    assert.match(first.out, new RegExp(`^${step.replaceAll(".", "\\.")}: `, "m"), `prints the step ${step}`);
  assert.equal(versionIn(dir), version);
  assert.ok(read(dir, CLI).includes(`  ${version}: "the planted \\"release\\" with $1 in its note",`));
  assert.equal(read(dir, ".factory/version"), version + "\n");
  assert.equal(read(dir, ".factory/cli.mjs"), read(dir, CLI));
  assert.equal(read(dir, HOOK), read(dir, `${TEMPLATE}/${HOOK}`), "the root hook came from the template");
  assert.equal(read(dir, ".claude/skills/grill/SKILL.md"), read(dir, `${TEMPLATE}/.claude/skills/grill/SKILL.md`));
  assert.equal(read(dir, `${BUNDLE}/${"templates/basic"}/${HOOK}`), read(dir, `${TEMPLATE}/${HOOK}`));
  assert.ok(!fs.existsSync(path.join(dir, BUNDLE, "templates/basic/extra.md")), "a file that is only in the bundle goes");
  assert.match(read(dir, LEDGER), new RegExp(`^${version} [0-9a-f]{64}$`, "m"));
  assert.match(read(dir, "madhoob-harness/test/template.lock"), new RegExp(`^${version} `));
  assert.equal(release(dir, "--check").code, 0);

  const after = hashTree(dir);
  const second = release(dir, version, 'the planted "release" with $1 in its note');
  assert.equal(second.code, 0, second.out);
  assert.equal(hashTree(dir), after, "the second run wrote nothing");
  assert.equal(read(dir, CLI).split(`\n  ${version}: `).length, 2, "one note line");

  // Committed, the same release runs again, and a changed one is refused.
  commit(dir);
  assert.equal(release(dir, version, 'the planted "release" with $1 in its note').code, 0);
  assert.equal(hashTree(dir), after);
});

test("the update of this repository keeps what the project owns and brings what every project gets", () => {
  const dir = cleanCopy();
  const learned = (text) => text.slice(text.indexOf("## Skills this project learned"));
  assert.ok(learned(read(REPO, "AGENTS.md")).includes("harness-version-change"));
  assert.equal(learned(read(dir, "AGENTS.md")), learned(read(REPO, "AGENTS.md")), "the list of learned skills");
  assert.equal(read(dir, ".factory/project.md"), read(REPO, ".factory/project.md"));
  assert.equal(read(dir, ".factory/memory.md"), read(REPO, ".factory/memory.md"));
  for (const skill of ["harness-version-change", "app-harness-bundle", "harness-rollout", "mac-runtime-access"])
    assert.equal(read(dir, `.claude/skills/${skill}/SKILL.md`), read(REPO, `.claude/skills/${skill}/SKILL.md`), skill);
  for (const rel of [".claude/skills/red-team-review/SKILL.md", ".claude/agents/red-team-reviewer.md", HOOK, ".githooks/pre-push", ".githooks/commit-msg"])
    assert.equal(read(dir, rel), read(dir, `${TEMPLATE}/${rel}`), rel);
});

test("the pre-push hook and the three release skills name the command", () => {
  assert.match(read(REPO, `${TEMPLATE}/.githooks/pre-push`), /madhoob-harness\/scripts\/release\.mjs.*\n.*--check/);
  for (const skill of ["harness-version-change", "app-harness-bundle", "harness-rollout"])
    assert.match(read(REPO, `.claude/skills/${skill}/SKILL.md`), /madhoob-harness\/scripts\/release\.mjs/, skill);
});
