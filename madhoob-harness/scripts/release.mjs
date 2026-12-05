#!/usr/bin/env node
// One harness release, and the check that fails on a half release.
//
//   node madhoob-harness/scripts/release.mjs <version> "<note>"   make the release
//   node madhoob-harness/scripts/release.mjs --check               read only, exit 1 on a problem
//   node madhoob-harness/scripts/release.mjs --check-guards        list touched guard files needing blind check
//   node madhoob-harness/scripts/release.mjs --sync-bundle         sync bin/ and templates/ into the app bundle
//
// A release sets VERSION and its VERSION_NOTES line in src/, writes the shipped-hash block,
// rebuilds bin/factory.mjs from src/, updates the template lock and the release lock, runs
// `factory update` on this repository (the same code every project gets: CLI mirror, hooks,
// agreement, skills, subagents, .factory/version), and copies bin/ and templates/ into the
// app bundle.
//
// test/release.lock holds one line for each version: `<version> <hash of bin/ and templates/>`.
// The check fails when the bytes on disk are not the bytes of the line for VERSION, and when
// the line for VERSION differs from the committed one. So a shipped file cannot change, and
// the lock cannot be rewritten, without a higher VERSION.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { buildCli, checkCli, findSourceModule, readSources } from "./build-cli.mjs";
import { generatedBlock, readBlock } from "./shipped-hashes.mjs";
import { templateHash } from "../test/template-lock.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const HARNESS = path.resolve(here, "..");
const REPO = path.resolve(HARNESS, "..");
const CLI = path.join(HARNESS, "bin", "factory.mjs");
const TEMPLATE_LOCK = path.join(HARNESS, "test", "template.lock");
const RELEASE_LOCK = path.join(HARNESS, "test", "release.lock");
const MIRROR = path.join(REPO, ".factory", "cli.mjs");
const VERSION_FILE = path.join(REPO, ".factory", "version");
const BUNDLE = path.join(REPO, "madhoobing-harness-ui", "resources", "harness");
// What a project and the app get. The bundle is a copy of exactly these folders.
const SHIPPED = ["bin", "templates"];
const SESSION_IDS = ["CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "FACTORY_SESSION"];

const rel = (file) => path.relative(REPO, file).split(path.sep).join("/");
const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null);
const versionOf = (source) => source.match(/^const VERSION = "(\d+)";/m)[1];
const noteLine = (version) => new RegExp(`^  ${version}: (".*"),$`, "m");

/** Each file under a folder, as a sorted list of paths relative to it. */
function filesUnder(dir) {
  const found = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) walk(path.join(d, e.name));
      else found.push(path.relative(dir, path.join(d, e.name)).split(path.sep).join("/"));
    }
  };
  if (fs.existsSync(dir)) walk(dir);
  return found.sort();
}

function shippedHash() {
  const hash = crypto.createHash("sha256");
  for (const part of SHIPPED)
    for (const file of filesUnder(path.join(HARNESS, part)))
      hash.update(`${part}/${file}`).update("\0").update(fs.readFileSync(path.join(HARNESS, part, file))).update("\0");
  return hash.digest("hex");
}

/** A lock text as a map of version to hash. */
const lockLines = (text) => new Map((text || "").split("\n").filter(Boolean).map((line) => line.split(" ")));

/** A file as the last commit has it, or null: no git, no commit, or not in the commit. */
function committed(file) {
  try {
    return execFileSync("git", ["show", `HEAD:${rel(file)}`], { cwd: REPO, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 });
  } catch {
    return null;
  }
}

/** `factory update` on this repository, from the harness CLI, which has the templates. */
function selfUpdate(dryRun) {
  const env = { ...process.env };
  // A session id makes the CLI write a heartbeat, and the check writes nothing.
  for (const key of SESSION_IDS) delete env[key];
  const r = spawnSync(process.execPath, [CLI, "update", REPO, "--json", ...(dryRun ? ["--dry-run"] : [])], { encoding: "utf8", env, maxBuffer: 1 << 28 });
  try {
    return JSON.parse(r.stdout);
  } catch {
    return { status: "error", error: { message: (r.stderr || r.stdout || "no output").trim() } };
  }
}

/** Each file of the bundle that is not equal to its source: [path, what is wrong]. */
function bundleDiff() {
  const diff = [];
  for (const part of SHIPPED) {
    const source = filesUnder(path.join(HARNESS, part));
    for (const file of source) {
      const copy = path.join(BUNDLE, part, file);
      if (!fs.existsSync(copy)) diff.push([`${part}/${file}`, "missing"]);
      else if (!fs.readFileSync(copy).equals(fs.readFileSync(path.join(HARNESS, part, file)))) diff.push([`${part}/${file}`, "differs"]);
    }
    for (const file of filesUnder(path.join(BUNDLE, part))) if (!source.includes(file)) diff.push([`${part}/${file}`, "only in the bundle"]);
  }
  return diff;
}

/** Sync madhoob-harness/{bin,templates}/ into the app bundle directory on disk. */
function syncBundleFiles(onRemove) {
  const stale = bundleDiff();
  for (const [file, what] of stale) {
    const copy = path.join(BUNDLE, file);
    if (what === "only in the bundle") {
      fs.rmSync(copy);
      if (onRemove) onRemove(file);
    } else {
      fs.mkdirSync(path.dirname(copy), { recursive: true });
      const srcFile = path.join(HARNESS, file);
      fs.copyFileSync(srcFile, copy);
      fs.chmodSync(copy, fs.statSync(srcFile).mode);
    }
  }
  return stale;
}

function runSyncBundle() {
  if (!fs.existsSync(CLI)) buildCli();
  const stale = syncBundleFiles();
  console.log(`app bundle: ${stale.length ? `${stale.length} file${stale.length === 1 ? "" : "s"} synced in ${rel(BUNDLE)}` : "already current"}`);
  return 0;
}

/** Each part of a release that is stale, one line each. Reads only. */
function problems() {
  const found = [];
  const cliState = checkCli();
  for (const problem of cliState.problems) found.push(problem);

  const source = fs.readFileSync(CLI, "utf8");
  const version = versionOf(source);
  const fix = `make release ${Number(version) + 1}: node ${rel(fileURLToPath(import.meta.url))} ${Number(version) + 1} "<note>"`;

  if (!noteLine(version).test(source)) found.push(`VERSION ${version} has no VERSION_NOTES line in ${rel(CLI)}`);
  if (readBlock(source) !== generatedBlock()) found.push(`the shipped-hash block in ${rel(CLI)} is stale`);

  const hash = shippedHash();
  const released = lockLines(committed(RELEASE_LOCK)).get(version);
  if (lockLines(read(RELEASE_LOCK)).get(version) !== hash)
    found.push(`a shipped file changed and VERSION is still ${version}: ${rel(RELEASE_LOCK)} has no line for these bytes of ${SHIPPED.join("/ and ")}/ - ${fix}`);
  else if (released && released !== hash)
    found.push(`a shipped file changed after version ${version} was committed, and ${rel(RELEASE_LOCK)} was rewritten with VERSION still ${version} - ${fix}`);

  if (read(TEMPLATE_LOCK) !== `${version} ${templateHash()}\n`) found.push(`the template lock ${rel(TEMPLATE_LOCK)} is stale`);

  const mirrorStale = read(MIRROR) !== source;
  const versionStale = read(VERSION_FILE) !== version + "\n";
  if (mirrorStale) found.push(`the CLI mirror ${rel(MIRROR)} is not equal to ${rel(CLI)}`);
  if (versionStale) found.push(`${rel(VERSION_FILE)} is not ${version}`);

  const update = selfUpdate(true);
  if (update.status !== "ok") found.push(`factory update --dry-run on this repository failed: ${update.error?.message}`);
  else {
    // The update names the CLI, the version file and the shim together. Two lines above
    // already say that.
    const told = mirrorStale || versionStale ? [rel(MIRROR), rel(VERSION_FILE), "factory"] : [];
    for (const file of update.files || []) if (!told.includes(file)) found.push(`stale in this repository, the template has a newer copy: ${file}`);
    for (const file of update.retired || []) found.push(`retired by the harness and still in this repository: ${file}`);
    // A skill folder of the project's own is named as a folder. Each other kept file, an edited
    // file inside a harness skill too, is a harness file that somebody edited here.
    for (const file of update.kept || []) if (!/^\.claude\/skills\/[^/]+$/.test(file)) found.push(`differs from the template, and update keeps it as an edited file: ${file}`);
  }

  for (const [file, what] of bundleDiff()) found.push(`the app bundle is stale: ${rel(BUNDLE)}/${file} (${what})`);
  return found;
}

function check() {
  const found = problems();
  for (const line of found) console.log(`problem: ${line}`);
  console.log(found.length ? `release check: ${found.length} problem${found.length === 1 ? "" : "s"}. Nothing was changed.` : "release check: ok");
  return found.length ? 1 : 0;
}

const GUARD_PATTERNS = [
  /^madhoob-harness\/templates\/basic\/\.factory\/hooks\//,
  /^madhoob-harness\/templates\/basic\/\.claude\/settings\.json$/,
  /^madhoob-harness\/templates\/basic\/\.codex\/hooks\.json$/,
  /^madhoob-harness\/templates\/basic\/\.cursor\/hooks\.json$/,
  /^madhoob-harness\/templates\/basic\/\.opencode\/plugins\//,
  /^madhoob-harness\/src\/.*(questions|memory|review-login|board-guard).*\.mjs$/,
];

const isGuardFile = (file) => GUARD_PATTERNS.some((rx) => rx.test(file));

/** Changed guard files since `baseRef` (or last release.lock commit) plus working-tree edits. */
function changedGuardFiles(baseRef) {
  const touched = new Set();
  const gitLines = (args) => {
    try {
      const out = execFileSync("git", args, { cwd: REPO, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
      return out.split("\n").map((s) => s.trim()).filter(Boolean);
    } catch {
      return [];
    }
  };
  let base = baseRef;
  if (!base) {
    const lockCommits = gitLines(["log", "-n", "2", "--format=%H", "--", rel(RELEASE_LOCK)]);
    const headSha = gitLines(["rev-parse", "HEAD"])[0];
    if (lockCommits.length >= 2 && lockCommits[0] === headSha) base = lockCommits[1];
    else if (lockCommits.length >= 1) base = lockCommits[0];
  }
  if (base) {
    for (const f of gitLines(["diff", "--name-only", `${base}..HEAD`])) touched.add(f);
  }
  for (const f of gitLines(["diff", "--name-only", "HEAD"])) touched.add(f);
  for (const f of gitLines(["ls-files", "--others", "--exclude-standard"])) touched.add(f);
  return [...touched].filter(isGuardFile).sort();
}

function checkGuards(baseRef) {
  if (baseRef !== undefined && (!baseRef || baseRef.startsWith("-"))) {
    return refuse("--base requires a git ref without a leading dash");
  }
  const files = changedGuardFiles(baseRef);
  if (!files.length) {
    console.log("guard check: no stop-hook, question-gate, or memory-sort files changed.");
    return 0;
  }
  for (const f of files) console.log(`guard file: ${f}`);
  console.log("guard change: an independent check must pass before the roll-out");
  console.log("run: cd madhoob-harness && nice npm run test:guards");
  return 0;
}

function refuse(message) {
  console.error(`refused: ${message}\nusage: node ${rel(fileURLToPath(import.meta.url))} <version> "<note>"  |  --check  |  --check-guards  |  --sync-bundle`);
  return 1;
}

function release(wanted, note) {
  if (!/^\d+$/.test(wanted || "")) return refuse("the version must be a whole number");
  note = (note || "").trim();
  if (!note || note.includes("\n")) return refuse("the note is missing. Give one line that says what this version brings");

  const srcState = readSources();
  if (srcState.error) return refuse(srcState.error);
  if (srcState.oversize.length) {
    return refuse(`source module exceeds line limit: ${srcState.oversize.map((o) => `${o.name} (${o.lines})`).join(", ")}`);
  }

  let source = srcState.text;
  const current = versionOf(source);
  const head = committed(CLI);
  const headVersion = head ? versionOf(head) : null;
  const existing = source.match(noteLine(wanted))?.[1];
  if (Number(wanted) < Number(current)) return refuse(`version ${wanted} is not higher than the current version ${current}`);
  // The same version again is a rerun. It can finish a release that is not committed, and it
  // can copy a committed release again. It cannot change a committed release.
  if (headVersion !== null && Number(wanted) <= Number(headVersion)) {
    const same = lockLines(committed(RELEASE_LOCK)).get(wanted) === shippedHash() && existing === JSON.stringify(note) && read(CLI) === srcState.text;
    if (!same) return refuse(`version ${wanted} is not higher than the committed version ${headVersion}. A committed version does not change: use ${Number(headVersion) + 1}`);
  }

  const step = (name, result) => console.log(`${name}: ${result}`);
  const write = (file, text) => {
    if (read(file) === text) return "already current";
    fs.writeFileSync(file, text);
    return "written";
  };

  const versionMod = findSourceModule((c) => /^const VERSION = "\d+";/m.test(c));
  if (!versionMod) return refuse("no src/ module declares VERSION");
  let versionSource = versionMod.content;
  versionSource = versionSource.replace(/^const VERSION = "\d+";/m, () => `const VERSION = "${wanted}";`);
  const line = `  ${wanted}: ${JSON.stringify(note)},`;
  versionSource = existing ? versionSource.replace(noteLine(wanted), () => line) : versionSource.replace(/^const VERSION_NOTES = \{\n/m, (open) => `${open}${line}\n`);
  const versionResult = write(versionMod.file, versionSource);
  step("VERSION and VERSION_NOTES", versionResult === "written" ? `${current} -> ${wanted}, note written` : `already ${wanted} with this note`);

  const hashMod = findSourceModule((c) => readBlock(c) !== null);
  if (!hashMod) return refuse("no src/ module has the shipped-hashes generated block");
  step("shipped hashes", write(hashMod.file, hashMod.content.replace(readBlock(hashMod.content), () => generatedBlock())));

  const built = buildCli();
  step("CLI build", built.changed ? `assembled ${built.files.length} modules into ${rel(CLI)}` : "already current");

  step("template lock", write(TEMPLATE_LOCK, `${wanted} ${templateHash()}\n`));

  const hash = shippedHash();
  const released = lockLines(committed(RELEASE_LOCK)).get(wanted);
  if (released && released !== hash) return refuse(`a shipped file changed after version ${wanted} was committed. Use ${Number(wanted) + 1}`);
  const lines = lockLines(read(RELEASE_LOCK)).set(wanted, hash);
  step("release lock", write(RELEASE_LOCK, [...lines].sort((a, b) => Number(a[0]) - Number(b[0])).map((l) => l.join(" ")).join("\n") + "\n"));

  const update = selfUpdate(false);
  if (update.status !== "ok") {
    step("update of this repository", `FAILED - ${update.error?.message}`);
    return 1;
  }
  step("update of this repository", update.updated ? `wrote ${(update.files || []).join(", ") || "no file"}` : "already current");
  for (const file of update.retired || []) step("  removed", file);
  step("  kept as this project's own", (update.kept || []).join(", ") || "nothing");
  step("CLI mirror", read(MIRROR) === fs.readFileSync(CLI, "utf8") ? `${rel(MIRROR)} is equal to the CLI` : "NOT equal");
  step(rel(VERSION_FILE), (read(VERSION_FILE) || "missing").trim());

  const stale = syncBundleFiles((file) => step("  removed from the bundle", file));
  step("app bundle", stale.length ? `${stale.length} file${stale.length === 1 ? "" : "s"} brought in step in ${rel(BUNDLE)}` : "already current");

  const left = problems();
  for (const problem of left) console.log(`problem: ${problem}`);
  if (left.length) {
    console.log(`release ${wanted} is NOT complete: ${left.length} problem${left.length === 1 ? "" : "s"}`);
    return 1;
  }
  const guardFiles = changedGuardFiles();
  if (guardFiles.length) {
    console.log(`guard change: an independent check must pass before the roll-out (${guardFiles.join(", ")})`);
    console.log("run: cd madhoob-harness && nice npm run test:guards");
  }
  console.log(`release ${wanted} is complete, and the check is ok. Commit it before a project or the app gets this version.`);
  return 0;
}

const args = process.argv.slice(2);
const baseIdx = args.indexOf("--base");
const baseRef = baseIdx !== -1 ? args[baseIdx + 1] : undefined;
const code =
  args[0] === "--check" && args.length === 1 ? check()
  : args[0] === "--check-guards" ? checkGuards(baseRef)
  : args[0] === "--sync-bundle" && args.length === 1 ? runSyncBundle()
  : release(args[0], args[1]);
process.exit(code);
