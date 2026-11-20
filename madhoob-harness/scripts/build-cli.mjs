#!/usr/bin/env node
// Assemble madhoob-harness/src/*.mjs into the single standalone CLI at
// madhoob-harness/bin/factory.mjs. Every source module must stay <= 1,500 lines.
//
//   node madhoob-harness/scripts/build-cli.mjs          write bin/factory.mjs
//   node madhoob-harness/scripts/build-cli.mjs --check  read only, exit 1 if stale or oversize
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const HARNESS = path.resolve(here, "..");
export const SRC_DIR = path.join(HARNESS, "src");
export const CLI = path.join(HARNESS, "bin", "factory.mjs");
export const MAX_LINES = 1500;

export function countLines(text) {
  if (!text) return 0;
  const parts = text.split("\n");
  return text.endsWith("\n") ? parts.length - 1 : parts.length;
}

/** Read and validate every source module under src/ in sorted filename order. */
export function readSources(srcDir = SRC_DIR) {
  if (!fs.existsSync(srcDir)) {
    return { files: [], oversize: [], text: "", error: `source folder not found: ${srcDir}` };
  }
  const names = fs
    .readdirSync(srcDir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith(".mjs"))
    .map((e) => e.name)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (!names.length) {
    return { files: [], oversize: [], text: "", error: `no .mjs modules found in ${srcDir}` };
  }

  const files = [];
  const oversize = [];
  const chunks = [];
  for (const name of names) {
    const file = path.join(srcDir, name);
    const content = fs.readFileSync(file, "utf8");
    const lines = countLines(content);
    files.push({ name, file, lines });
    if (lines > MAX_LINES) oversize.push({ name, file, lines });
    chunks.push(content.endsWith("\n") ? content : `${content}\n`);
  }
  const text = chunks.join("");
  if (!text.startsWith("#!/usr/bin/env node\n")) {
    return { files, oversize, text, error: "assembled CLI must start with #!/usr/bin/env node" };
  }
  return { files, oversize, text, error: null };
}

/** Find the src/ module matching a predicate on its text. */
export function findSourceModule(predicate, srcDir = SRC_DIR) {
  const { files, error } = readSources(srcDir);
  if (error) throw new Error(error);
  for (const entry of files) {
    const content = fs.readFileSync(entry.file, "utf8");
    if (predicate(content, entry)) return { ...entry, content };
  }
  return null;
}

/** Check src/ line limits and whether bin/factory.mjs matches the assembled output. Read-only. */
export function checkCli(srcDir = SRC_DIR, cliPath = CLI) {
  const problems = [];
  const res = readSources(srcDir);
  if (res.error) {
    problems.push(res.error);
    return { ok: false, problems, files: res.files };
  }
  for (const o of res.oversize) {
    problems.push(`madhoob-harness/src/${o.name} has ${o.lines} lines (limit ${MAX_LINES})`);
  }
  if (!fs.existsSync(cliPath)) {
    problems.push("madhoob-harness/bin/factory.mjs is missing - run: node madhoob-harness/scripts/build-cli.mjs");
  } else {
    const onDisk = fs.readFileSync(cliPath, "utf8");
    if (onDisk !== res.text) {
      problems.push("madhoob-harness/bin/factory.mjs is stale vs madhoob-harness/src/ - run: node madhoob-harness/scripts/build-cli.mjs");
    }
  }
  return { ok: problems.length === 0, problems, files: res.files, text: res.text };
}

/** Assemble src/*.mjs into bin/factory.mjs and preserve executable permissions. */
export function buildCli(srcDir = SRC_DIR, cliPath = CLI) {
  const res = readSources(srcDir);
  if (res.error) throw new Error(res.error);
  if (res.oversize.length) {
    const list = res.oversize.map((o) => `${o.name} (${o.lines} lines)`).join(", ");
    throw new Error(`source module exceeds ${MAX_LINES} lines: ${list}`);
  }
  fs.mkdirSync(path.dirname(cliPath), { recursive: true });
  const prev = fs.existsSync(cliPath) ? fs.readFileSync(cliPath, "utf8") : null;
  const changed = prev !== res.text;
  if (changed) fs.writeFileSync(cliPath, res.text);
  fs.chmodSync(cliPath, 0o755);
  return { changed, files: res.files, totalLines: countLines(res.text), text: res.text };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === "--check") {
    const result = checkCli();
    for (const p of result.problems) console.error(`problem: ${p}`);
    if (!result.ok) process.exit(1);
    const maxLines = Math.max(...result.files.map((f) => f.lines));
    console.log(`build-cli check: ok (${result.files.length} modules, max ${maxLines} lines)`);
    process.exit(0);
  }
  if (args.length > 0) {
    console.error("usage: node madhoob-harness/scripts/build-cli.mjs [--check]");
    process.exit(2);
  }
  try {
    const result = buildCli();
    const maxLines = Math.max(...result.files.map((f) => f.lines));
    console.log(
      `build-cli: ${result.changed ? "written" : "already current"} (${result.files.length} modules, ${result.totalLines} lines, max ${maxLines} lines)`
    );
  } catch (err) {
    console.error(`build-cli failed: ${err.message}`);
    process.exit(1);
  }
}
