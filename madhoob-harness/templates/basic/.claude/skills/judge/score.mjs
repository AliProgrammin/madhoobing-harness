#!/usr/bin/env node
// The deterministic half of the judge skill. Agents do the judging; this script only
// writes the brief, runs the optional Codex judge, and turns judge files into one line.
//
//   node score.mjs [refs]          print {"score": n, "cases": {...}} from refs/scores/*.json
//   node score.mjs brief [refs]    print the judge brief: the rubric and the image paths only
//   node score.mjs codex [refs]    run one read-only Codex judge, write refs/scores/codex.json
//
// refs defaults to .factory/references. Layout: refs/<state>.<ext> is a reference,
// refs/captures/<state>.<ext> is the capture of the same state, refs/rubric.md is the rubric.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const IMAGE = /\.(png|jpe?g|webp)$/i;
const HERE = path.dirname(fileURLToPath(import.meta.url));

function fail(msg) {
  process.stderr.write(`judge: ${msg}\n`);
  process.exit(1);
}

const images = (dir) =>
  fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => IMAGE.test(f)).sort() : [];

/** Each reference with its capture. A reference with no capture is an error, not a skip. */
function pairs(refs) {
  const caps = images(path.join(refs, "captures"));
  const list = images(refs).map((file) => {
    const state = file.replace(IMAGE, "");
    const cap = caps.find((c) => c.replace(IMAGE, "") === state);
    if (!cap) fail(`no capture for state "${state}" in ${path.join(refs, "captures")}`);
    return { state, reference: path.join(refs, file), capture: path.join(refs, "captures", cap) };
  });
  if (!list.length) fail(`no reference images in ${refs}`);
  return list;
}

/** The brief holds the rubric and the image pairs. The template has no other slot. */
function brief(refs, at = (p) => path.resolve(p)) {
  const rubricFile = path.join(refs, "rubric.md");
  if (!fs.existsSync(rubricFile)) fail(`no rubric at ${rubricFile}`);
  const list = pairs(refs)
    .map((p) => `- ${p.state}: reference ${at(p.reference)} - capture ${at(p.capture)}`)
    .join("\n");
  return fs
    .readFileSync(path.join(HERE, "judge-brief.md"), "utf8")
    .replace("{{rubric}}", () => fs.readFileSync(rubricFile, "utf8").trim())
    .replace("{{pairs}}", () => list);
}

/** A judge answer is a JSON object {"cases": {"<state>": n | {"score": n}}}, alone or at
 *  the end of the text. */
function parseJudge(text, file) {
  const s = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  let data;
  try {
    data = JSON.parse(s);
  } catch {
    fail(`${file} holds no JSON object`);
  }
  if (!data || typeof data.cases !== "object") fail(`${file} has no "cases" object`);
  return data.cases;
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return Math.round((s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) * 1000) / 1000;
};

function score(refs) {
  const list = pairs(refs);
  const dir = path.join(refs, "scores");
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort() : [];
  if (!files.length) fail(`no judge files in ${dir}`);
  // A judge file older than an image scored an old build. It cannot count for this one.
  const newest = Math.max(...list.flatMap((p) => [p.reference, p.capture]).map((f) => fs.statSync(f).mtimeMs));
  const byState = Object.fromEntries(list.map((p) => [p.state, []]));
  for (const f of files) {
    const full = path.join(dir, f);
    if (fs.statSync(full).mtimeMs < newest) fail(`${full} is older than the images - run the panel again`);
    const cases = parseJudge(fs.readFileSync(full, "utf8"), full);
    for (const state of Object.keys(byState)) {
      const v = typeof cases[state] === "object" && cases[state] ? cases[state].score : cases[state];
      if (typeof v !== "number" || !(v >= 0 && v <= 1)) fail(`${full} has no score from 0 to 1 for "${state}"`);
      byState[state].push(v);
    }
  }
  const cases = Object.fromEntries(Object.entries(byState).map(([k, v]) => [k, median(v)]));
  return { score: median(Object.values(cases)), cases };
}

function codex(refs) {
  if (spawnSync("codex", ["--version"]).status !== 0) fail("codex is not installed");
  // An empty folder outside the repo: Codex sees the images, not the plan or AGENTS.md.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "judge-"));
  try {
    const copies = new Map();
    for (const p of pairs(refs)) {
      for (const [file, tag] of [[p.reference, "reference"], [p.capture, "capture"]]) {
        copies.set(file, path.join(tmp, `${p.state}-${tag}${path.extname(file)}`));
        fs.copyFileSync(file, copies.get(file));
      }
    }
    const out = path.join(tmp, "answer.txt");
    const r = spawnSync(
      "codex",
      ["exec", "--skip-git-repo-check", "-s", "read-only", "-C", tmp, "-o", out, ...[...copies.values()].flatMap((f) => ["-i", f]), "-"],
      { input: brief(refs, (p) => copies.get(p)), encoding: "utf8", timeout: 15 * 60 * 1000 },
    );
    if (r.status !== 0 || !fs.existsSync(out)) fail(`codex exec failed: ${(r.stderr || "").trim().split("\n").pop()}`);
    const text = fs.readFileSync(out, "utf8");
    parseJudge(text, "the codex answer");
    fs.mkdirSync(path.join(refs, "scores"), { recursive: true });
    const dest = path.join(refs, "scores", "codex.json");
    fs.writeFileSync(dest, text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1) + "\n");
    process.stdout.write(`${dest}\n`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

const [first, second] = process.argv.slice(2);
const sub = first === "brief" || first === "codex" ? first : null;
const refs = path.resolve((sub ? second : first) || ".factory/references");
if (sub === "brief") process.stdout.write(brief(refs) + "\n");
else if (sub === "codex") codex(refs);
else process.stdout.write(JSON.stringify(score(refs)) + "\n");
