import { after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(here, "../..");
export const RELEASE = "madhoob-harness/scripts/release.mjs";
export const CLI = "madhoob-harness/bin/factory.mjs";
export const TEMPLATE = "madhoob-harness/templates/basic";
export const BUNDLE = "madhoobing-harness-ui/resources/harness";
export const LEDGER = "madhoob-harness/test/release.lock";
export const HOOK = ".factory/hooks/engine.mjs";

const env = { ...process.env };
for (const k of ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "FACTORY_SESSION"]) delete env[k];

export const node = (dir, ...args) => {
  const r = spawnSync(process.execPath, args, { cwd: dir, encoding: "utf8", env });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
};
export const release = (dir, ...args) => node(dir, RELEASE, ...args);
export const git = (dir, ...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: "pipe" });
export const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), "utf8");
export const write = (dir, rel, text) => fs.writeFileSync(path.join(dir, rel), text);
export const append = (dir, rel, text = "\n// planted\n") => fs.appendFileSync(path.join(dir, rel), text);
export const versionIn = (dir) => read(dir, CLI).match(/^const VERSION = "(\d+)";/m)[1];
export const problems = (out) => out.split("\n").filter((l) => l.startsWith("problem: "));

/** Each file and link of a folder with its bytes, without .git. */
export function hashTree(dir) {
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
export function shippedHash(dir) {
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

export function commit(dir) {
  git(dir, "add", "-A");
  git(dir, "-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "core.hooksPath=/dev/null", "commit", "-q", "--no-verify", "-m", "F079 release in the copy");
}

/** A copy of this repository as it is on disk now: a clone, plus each change that is not
 *  committed. Then one release in the copy and a commit, so the copy starts with a complete,
 *  committed release whatever the state of the real tree is. */
export function copyOfRepo() {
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

let shared = null;
let bundleDirty = false;
export function markBundleDirty() {
  bundleDirty = true;
}

/** One copy for the tests that plant a mistake. Each test gets it back as it was committed. */
export function cleanCopy() {
  shared ||= copyOfRepo();
  git(shared, "reset", "-q", "--hard");
  git(shared, "clean", "-fdq");
  if (bundleDirty) {
    assert.equal(release(shared, "--sync-bundle").code, 0);
    bundleDirty = false;
  }
  return shared;
}

/** The check exits 1, names the planted mistake, and writes nothing. */
export function fails(dir, pattern) {
  const before = hashTree(dir);
  const r = release(dir, "--check");
  assert.equal(r.code, 1, r.out);
  assert.match(problems(r.out).join("\n"), pattern);
  assert.equal(hashTree(dir), before, "the check changed nothing");
  return problems(r.out);
}

/** Each manual step of a release except a new version: what the audit did in E3c. */
export function manualSteps(dir) {
  bundleDirty = true;
  assert.equal(node(dir, "madhoob-harness/scripts/shipped-hashes.mjs").code, 0);
  assert.equal(node(dir, "madhoob-harness/test/template-lock.mjs").code, 0);
  const update = node(dir, CLI, "update", dir);
  assert.equal(update.code, 0, update.out);
  for (const part of ["bin", "templates"]) fs.cpSync(path.join(dir, "madhoob-harness", part), path.join(dir, BUNDLE, part), { recursive: true });
}
