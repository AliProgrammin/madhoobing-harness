#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PKG_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let TEMPLATES = path.join(PKG_ROOT, "templates");

// Marketing is an overlay on the shared template. Resolve it once per command, so
// create, init, update and skill switches all compare with the same shipped files.
let ACTIVE_TEMPLATE = "basic";
let composedTemplate;
function templateRoot() {
  const basic = path.join(TEMPLATES, "basic");
  if (ACTIVE_TEMPLATE === "basic" || !fs.existsSync(basic)) return basic;
  if (composedTemplate) return composedTemplate;
  const overlay = path.join(TEMPLATES, ACTIVE_TEMPLATE);
  const manifest = path.join(overlay, ".template.json");
  if (!fs.existsSync(manifest)) fail("no-such-template", `template ${ACTIVE_TEMPLATE} is not installed`);
  const { exclude = [], agreementSections = [] } = JSON.parse(fs.readFileSync(manifest, "utf8"));
  composedTemplate = fs.mkdtempSync(path.join(os.tmpdir(), "factory-template-"));
  const scratch = composedTemplate;
  process.on("exit", () => fs.rmSync(scratch, { recursive: true, force: true }));
  fs.cpSync(basic, scratch, { recursive: true });
  for (const rel of exclude) {
    if (typeof rel !== "string" || !rel || path.isAbsolute(rel) || rel.split(/[\\/]/).some((p) => p === ".." || p === "." || !p)) {
      fail("bad-template", "template exclusions must be relative file or folder paths");
    }
    fs.rmSync(path.join(scratch, rel), { recursive: true, force: true });
  }
  fs.cpSync(overlay, scratch, { recursive: true, filter: (from) => from !== manifest });
  if (agreementSections.length) {
    const shared = fs.readFileSync(path.join(basic, "AGENTS.md"), "utf8").split("<!-- factory:skills -->")[0];
    const [preamble, ...sections] = shared.split(/^## /m);
    const selected = agreementSections.map((title) => {
      const section = sections.find((text) => text.split("\n")[0] === title);
      if (!section) fail("bad-template", `shared agreement section is missing: ${title}`);
      return "## " + section.trim();
    });
    const additions = fs.readFileSync(path.join(overlay, "AGENTS.md"), "utf8");
    // The preamble carries the title and the import of the project's own rules.
    fs.writeFileSync(path.join(scratch, "AGENTS.md"), preamble.trimEnd() + "\n\n" + selected.join("\n\n") + "\n\n" + additions);
  }
  return scratch;
}

function selectTemplate(command, positional, flags) {
  const creating = command === "create" || command === "init";
  const from = ["update", "uninstall"].includes(command) ? positional[0] : null;
  const root = creating ? null : findRoot(from || flags.project || process.cwd());
  const declared = root ? readConfig(root).template || "basic" : "basic";
  const listing = command === "skills" && (!positional[0] || positional[0] === "list");
  if (flags.template && !creating && !listing) fail("bad-flag", "--template applies to create, init, and skills list");
  ACTIVE_TEMPLATE = flags.template || (creating ? "basic" : declared);
  if (!["basic", "marketing"].includes(ACTIVE_TEMPLATE)) fail("no-such-template", `unknown template ${ACTIVE_TEMPLATE}; use basic or marketing`);
}

function declareTemplate(dir) {
  if (ACTIVE_TEMPLATE === "basic") return;
  setConfig(dir, "template", ACTIVE_TEMPLATE);
  const memory = path.join(dir, PATHS.memory);
  const text = fs.readFileSync(memory, "utf8");
  const { body: content } = parseFrontmatter(text);
  const header = text.slice(0, text.length - content.length);
  const next = header
    ? header.split("\n").filter((line) => !/^kind:/.test(line)).join("\n").replace(/^---\n/, "---\nkind: market\n") + content
    : `---\nkind: market\n---\n\n${text}`;
  fs.writeFileSync(memory, next);
}

// Upstream tool references travel beside the skills. Track only these shipped files,
// so update can refresh them without claiming company files or edited integrations.
function refreshTemplateSupport(root) {
  if (ACTIVE_TEMPLATE !== "marketing" || !haveTemplates()) return {};
  const index = path.join(root, HOME, "template-support.json");
  const before = fs.existsSync(index) ? fs.readFileSync(index, "utf8") : "{}";
  const previous = JSON.parse(before);
  const files = new Map();
  const support = path.join(templateRoot(), ".claude/tools");
  if (fs.existsSync(support)) for (const [rel, bytes] of dirFiles(support)) files.set(`.claude/tools/${rel}`, bytes);
  for (const rel of ["VENDOR.md"]) {
    const source = path.join(templateRoot(), rel);
    if (fs.existsSync(source)) files.set(rel, fs.readFileSync(source));
  }
  const states = {};
  const next = {};
  for (const rel of new Set([...files.keys(), ...Object.keys(previous)])) {
    if (rel !== "VENDOR.md" && (!rel.startsWith(".claude/tools/") || rel.split("/").some((s) => s === ".." || !s))) continue;
    const file = path.join(root, rel);
    const bytes = files.get(rel);
    const digest = bytes ? sha256(bytes) : null;
    const current = fs.existsSync(file) ? sha256(fs.readFileSync(file)) : null;
    if (current && current !== digest && current !== previous[rel]) {
      states[rel] = "kept-yours";
      if (previous[rel]) next[rel] = previous[rel];
      continue;
    }
    if (bytes) {
      states[rel] = current === digest ? "already-current" : "refreshed";
      next[rel] = digest;
      if (!DRY_RUN && current !== digest) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, bytes);
      }
    } else if (current) {
      states[rel] = "retired";
      if (!DRY_RUN) fs.rmSync(file);
    }
  }
  const after = JSON.stringify(next, null, 2) + "\n";
  if (!DRY_RUN && after !== before) fs.writeFileSync(index, after);
  return states;
}

function rememberMarketingAgreement(root) {
  if (ACTIVE_TEMPLATE !== "marketing" || DRY_RUN) return;
  fs.writeFileSync(path.join(root, HOME, "template-agreement"), sha256(agreementBody(fs.readFileSync(path.join(root, agreementFile(root)), "utf8"))) + "\n");
}

// The lanes work flows through, in order. This is the flow, and it is what `layout` and
// `help` mean by "statuses": the path a ticket walks from written down to shipped.
const STATUSES = ["todo", "in-progress", "in-review", "done"];

// Off the flow. A ticket here is still on the board and still searchable - which is the
// whole point of `cancelled`: the only way to drop work used to be deleting the file,
// and that destroys the record of deciding to drop it. `blocked` is for work whose
// progress needs a real external change - a vendor, an upstream release, a decision
// nobody here can make. `next` never returns either.
const PARKED = ["cancelled", "blocked"];
const ALL_STATUSES = [...STATUSES, ...PARKED];

// Work that is neither shipped nor abandoned. `blocked` is open: it is still wanted, it
// just cannot move today.
const OPEN_STATUSES = ["todo", "in-progress", "in-review", "blocked"];

// A ticket belongs to the agent unless it says otherwise, so an empty `owner:` and a
// ticket written before the field existed both mean the same thing.
const AGENT_OWNER = "agent";

// Everything the harness owns lives under one folder so a project root stays the
// project's own. Only the ./factory shim, AGENTS.md and .claude/ sit outside it,
// because agents only look for those two at the root.
const HOME = ".factory";
const PATHS = {
  home: HOME + "/",
  cli: `${HOME}/cli.mjs`,
  version: `${HOME}/version`,
  tickets: `${HOME}/tickets/`,
  milestones: `${HOME}/milestones/`,
  memory: `${HOME}/memory.md`,
  brief: `${HOME}/brief.md`,
  verify: `${HOME}/verify.md`,
  memoryArchive: `${HOME}/memory-archive.md`,
  artifacts: `${HOME}/artifacts/`,
  plans: `${HOME}/plans/`,
  progress: `${HOME}/progress.md`,
  agents: `${HOME}/agents/`,
  state: `${HOME}/state/`,
  credentials: `${HOME}/credentials.md`,
  config: `${HOME}/config`,
  outbox: `${HOME}/state/outbox.jsonl`,
  targets: `${HOME}/targets/`,
};
const TYPES = { feature: "F", bug: "B", chore: "C" };
// The short steps of each kind of ticket, written into the ticket by `ticket new`.
const STEPS = {
  bug: ["Reproduce it as a user, end to end", "Find the cause", "Make the smallest fix",
    "Add a test that failed before the fix", "Use it as a user again", "Revert what a wrong guess added"],
  feature: ["Build the smallest slice that runs", "Build the rest", "Check it as a user",
    "Add its entry to the feature map in `.factory/verify.md`", "Remove what the change orphaned"],
  chore: ["Say what must not change", "Do it", "Run the checks that cover it"],
};

const EXIT = { ok: 0, usage: 2, project: 3, unexpected: 4 };

// ─────────────────────────────────────────── output

let JSON_MODE = false;
// `update --dry-run`: every surface decides exactly as it would, and nothing is written.
// Each writer checks this at the one place it writes, so the report is the real report.
let DRY_RUN = false;

function out(obj, human) {
  if (JSON_MODE) process.stdout.write(JSON.stringify(obj, null, 2) + "\n");
  else process.stdout.write(human.replace(/\n*$/, "\n"));
}

function fail(code, message, next) {
  const body = { status: "error", error: { code, message } };
  if (next) body.next = next;
  if (JSON_MODE) process.stdout.write(JSON.stringify(body, null, 2) + "\n");
  else {
    process.stderr.write(`error: ${message}\n`);
    if (next?.command) process.stderr.write(`try: ${next.command}\n`);
  }
  process.exit(code === "not-a-project" ? EXIT.project : EXIT.usage);
}

// ─────────────────────────────────────────── args

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) {
      positional.push(a);
      continue;
    }
    const name = a.slice(2);
    if (["json", "help", "force", "peek", "clear", "all", "dry-run", "heavy", "list", "blocks-goal", "shared", "take", "number", "waste", "clean", "yes", "line"].includes(name)) {
      flags[name] = true;
    } else if (["project", "milestone", "blocked-by", "type", "status", "with", "on", "ticket", "brief", "kind", "name", "owner", "as", "requires", "to", "session", "template", "receipt", "label", "scope", "until", "note", "tried", "default", "answer", "serves", "file", "touches", "hosts"].includes(name)) {
      const value = argv[++i];
      if (value === undefined || value.startsWith("--")) {
        fail("bad-flag", `--${name} needs a value`);
      }
      // --with names a list, and a list said twice is one list. Every other flag is a
      // single value, and the last one written wins.
      flags[name] = name === "with" && flags.with ? `${flags.with},${value}` : value;
    } else {
      fail("bad-flag", `unknown flag --${name}`, { command: "factory help" });
    }
  }
  return { positional, flags };
}

// ─────────────────────────────────────────── project

// Every hint names the shim, and a hint that only runs from the project root is a hint
// that fails in a subdirectory. Computed once per invocation, as soon as a root is known.
let FACTORY = "./factory";

function setFactoryPrefix(root) {
  const p = path.relative(process.cwd(), path.join(root, "factory")) || "factory";
  FACTORY = p.includes(path.sep) ? p : "./" + p;
}

function findRoot(from) {
  let dir = path.resolve(from);
  for (;;) {
    if (fs.existsSync(path.join(dir, HOME, "tickets", "todo"))) return dir;
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

function requireRoot(flags) {
  const root = findRoot(flags.project || process.cwd());
  if (!root) {
    fail("not-a-project", `no factory project here (looked for ${HOME}/tickets/todo upwards)`, {
      command: "factory create <directory>",
    });
  }
  setFactoryPrefix(root);
  beat(root);
  for (const rel of deadScratch(root)) removeInside(root, PATHS.state, path.basename(rel));
  sayTaken(root);
  deskStart(root);
  return root;
}

// The harness's own switches, one `key: value` a line in .factory/config. A missing file
// is a project with every default: local mode, no named deploy target.
function readConfig(root) {
  const config = {};
  const file = path.join(root, PATHS.config);
  if (!fs.existsSync(file)) return config;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^([a-z][\w-]*):[ \t]*(.*?)[ \t]*$/i);
    if (m) config[m[1]] = m[2];
  }
  return config;
}

// Cloud mode: the harness runs on a machine with nobody at the keyboard, and a bridge reads
// what would have been said to the user from this file. One JSON object a line, appended and
// never rewritten, so a reader can tail it. In local mode nothing is written - the user is
// in the chat. Returns whether a line went out.
function outboxAppend(root, entry) {
  if (readConfig(root).mode !== "cloud") return false;
  const file = path.join(root, PATHS.outbox);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify({ ...entry, at: new Date().toISOString() }) + "\n");
  return true;
}

// Who answers a question the agent could not ask. Access and deploy questions are the
// admin's; everything else belongs to whoever asked for the work.
const ADMIN_WORDS = /\b(access|credential|permission|token|environment|deploy)/i;
const QUESTION_TO = ["requester", "admin"];

// A working agreement that names a skill the project does not have is worse than one that
// names none: the agent reaches for it, finds nothing, and improvises a substitute. So the
// CLI compares the two every time it is asked what to do, and says which are missing while
// there is still time to fix it.
function missingSkills(root) {
  if (!root) return [];
  const agreement = [path.join(root, HOME, "working-agreement.md"), path.join(root, "AGENTS.md")]
    .find((p) => fs.existsSync(p));
  if (!agreement) return [];
  const named = [...fs.readFileSync(agreement, "utf8").matchAll(/^- `([a-z0-9-]+)`/gm)].map((m) => m[1]);
  return [...new Set(named)].filter((s) => !fs.existsSync(path.join(root, ".claude", "skills", s)));
}

function staleInstall(root) {
  const missing = missingSkills(root);
  if (!missing.length) return null;
  return {
    missing,
    message:
      `the working agreement names ${missing.length} skill${missing.length === 1 ? "" : "s"} this project does not have: ` +
      `${missing.join(", ")}. The harness install is stale. Tell the user, and do not substitute ` +
      `something else for a missing skill.`,
  };
}

// ─────────────────────────────────────────── skills

// A skill carries the words it needs in the agreement, so installing one and telling every
// agent about it are the same act. The folders on disk are the truth; this region is
// rendered from them, and nothing outside the markers is ever touched.
const SKILLS_OPEN = "<!-- factory:skills -->";
const SKILLS_CLOSE = "<!-- /factory:skills -->";

function skillsDir(dir) {
  return path.join(dir, ".claude", "skills");
}

function readSkill(from, name) {
  const file = path.join(from, name, "SKILL.md");
  if (!fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, "utf8");
  const { data } = parseFrontmatter(text);
  const agreement = text.match(/<!-- agreement\n([\s\S]*?)\n-->/);
  return {
    name,
    menu: data.menu || "",
    order: Number(data.order || 999),
    optional: String(data.optional) === "true",
    // An optional skill is off until asked for; `default: on` flips that one way - it is
    // installed at create and init, and stays a per-project switch the user can turn off.
    // Nothing the harness ships uses it today: the review gates were the last, and they
    // now start off so a new project's agent pushes and deploys without stopping.
    defaultOn: String(data.default) === "on",
    // Words that betray the skill's tool. Disable scans the project's memory and open
    // tickets for them, because a memory line naming the tool keeps teaching it after
    // the project turned it off.
    keywords: String(data.keywords || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean),
    // Stamped into every skill the harness ships, so a project's own skills stay its own
    // even when this CLI is the copy inside .factory and has no templates to compare with.
    ours: String(data.harness) === "true",
    // A skill this project's agent wrote from its own experience: `scope: project`, with the
    // tickets it was learned from. Never shipped, never refreshed, listed in its own block.
    project: String(data.scope) === "project",
    learnedFrom: String(data["learned-from"] || "").split(",").map((s) => s.trim()).filter(Boolean),
    agreement: agreement ? agreement[1].trim() : "",
  };
}

/** The skills this project's agent wrote for itself, by name. */
function projectSkills(dir) {
  const here = skillsDir(dir);
  if (!fs.existsSync(here)) return [];
  return fs
    .readdirSync(here)
    .map((n) => readSkill(here, n))
    .filter((s) => s && s.project)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Re-render the agreement's skills region when a project skill exists that it does not
 *  list yet. Called on a move to done, because that is when a skill gets written. */
function syncProjectSkills(root) {
  const learned = projectSkills(root);
  if (!learned.length) return null;
  const file = path.join(root, agreementFile(root));
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  const missing = learned.filter((s) => !text.includes(`- \`${s.name}\` - `));
  if (!missing.length) return null;
  writeRegion(root);
  return missing.map((s) => s.name);
}

/** Every skill the harness ships, whether or not this project has it.
 *
 *  A project's own `.factory/cli.mjs` is a copy of this file with no templates beside it,
 *  so from in there the catalogue is only what the project already has. That is enough to
 *  list and to turn one off; turning one on needs the harness, and says so. */
function haveTemplates() {
  return fs.existsSync(path.join(TEMPLATES, "basic", ".claude", "skills"));
}

function catalogue(dir) {
  if (!haveTemplates()) return dir ? installedSkills(dir) : [];
  const from = path.join(templateRoot(), ".claude", "skills");
  return fs
    .readdirSync(from)
    .map((n) => readSkill(from, n))
    .filter(Boolean)
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

/** The harness skills a project has. A project's other skills are its own business, and the
 *  agreement never claims to list them.
 *
 *  Ownership is the `harness: true` stamp in the skill's own frontmatter, and nothing else:
 *  a folder called `unslop` with no stamp is the project's, whatever the catalogue says.
 *  When the harness is at hand the description comes from the catalogue: the copy on disk
 *  may be old, and what the agreement should say about a skill is the harness's to know. */
function installedSkills(dir) {
  const here = skillsDir(dir);
  if (!fs.existsSync(here)) return [];
  const present = fs.readdirSync(here).filter((n) => readSkill(here, n)?.ours);
  if (haveTemplates()) return catalogue().filter((s) => present.includes(s.name));
  return present
    .map((n) => readSkill(here, n))
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

/** A skill the project wrote under a name the harness also ships. Every harness command
 *  leaves it alone, and each one says so rather than passing over it in silence. */
function projectOwnedSkills(dir) {
  const here = skillsDir(dir);
  if (!fs.existsSync(here)) return [];
  return catalogue(dir)
    .map((s) => s.name)
    .filter((n) => fs.existsSync(path.join(here, n)) && !readSkill(here, n)?.ours);
}

function renderRegion(dir) {
  const have = installedSkills(dir);
  const owned = have.filter((s) => s.agreement).map((s) => s.agreement);
  const listed = have.filter((s) => s.menu);
  const menu = listed.length
    ? [
        "## Skills",
        "`.claude/skills/` holds the working skills for this project. Open a skill before its work starts.",
        "Its command and its standard are in the skill, not in this file:",
        "",
        ...listed.map((s) => `- \`${s.name}\` - ${s.menu}`),
        "",
        ...(ACTIVE_TEMPLATE === "marketing" ? [
          "Start with `marketing-setup`. Use `marketing-work` to select the skill for each activity.",
          "Use `grill`, `harness-cli`, and `verify` to agree the work, track it, and check the result.",
        ] : [
          "The loop runs on `grill`, `plan-review`, `harness-cli` and `verify`, when this list carries them.",
          "Grill it, agree it, work it, look at it. Build a mock during grilling for each thing a user will see.",
        ]),
      ].join("\n")
    : "";
  const learned = projectSkills(dir);
  const own = learned.length
    ? [
        "## Skills this project learned",
        "Written by this project's own agents from their experience here, and read like any other skill:",
        "",
        ...learned.map((s) => `- \`${s.name}\` - ${s.menu || "(no menu line)"}${s.learnedFrom.length ? ` (learned from ${s.learnedFrom.join(", ")})` : ""}`),
      ].join("\n")
    : "";
  return [SKILLS_OPEN, ...owned, menu, own, SKILLS_CLOSE].filter(Boolean).join("\n\n") + "\n";
}

/** The headings this region owns: whatever the skills bring with them, plus the list.
 *  Used to recognise the hand-written versions in an agreement written before the region
 *  existed. */
function ownedHeadings() {
  const heads = new Set(["## Skills"]);
  for (const skill of catalogue()) {
    const first = skill.agreement.split("\n")[0];
    if (/^##\s/.test(first)) heads.add(first.trim());
  }
  // A skill the harness retired left its section behind in every agreement written before
  // the markers. Nothing in the catalogue claims that heading any more, so without this the
  // section outlives the skill for good - which is the failure retiring is meant to avoid.
  for (const r of RETIRED) if (r.heading) heads.add(r.heading);
  return heads;
}

/** An agreement written before the markers has those same sections in it by hand. Appending
 *  the region would leave both, so the old ones are lifted out and the region takes the
 *  place of the first of them.
 *
 *  Only ever applied to an agreement the harness wrote: a project's own AGENTS.md keeps
 *  every word, and the harness's copy lives beside it in .factory instead. */
function migrateRegion(text, region) {
  if (!(text.includes("# Working Agreement") && text.includes("## The factory CLI"))) {
    return text.replace(/\n*$/, "\n\n") + region;
  }
  const owned = ownedHeadings();
  const lines = text.split("\n");
  const kept = [];
  let at = -1;
  let dropping = false;
  for (const line of lines) {
    if (/^##\s/.test(line)) {
      dropping = owned.has(line.trim());
      if (dropping && at === -1) at = kept.length;
    }
    if (!dropping) kept.push(line);
  }
  if (at === -1) return text.replace(/\n*$/, "\n\n") + region;
  kept.splice(at, 0, region.replace(/\n$/, ""), "");
  return kept.join("\n").replace(/\n{3,}/g, "\n\n").replace(/\n*$/, "\n");
}

/** Write the region into whichever file holds this project's agreement. */
function writeRegion(dir) {
  const file = fs.existsSync(path.join(dir, HOME, "working-agreement.md"))
    ? path.join(dir, HOME, "working-agreement.md")
    : path.join(dir, "AGENTS.md");
  if (!fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, "utf8");
  const region = renderRegion(dir);
  const open = text.indexOf(SKILLS_OPEN);
  const close = text.indexOf(SKILLS_CLOSE);
  const next =
    open !== -1 && close > open
      ? text.slice(0, open) + region + text.slice(close + SKILLS_CLOSE.length + 1)
      : migrateRegion(text, region);
  fs.writeFileSync(file, next);
  return path.relative(dir, file);
}

/** The skills `--with` asks for, checked against the catalogue before anything is written.
 *  A name the harness does not ship is refused and named back: a request that lands nowhere
 *  and reports success is the defect B005 was filed for. */
function wantedSkills(flags) {
  const wanted = [...new Set(String(flags.with || "").split(",").map((s) => s.trim()).filter(Boolean))];
  const known = new Set(catalogue().map((s) => s.name));
  const unknown = wanted.filter((n) => !known.has(n));
  if (unknown.length) {
    fail("no-such-skill", `--with names ${unknown.length === 1 ? "a skill" : "skills"} the harness does not ship: ${unknown.join(", ")}`, {
      command: "factory skills list",
    });
  }
  return wanted;
}

/** Optional skills are the ones a project has to ask for. Anything not named in `--with`
 *  comes straight back out, along with the words it owns - so an agent never reads about a
 *  tool this project has not got.
 *
 *  `keep` names the skill folders that were already on disk before the harness copied
 *  anything in. At `create` there are none: the directory was empty, so every optional
 *  skill there arrived from the template and is the harness's to take back. At `init` a
 *  folder of the same name may be the project's own and predate the harness by years, and
 *  removing it would be init overwriting - deleting, even - a file the project brought. */
function dropUnwanted(dir, flags, keep = new Set()) {
  const wanted = new Set(wantedSkills(flags));
  const dropped = [];
  for (const skill of catalogue(dir))
    if (skill.optional && !skill.defaultOn && !wanted.has(skill.name) && !keep.has(skill.name)) {
      // A same-named folder with no stamp is the project's own, and stays.
      const here = readSkill(skillsDir(dir), skill.name);
      if (here && !here.ours) continue;
      fs.rmSync(path.join(skillsDir(dir), skill.name), { recursive: true, force: true });
      dropped.push(skill.name);
    }
  writeRegion(dir);
  // Named back to the caller so a report written before this ran can be put right.
  return dropped;
}

/** Every file under a directory as relative path -> bytes, so two skill folders can be
 *  compared whole. A skill is more than its SKILL.md - harness-cli ships a FORMATS.md beside
 *  it - and a refresh that only looked at SKILL.md would leave the rest frozen. */
function dirFiles(dir) {
  const files = new Map();
  const walk = (at, prefix) => {
    for (const entry of fs.readdirSync(at, { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(path.join(at, entry.name), rel);
      else files.set(rel, fs.readFileSync(path.join(at, entry.name)));
    }
  };
  walk(dir, "");
  return files;
}

function sameTree(a, b) {
  if (!fs.existsSync(a) || !fs.existsSync(b)) return false;
  const ours = dirFiles(a);
  const theirs = dirFiles(b);
  if (ours.size !== theirs.size) return false;
  for (const [rel, bytes] of ours) {
    const other = theirs.get(rel);
    if (!other || !bytes.equals(other)) return false;
  }
  return true;
}

/** The harness skills a project has that no longer match the templates.
 *
 *  Ownership is the `harness: true` stamp, the same rule uninstall and the skills list use.
 *  A folder with no stamp was not written by the harness, whatever it is called, so it is
 *  never rewritten from the template - `projectOwnedSkills` names it so update can report it
 *  as kept. Skills the project does not have are not installed either - a refresh is not an
 *  enable. */
/** The files of a stamped harness skill folder that no harness version shipped there: an edit
 *  or a file the project added. update keeps such a folder whole and names it (audit UPD-C4). */
function editedSkillFiles(root, name) {
  const here = path.join(skillsDir(root), name);
  const shipped = path.join(templateRoot(), ".claude", "skills", name);
  if (!fs.existsSync(here)) return [];
  return [...dirFiles(here)].filter(([rel, bytes]) => {
    if (SHIPPED_SKILL_FILES.has(sha256(bytes).slice(0, 12))) return false;
    const now = path.join(shipped, rel);
    return !(fs.existsSync(now) && bytes.equals(fs.readFileSync(now)));
  }).map(([rel]) => `.claude/skills/${name}/${rel}`);
}

function staleSkills(root) {
  const from = path.join(templateRoot(), ".claude", "skills");
  const here = skillsDir(root);
  if (!haveTemplates() || !fs.existsSync(here)) return [];
  const present = new Set(fs.readdirSync(here));
  const yours = new Set([...projectOwnedSkills(root), ...editedSkills(root)]);
  return catalogue()
    .filter((s) =>
      yours.has(s.name)
        ? false
        : present.has(s.name)
        ? !sameTree(path.join(from, s.name), path.join(here, s.name))
        // A skill the project does not have is missing, not stale - and update installs
        // nothing, because an optional skill that is absent is one the user turned off.
        // A skill the agreement leans on is different: it is not a choice, so a project
        // adopted before the harness shipped it would read an agreement that names it and
        // find no folder. That is the stale-install failure this whole ownership rule
        // exists to prevent, so a missing non-optional skill is stale and gets installed.
        : !s.optional,
    )
    .map((s) => s.name);
}

/** The harness skills of this project that hold an edit, by name. */
function editedSkills(root) {
  const here = skillsDir(root);
  if (!haveTemplates() || !fs.existsSync(here)) return [];
  return catalogue().map((s) => s.name).filter((n) => readSkill(here, n)?.ours && editedSkillFiles(root, n).length);
}

/** Rewrite each named skill from the template, whole directory at a time, then put the
 *  agreement's skills region back in step with what is now on disk. */
function refreshSkills(root, names) {
  const from = path.join(templateRoot(), ".claude", "skills");
  for (const name of names) {
    const to = path.join(skillsDir(root), name);
    fs.rmSync(to, { recursive: true, force: true });
    fs.cpSync(path.join(from, name), to, { recursive: true });
  }
  return writeRegion(root);
}

// ─────────────────────────────────────────── what git is told to ignore

// The board's text is this project's history, so it has to be trackable: the Stop hook
// commits what git will take and nothing else, and a board git is told to ignore is a board
// that is committed nowhere. These are the only rules the harness needs in a .gitignore -
// what is transient, private, or regenerable.
const IGNORE_RULES = [PATHS.state, PATHS.credentials, ...["png", "jpg", "pptx", "mp4", "mov", "webm"].map((x) => `${HOME}/**/*.${x}`), "/desk/"];
const IGNORE_NOTE = [
  "# The board's text is this project's history and is tracked: tickets, milestones,",
  "# memory.md, plans and verify reports. Only what is transient, private or regenerable",
  "# stays out - the agents' scratch state, your test logins, and captured images.",
];

// Rules earlier templates shipped that hide the board's own text. Written out as the
// literals they were shipped as, because that is what they are: a record of our own past
// words, matched exactly. A line here is the harness's to withdraw; every other line in a
// project's .gitignore is the project's and is never touched.
const RETIRED_IGNORES = [
  "# Harness evidence and scratch: useful in the moment, not source.",
  "# Contents, not the directory itself - git cannot re-include a file whose",
  "# parent directory is excluded, and design/ below needs re-including.",
  ".factory/artifacts/*",
  // The first template shipped the directory itself, before the design/ exception
  // needed the contents form. A project adopted that early still carries this line.
  ".factory/artifacts/",
  ".factory/plans/",
  '# Except agreed design mocks. Each agreed screen becomes a "Done when" line,',
  "# so a mock is requirement material and belongs in history.",
  "!.factory/artifacts/design/",
];

// The board paths that must stay trackable. Real names rather than a pattern, because git
// answers about a path and these are the paths the board actually writes.
const BOARD_TRACKED = [
  `${PATHS.tickets}todo/F001-a-ticket.md`,
  `${PATHS.milestones}M1-a-milestone.md`,
  PATHS.memory,
  PATHS.progress,
  `${PATHS.plans}a-plan.md`,
  `${PATHS.artifacts}verify-a-report.md`,
  `${PATHS.artifacts}design/a-mock.md`,
  `${PATHS.agents}an-agent.md`,
  `${HOME}/hooks/board-commit.mjs`,
  ".githooks/commit-msg",
];

/** Ask git which of these paths its ignore rules would refuse, and which rule refuses each.
 *  Reading .gitignore by hand cannot answer that - negations, nested .gitignore files and the
 *  user's own global excludes all count, and git is the only thing that knows all of them.
 *  --no-index, so a board file that is already tracked still reports the rule that will keep
 *  the next one out. Returns null where there is no repository to ask. */
function ignoredPaths(dir, paths) {
  const r = spawnSync("git", ["check-ignore", "--no-index", "-v", "--", ...paths], {
    cwd: dir,
    encoding: "utf8",
    timeout: 10_000,
  });
  // 0 = some are ignored, 1 = none are. Anything else means there is no repository here.
  if (r.status !== 0 && r.status !== 1) return null;
  return r.stdout
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      // "<source>:<line>:<pattern>\t<path>"
      const m = line.match(/^(.+?):(\d+):(.*)\t(.+)$/);
      return m ? { path: m[4], rule: m[3], source: `${m[1]}:${m[2]}` } : { path: line, rule: "", source: "" };
    })
    // -v also prints a `!` rule that un-ignores a path. That path stays in git.
    .filter((b) => !b.rule.startsWith("!"));
}

/** Keep a project's .gitignore honest about the board.
 *
 *  Two different things, deliberately kept apart. Rules the harness itself once shipped and
 *  no longer wants are taken back out, and the ones it needs are appended - the same
 *  ownership rule the hooks and the agreement follow: our words are ours to withdraw.
 *  Rules the project wrote are never rewritten, even when they bury the whole board, because
 *  guessing at what somebody meant by `.factory/` is how a tool destroys work. So git itself
 *  is asked afterwards whether the board is still trackable, and whatever is left is
 *  reported - a project that looks updated and is not durable is the failure to avoid.
 *
 *  Returns { state, blocked }: state is refreshed/already-current, blocked is the board paths
 *  git would still refuse (null where there is no repository to ask). */
function ignoreBoard(dir) {
  const file = path.join(dir, ".gitignore");
  const before = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  const lines = before.split("\n");
  const kept = lines.filter((l) => !RETIRED_IGNORES.includes(l.trim()));
  const have = new Set(kept.map((l) => l.trim()));
  const missing = IGNORE_RULES.filter((r) => !have.has(r));

  // Only normalise the blank runs a withdrawal left behind. A file nothing was taken out of
  // is reflowed by nobody.
  let text = kept.length === lines.length ? kept.join("\n") : kept.join("\n").replace(/\n{3,}/g, "\n\n");
  if (missing.length) {
    // The note goes in once: a project that has it, in any place, gets the rules alone (B072).
    const noted = IGNORE_NOTE.every((l) => have.has(l));
    text = text.replace(/\n*$/, text.trim() ? "\n\n" : "") + [...(noted ? [] : IGNORE_NOTE), ...missing].join("\n") + "\n";
  }
  if (text !== before && !DRY_RUN) fs.writeFileSync(file, text);

  // A dry run asks git about the file still on disk, so a rule the update would withdraw
  // still answers. Those are the harness's own lines, and they are left out of the report.
  const blocked = ignoredPaths(dir, BOARD_TRACKED);
  return {
    state: text === before ? "already-current" : "refreshed",
    blocked: DRY_RUN && blocked ? blocked.filter((b) => !RETIRED_IGNORES.includes(b.rule)) : blocked,
  };
}

/** The one thing init and update must never do quietly: report success over a project whose
 *  own ignore rules keep the board out of git. The hooks are installed and the board is still
 *  not durable, and only a person can decide what to do about a rule they wrote. */
function boardIgnoredWarning(blocked) {
  if (!blocked?.length) return null;
  const rules = [...new Set(blocked.map((b) => `\`${b.rule}\` (${b.source})`))];
  return (
    `the board is NOT durable here: git is told to ignore ${blocked.length} of its paths by ` +
    `${rules.join(", ")}. Those rules are yours, so they were left alone - but the Stop hook ` +
    `commits only what git will take, so until they go, or narrow to ${PATHS.state}, this ` +
    "board's history is one `rm -rf` from gone"
  );
}

function boardIgnoredLines(blocked) {
  const warning = boardIgnoredWarning(blocked);
  if (!warning) return "";
  return `\n\nwarning: ${warning}:\n` + blocked.map((b) => `    ${b.path}`).join("\n");
}

/** The copy of the CLI in a project has no templates beside it. For a skills command it reads
 *  the templates of the harness that installed the project, when that harness is still here. */
function borrowTemplates(root) {
  if (!root || haveTemplates()) return;
  try {
    const harness = path.dirname(path.dirname(fs.readFileSync(path.join(root, HOME, ...SOURCE_FILE), "utf8").trim()));
    if (fs.existsSync(path.join(harness, "templates", "basic", ".claude", "skills"))) TEMPLATES = path.join(harness, "templates");
  } catch {}
}

function cmdSkills(positional, flags) {
  const sub = positional.shift();
  // Listing is a question about the harness, so it answers from anywhere. Changing a
  // project's skills obviously needs the project.
  const root = !sub || sub === "list" ? findRoot(flags.project || process.cwd()) : requireRoot(flags);
  if (root) setFactoryPrefix(root);
  borrowTemplates(root);
  const have = new Set(root ? installedSkills(root).map((s) => s.name) : []);
  // A folder under one of our names that carries no stamp is the project's own: not on,
  // because the harness's copy is not there, and not off, because a folder is there.
  const yours = new Set(root ? projectOwnedSkills(root) : []);
  const all = catalogue(root).map((s) => ({
    name: s.name,
    optional: s.optional,
    default: s.defaultOn,
    installed: have.has(s.name),
    ...(yours.has(s.name) ? { yours: true } : {}),
    summary: s.menu,
  }));

  if (!sub || sub === "list") {
    const learned = root ? projectSkills(root).map((s) => ({ name: s.name, summary: s.menu, learnedFrom: s.learnedFrom })) : [];
    return out(
      { status: "ok", command: "skills list", skills: all, learned },
      (haveTemplates() ? "" : "  the optional skills that are off show only from the harness or the app\n") +
      all
        .map((s) => `  ${s.installed ? "on   " : s.yours ? "yours" : "off  "} ${s.name.padEnd(16)}${s.optional ? " optional" : ""}`.trimEnd())
        .concat(learned.map((s) => `  learned ${s.name.padEnd(14)}${s.learnedFrom.length ? `from ${s.learnedFrom.join(", ")}` : ""}`))
        .join("\n"),
    );
  }

  if (sub === "drift") return cmdSkillsDrift(root, positional[0]);

  if (sub === "sync" || sub === "enable" || sub === "disable") refuseNewerProject(root);

  if (sub === "sync") {
    const learned = projectSkills(root);
    const file = writeRegion(root);
    return out(
      { status: "ok", command: "skills sync", learned: learned.map((s) => s.name), file },
      learned.length ? `${file} lists ${learned.length} project skill${learned.length === 1 ? "" : "s"}: ${learned.map((s) => s.name).join(", ")}` : `no project skill to list; ${file} re-rendered`,
    );
  }

  if (sub !== "enable" && sub !== "disable") {
    fail("bad-args", "skills takes: list, drift, enable, disable, sync", { command: "factory help skills" });
  }

  const name = positional.shift();
  if (sub === "enable" && !haveTemplates()) {
    fail("no-harness-here", `the harness that installed this project is not on this machine: run factory skills enable ${name || "<name>"} from the harness, or reopen this project in the app`);
  }
  const known = catalogue(root).find((s) => s.name === name);
  if (!known) fail("no-such-skill", `no skill '${name}' in the harness`, { command: `${FACTORY} skills list` });
  if (sub === "disable" && !known.optional) {
    fail("not-optional", `${name} is part of the working agreement and cannot be turned off`);
  }
  if (projectOwnedSkills(root).includes(name)) {
    fail("yours", `.claude/skills/${name} is yours, not the harness's - it carries no harness: true stamp`, {
      command: sub === "enable" ? `move .claude/skills/${name} aside, then ${FACTORY} skills enable ${name}` : `remove .claude/skills/${name} yourself`,
    });
  }

  const to = path.join(skillsDir(root), name);
  if (sub === "enable") {
    if (!fs.existsSync(to)) {
      fs.mkdirSync(skillsDir(root), { recursive: true });
      fs.cpSync(path.join(templateRoot(), ".claude", "skills", name), to, { recursive: true });
    }
  } else {
    fs.rmSync(to, { recursive: true, force: true });
  }

  const agreement = writeRegion(root);

  // Removing the skill removes its words from the agreement, but not from what the
  // project wrote for itself. A README line or an open ticket that names the tool keeps
  // teaching it, so disable names those files while someone is looking - and hands over
  // a prompt that puts an agent on the job, because naming four files is not fixing them.
  const lingering = sub === "disable" ? findLingering(root, known) : [];
  const reconcile = lingering.length ? reconcilePrompt(name, known, lingering) : null;

  out(
    {
      status: "ok",
      command: `skills ${sub}`,
      skill: name,
      agreement,
      ...(lingering.length
        ? {
            lingering,
            note: `these still mention ${name}'s tool - reword them, or agents will keep reaching for it`,
            reconcile,
          }
        : {}),
      hint: `${FACTORY} skills list`,
    },
    `${sub}d ${name}\n  ${agreement} rewritten` +
      (lingering.length
        ? `\n\n  still mentioning its tool - reword these, or agents will keep reaching for it:\n${lingering.map((f) => `    ${f}`).join("\n")}` +
          `\n\n  hand this to an agent instead:\n\n${reconcile.replace(/^/gm, "    ")}`
        : ""),
  );
}

/** What this project still says about a tool it is not supposed to use.
 *
 *  `disable` reports this at the moment a skill is switched off, which is no help at all to a
 *  project that drifted before the scan existed, or to one still naming a skill the harness has
 *  since retired. Both are the common case. This asks the question whenever it is worth asking.
 *
 *  Two sources: a skill the harness still ships that this project does not have, and a skill the
 *  harness no longer ships at all. A skill that is installed is not drift - it is in use. */
function cmdSkillsDrift(root, only) {
  const have = new Set(installedSkills(root).map((s) => s.name));
  const subjects = [
    ...catalogue(root).filter((s) => !have.has(s.name) && s.keywords.length),
    ...RETIRED.filter((r) => !have.has(r.name)),
  ].filter((s) => !only || s.name === only);

  if (only && !subjects.length) {
    const why = have.has(only) ? `${only} is installed here, so naming its tool is not drift` : `no skill '${only}' the harness ships or has retired`;
    fail("no-such-skill", why, { command: `${FACTORY} skills list` });
  }

  const found = [];
  for (const skill of subjects) {
    const lingering = findLingering(root, skill);
    if (lingering.length) found.push({ skill: skill.name, lingering, reconcile: reconcilePrompt(skill.name, skill, lingering) });
  }

  if (!found.length) {
    return out(
      { status: "ok", command: "skills drift", drift: [] },
      "nothing in this project teaches a tool it is not supposed to use",
    );
  }

  out(
    { status: "ok", command: "skills drift", drift: found, hint: `${FACTORY} skills list` },
    found
      .map(
        (f) =>
          `${f.skill} is not installed here, and ${f.lingering.length} file${f.lingering.length === 1 ? " still teaches" : "s still teach"} its tool:\n` +
          f.lingering.map((x) => `    ${x}`).join("\n") +
          `\n\n  hand this to an agent:\n\n${f.reconcile.replace(/^/gm, "    ")}`,
      )
      .join("\n\n"),
  );
}

/** Is this file a copy of the CLI doing the scanning? A vendored harness carries the whole
 *  RETIRED record, so it names every retired tool by design and is never drift. */
let thisCliHash = null;
function isThisCli(file) {
  try {
    if (thisCliHash === null) thisCliHash = sha256(fs.readFileSync(fileURLToPath(import.meta.url)));
    return sha256(fs.readFileSync(file)) === thisCliHash;
  } catch {
    return false;
  }
}

// How many files a scan will name before it stops being a list and starts being noise.
const LINGERING_MAX = 12;

/** Skills the harness used to ship, and the words that betray their tool.
 *
 *  A skill's keywords live in its own frontmatter, so deleting the folder deletes the only
 *  record of what it taught - and a project that still names the tool goes quiet at exactly
 *  the moment it most needs telling. The retirement is the interesting event, not the
 *  install, so it is the one the harness has to remember. Entries are permanent and cheap:
 *  a few words each, and they are what `skills drift` reports against for good. */
const RETIRED = [
  {
    name: "secrets",
    since: "2026-08-28",
    why: "Automic Vault was uninstalled from the machine this harness is built on, so a project that still routes a credential through `av` is telling an agent to run a command that no longer exists.",
    keywords: ["av inject", "av bless", "av save", "automic vault", "automic"],
    // The section it wrote into an agreement, so a pre-marker project's copy is lifted out
    // rather than left orphaned when the region is written.
    heading: "## Secrets",
    instead:
      "A credential is placed by the user: they run the command themselves, or they put the login in `.factory/credentials.md`, which is gitignored. On the user's word an agent stores a pasted secret there, never prints it, and never commits it.",
  },
];

/** Everything in this project that still teaches a skill's tool after the skill is gone.
 *
 *  The board and memory are the harness's own files. Everything else here is the
 *  project's: a README step, a runbook, the header comment on a script. Those are what
 *  an agent actually reads when it looks for how to do something, and leaving them out
 *  is why a disabled skill kept getting used. Tracked files only - git decides what
 *  belongs to the project, which keeps node_modules and build output out for free. */
function findLingering(root, skill) {
  if (!skill.keywords.length) return [];
  const candidates = [path.join(root, HOME, "memory.md")];
  for (const status of OPEN_STATUSES) {
    const dir = path.join(root, HOME, "tickets", status);
    if (fs.existsSync(dir))
      for (const f of fs.readdirSync(dir)) if (f.endsWith(".md")) candidates.push(path.join(dir, f));
  }
  const git = spawnSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", timeout: 10_000 });
  if (git.status === 0) {
    for (const rel of git.stdout.split("\0")) {
      if (!rel) continue;
      // A skill's own files name its tool by definition, and the agreement is rewritten
      // above. Reporting either as drift would make every disable look broken.
      // The CLI is the harness, and it holds the RETIRED record by design. Its own copy of
      // the words is the thing doing the reporting, so reporting it is a loop. Matched by
      // content as well as by path, because a repo that vendors the harness has the same
      // file under a name this cannot guess.
      if (rel.startsWith(".claude/skills/") || rel === "AGENTS.md" || rel === `${HOME}/working-agreement.md`) continue;
      if (rel === PATHS.cli || rel === "factory") continue;
      if (!/\.(md|mdx|txt|mjs|cjs|js|jsx|ts|tsx|py|rb|go|rs|sh|bash|zsh|yml|yaml|toml|json|env\.example)$/.test(rel))
        continue;
      candidates.push(path.join(root, rel));
    }
  }
  const hit = [];
  for (const f of [...new Set(candidates)]) {
    let text;
    try {
      const stat = fs.statSync(f);
      if (!stat.isFile() || stat.size > 512 * 1024) continue;
      text = fs.readFileSync(f, "utf8").toLowerCase();
    } catch {
      continue;
    }
    if (!skill.keywords.some((k) => text.includes(k))) continue;
    if (isThisCli(f)) continue;
    hit.push(path.relative(root, f));
  }
  return hit.sort().slice(0, LINGERING_MAX);
}

/** The prompt handed over when a project contradicts a skill it turned off.
 *
 *  Goal-based on purpose. "Fix these files" gets the two files fixed and the third one
 *  missed; a "Done when" that names the observable end state gets the whole class, and
 *  bounds the agent so it does not invent a replacement workflow on the way. */
function reconcilePrompt(name, skill, lingering) {
  const tools = skill.keywords.slice(0, 4).join(", ");
  const retired = RETIRED.find((r) => r.name === name);
  return [
    retired
      ? `The \`${name}\` skill was retired from the harness on ${retired.since}. ${retired.why} Parts of this project still tell a reader to use it.`
      : `The \`${name}\` skill is off in this project. Its tool (${tools}) is no longer the sanctioned way to do this here, but parts of the project still tell a reader to use it.`,
    ...(retired ? ["", `What replaces it: ${retired.instead}`] : []),
    "",
    `Found still naming it: ${lingering.join(", ")}. Treat that list as where to start, not as the boundary - search the project for the tool yourself, because the scan only reads tracked text files.`,
    "",
    "Done when:",
    `- Nothing in this project instructs a reader or an agent to use ${tools}.`,
    "- Every command and script those files documented still has a working, documented way to run.",
    "- No file gained a workflow, credential path or tool that was not already true of this project.",
    "",
    "Where a file documented the only way to do something and there is no replacement, say so and leave it - do not invent one.",
  ].join("\n");
}

// ─────────────────────────────────────────── frontmatter

const FRONT_RE = /^---(?:\r\n?|\n)([\s\S]*?)(?:\r\n?|\n)---(?:\r\n?|\n)?/;

function parseFrontmatter(text) {
  // A ticket saved on Windows ends its lines in CRLF, an old Mac editor in CR alone, and is the same ticket.
  const m = text.match(FRONT_RE);
  if (!m) return { data: {}, body: text };
  const data = {};
  for (const line of m[1].split(/\r\n?|\n/)) {
    const kv = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (!kv) continue;
    let value = kv[2].trim();
    if (value.startsWith("[") && value.endsWith("]")) {
      value = value
        .slice(1, -1)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
    data[kv[1]] = value;
  }
  return { data, body: text.slice(m[0].length) };
}

/** A value that becomes one line of a file. A newline in it would write a second line - a
 *  second `id:` in a ticket's frontmatter, a forged entry - so it is refused (audit C6). */
function oneLine(value, what) {
  if (/[\r\n]/.test(String(value ?? ""))) fail("bad-args", `${what} must be one line; it has a line break`);
  return value;
}

function asList(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === "string" && value.trim()) return [value.trim()];
  return [];
}

// ─────────────────────────────────────────── tickets

/** Who a ticket belongs to. Blank, missing, or the literal word means the agent; anything
 *  else is a person's name, and the work is theirs. */
function ownerOf(data) {
  const owner = String(data.owner || "").trim();
  // "Agent" is the agent too, not a person of that name (audit CLI-M6).
  return !owner || owner.toLowerCase() === AGENT_OWNER ? AGENT_OWNER : owner;
}

/** Which agent session is running this command. `owner` says which person holds a ticket;
 *  this says which session is building it, and `next --session` reads it back so a ticket one
 *  session is building is not the ticket another session's stop hook is told to finish.
 *  FACTORY_SESSION is for any host; Claude Code sets CLAUDE_CODE_SESSION_ID, Codex sets
 *  CODEX_SESSION_ID and cursor-agent sets CURSOR_CONVERSATION_ID for every command a session
 *  runs, and each host's stop hook receives the same id. Empty when none is set. */
function sessionIdentity() {
  // Codex and Cursor before Claude: Claude Code's Codex plugin starts Codex inside a Claude
  // session, and the commands Codex runs then carry both ids. The inner host is the one building.
  const env = process.env;
  return safeSession(env.FACTORY_SESSION || env.CODEX_SESSION_ID || env.CURSOR_CONVERSATION_ID || env.CLAUDE_CODE_SESSION_ID || "");
}

/** A session id names files under .factory/state and a line in a ticket, so it is one plain
 *  word: no path separator, no `..`, no newline. Found by `next --session "x/../../../f"`
 *  deleting a file outside the state folder. */
function safeSession(given) {
  const id = String(given).trim();
  if (id && (!/^[\w.:-]+$/.test(id) || id.includes(".."))) {
    fail("bad-session", `session id ${JSON.stringify(id)} may hold only letters, digits, '.', ':', '_' and '-', and no '..'`);
  }
  return id;
}

// A session proves it is alive by running factory commands: each one touches its heartbeat.
// An in-progress ticket whose session has no heartbeat for this long is free work again.
const HEARTBEAT_STALE_MS = 30 * 60_000;

// Each git worktree has its own .factory/state, but one session in one checkout and another in
// a second worktree can still take the same ticket. So heartbeats, claims and the board lock
// live in the git folder that every worktree of the repository shares, under the project's
// path in the repository. A project with no git keeps them in .factory/state.
const SHARED = new Map();
function sharedDir(root) {
  if (SHARED.has(root)) return SHARED.get(root);
  let dir = path.join(root, HOME, "state");
  const git = spawnSync("git", ["rev-parse", "--git-common-dir", "--show-prefix"], { cwd: root, encoding: "utf8", timeout: 5_000 });
  const [common, prefix = ""] = git.status === 0 ? git.stdout.split("\n").map((s) => s.trim()) : [];
  if (common) dir = path.join(path.resolve(root, common), "factory", encodeURIComponent(prefix.replace(/\/$/, "")) || "root");
  SHARED.set(root, dir);
  return dir;
}

function heartbeatFile(root, session) {
  return path.join(sharedDir(root), "heartbeat", session);
}

function beat(root, session = sessionIdentity()) {
  if (!session) return;
  try {
    fs.mkdirSync(path.dirname(heartbeatFile(root, session)), { recursive: true });
    fs.writeFileSync(heartbeatFile(root, session), new Date().toISOString() + "\n");
  } catch {}
}

/** Milliseconds since the session last ran a command here, or null when it never did. A
 *  hook of an older harness still writes the heartbeat into .factory/state, so that file
 *  counts too. */
function heartbeatAge(root, session) {
  const ages = [heartbeatFile(root, session), path.join(root, HOME, "state", "heartbeat", session)].map((file) => {
    try {
      return Date.now() - fs.statSync(file).mtimeMs;
    } catch {
      return null;
    }
  }).filter((age) => age !== null);
  return ages.length ? Math.min(...ages) : null;
}

function sessionAlive(root, session) {
  const age = heartbeatAge(root, session);
  return age !== null && age < HEARTBEAT_STALE_MS;
}

/** Remove one path inside a folder of the project, and nothing else. The path must resolve
 *  under that folder, and no part of it from the project root down may be a symbolic link,
 *  so a delete never follows a link out of the project. A link itself is removed as a link. */
function removeInside(root, folder, rel) {
  const base = path.resolve(root, folder);
  const target = path.resolve(base, rel);
  if (!target.startsWith(base + path.sep)) return false;
  let at = path.resolve(root);
  for (const part of path.relative(at, path.dirname(target)).split(path.sep).filter(Boolean)) {
    at = path.join(at, part);
    try {
      if (fs.lstatSync(at).isSymbolicLink()) return false;
    } catch {
      return false;
    }
  }
  if (DRY_RUN) return true;
  fs.rmSync(target, { recursive: true, force: true });
  return true;
}

// The scratch files of a session carry its id. A session with no heartbeat for 7 days ended,
// and its files only fill the folder. A file of a live session, or with no session id, stays.
const SCRATCH = /^(?:goal-done|goal-all|keep-going(?:-said|-board|-bg|-jobs|-checked)?|verify-reminder|notified|brief-said)-(.+)$/;
const SCRATCH_DEAD_MS = 7 * 24 * 60 * 60_000;
function deadScratch(root) {
  const dir = path.join(root, HOME, "state");
  let names = [];
  try {
    names = fs.readdirSync(dir);
  } catch {}
  return names.filter((name) => {
    const session = (name.match(SCRATCH) || [])[1];
    if (!session || session === "session") return false;
    let age = heartbeatAge(root, session);
    try {
      if (age === null) age = Date.now() - fs.lstatSync(path.join(dir, name)).mtimeMs;
    } catch {
      return false;
    }
    return age >= SCRATCH_DEAD_MS;
  }).map((name) => `${PATHS.state}${name}`);
}

/** The hand copies of earlier roll-outs, update-backup-<date>-<version>. update keeps one. */
function oldBackups(root) {
  try {
    return fs.readdirSync(path.join(root, HOME, "state")).filter((name) => /^update-backup-/.test(name)).map((name) => `${PATHS.state}${name}`);
  } catch {
    return [];
  }
}

/** Before update changes a project, it copies the harness files it can replace to
 *  .factory/state/update-backup/, in place of the earlier backup. */
function backupHarness(root) {
  removeInside(root, PATHS.state, "update-backup");
  const rels = [PATHS.cli, PATHS.version, "factory", "CLAUDE.md", ".claude/settings.json"];
  const walk = (dir, rel) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path.join(dir, e.name), r);
      else if (!r.startsWith(`${HOME}/`) || r.startsWith(`${HOME}/hooks/`)) rels.push(r);
    }
  };
  if (haveTemplates()) walk(templateRoot(), "");
  const into = path.join(root, HOME, "state", "update-backup");
  for (const rel of rels) {
    const from = path.join(root, rel);
    try {
      if (!fs.lstatSync(from).isFile()) continue;
    } catch {
      continue;
    }
    fs.mkdirSync(path.dirname(path.join(into, rel)), { recursive: true });
    fs.copyFileSync(from, path.join(into, rel));
  }
}

/** Every session id the environment names. A child agent runs with its parent's id beside its
 *  own (a Codex child inside a Claude session), so a ticket that its parent holds is its own. */
function envSessions() {
  const env = process.env;
  return new Set(
    [env.FACTORY_SESSION, env.CODEX_SESSION_ID, env.CURSOR_CONVERSATION_ID, env.CLAUDE_CODE_SESSION_ID]
      .map((id) => String(id || "").trim())
      .filter((id) => id && safeSession(id)),
  );
}

// A claim says which session holds a ticket, in the shared folder, so every worktree sees it.
// `next` writes one for the ticket it hands out ("next"), and a move to in-progress or in-review
// writes one for the ticket's session ("move"). The ticket's `session:` field stays the record
// in its own checkout; the claim tells the other checkouts. A claim of a session with no
// heartbeat for 30 minutes holds nothing, and a claim by next that no move followed holds
// nothing after 30 minutes.
function claimFile(root, id) {
  return path.join(sharedDir(root), "claims", `${id.toUpperCase()}.json`);
}

function readClaim(root, id) {
  try {
    const claim = JSON.parse(fs.readFileSync(claimFile(root, id), "utf8"));
    return claim && typeof claim.session === "string" ? claim : null;
  } catch {
    return null;
  }
}

function writeClaim(root, id, session, by) {
  const file = claimFile(root, id);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ session, by, checkout: root, at: new Date().toISOString() }) + "\n");
}

function dropClaim(root, id) {
  fs.rmSync(claimFile(root, id), { force: true });
}

/** The live session that holds this ticket, or null. */
function holderOf(root, ticket) {
  if (!OPEN_STATUSES.includes(ticket.status)) return null;
  if ((ticket.status === "in-progress" || ticket.status === "in-review") && ticket.session && sessionAlive(root, ticket.session)) return ticket.session;
  const claim = readClaim(root, ticket.id);
  if (!claim || !sessionAlive(root, claim.session)) return null;
  if (claim.by === "next") return Date.now() - Date.parse(claim.at) < HEARTBEAT_STALE_MS ? claim.session : null;
  // A move claim speaks for the board of another checkout. In its own checkout the file is the
  // record, and the file says nobody holds the ticket.
  return claim.checkout !== root ? claim.session : null;
}

// The session that lost a ticket hears it at its next command, from this file.
function takenFile(root, session) {
  return path.join(sharedDir(root), "taken", session);
}

function noteTaken(root, from, id, by) {
  if (!from) return;
  try {
    fs.mkdirSync(path.dirname(takenFile(root, from)), { recursive: true });
    fs.appendFileSync(takenFile(root, from), JSON.stringify({ item: id, by: by || "a person", at: new Date().toISOString() }) + "\n");
  } catch {}
}

function sayTaken(root) {
  for (const session of envSessions()) {
    let text = "";
    try {
      text = fs.readFileSync(takenFile(root, session), "utf8");
      fs.rmSync(takenFile(root, session), { force: true });
    } catch {
      continue;
    }
    for (const line of text.split("\n").filter(Boolean)) {
      try {
        const t = JSON.parse(line);
        process.stderr.write(`warning: ${t.item} was taken by ${t.by} at ${t.at}. Stop your work on it and run ${FACTORY} next.\n`);
      } catch {}
    }
  }
}

/** Is this ticket the asking agent's to take? `as` is who is asking - a session that
 *  claimed work under its own name passes it and gets its own ticket back, while every
 *  other session walks past. Without it, only work left with the agent is takeable. */
function mine(ticket, as) {
  const owner = ticket.owner.toLowerCase();
  return owner === AGENT_OWNER || (as ? owner === String(as).trim().toLowerCase() : false);
}

function readTickets(root) {
  const tickets = [];
  for (const status of ALL_STATUSES) {
    const dir = path.join(root, HOME, "tickets", status);
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir).sort()) {
      if (!file.endsWith(".md")) continue;
      const full = path.join(dir, file);
      let text;
      try {
        text = fs.readFileSync(full, "utf8");
      } catch (e) {
        // A concurrent move can take a file between readdir and read. A vanished file is
        // a board mid-move, not a broken board, so a reader walks past it.
        if (e.code === "ENOENT") continue;
        throw e;
      }
      const { data } = parseFrontmatter(text);
      const id = data.id || file.split("-")[0];
      // An empty file or a file with no id is not work (an empty file, a merge leftover).
      if (!/^[A-Z]\d{3,}$/i.test(String(id))) continue;
      tickets.push({
        id,
        // A title in brackets is a title, not a list (audit CLI-L10).
        title: Array.isArray(data.title) ? `[${data.title.join(", ")}]` : data.title || "",
        milestone: data.milestone || null,
        blockedBy: asList(data["blocked-by"]),
        // What this ticket needs from a person. `blocked-by` can only name another
        // ticket, so without this field a real human dependency - a credential, a
        // decision, an account - has nowhere to live and the agent has to express it
        // by ending its turn, which the stop hook then fights.
        waitingOn: String(data["waiting-on"] || "").trim(),
        // What the agent tried before the step went to the user: `ticket wait --tried`.
        tried: String(data.tried || "").trim(),
        // Who holds this ticket. A session that claims work and records nothing is how a
        // board hands the same item to two agents at once, and how a hook that has already
        // spoken about it once goes silent for a day.
        owner: ownerOf(data),
        // Which session is building it, recorded by `ticket move <id> in-progress`. Empty on a
        // ticket moved with no session identity in the environment.
        session: String(data.session || "").trim(),
        // The brief lines this ticket serves, uppercased: R1, R3, or OUTSIDE.
        serves: asList(data.serves).flatMap((s) => String(s).split(",")).map((s) => s.trim().toUpperCase()).filter(Boolean),
        // The folders and files this ticket changes, from the project root: `touches:`.
        touches: asList(data.touches).flatMap((s) => String(s).split(",")).map((s) => s.trim()).filter(Boolean),
        status,
        file,
        path: path.relative(root, full),
      });
    }
  }
  return tickets;
}

/** How much work this board is carrying. Cancelled tickets are in neither number: they are
 *  not waiting to be built and they were never shipped, so counting them either way would
 *  make one of the two figures a lie. */
function boardCounts(tickets) {
  return {
    open: tickets.filter((t) => OPEN_STATUSES.includes(t.status)).length,
    done: tickets.filter((t) => t.status === "done").length,
  };
}

// An order that matters belongs in `blocked-by`, where `next` and the stop hook can
// read it. Written as prose in the body it binds nobody but the agent that wrote it -
// which is how a ticket with `blocked-by: []` gets talked out of being built. So a
// body that names another ticket next to an ordering word, and does not name it in
// `blocked-by`, is reported at the moment the work is handed out.
const ORDERING = /\b(sequence[ds]?|order(?:ed|ing)?|after|before|behind|follow(?:s|ing)?|once|until|first|then)\b/i;

function orderingProse(root, ticket) {
  let body;
  try {
    body = parseFrontmatter(fs.readFileSync(path.join(root, ticket.path), "utf8")).body;
  } catch {
    return null;
  }
  const declared = new Set(ticket.blockedBy.map((b) => b.toUpperCase()));
  const found = new Map();
  for (const raw of body.split(/\n{2,}|(?<=[.!?])\s+/)) {
    const line = raw.replace(/\s+/g, " ").trim();
    if (!line || !ORDERING.test(line)) continue;
    for (const m of line.matchAll(/\b([A-Z]\d{3,})\b/g)) {
      const id = m[1].toUpperCase();
      if (id === ticket.id.toUpperCase() || declared.has(id)) continue;
      if (!found.has(id)) found.set(id, line.length > 140 ? line.slice(0, 137) + "..." : line);
    }
  }
  if (!found.size) return null;
  const ids = [...found.keys()];
  return {
    item: ticket.id,
    names: ids,
    quotes: [...found.values()],
    message:
      `${ticket.id} has \`blocked-by: []\` and a body that reads like an order: "${found.get(ids[0])}". ` +
      `Prose blocks nobody. If ${ids.join(" and ")} really must land first, say so where it is read: ` +
      `${FACTORY} ticket block ${ticket.id} ${ids.join(" ")}. If it must not, reword the line and build this now.`,
  };
}

// Status is the folder, so the same id living in two folders is two contradictory
// answers to "where is this ticket". Files written by hand rather than through the
// CLI are how it happens. Nothing downstream can be trusted until it is resolved.
function duplicateIds(tickets) {
  const seen = new Map();
  for (const t of tickets) {
    const key = t.id.toUpperCase();
    seen.set(key, [...(seen.get(key) || []), t.path]);
  }
  return [...seen.entries()].filter(([, paths]) => paths.length > 1);
}

function refuseIfAmbiguous(tickets, only) {
  const dupes = duplicateIds(tickets).filter(([id]) => !only || id === only.toUpperCase());
  if (!dupes.length) return;
  const detail = dupes.map(([id, paths]) => `${id} is in ${paths.join(" and ")}`).join("; ");
  // Two copies in the same folder is not a wrong-folder mistake - neither copy is the
  // wrong one, so the fix is a fresh id for one of them, not a deletion.
  const sameFolder = dupes.find(([, paths]) => new Set(paths.map((p) => path.dirname(p))).size < paths.length);
  fail("duplicate-id", `the board is ambiguous: ${detail}`, {
    command: sameFolder
      // The CLI cannot tell the copy from the original, so it names both (audit CLI-L17).
      ? `give the copy - ${sameFolder[1].join(" or ")} - the free id ${allocateId(tickets, sameFolder[0][0])}: change its id: line and its file name`
      : "delete the copy in the wrong folder, then retry",
  });
}

function findTicket(root, id) {
  const tickets = readTickets(root);
  refuseIfAmbiguous(tickets, String(id));
  const wanted = String(id).toUpperCase();
  return tickets.find((t) => t.id.toUpperCase() === wanted) || null;
}

function slugify(title) {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "untitled"
  );
}

function allocateId(tickets, letter) {
  let max = 0;
  for (const t of tickets) {
    const m = t.id.match(/^([A-Z])(\d+)$/i);
    if (m && m[1].toUpperCase() === letter) max = Math.max(max, Number(m[2]));
  }
  return letter + String(max + 1).padStart(3, "0");
}

// Writers serialize through one coarse lock, so two sessions cannot allocate the same id
// or cross each other mid-move. mkdir is the atomic primitive. Readers never take it - a
// reader's answer to a race is to skip the vanished file, not to wait. A lock left by a
// crashed process goes stale after 10 seconds and is taken over.
const LOCK_STALE_MS = 10_000;

function withBoardLock(root, fn) {
  // In the shared folder, so a claim in one worktree and a claim in another are made one at a time.
  return withDirLock(path.join(sharedDir(root), "board.lock"), fn);
}

/** Run fn while this process holds the lock folder `lock`. mkdir is atomic, so one process
 *  at a time holds it. A lock older than LOCK_STALE_MS belongs to a dead process. */
function withDirLock(lock, fn) {
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  // The lock names its holder, so a lock that a killed process left is taken over at once, and
  // a holder releases only its own lock (audit CLI-M5).
  const owner = path.join(lock, "owner");
  const me = `${process.pid} ${crypto.randomUUID()}`;
  for (;;) {
    try {
      fs.mkdirSync(lock);
      fs.writeFileSync(owner, me);
      break;
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
      let text = "";
      try {
        text = fs.readFileSync(owner, "utf8");
      } catch {}
      let stale = false;
      try {
        stale = text ? !pidAlive(Number(text.split(" ")[0])) : Date.now() - fs.statSync(lock).mtimeMs > LOCK_STALE_MS;
      } catch {}
      // One waiter at a time frees a stale lock, and only while it still names the dead holder.
      const breaker = `${lock}.break`;
      if (stale) {
        try {
          fs.writeFileSync(breaker, String(process.pid), { flag: "wx" });
          try {
            let now = "";
            try {
              now = fs.readFileSync(owner, "utf8");
            } catch {}
            if (now === text) fs.rmSync(lock, { recursive: true, force: true });
          } finally {
            fs.rmSync(breaker, { force: true });
          }
          continue;
        } catch {
          try {
            if (!pidAlive(Number(fs.readFileSync(breaker, "utf8"))) || Date.now() - fs.statSync(breaker).mtimeMs > LOCK_STALE_MS) fs.rmSync(breaker, { force: true });
          } catch {}
        }
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
  // fail() exits without unwinding, so the exit handler is what guarantees release. It runs
  // after the finally below, which has already let the next process in - so the owner check
  // keeps it from deleting *their* lock.
  let held = true;
  const release = () => {
    if (!held) return;
    held = false;
    try {
      if (fs.readFileSync(owner, "utf8") === me) fs.rmSync(lock, { recursive: true, force: true });
    } catch {}
  };
  process.once("exit", release);
  try {
    return fn();
  } finally {
    release();
  }
}

// A limited number of heavy checks at a time on one machine (F067, F073): parallel sessions
// that each start a full build make the Mac too hot and slow for all of them. `heavy: N` in
// .factory/config sets the number, 1 by default, and FACTORY_HEAVY overrides it on one machine,
// because the config file is tracked and goes to every machine. Each of the N places is one
// fixed lock file for the user, so every project and every session shares them. They are not
// in os.tmpdir(): that follows TMPDIR, and an agent sandbox can set its own (B058). Windows has
// no /tmp; its temp folder is per user already. FACTORY_HEAVY_LOCK_FILE names another file for
// place 1, so a test gets locks of its own.
function heavyLockPath(place = 1) {
  const base = process.env.FACTORY_HEAVY_LOCK_FILE
    ? path.resolve(process.env.FACTORY_HEAVY_LOCK_FILE)
    : process.platform === "win32"
      ? path.join(os.tmpdir(), "factory-heavy.lock")
      : `/tmp/factory-heavy-${process.getuid()}.lock`;
  return place === 1 ? base : base.replace(/(\.lock)?$/, `-${place}$1`);
}

/** How many heavy checks may run at one time on this machine: FACTORY_HEAVY, else `heavy:` in
 *  .factory/config, else 1. */
function heavyLimit(root) {
  const raw = process.env.FACTORY_HEAVY ?? readConfig(root).heavy;
  if (raw === undefined || raw === "") return 1;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) fail("bad-config", `heavy must be a whole number of 1 or more, not ${JSON.stringify(raw)}`, { command: "factory help verify" });
  return n;
}

// Each lock names the pid of its holder, because a heavy check can run for an hour and an age
// says nothing about a dead holder. Returns the milliseconds this process waited; the lock goes
// when the process exits.
function takeHeavyLock(root, what) {
  const limit = heavyLimit(root);
  const places = Array.from({ length: limit }, (_, k) => heavyLockPath(k + 1));
  // A heavy check that a heavy check started (the test suite runs target run and verify run
  // --heavy) already holds a lock through its parent. Waiting for it would never end.
  const inherited = process.env.FACTORY_HEAVY_LOCK;
  if (inherited) {
    for (let k = 1; k <= Math.max(limit, 8); k++) {
      try {
        if (JSON.parse(fs.readFileSync(heavyLockPath(k), "utf8")).nonce === inherited) return 0;
      } catch {}
    }
  }
  const nonce = crypto.randomUUID();
  const mine = JSON.stringify({ pid: process.pid, nonce, root, command: what, since: new Date().toISOString() });
  const began = Date.now();
  let told = false;
  let lock = null;
  while (!lock) {
    let holder = null;
    for (const place of places) {
      const got = tryHeavyLock(place, mine);
      if (got === true) {
        lock = place;
        break;
      }
      holder = holder || got;
    }
    if (lock) break;
    if (!told && !JSON_MODE) {
      const what = limit === 1 ? "one heavy check at a time" : `${limit} heavy checks at a time`;
      process.stderr.write(`waiting for the heavy lock${holder ? ` held by pid ${holder.pid}${holder.command ? ` (${holder.command})` : ""}` : ""}: ${what} on this machine\n`);
      told = true;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  }
  // The checks this process starts inherit the environment, so a nested heavy check sees
  // that its parent holds the lock.
  process.env.FACTORY_HEAVY_LOCK = nonce;
  // Release only a lock this process still owns (D036): a lock somebody freed and took over
  // is theirs.
  process.once("exit", () => {
    try {
      if (fs.readFileSync(lock, "utf8") === mine) fs.rmSync(lock, { force: true });
    } catch {}
  });
  return Date.now() - began;
}

/** Take one lock file: true when this process holds it now, else its live holder or null. A
 *  dead holder's lock is freed and taken in the same call. */
function tryHeavyLock(lock, mine) {
  for (;;) {
    try {
      fs.writeFileSync(lock, mine, { flag: "wx" });
      return true;
    } catch (e) {
      // A sandbox that denies the write would make every heavy check run unguarded.
      if (["EACCES", "EPERM", "EROFS", "ENOENT"].includes(e.code)) {
        fail("heavy-lock", `cannot write the heavy lock ${lock} (${e.code}). Allow this process to write it, then run again.`, { command: "factory help verify" });
      }
      if (e.code !== "EEXIST") throw e;
    }
    let text = "";
    let holder = null;
    let age = 0;
    try {
      age = Date.now() - fs.statSync(lock).mtimeMs;
      text = fs.readFileSync(lock, "utf8");
      holder = JSON.parse(text);
    } catch {}
    // A lock with no readable pid is a holder that died between create and write, once it is
    // older than a write can take.
    // A holder that leads a process group dies before its check when it is killed, so a live
    // process of its group still holds the lock (B070, audit CLI-H2).
    const dead = holder && Number.isInteger(holder.pid) ? !pidAlive(holder.pid) && !groupAlive(holder.pid) : age > LOCK_STALE_MS;
    if (!dead) return holder;
    // One waiter at a time frees a dead lock, under a breaker file that names its pid. It reads
    // the lock again and removes it only while it still holds the dead text, so a lock that a
    // live waiter took in between is never removed (B070, audit CLI-H1). The old rename and
    // link back left the lock path empty, and two waiters could both take it.
    const breaker = `${lock}.break`;
    try {
      fs.writeFileSync(breaker, String(process.pid), { flag: "wx" });
    } catch {
      try {
        const pid = Number(fs.readFileSync(breaker, "utf8"));
        if (!pidAlive(pid) || Date.now() - fs.statSync(breaker).mtimeMs > LOCK_STALE_MS) fs.rmSync(breaker, { force: true });
      } catch {}
      return holder;
    }
    try {
      if (fs.readFileSync(lock, "utf8") === text) fs.rmSync(lock, { force: true });
    } catch {}
    fs.rmSync(breaker, { force: true });
  }
}

function groupAlive(pid) {
  if (process.platform === "win32" || pid <= 1) return false;
  try {
    process.kill(-pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
}

function pidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
}

// What the last `next` handed out, plus the board counts at that moment. `next` keeps it
// to spot a stall; `ticket new` compares against it to spot a board that only grows.
function readLastNext(root) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, HOME, "state", "last-next"), "utf8"));
  } catch {
    return null;
  }
}

// Kept exact so a milestone nobody has written yet can be told apart from one that was.
const MILESTONE_GOAL_PLACEHOLDER = "One sentence on what shipping this gets us.";

// The command or the url that runs the milestone end to end. The scaffold has the line empty,
// and `next` asks for the smallest slice until a ticket is done or the line has a value.
const RUNS_LINE = "Runs end to end:";
// null means the file has no such line: a milestone from before the line existed.
function milestoneRuns(body) {
  const m = body.match(/^Runs end to end:[ \t]*(.*)$/m);
  if (!m) return null;
  const value = m[1].trim();
  return /^<.*>$/.test(value) ? "" : value;
}

// "" means the milestone has no goal: either empty or still the scaffold's line.
function milestoneGoal(body) {
  const m = body.match(/^## Goal\s*\n([\s\S]*?)(?=\n## |$)/m);
  const text = m ? m[1].trim() : "";
  return text === MILESTONE_GOAL_PLACEHOLDER ? "" : text;
}

function readMilestones(root) {
  const dir = path.join(root, HOME, "milestones");
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const file of fs.readdirSync(dir).sort()) {
    if (!file.endsWith(".md")) continue;
    let text;
    try {
      text = fs.readFileSync(path.join(dir, file), "utf8");
    } catch (e) {
      if (e.code === "ENOENT") continue;
      throw e;
    }
    const { data, body } = parseFrontmatter(text);
    out.push({
      id: data.id || file.split("-")[0],
      title: data.title || "",
      path: path.join(HOME, "milestones", file),
      goal: milestoneGoal(body),
      runs: milestoneRuns(body),
      // The tickets this milestone will not ship without. Empty means every ticket in it
      // counts, which is what a milestone meant before this field existed.
      requires: asList(data.requires).map((r) => String(r).toUpperCase()),
      body,
    });
  }
  return out;
}

// Unfinished work is resumed before new work is started. The parked statuses are ranked
// out of reach as a second line of defence; `next` never puts one in this sort at all.
const STATUS_RANK = { "in-progress": 0, "in-review": 1, todo: 2, blocked: 98, cancelled: 99, done: 99 };

// ─────────────────────────────────────────── milestone standing

/** What has to be true for a milestone to be complete.
 *
 *  "every ticket in done/" stopped working the moment a ticket could be cancelled or handed
 *  to a person: neither will ever reach done/, so the milestone could never close and the
 *  signal that says "this is the natural place to verify" would never fire again.
 *
 *  So a milestone names its required outcomes. With `requires:` set, those tickets and only
 *  those decide - everything else in the milestone is welcome and not load-bearing. Without
 *  it, every ticket in the milestone decides, less the ones nothing here can move: cancelled
 *  work, and work a person owns. */
function milestoneStanding(milestone, tickets) {
  const own = tickets.filter((t) => (t.milestone || "").toUpperCase() === milestone.id.toUpperCase());
  const named = milestone.requires.length;
  // Nothing on this board can move a cancelled ticket or a person's, so neither decides -
  // on either path. Naming one in `requires:` must not put back the trap `requires:` exists
  // to remove.
  const movable = (t) => t.status !== "cancelled" && t.owner === AGENT_OWNER;
  const chosen = named ? own.filter((t) => milestone.requires.includes(t.id.toUpperCase())) : own;
  const required = chosen.filter(movable);
  const outstanding = required.filter((t) => t.status !== "done");
  const excused = own
    .filter((t) => !required.some((r) => r.id === t.id))
    .map((t) => ({ item: t.id, status: t.status, owner: t.owner }));
  const missing = milestone.requires.filter((r) => !own.some((t) => t.id.toUpperCase() === r));
  return {
    total: own.length,
    done: own.filter((t) => t.status === "done").length,
    declared: named > 0,
    required: required.map((t) => t.id),
    outstanding: outstanding.map((t) => ({ item: t.id, status: t.status, owner: t.owner })),
    excused,
    // Would have decided, and cannot: cancelled work, and work a person owns. Completion is
    // reported off what was left, so it must never be told as "everything is in done/".
    stranded: chosen.filter((t) => !movable(t)).map((t) => ({ item: t.id, status: t.status, owner: t.owner })),
    // Named in `requires:` and not on the board at all: a hand-edit, or a ticket deleted
    // instead of cancelled. A milestone cannot be complete while it requires a ghost.
    missing,
    // The half of `missing` that is on the board, just in another milestone. `milestone
    // requires` refuses those; a hand-edited `requires:` can still name one.
    elsewhere: missing
      .map((r) => tickets.find((t) => t.id.toUpperCase() === r))
      .filter(Boolean)
      .map((t) => ({ item: t.id, milestone: t.milestone || "" })),
    complete: required.length > 0 && outstanding.length === 0 && missing.length === 0,
  };
}

/** Said when a ticket a milestone names in `requires:` stops being able to reach done/.
 *  The milestone still completes - it is excused - but which outcome just fell out of the
 *  shipping decision is only obvious at the moment it falls, so it is said there. */
function excusedFromMilestones(root, ticket, why) {
  const wanted = ticket.id.toUpperCase();
  const ids = readMilestones(root)
    .filter((m) => m.requires.includes(wanted))
    .map((m) => m.id);
  if (!ids.length) return null;
  const one = ids.length === 1;
  return {
    milestones: ids,
    message:
      `${ids.join(", ")} ${one ? "requires" : "require"} ${ticket.id}, and ${why} never blocks a milestone, so ` +
      `${one ? "it completes" : "they complete"} without that outcome. If it still has to ship, say what carries it: ` +
      `${FACTORY} milestone requires ${one ? ids[0] : "<milestone>"} <ids>.`,
  };
}

// ─────────────────────────────────────────── shape warnings

// Shapes that make a board hard to build. The CLI already holds every ticket, so the two
// moments work is written down and handed out are the moments to say what looks wrong with
// its shape. Warnings only, always: this harness does not gate, and a shape that looks
// wrong from here is sometimes exactly right, which only the person can know.
const FAN_OUT_MAX = 3; // tickets one ticket can block before it is a hub
const CHECKS_MAX = 7; // acceptance checks on one ticket
const CHAIN_MIN = 4; // shorter than this is an ordering, not a chain

/** The acceptance checks on a ticket - the boxes under "## Done when". */
function doneWhenChecks(root, ticket) {
  let text;
  try {
    text = fs.readFileSync(path.join(root, ticket.path), "utf8");
  } catch {
    return 0;
  }
  const at = sectionRange(text, "Done when");
  if (!at) return 0;
  return (text.slice(at.start, at.end).match(/^\s*- \[[ xX]\]/gm) || []).length;
}

/** The "Done when" lines of a ticket that name an environment: a url, live, staging,
 *  production or dev. Such a line is about something a user sees in a place. */
const ENVIRONMENT_WORDS = /https?:\/\/|\b(?:live|staging|production|prod|dev)\b/i;
function environmentLines(root, ticket) {
  const text = fs.readFileSync(path.join(root, ticket.path), "utf8");
  const at = sectionRange(text, "Done when");
  if (!at) return [];
  return text
    .slice(at.start, at.end)
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => /^- \[[ xX]\]/.test(l) && ENVIRONMENT_WORDS.test(l))
    .map((l) => l.replace(/^- \[[ xX]\]\s*/, ""));
}

/** The longest run of tickets that must happen one after another. Cycles are hand-written
 *  mistakes rather than chains, so a revisit ends that path instead of recursing forever. */
function longestChain(tickets) {
  const byId = new Map(tickets.map((t) => [t.id.toUpperCase(), t]));
  const memo = new Map();
  const onPath = new Set();
  const walk = (id) => {
    if (memo.has(id)) return memo.get(id);
    if (onPath.has(id)) return [];
    onPath.add(id);
    let best = [];
    for (const b of byId.get(id).blockedBy.map((x) => x.toUpperCase())) {
      if (!byId.has(b)) continue;
      const run = walk(b);
      if (run.length > best.length) best = run;
    }
    onPath.delete(id);
    const chain = [...best, id];
    memo.set(id, chain);
    return chain;
  };
  let longest = [];
  for (const id of byId.keys()) {
    const chain = walk(id);
    if (chain.length > longest.length) longest = chain;
  }
  return longest;
}

/** Rings in blocked-by: a ticket ordered behind itself, however long the way round. Nothing
 *  on a ring can ever reach done/, and no single ticket shows it - `ticket show` on any of
 *  them looks like an ordinary wait - so the ring has to be named where the board is read
 *  whole. Each ring is returned in waiting order: the first waits on the second, and the
 *  last waits on the first. */
function blockedCycles(tickets) {
  const byId = new Map(tickets.map((t) => [t.id.toUpperCase(), t]));
  const settled = new Set();
  const at = new Map(); // id -> where it sits on the path being walked now
  const path = [];
  const rings = [];
  const seen = new Set();
  const walk = (id) => {
    if (settled.has(id)) return;
    if (at.has(id)) {
      const ring = path.slice(at.get(id));
      const key = [...ring].sort().join(",");
      if (!seen.has(key)) {
        seen.add(key);
        rings.push(ring);
      }
      return;
    }
    at.set(id, path.length);
    path.push(id);
    for (const b of byId.get(id).blockedBy.map((x) => x.toUpperCase())) if (byId.has(b)) walk(b);
    path.pop();
    at.delete(id);
    settled.add(id);
  };
  for (const id of byId.keys()) walk(id);
  return rings;
}

/** Warn about the shape of the work in front of the agent right now: the tickets named in
 *  `ids`, and the milestone they sit in. Everything is derived from the board - nothing is
 *  stored, so a warning stops the moment the shape changes. */
function shapeWarnings(root, tickets, ids = [], milestoneId = null) {
  const live = tickets.filter((t) => t.status !== "done" && t.status !== "cancelled");
  const wanted = new Set(ids.filter(Boolean).map((i) => String(i).toUpperCase()));
  const warnings = [];

  const blocks = new Map();
  for (const t of live)
    for (const b of t.blockedBy) {
      const key = b.toUpperCase();
      blocks.set(key, [...(blocks.get(key) || []), t.id]);
    }

  for (const id of wanted) {
    const ticket = tickets.find((t) => t.id.toUpperCase() === id);
    if (!ticket) continue;
    const waiting = blocks.get(id) || [];
    if (waiting.length > FAN_OUT_MAX) {
      warnings.push({
        kind: "hub",
        item: ticket.id,
        blocks: waiting,
        message:
          `${ticket.id} blocks ${waiting.length} other tickets (${waiting.join(", ")}). One ticket late ` +
          `means ${waiting.length} stalled - if they only need part of it, split that part out and let the rest wait.`,
      });
    }
    const checks = doneWhenChecks(root, ticket);
    if (checks > CHECKS_MAX) {
      warnings.push({
        kind: "checks",
        item: ticket.id,
        checks,
        message:
          `${ticket.id} carries ${checks} acceptance checks. Past about ${CHECKS_MAX} a ticket is usually two ` +
          `tickets, and a session that gets eight of them true still cannot move it.`,
      });
    }
  }

  if (milestoneId) {
    const own = live.filter((t) => (t.milestone || "").toUpperCase() === String(milestoneId).toUpperCase());
    const chain = longestChain(own);
    if (chain.length >= CHAIN_MIN && chain.length >= Math.ceil(own.length * 0.75)) {
      warnings.push({
        kind: "chain",
        milestone: String(milestoneId).toUpperCase(),
        chain,
        message:
          `${String(milestoneId).toUpperCase()} is one long serial chain: ${chain.join(" -> ")}. ` +
          `Nothing in it can be built beside anything else, so one slow ticket holds the whole milestone.`,
      });
    }
  }

  return warnings;
}

function warningLines(warnings) {
  if (!warnings.length) return "";
  return "\n\n" + warnings.map((w) => `  warning: ${w.message}`).join("\n");
}

// ─────────────────────────────────────────── commands

const VERSION = "53";

// What each version brought, in the words a person reads when their project is behind.
// "Your harness is old" sends somebody looking; naming what they lack by waiting does not.
// Raise VERSION and add a line here whenever the template changes: test/template.lock holds
// the template's hash against VERSION, and the test that reads it fails until both move.
const VERSION_NOTES = {
  53: "A question with a default holds no work, an old question no longer stops the board, and desk ok takes all defaults",
  52: "the desk: a folder in the project that shows what waits on the user and takes the answers",
  51: "a server or tunnel that stays open does not hide the board",
  50: "The user learns at once that a feature is ready to try: a move to done names each feature of the map whose tickets are done, status lists the newest, and .factory/state/ready.json keeps them",
  49: "A plan review stays open when its page closes: it starts again at the same address, and .factory/state/review.json says that a plan waits",
  48: "The first version after 44 for the projects: agents find the start-up facts of an older project (Try it yourself, memory show try, one note from next); every value of credentials.md and each key shape is hidden in a hand-off note, a wait, a tried line and a report; ticket evidence refuses a link out of the project; skills list and enable work in a project; the stop hook reads nice, timeout, env and a subshell again; update with no --hosts and no recorded choice never removes host wiring; the hung-job and one-heavy-command rules are back; the .gitignore note goes in once.",
  47: "Second round of the harness review fixes: the settings merge works per command; an edited harness skill is kept and named; status and next name an old agreement, changed hooks and idle git hooks; receipts in one minute keep both; the board lock names its holder; a move writes its fields before the rename; a read-only command is not board work for the stop hook; context recovery passes the session; board commits keep video and the user's staging out; .agents and .githooks never leave by a host choice.",
  46: "Fixes from the harness review: a dead heavy lock is freed by one waiter at a time, and a killed holder whose check still runs keeps the lock; the review port is one record for the user; next holds a ticket it asks about; the usage-limit note keeps no credential; the board commit never takes credentials.md; update keeps a ./factory of the project; ticket evidence refuses a file outside the project; memory refuses a forged heading and reads D1000; small CLI defects of the audit.",
  45: "Smaller: Codex, Cursor and OpenCode wiring only for the hosts that a project uses (--hosts, hosts: in config); browser merged into browser-qa; adopt optional and on at init; the agreement is 17 KB; .factory/verify.md holds the recipe and the feature map; ticket new writes the steps of its kind; project.md pairs rules with checks; next proposes the new-user pass at a milestone end; verify grades past sessions and tests a rule; optional database-migrations skill.",
  44: "size --clean never untracks a file and removes nothing without --yes; a link to a proof file or its folder keeps it, and a tracked proof is only listed; verify ids skips the harness files of a project.",
  43: "The stop hook gives the full list of ready work one time while a helper runs, and a ticket can name the files it touches; help is shorter and memory migrate and ticket renumber left; update keeps one backup and dead scratch goes; size --waste lists the waste and size --clean removes what is safe; verify ids reads string literals; each review gets its own port.",
  42: "Work outside the brief waits for the user's yes: next asks and the stop hook names the ask; brief add and ticket serves; the size command has a 30 s limit and a failed run is named; verify ids leaves out milestone ids and names bad paths; a decision matches singular and plural words.",
  41: "The brief is a file and each ticket names the line it serves; size is a number in the report and a target can shrink it; a new decision lists the open tickets that name it; verify ids finds board ids in product text; a stopped helper agent does not stop the goal.",
  40: "An agent opens the plan-review skill before it shows a plan, asks for approval only on the open page, and a direct plannotator annotate is sent to the skill command",
  39: "A browser task goes to the headless browser of browser-qa. The agent never asks the user to connect a browser extension.",
  38: "The push count of a session changes only with its own tickets: a close or a release by another session does not reset it. A session that moves a ticket to in-review or done puts its id on it. The help of pause and next says who lifts a pause. The guard refuses a kill of the PIDs that pgrep or pidof finds.",
  37: "One session builds one ticket: a move of a live session's ticket needs --take, next holds what it hands out, ticket release gives a ticket back, and claims and heartbeats are shared by git worktrees. File edits keep the heartbeat. next lists the other free tickets, the wait line of the stop hook names one, and a kill by name or pattern is refused in every mode. ticket done closes a ticket in one call, the board-commit hook folds the stops of a session into one commit, one report for each goal, and a shorter ticket.",
  36: "The stop hook asks about a checked background job again only after twice as long, so a job that hangs later is still found.",
  35: "factory ask records a question that belongs to no ticket; next then hands out only free work in the goal, and --blocks-goal leaves nothing to build; the stop hook pushes free work once for a batch of questions, shows the question when nothing else is free and sends one system notification (notify: off turns it off); the stop hook pushes todo work behind a running job, counts only the moves of its own session, says the full push once for each board state, does not ask again about a job the agent checked, never runs a real next when the peek fails, and allows the stop on any error; only the session that set a pause, a person or goal continue lifts it; the Codex hook needs no git repository",
  34: "a new milestone file has a Runs end to end line and next asks for the smallest end-to-end slice first; ticket wait --tried records what the agent tried, and status, next and report show it; a move to done warns when a Done-when line names an environment and the ticket links no evidence; the simple-english lint has --reply for a reply with no answer first and a name with no explanation; create writes no README and next reminds the agent to write a product README after the first milestone end; the agreement is shorter, with the host wiring and the hill-climb detail in the harness-cli skill",
  33: "one release command, madhoob-harness/scripts/release.mjs, makes a harness release, and its --check fails on a half release; the pre-push hook prints what the check finds in the harness repository",
  32: "the memory index target of 120 lines is a warning and `memory add` always writes, and an older harness refuses `update` and `skills` changes on a newer project",
  31: "plan-review shows each review in Plannotator, with all its pages at one address (port 4390), and draws an architecture with real provider icons from the embedded architecture-diagrams tool; Lavish and the Codex Lavish hook are gone, and update removes .factory/hooks/codex-lavish.mjs; the harness installs nothing, and the skill names the install command of Plannotator; trust the changed Codex hook with /hooks",
  28: "grill builds the local mock of a new visible interface at once, without approval, and asks its questions with the mock open; the clear part of a request starts at once, and only the unclear part waits for an answer",
  29: "memory retire takes a decision that is no longer true out of the index, and superseded and retired entries move to .factory/memory-archive.md with every word, where memory show still finds them; memory migrate moves the old inline ones once; slot take gives each agent that runs side by side a number for its ports and names, and the parallel-agents skill has the rules for such agents; heavy: N in .factory/config, or FACTORY_HEAVY on one machine, lets N heavy checks run at one time; project.md gets Checks and Known red checks sections, and the agreement says to list an old red check there; an end-to-end run uses the stack that already runs, and an agent stops each container, server and process it started",
  30: "a heavy check runs on the dev or staging environment when that environment can run it; on this machine it goes through verify run --heavy and waits its turn with the heavy checks of every project here; an agent starts it in the background with a timeout and runs the light checks while it waits; the full end-to-end run starts its stack, runs and stops the stack in one heavy command; project.md names where each heavy check runs and that command",
  27: "a milestone can carry a measured target: factory target run stores each score in .factory/targets/<milestone>.jsonl, the stop hook pushes once per new run until the target is met, and the climb stops and asks the user at a plateau, a run cap or a changed target, and names a case that broke; the optional judge skill scores screenshots against reference images, and its score.mjs prints the line that target run reads; trust the changed Codex hook with /hooks; grill agrees the target of an open goal, and AGENTS.md has a short section on hill-climb goals; verify run --heavy and target run take one heavy lock per machine and record the wait, and factory status shows what slows the work as numbers; a regression stops the climb and asks the user, also after the target was met, and a run that broke a case never becomes the best run; the heavy lock is /tmp/factory-heavy-<uid>.lock whatever TMPDIR says, and FACTORY_HEAVY_LOCK_FILE names another one for tests; factory status lists and counts each target that waits on the user, the stop hook names such a wait a milestone, and next puts each wait on its own line",
  26: "AGENTS.md holds the harness rules only and imports .factory/project.md, the rules of the project, which update writes once and never changes; update refreshes an AGENTS.md whose lines the harness shipped, keeps a tool block such as the Next.js one, and names the lines to move to project.md; the red-team-review skill and its read-only reviewer agent, which only the user starts; update brings the subagents in .claude/agents/ like a hook, and init, create and update link .agents/skills to .claude/skills so Codex lists the harness skills; three rules: a bent limit is a question, a warning is never cut, and the proof comes before \"ready\"",
  25: "cursor-agent runs the stop hook: .cursor/hooks.json sends a stop to .factory/hooks/cursor.mjs, which pushes the agent back into board work with a followup, below Cursor's loop limit",
  24: "a session at its usage limit frees its tickets at once with a hand-off note (factory session limited), wired to the Claude Code StopFailure hook, the Codex Stop hook and the OpenCode plugin; trust the changed Codex hook with /hooks",
  23: "an allowed stop on many waits shows one short line with the count and the first ticket ids, not every question; trust the changed Codex hook with /hooks",
  22: "the verify reminder speaks only to a session that moved a ticket, names only the milestones and uncommitted files of that session, and treats a file whose first lines say it is generated as generated",
  21: "the stop hook lets an agent stop only when nothing in its goal can be built (goal continue covers every active milestone), a background job has a timeout, verify run keeps the Mac awake, the hooks are quieter, and a local session past the handoff cannot kill apps by name; trust the changed Codex hook with /hooks",
  20: "verify run executes the checks and writes the repository receipt the push reminder anchors on",
  19: "review follows risk, check receipts preserve scope, and approved work skips repeated planning",
  18: "the marketing template guides company setup and supports marketing work through shared tickets, memory, and selected skills",
  17: "interactive remote work uses local mode; unattended Orbit work uses a separate cloud-mode checkout",
  16: "Codex tracks opened Lavish pages before polling and preserves custom review state directories",
  15: "the Codex stop hook keeps owned Lavish waits and feedback attached to the same review, with interrupt handling and a finite retry limit; trust the changed hook with /hooks",
  14: "memory.md has an index a session reads and entries it opens by id (factory memory add, supersede, show, list, index, migrate; the recovery hook injects the index), and a project's own skills, marked scope: project, are listed in the agreement under Skills this project learned",
  13: "the work loop repaired: one agreement without conflicting rules, session claims that next reads, the stop decision as one engine with adapters for Claude Code, Codex and OpenCode",
  12: "shared runtime rules: wait for owned agents and jobs, then verify before ending the task",
  11: "cloud mode has no approval step: the plan goes on the ticket and the build starts",
  10: "cloud mode: .factory/config holds the mode, questions and reports go out through .factory/state/outbox.jsonl, and two PreToolUse hooks refuse AskUserQuestion and dangerous commands there",
  9: "a ticket carries its evidence: `## Evidence` names the files that prove it, and a move to in-review or done links the artifacts named with its id",
  8: "the progress report goes into the agent's reply, not only the file",
  7: "review gates, plan pages and high-risk verification all know about the handoff",
  6: "the agreement and the skills agree: after the handoff a question is recorded, not asked, and blind verification is per boundary",
  5: "the progress report: factory report writes .factory/progress.md for the user",
  4: "grilling while the user is present, with one approval and a handoff line",
  3: "verification at boundaries rather than per ticket, and one agent for one small ticket",
  2: "the durability hooks (the board commits itself, the context comes back after a compaction, verification is reminded at boundaries), git hooks for commit messages and pushes, the cancelled and blocked lanes, ticket ownership, and the reformed agreement",
};

// Where this project's harness came from, so the copy inside the project can ask whether
// the harness it was installed from has moved on. A vendored .factory/cli.mjs has nothing
// else to compare itself with: it and .factory/version were written together and always
// agree. Kept in state/ because it is a path on this machine, not a fact about the project.
const SOURCE_FILE = ["state", "source"];

function harnessVersionAt(file) {
  if (!file || !fs.existsSync(file)) return null;
  const m = fs.readFileSync(file, "utf8").match(/^const VERSION = "(\d+)";/m);
  return m ? Number(m[1]) : null;
}

/** Whether this project's harness is behind the harness it can see: this CLI when it is the
 *  harness itself, otherwise the harness recorded at install. Says what is behind, never
 *  refuses, and says nothing when the project is current or when there is nothing to
 *  compare with. */
function harnessBehind(root) {
  if (!root) return null;
  const versionFile = path.join(root, PATHS.version);
  const have = fs.existsSync(versionFile) ? Number(fs.readFileSync(versionFile, "utf8").trim()) || 0 : 0;
  const sourceFile = path.join(root, HOME, ...SOURCE_FILE);
  const source = haveTemplates()
    ? fileURLToPath(import.meta.url)
    : fs.existsSync(sourceFile) ? fs.readFileSync(sourceFile, "utf8").trim() : null;
  const latest = haveTemplates() ? Number(VERSION) : harnessVersionAt(source);
  if (!latest || latest <= have) return null;
  const since = Object.keys(VERSION_NOTES).map(Number).filter((v) => v > have && v <= latest).sort((a, b) => a - b).map((v) => VERSION_NOTES[v]);
  const missing = SHIPPED_HOOKS.filter((rel) => !fs.existsSync(path.join(root, rel)));
  const fix = `run factory update from the harness at ${path.dirname(path.dirname(source))}, or reopen the project in the app`;
  return {
    have: have || null,
    latest,
    source,
    since,
    missing,
    fix,
    message:
      (have ? `this project is on harness version ${have} and the harness is on ${latest}` : `this project has no ${PATHS.version}, so it predates version 1, and the harness is on ${latest}`) +
      (since.length ? `. Behind: ${since.join("; ")}` : "") +
      (missing.length ? `. Not on disk here: ${missing.join(", ")}` : "") +
      `. To catch up, ${fix}. The project keeps working meanwhile.`,
  };
}

/** Stop before a write when the project is on a newer version than this harness. An older
 *  harness has older skills, hooks and commands: its update sets the project back (audit H1). */
function refuseNewerProject(root) {
  const file = path.join(root, PATHS.version);
  const have = fs.existsSync(file) ? Number(fs.readFileSync(file, "utf8").trim()) || 0 : 0;
  if (have <= Number(VERSION)) return;
  fail("harness-older", `this project is on harness version ${have} and this harness is on version ${VERSION}. An older harness cannot change a newer project. Nothing is written. Use a newer harness, version ${have} or higher: update the harness or the app, then run the command again.`, {
    command: "run the command from a harness of the project's version or higher",
  });
}

const SHIM = `#!/bin/sh\nexec node "$(dirname "$0")/${PATHS.cli}" "$@"\n`;
// Every ./factory the harness ever wrote, byte for byte. Anything else - an edited shim, a
// script, a folder, a link - is the project's own, and init and uninstall leave it (audit C9).
const SHIMS = [SHIM, `#!/bin/sh\nexec node ${PATHS.cli} "$@"\n`];

function isShim(file) {
  try {
    return fs.lstatSync(file).isFile() && SHIMS.includes(fs.readFileSync(file, "utf8"));
  } catch {
    return false;
  }
}

// The CLI travels with the project: nothing is installed globally, so a project is
// self-contained and works on any machine with node.
function installCli(dir, keepTheirs = false) {
  fs.mkdirSync(path.join(dir, HOME), { recursive: true });
  fs.copyFileSync(fileURLToPath(import.meta.url), path.join(dir, PATHS.cli));
  fs.writeFileSync(path.join(dir, PATHS.version), VERSION + "\n");
  // Only the harness itself knows where it is. The copy inside a project leaves the record
  // as it found it.
  if (haveTemplates()) {
    fs.mkdirSync(path.join(dir, HOME, SOURCE_FILE[0]), { recursive: true });
    fs.writeFileSync(path.join(dir, HOME, ...SOURCE_FILE), fileURLToPath(import.meta.url) + "\n");
  }

  const shim = path.join(dir, "factory");
  const existed = fs.existsSync(shim);
  // A ./factory that is not a shim the harness wrote is the project's own file, and init
  // leaves it (audit C9). The CLI still runs as `node .factory/cli.mjs`.
  if (keepTheirs && existed && !isShim(shim)) return "theirs";
  fs.writeFileSync(shim, SHIM);
  fs.chmodSync(shim, 0o755);
  return existed;
}

/** Everything installCli writes, exactly as it writes it. A project is only current when
 *  all three are: a current CLI with no ./factory in front of it is still a project nobody
 *  can run a command in. */
function cliIsCurrent(root) {
  const is = (rel, text) => {
    const file = path.join(root, rel);
    return fs.existsSync(file) && fs.readFileSync(file, "utf8") === text;
  };
  // A ./factory of the project's own, a file or a folder, is never compared (audit UPD-M1).
  const shim = path.join(root, "factory");
  const own = fs.existsSync(shim) && !isShim(shim);
  return (
    is(PATHS.cli, fs.readFileSync(fileURLToPath(import.meta.url), "utf8")) &&
    is(PATHS.version, VERSION + "\n") &&
    (own || (is("factory", SHIM) &&
    // A shim that lost its exec bit reads as current and runs nothing.
    Boolean(fs.statSync(shim).mode & 0o111)))
  );
}

// Every command ends by saying where things live. An agent that has just been told
// to write a decision needs to know memory.md is not where it would guess.
function layout() {
  return {
    home: PATHS.home,
    tickets: `${PATHS.tickets}{${STATUSES.join(",")}}/`,
    milestones: PATHS.milestones,
    memory: PATHS.memory,
    brief: PATHS.brief,
    verify: PATHS.verify,
    artifacts: PATHS.artifacts,
    plans: PATHS.plans,
    agents: PATHS.agents,
    config: PATHS.config,
    targets: PATHS.targets,
  };
}

function cmdCreate(positional, flags) {
  const target = positional[0];
  if (!target) fail("bad-args", "factory create needs a directory");

  const dir = path.resolve(target);
  if (fs.existsSync(dir) && fs.readdirSync(dir).length > 0) {
    fail("target-not-empty", `${dir} already exists and is not empty`);
  }

  wantedSkills(flags);
  const hostNames = wantedHosts(null, flags);
  const template = path.join(templateRoot());
  // The scratch state of a session that ran inside the template never ships (audit UPD-L1).
  const scratch = path.join(template, HOME, "state") + path.sep;
  fs.cpSync(template, dir, { recursive: true, filter: (from) => !from.startsWith(scratch) || path.basename(from) === ".gitkeep" });
  makeTree(dir);
  declareTemplate(dir);
  dropUnwanted(dir, flags);
  pruneHosts(dir, hostNames);

  // Shipped without the dot so npm cannot rename it to .npmignore on publish.
  const shipped = path.join(dir, "gitignore");
  if (fs.existsSync(shipped)) fs.renameSync(shipped, path.join(dir, ".gitignore"));

  installCli(dir);

  const created = [];
  const walk = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name !== ".gitkeep") created.push(path.relative(dir, full));
    }
  };

  linkClaudeToAgents(dir);
  // .agents/skills is where Codex and other tools read skills: a link, never removed by a host choice.
  const codexSkills = linkCodexSkills(dir);
  const codexNote = codexSkillsNote(dir, codexSkills);
  refreshTemplateSupport(dir);
  rememberMarketingAgreement(dir);
  walk(dir);
  if (!created.includes("CLAUDE.md")) created.push("CLAUDE.md");

  // A brand new directory is not a repository yet, so the commit-msg hook is shipped but
  // unreachable until git exists here and is pointed at it. Say so rather than leave a hook
  // that silently never runs.
  const gitHooks = enableGitHooks(dir);

  out(
    { status: "ok", command: "create", template: ACTIVE_TEMPLATE, project: dir, files: created, gitHooks, codexSkills, layout: layout(),
      ...(codexNote ? { codexSkillsNote: codexNote } : {}) },
    `created ${dir}\n\n${created.map((f) => "  " + f).join("\n")}\n\n` +
      (codexNote ? `warning: ${codexNote}\n\n` : "") +
      `the harness lives in ${PATHS.home} - tickets, milestones, and memory.md are all in there\n\n` +
      (gitHooks === "pending"
        ? `the board commits itself once this is a git repo:\n  cd ${target} && ${HOOKS_PATH_HINT}\n\n`
        : "") +
      (ACTIVE_TEMPLATE === "marketing" ? "next: open this folder with your agent and ask it to run marketing-setup" : `next: cd ${target} && ./factory next`),
  );
}


// Claude Code loads CLAUDE.md and never AGENTS.md, so a project with only AGENTS.md hands
// its working agreement to Codex and every other agent, and nothing at all to Claude. One
// documented line closes that: CLAUDE.md imports AGENTS.md, which stays the single copy.
// https://code.claude.com/docs/en/memory
// Where the working agreement ended up. A project with no AGENTS.md gets the harness's
// own at the root, which is what Codex and the rest read. A project that already has one
// keeps it, and the harness agreement sits beside the board instead.
function agreementPath(dir) {
  return fs.existsSync(path.join(dir, "AGENTS.md")) &&
    !fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8").includes("## The factory CLI")
    ? `${HOME}/working-agreement.md`
    : "AGENTS.md";
}

function linkClaudeToAgents(dir) {
  const target = agreementPath(dir);
  const file = path.join(dir, "CLAUDE.md");
  const line = `@${target}`;
  if (!fs.existsSync(file)) {
    fs.writeFileSync(
      file,
      `${line}\n\n<!-- The working agreement lives in ${target} so every agent reads the same one.\n     Claude-specific notes can go below this line. -->\n`,
    );
    return "written";
  }
  const existing = fs.readFileSync(file, "utf8");
  // An import inside backticks is literal, so a mention does not count as a link.
  if (existing.split("\n").some((l) => l.trim() === line)) return "already linked";
  fs.writeFileSync(file, `${existing.trimEnd()}\n\n## The working agreement\n\n${line}\n`);
  return "appended";
}

/** A project that already has an AGENTS.md keeps it untouched, so the harness agreement
 *  goes beside the board and both files point at each other: Claude reaches it through the
 *  import, and every other agent reaches it through one appended line. */
function placeAgreement(dir) {
  const theirs = path.join(dir, "AGENTS.md");
  if (agreementPath(dir) === "AGENTS.md") return null;
  const beside = path.join(dir, HOME, "working-agreement.md");
  if (!fs.existsSync(beside)) {
    fs.mkdirSync(path.dirname(beside), { recursive: true });
    fs.writeFileSync(beside, besideImport(fs.readFileSync(path.join(templateRoot(), "AGENTS.md"), "utf8")));
  }
  const pointer = `Working with the board and the harness: read \`${HOME}/working-agreement.md\`.`;
  const existing = fs.readFileSync(theirs, "utf8");
  if (!existing.includes(pointer)) {
    fs.writeFileSync(theirs, `${existing.trimEnd()}\n\n${pointer}\n`);
  }
  return `${HOME}/working-agreement.md`;
}


/** The templates a project's files can be compared with. From inside a project there are no
 *  templates beside the CLI, but the harness it came from is recorded in state/source, and
 *  its template is the one to compare with. */
function shippedTemplates(dir) {
  const sourceFile = path.join(dir, HOME, ...SOURCE_FILE);
  const source = fs.existsSync(sourceFile) ? path.dirname(path.dirname(fs.readFileSync(sourceFile, "utf8").trim())) : null;
  return [templateRoot(), ...(source ? [path.join(source, "templates", "basic")] : [])].filter((t) => fs.existsSync(t));
}

// Take the harness back out. The point is a clean re-adopt: remove what the harness put
// there so `init` can put a current one back, and leave everything the project owns.
//
// This deletes the board and memory.md, which are real work, so it refuses to run without
// --force and prints the list first. What it refuses to touch matters more than what it
// removes: a file the project wrote is never a file the harness gets to delete.
function cmdUninstall(positional, flags) {
  const dir = path.resolve(positional[0] || flags.project || process.cwd());
  if (!fs.existsSync(path.join(dir, HOME))) {
    fail("not-a-project", `${dir} has no harness to remove`);
  }
  setFactoryPrefix(dir);

  const ours = [];
  const kept = [];

  const add = (rel) => {
    if (fs.existsSync(path.join(dir, rel))) ours.push(rel);
  };
  add(HOME);
  // Only a shim the harness wrote: init leaves an edited shim, a script or a folder of the
  // project's own under this name, so uninstall does too (audit C3, C10).
  if (isShim(path.join(dir, "factory"))) ours.push("factory");
  else if (fs.existsSync(path.join(dir, "factory"))) kept.push("factory (yours)");
  const templates = shippedTemplates(dir);
  // Named outright, so a copy of the CLI with no templates beside it still takes the stop
  // hook back out rather than leaving one pointed at a deleted board. Every other hook the
  // template ships, by name, from each folder hooks live in. .factory/hooks/ and
  // .factory/agents/ go with HOME above; only the names outside it need listing. A file
  // under one of these names is ours only while it holds what the harness shipped: a hook
  // the user wrote or edited stays (audit C3, C4). Codex's hooks.json is JSON with the
  // user's hooks beside ours, so our entries come out of it like settings.json below.
  const hookFiles = [".claude/hooks/keep-going.mjs"];
  for (const { rel, keep } of HOOK_DIRS) {
    if (rel.startsWith(HOME + "/")) continue;
    for (const name of shippedHookNames(rel, keep)) if (!hookFiles.includes(`${rel}/${name}`)) hookFiles.push(`${rel}/${name}`);
  }
  const stripHost = [];
  for (const rel of hookFiles) {
    const file = path.join(dir, rel);
    if (!fs.existsSync(file)) continue;
    const bytes = fs.readFileSync(file);
    if (PRIOR_HOOK_HASHES.includes(sha256(bytes)) || templates.some((t) => fs.existsSync(path.join(t, rel)) && bytes.equals(fs.readFileSync(path.join(t, rel))))) ours.push(rel);
    else if (HOST_HOOK_FILES.includes(rel) && stripHostHooks(dir, rel, true) !== null) {
      stripHost.push(rel);
      kept.push(`${rel} (yours - our hook entries are removed)`);
    }
    else kept.push(`${rel} (yours or edited)`);
  }
  // An output style is the harness's the same way a hook is - it is how the agent speaks,
  // and the agreement is what asked for it. A style the project wrote itself is not here:
  // only the names the template ships are removed.
  for (const t of templates) {
    const shippedStyles = path.join(t, ".claude", "output-styles");
    for (const name of fs.existsSync(shippedStyles) ? fs.readdirSync(shippedStyles) : [])
      if (!ours.includes(`.claude/output-styles/${name}`)) add(`.claude/output-styles/${name}`);
  }
  // settings.json is the one file here a project plausibly wrote itself, and init leaves
  // theirs alone when it finds one. Matching the template's byte for byte is what makes it
  // ours to take back.
  const settings = ".claude/settings.json";
  const same = (rel) => {
    const theirs = path.join(dir, rel);
    return fs.existsSync(theirs) && templates.some((t) => fs.existsSync(path.join(t, rel)) && fs.readFileSync(path.join(t, rel), "utf8") === fs.readFileSync(theirs, "utf8"));
  };
  // A settings.json the project wrote is theirs, but init merges the harness's hook and
  // output style into it. Leaving those behind points Claude Code at a hook script this
  // command is about to delete, so the entries come out and the rest stays.
  let stripSettings = false;
  // A subagent the template ships is ours while it holds the shipped words. An edited one, or
  // one the project wrote under its own name, stays.
  for (const name of new Set(templates.flatMap((t) => fs.existsSync(path.join(t, ".claude", "agents")) ? fs.readdirSync(path.join(t, ".claude", "agents")) : []))) {
    const rel = `.claude/agents/${name}`;
    if (same(rel) || (fs.existsSync(path.join(dir, rel)) && SHIPPED_AGENT_HASHES.includes(sha256(fs.readFileSync(path.join(dir, rel)))))) ours.push(rel);
    else if (fs.existsSync(path.join(dir, rel))) kept.push(`${rel} (yours or edited)`);
  }
  // Only the link the harness made. The rest of .agents/ is never the harness's.
  const codexAt = codexSkillsAt(dir);
  if (codexAt?.kind === "ours") ours.push(CODEX_SKILLS);
  else if (codexAt) kept.push(`${CODEX_SKILLS} (yours)`);
  if (same(OPENCODE_CONFIG)) ours.push(OPENCODE_CONFIG);
  else if (fs.existsSync(path.join(dir, OPENCODE_CONFIG))) kept.push(`${OPENCODE_CONFIG} (yours - our plugin entry is removed)`);
  if (same(settings)) ours.push(settings);
  else if (fs.existsSync(path.join(dir, settings))) {
    stripSettings = settingsHasOurs(dir);
    kept.push(`${settings} (yours${stripSettings ? " - our hook entries and output style are removed" : ""})`);
  }
  // Ownership is stamped in each skill's own frontmatter, so this answers the same way
  // whether it runs from the harness or from the copy inside a project.
  for (const skill of fs.existsSync(path.join(dir, ".claude", "skills"))
    ? fs.readdirSync(path.join(dir, ".claude", "skills"))
    : []) {
    if (readSkill(skillsDir(dir), skill)?.ours) ours.push(`.claude/skills/${skill}`);
    else kept.push(`.claude/skills/${skill}`);
  }

  // AGENTS.md and CLAUDE.md are only ours when we wrote every word of them. An agreement
  // counts as ours only when its body matches one the harness shipped; an edited one, or one
  // nothing here can compare, stays whole (audit C5).
  const agents = path.join(dir, "AGENTS.md");
  if (fs.existsSync(agents)) {
    const body = strippedAgreement(fs.readFileSync(agents, "utf8"));
    const shippedFiles = templates.map((t) => path.join(t, "AGENTS.md"));
    const record = path.join(dir, HOME, "template-agreement");
    const shipped =
      shippedFiles.some((f) => fs.existsSync(f) && body === strippedAgreement(fs.readFileSync(f, "utf8"))) ||
      PRIOR_AGREEMENT_HASHES.includes(sha256(body)) ||
      (fs.existsSync(record) && fs.readFileSync(record, "utf8").trim() === sha256(body));
    if (shipped) ours.push("AGENTS.md");
    else kept.push("AGENTS.md (yours or edited - the pointer line is removed, the rest stays)");
  }
  const claude = path.join(dir, "CLAUDE.md");
  if (fs.existsSync(claude)) {
    // What linkClaudeToAgents writes: the import and its comment. Anything else is theirs.
    const rest = fs
      .readFileSync(claude, "utf8")
      .replace(/<!-- The working agreement lives in \S+ so every agent reads the same one\.\n\s*Claude-specific notes can go below this line\. -->/, "")
      .replace(/^@(AGENTS\.md|\.factory\/working-agreement\.md)[ \t]*$/m, "");
    if (!rest.trim()) ours.push("CLAUDE.md");
    else kept.push("CLAUDE.md (yours - the import line is removed, the rest stays)");
  }
  // The user's own logins live inside .factory and go with it, so they are named first.
  const credentials = fs.existsSync(path.join(dir, PATHS.credentials)) ? PATHS.credentials : null;

  const loginsLine = credentials ? `${credentials} holds your logins and goes with ${PATHS.home} - copy it out first if you need it\n\n` : "";
  if (!flags.force) {
    out(
      { status: "refused", command: "uninstall", project: dir, wouldRemove: ours, wouldKeep: kept,
        ...(credentials ? { credentials } : {}), hint: `${FACTORY} uninstall --force` },
      `this would remove from ${dir}\n\n${ours.map((f) => "  " + f).join("\n")}\n\n` +
        (kept.length ? `left alone:\n${kept.map((f) => "  " + f).join("\n")}\n\n` : "") +
        loginsLine +
        "the board, memory.md and any artifacts go with it\n\nrun again with --force to do it",
    );
    return;
  }

  // Said before anything goes, while there is still a file to copy out.
  if (!JSON_MODE) process.stdout.write(loginsLine);

  // Before .factory goes: its state/source names the template these compare with.
  for (const rel of stripHost) {
    if (stripHostHooks(dir, rel) !== "removed") continue;
    ours.push(rel);
    kept.splice(kept.findIndex((k) => k.startsWith(rel)), 1);
  }
  if (stripSettings && stripOurSettings(dir) === "removed") {
    ours.push(settings);
    kept.splice(kept.findIndex((k) => k.startsWith(settings)), 1);
  }
  if (!ours.includes(OPENCODE_CONFIG) && stripOpenCodeConfig(dir) === "removed") {
    ours.push(OPENCODE_CONFIG);
    kept.splice(kept.findIndex((k) => k.startsWith(OPENCODE_CONFIG)), 1);
  }
  for (const rel of ours) fs.rmSync(path.join(dir, rel), { recursive: true, force: true });

  // Strip our lines out of files that are theirs, so nothing dangles.
  for (const [file, pattern] of [
    [agents, /\n*Working with the board and the harness: read `[^`]+`\.\n*/],
    [claude, /\n*(## The working agreement\n+)?@(AGENTS\.md|\.factory\/working-agreement\.md)\n*/],
  ]) {
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    const stripped = text.replace(pattern, "\n");
    if (stripped !== text) fs.writeFileSync(file, stripped.trimEnd() + "\n");
  }

  // The hooks are gone, so the setting that points git at them is a setting pointing at
  // nothing. Only ours is unset: a hooksPath naming any other folder was never ours to set.
  disableGitHooks(dir);

  const emptied = [".githooks", ".codex", ".cursor", ".opencode/plugins", ".opencode", ".claude/skills", ".claude/hooks", ".claude/output-styles", ".claude/agents", ".claude", ".agents"];
  for (const rel of emptied) {
    const full = path.join(dir, rel);
    try {
      if (fs.readdirSync(full).length === 0) fs.rmdirSync(full);
    } catch {}
  }

  out(
    { status: "ok", command: "uninstall", project: dir, removed: ours, kept, ...(credentials ? { credentials } : {}) },
    `removed the harness from ${dir}\n\n${ours.map((f) => "  " + f).join("\n")}\n\n` +
      "run factory init here to put a current one back",
  );
}

// The CLI and the skills are both vendored on the day a project is adopted and nothing
// refreshed them, so a project kept whatever commands and whatever skill text existed then -
// a skill fix shipped in the templates never reached a project that already existed. This is
// the refresh for both. The board and memory are the project's own work and are never touched.
//
// Only skills the project already has are rewritten: an optional skill left off stays off,
// and a skill the project wrote itself is not the harness's to rewrite.
const NO_TEMPLATES = `skills, subagents, hooks, output styles, settings and the agreement were left alone: ${PATHS.cli} has no copy of them to refresh from - run factory update from the harness, or use the app`;
// The surfaces that note covers, by their key in `surfaces`.
const NOT_REFRESHED = ["skills", "agents", "hooks", "outputStyles", "settings", "agreement"];

function sha256(bytes) {
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

// <generated by scripts/shipped-hashes.mjs - do not edit>
// Each version of each shipped hook, subagent and agreement (skills region stripped), from the
// git history of the templates and from the templates on disk.
const SHIPPED_HOOK_HASHES = [
  "072f46e7ce062841f44f739d9f4aa571cf4b95ad847eb17f83288cbde6a5ce54", // .claude/hooks/keep-going.mjs
  "46f5a61a2843e71c0da567a5a45f8a5ab2f092fbdf50ce5cb5a6307af40ecd8d", // .claude/hooks/keep-going.mjs
  "86c78aedb00682e6e450198a59592e0f600a3275d0030f5caa1458e4cb000018", // .claude/hooks/keep-going.mjs
  "9e73c168cdd32949e84636f49aa31a76c209ee87b28db3c6c98a7b81dfb8b9b7", // .claude/hooks/keep-going.mjs
  "c1b93ba6cddea6b49ff63a9c5e962f7d71747dbb4c3f58023315d8a8a7b3daeb", // .claude/hooks/keep-going.mjs
  "d88112cc8eff3de2c2fd9b9a35cf37605e13e0ce8803ed4da4302530fabe6a75", // .claude/hooks/keep-going.mjs
  "f5821ede866905afc095e3841daa6fc9f594bee84015b24204d014ff525fbac5", // .claude/hooks/keep-going.mjs
  "0352eefac7d8bc4760fe978ecd1645a1b175736f153dab8748a4fd82f575a84e", // .codex/hooks.json
  "2d8267cb1a551b4c338283913584efd4fe6b6cc623ef0822b90c433acea72c05", // .codex/hooks.json
  "88f6dfda5de54b9760ded0de2175886fa71af8c4bfd7fc894d342666c150d3a2", // .codex/hooks.json
  "e6f2090893f9b4356d468933188c60361aee723c0b810aa64fb33ecd5710c654", // .cursor/hooks.json
  "02032fe47ba069c474a20f1313f454765a040341f99b5a997fdb4b01a731f080", // .factory/hooks/board-commit.mjs
  "0b45029f4a0997b08a4dc8052e6d7327fa73afbb762b616f00b2ec9e32638ce8", // .factory/hooks/board-commit.mjs
  "1fccae60bd4e558b48f661005b658607e41842f3f27066296977b25005471399", // .factory/hooks/board-commit.mjs
  "83915bbd6a9a251fb9a5dc47e67b398691c3336ea4372d81263b9de381c46a54", // .factory/hooks/board-commit.mjs
  "bb7e814e5d31214c73ebdece06d481157e85d6be61fa96e4b17d9c3ccbd06f33", // .factory/hooks/board-commit.mjs
  "c980ad3c7fab9b71c997d114e6a253f4ffca47fbfdee94d9807af75e0c69e9a8", // .factory/hooks/board-commit.mjs
  "f0bce9958ac997ef66efce68789cad2406986498ea38cfd3c4f68463172e0479", // .factory/hooks/board-commit.mjs
  "fda1ac395f0a4133c06c7d877faf47dc7bffc08d9df79fbb87a4ea33450f29d0", // .factory/hooks/board-commit.mjs
  "0556b3469bf4efd08c0416ad9bf75845fefe0be352528b3716be8762c84efd13", // .factory/hooks/claude.mjs
  "908d758b9957e34f3cbe6025e6e583891f0874a3de4f6fe75982a7c8fe75f901", // .factory/hooks/claude.mjs
  "93e6388bd5ca9237ec0d7681325a537f315f5ffded6bebb019fab522f0960ce0", // .factory/hooks/claude.mjs
  "94a2d7918fc072a56641910cdc799569676eda6936b48f2ed25247ae67fbc705", // .factory/hooks/claude.mjs
  "962f9431c34a5b268bbbfd7ad448ee1ec41a9f6264180e3f9759e30c9712eff6", // .factory/hooks/claude.mjs
  "9ca4557ba27e5406696c8f7bcbe5af950e89753fafb9707aa6927b7f83a89fc5", // .factory/hooks/claude.mjs
  "d2ddca4bbe4ff09b7c13738f58e62f6ec3ffb07cee32b1dcf43af3758a9fa94e", // .factory/hooks/claude.mjs
  "e6e8576390fd7884333c850db6b40ec79ae2a12a641db62e04ec28c7d05b5882", // .factory/hooks/claude.mjs
  "ea113c22cbe7c6f913d0e462b72e3a6bba160c1a0d52cb321e5e158129510946", // .factory/hooks/claude.mjs
  "fa1a0b5b59d14fbb0e50886c96846f2f00500437414797ca91b42a7cec97ea62", // .factory/hooks/claude.mjs
  "0319b718a4cb50b6a46cd7faebf9c7f0cd962c52a53b58fc85f21b7910d5bd44", // .factory/hooks/cloud-guard.mjs
  "1d9d6bfc343d7ca925bb3ea83e9a8471e6c21a93befa58728ddca1884d0940f5", // .factory/hooks/cloud-guard.mjs
  "2437aa1b2891003291373c1d00522d947107abbe335c274a2d3cd66fffe2d1b9", // .factory/hooks/cloud-guard.mjs
  "42c6c1267ec6fc6783969a80045613c1f3dd8199f342af266763b1eba79a8d6a", // .factory/hooks/cloud-guard.mjs
  "4f54d89c129a61b762057b89d01115dac5eaaf3ca06ba59559ff979a4f754db3", // .factory/hooks/cloud-guard.mjs
  "570c5343f4221c21e0d4a32f191a3b30edef7dd7429e1e2213b2f0c810539883", // .factory/hooks/cloud-guard.mjs
  "f992105e833f57bf7021f4df9533b6994823b7a7e0c6debbec8492a3f77d45bf", // .factory/hooks/cloud-guard.mjs
  "d37d657382684bd8d54f93a309abf3277778b6de03861235fc62ed5449de554b", // .factory/hooks/cloud-question.mjs
  "3375cc44cd341354ff91b295c57f8e1f021f4d60c11d1ab4f2aa3f48021b1b90", // .factory/hooks/codex.mjs
  "38dea70c13cb7074a5d058767af8b7539a2f8791dfe5bbba94f7a4aa02a31dff", // .factory/hooks/codex.mjs
  "3e836db11279369210aa96e32bd6bbfa0f3d8a1046954da61eccf495a4bd18e5", // .factory/hooks/codex.mjs
  "8704cb98748c7b2b72a000cefdda8bbd825ab61fd29936ce09ef6d830f87c902", // .factory/hooks/codex.mjs
  "b6670050e62f5d6aac56192185bb0f87e4bef587ac7c4cbbb24038c4303da308", // .factory/hooks/codex.mjs
  "bdafce8c1b992a029bde6aa4c852259a21104f60440ce6ca4e005150fc1659ab", // .factory/hooks/codex.mjs
  "d1bb6ac1f11e4e53d0ce0fc1ec77e91305d6a6845b8e541300d4c91c44a3f95d", // .factory/hooks/codex.mjs
  "d332e79db6cc041b69b4c0c4aaed9eec6d870752e9d5110f5eb1cf8ec5393d2d", // .factory/hooks/codex.mjs
  "e1299d133302a4d61ef95bcf48de09496d2638206c2b6d797a4eb294cb527bd6", // .factory/hooks/codex.mjs
  "08a525c4ef6ac66e73883ed4c747c62e43827110457263cf5f2bd389d36bc760", // .factory/hooks/context-recovery.mjs
  "5848d72459f0c628fa926bea8883921a5e77d04e4efa9f0a23354f82e5d708ed", // .factory/hooks/context-recovery.mjs
  "87f2503d1d12a78c61bf69674b582d623af0c76ea22e98ac20d7f3380d8af2ff", // .factory/hooks/context-recovery.mjs
  "ca7b988867db8a87485055d0c6b1dc7aafa25b6c2a8ae5e1c2df2645948be1d3", // .factory/hooks/context-recovery.mjs
  "d487d8f41e0eeabe402a85a72b9d445fcc4084ddb8451dcbd83ec695ac9fbb45", // .factory/hooks/context-recovery.mjs
  "44e6df9b34c8d1c6ba38c4ea9e64f2e2cf9974d3f423394aae966fba8fa0222b", // .factory/hooks/cursor.mjs
  "66cc282b025b1edf96f4401330ed38cb6295f8c0c446b1acbe2757b5221232a4", // .factory/hooks/cursor.mjs
  "99f31749a8ae47643403045869d05a37101268baa1bcc0a0f537c6a720aad222", // .factory/hooks/cursor.mjs
  "f7941d1fd9ed2f30e15726de7dab81cdc191ae49c7780aca5e20b6fd76489637", // .factory/hooks/cursor.mjs
  "1a7a0ea033cc647d47f099a2732065045a1f267ad55ca5f9b59f07f33234cf0a", // .factory/hooks/engine.mjs
  "1e0d8302a6fb8cddf83f2532f2bf23c1a164de32ddacf7ef0690726d8cce91e5", // .factory/hooks/engine.mjs
  "1ee2d0ee96e05e008b40d20f8f8d893acfd951b198f5919277a5b04af6399d09", // .factory/hooks/engine.mjs
  "289bb4097e10ee7631f9864ed819752b3be67bb108a264236502d3bb99218c5c", // .factory/hooks/engine.mjs
  "295b309027ff7be78f6a7753aa009cebbb15d19c6af7415524a3088e95f4616c", // .factory/hooks/engine.mjs
  "2b8b10549379e593cbf7a0b1020c12142d9ec7c797dd0b8eb4bfbaa2db606c5e", // .factory/hooks/engine.mjs
  "4fc18069ebcc736f2f5b3a7767b1e2f632a70fc0da9e36d70aeda5bf2a435a8f", // .factory/hooks/engine.mjs
  "60194e71c7801ce6ef7daba1ef0e3045255140b0b1ae1e8c3d5b30215daa4508", // .factory/hooks/engine.mjs
  "605a114f5b33baa658d502187eb160f45062df6f85195204d7925af4b2397cfd", // .factory/hooks/engine.mjs
  "831b60c6ffbbd3bdf01c3c2055b974af2f9815c1c0fb2310dd1579f4d00b8f30", // .factory/hooks/engine.mjs
  "84fe943c2969f317aca997cdbed398946e005b4f7dc90a7c84321aafcdecdb27", // .factory/hooks/engine.mjs
  "921d87886a45b41bd342d30e09da02a447dd5461afd3c40408556027258ff40a", // .factory/hooks/engine.mjs
  "996193c770b22b725d1b418d77bd4e3c832e814ec0b35e1249011b2a77ea4433", // .factory/hooks/engine.mjs
  "a48b455a3344cb7ce3553827679a013e9fb1ddfeb46a231d433c946b6e6f9587", // .factory/hooks/engine.mjs
  "b14dc033c49b7ee25adcf8515f3cfa620b8b056fa5494026f089be61a64be4a9", // .factory/hooks/engine.mjs
  "b6936ddcfbd4c291f775d19682817f3412c1fe5df85228650b4a8ce154cd2d6b", // .factory/hooks/engine.mjs
  "bb1a3966c766518afcc4c918a72f625e958b5eecac6989616849924cf1cb6d41", // .factory/hooks/engine.mjs
  "bd770acae4b9b644c2fd251e06b0684b8135b4d57627bb5e5d3cfa1186cdb562", // .factory/hooks/engine.mjs
  "cdddae08aded3c71010368b13879bbe40b2c120109e3488b47511fc9ccd5895d", // .factory/hooks/engine.mjs
  "d32395c657e8730f5ff60bad12d3550dce42dfccfc23a334f112d37a2bf5ad48", // .factory/hooks/engine.mjs
  "d48130c094e9849acaa5876fde667a85c57fbb6c9fabcbe2cbbcb3d796fb59a0", // .factory/hooks/engine.mjs
  "df6c7203d6b7fcf605bc051a30b00e62b1e20d0526e5151f246fbce3c913ba2c", // .factory/hooks/engine.mjs
  "e4a0c7597a6240b4f7c27358fcb8e268ea79fd890a5cc5d9f4a39724e6044ec8", // .factory/hooks/engine.mjs
  "f625d27461919c7260395e6826db59a962407f8b1785fea6758254c4b433a25d", // .factory/hooks/engine.mjs
  "ff85f78514002eeb57726511e2f4567d945a02dd650cffedeed45334b2bb9aa3", // .factory/hooks/engine.mjs
  "13bafc31fcd601e33e1d233b3048d3c1c1126f9b61a976ccbc80857868eeceb2", // .factory/hooks/verify-reminder.mjs
  "33dfd3c12360e1887c6472de8e621add221720ac78eb57daea64667c87809905", // .factory/hooks/verify-reminder.mjs
  "5cdcae180fde06162c5e02e1d665c2c787b65e92cf893bc9c8e74484192503c4", // .factory/hooks/verify-reminder.mjs
  "65d7712d3bf447c8d9c9969f68f2322f115a2593d69872fcd080ae4aa4ad8165", // .factory/hooks/verify-reminder.mjs
  "8a6f7c1990e05df92188a4103f07e7ab7b25d45442ce6f16c1a3a33ac5a9c86a", // .factory/hooks/verify-reminder.mjs
  "b398b198bbad885135837dc47e31cef143587b6ab5ad6cd0b3a119d00476d390", // .factory/hooks/verify-reminder.mjs
  "b00eff970751c43a958812775bea0e394e90ea726d510b98c5c459743fd86988", // .githooks/commit-msg
  "ea19697ce4fc6831dee7a0f7f1ee2666534a8bb335639ac4a483861c8f724294", // .githooks/commit-msg
  "6330cae927ef5ac8bdbc063f87728cc34970ca3e1638bfc535cd5c57b897dfa8", // .githooks/pre-commit
  "cf90ec67b85843e65fa9a08421fdd95abbb3fbd23de90517b9cfa6b6495e1ada", // .githooks/pre-commit
  "5603060ae64d03083bb9faa0e63bf87547a8b457fbef9d82c406b9512c67c338", // .githooks/pre-push
  "73e93e7829dfc57b16baec0b7cc19bb0d09975dd0e97b3d35421cd34687ca568", // .githooks/pre-push
  "2b188d828b7b5fa717e16622ee2d29a14131b8f56f177cb9353c7b8576abd396", // .opencode/plugins/keep-going.js
  "30acb139ef80eb51c6fe1ac3149be3c2a72b8b49249da72542f41dfa22bc0c06", // .opencode/plugins/keep-going.js
  "726eecf474ccfd32d4058cc596a784a8339c7c2c374f2f2c0feaa6284a3e9198", // .opencode/plugins/keep-going.js
  "86a25bc173bbb6a97fd005e1c3f9cca6ad33e8fcb2a09803c748dafc3f218f46", // .opencode/plugins/keep-going.js
  "b9e89f27ff873f30ab9c0d885e190ddaa56c7453af20e425229822a61151cfc1", // .opencode/plugins/keep-going.js
];
const SHIPPED_AGENT_HASHES = [
  "87cf50c6e32f2eee83c1c013ade3d564361e351ea285ffd72b855ad2f1fd30a4", // .claude/agents/red-team-reviewer.md
];
const SHIPPED_AGREEMENT_HASHES = [
  "017a5ff5b019d6048c9d953b9e8eb76b1cadb87cef4715ee6c9b774d6e4e7ecf", // basic
  "04faa24ae17b775edcdb5fa4046c16f5328025e4b73b30ceec622c7163628a9b", // basic
  "06cd10478aeb0f782b5f9d3dba95c4af4fa1ed5af8b68f53ca09d43fc67cd44d", // basic
  "07f98389d1f39b79bcc3a951b64f5463cf38fbaed80dd7499c39f4117b2bf4ce", // basic
  "0d8a5965a68b1c367cb654ece2ee73c13487e803a799071367daefe13191e691", // basic
  "0f5c7688d8829efbc93b4c34e7f228040dd1c400f1169521482b3d6262bb80be", // basic
  "1150f051a84f3edc352dac14d3103d30776ee71e0f25e0b002c3b0c439efc360", // basic
  "122b561feeea87bf71725706df338260d8dda82e9fea78e268b1a2f46737b630", // basic
  "2248490b1c8bdbfe859deb2f125bfdede067f7e078a90f986e0a27daf05d574f", // basic
  "246082fb5bb29d91da4c8fc7410842b5e553dc18e2a115ecaabc1cdac2752a32", // basic
  "24f2de6e0d09a0e7af2d98e7729aac6d68fedbd5afbd84e61abbf32a413eecc1", // basic
  "291c91b112b8b8051fdf718e67adb8955ed42ded764d5ceaba4a4626c4386107", // basic
  "2c65437ac039787282ed195f9e2bfbf462f5f5a81f0fe0b827811ddc34c8a965", // basic
  "333e99536151eb901332ab8cba4843302e1d2dc24eea82958bb1d5cfede9a549", // basic
  "339ffc942af04e256115ef92431f0a6216024d47089733930cdcbe19ced12b7d", // basic
  "375f0143188d662c3c530d04402cf8896879c8bd100e47305c6179fb79709cf9", // basic
  "405619c894da7caedd6fa2ae595bd6109cc1ad70f373115392157916db242e78", // basic
  "4b1ba0aad1103c395fad18e64dcf7d027973906ff5748f16db35c7684b3839a0", // basic
  "4e2e2dab24263e1a84ed36d357e79fd7426182e33c203e0d86a5b17f73480f75", // basic
  "58642cb1ad4b865957bd6eb1f92b2e26e5d3815c49c73958b6e63288e59f43a9", // basic
  "594c9e02a5ddf6149e5ea0de090c07742f360785437ce12548b4d2d0a1b713ca", // basic
  "5b0f995f9dfbe5f4fb34e1b2e6b0d5196b027d0152cea95c408b74f7472ac4c8", // basic
  "5d3b34f5b4b5fc6fb3162d4f062b1398d77447def7b70a421e7a7c52b01945b6", // basic
  "5e00ecc96fe4ccb384068f8a587f66fc8715b6774084c194e8299f8b0ca19673", // basic
  "639d2eb28ebaf1fe3a7bb13aece0ac0e8809367e70a4bb55f62a9b05a93b1991", // basic
  "64a0a8846d870e5af9aed8cdb5e4cea32bea6ae4d65b57d33c1c7952b83e2e2b", // basic
  "67cf91cd55ad07d13a7932c08e77cc1c1f1536cbc3fcfdc22b26aee11bdc760c", // basic
  "6b64955b94904202596f795dd09a7f2cf7ec9e7c5d16dd445696e58a0af23127", // basic
  "6d3eb3b54f73b9550379a3e6d95fa5b5980f280bfa4a77592b26462e53151392", // basic
  "77ddb3276aa76bd558c8c40f172b60ab0749c8cb1a044c389f7e15d65a8c6f49", // basic
  "79751f79fc080bf4a625f27f641b95dcb7dca7045c7bec0cbb438c7be5c89dd4", // basic
  "7e51683c09e11d49ec74d6c0dcaa7d72772c5b421a8434f67a0e37618e6b24d7", // basic
  "7f40201fb7ae83d72e6af3eaeae60c4f0cff127727933de2cb73c093f108c7de", // basic
  "8092a3c335ea6c91ee22246be19ab730f08db0bca709b6580a6fead5e2763a8c", // basic
  "83d87bcafc5e403aca13028b0c4e77f9df9debd8f3d77d186217e86a9c803e08", // basic
  "869558e094a289565c65a45b418e246fad9fc1166ebe0f21c068a537f8186f81", // basic
  "877bf371c8e89939383bd6e08fd9e8fca4a644d51506d4772448c382aca22b17", // basic
  "8b41bd1162b45bd5ccbfe4e233e8422f8ba9b63ed51d1cdcae2e347496e60fa7", // basic
  "8d4bf93efbc01b8b713672f9bcb401c18853570f2d1142927a2d050e24d79d67", // basic
  "8d8e6bef2b23013680e4830305763eed4915706963a6c448c4d574a8971ca8e4", // basic
  "904e14d1f7006f286f42beeab1f61dcc3b10103a97f10d41fd9ca26f3a9c262b", // basic
  "967e90b827675e4cc180f9d01518ea653b3f85521f7874cdd6c075ff89e1cba0", // basic
  "9b059a4f06f0c06ea98c68fe02b7f64c3c99d1c2d6d9033bc570d230f6017be1", // basic
  "9c75a61d9b454895cea779c838f382bf9e5dc444cd7ec0bc29ac6e3506520f70", // basic
  "a07c12d1d07bd1532817c0326760b755e6f0439def352ea3d2355f1c24a9bb9c", // basic
  "a48384a0989a4ee8bf011cd865081cda5a671fea2e7ccb4dda0c0f96c65e25c1", // basic
  "a68de4c4be72140eb600cb37d712ac355b221459122f30120745d256f95b24b3", // basic
  "a7c75af8dafe2ae9779fd6a06ce0c358472f8238dbe85ebed0137af8b74b00ed", // basic
  "a81c08d8ed26fd6288a14ef66d7c0d000293c80d8adb9fecd8d9dab47ac7d88a", // basic
  "a83aac3c7a81e90bf3e4a10e87f80ad24366062ca201aeff0547a70082004abb", // basic
  "aa38ea982bab142d937fbe4e7994189f90adcf6f132a4f4db816ccd739dbcd5e", // basic
  "abc6670318457f8da5aa167524318d344c40a04675ef8daeca027a716bda5da5", // basic
  "af29d0dd08c2f7b30565cd8336f44e1ff51a3458b5e5c9bfc784d5b1e6791d2f", // basic
  "ba1d72b759e3c0cec7a1499739a9c206bce5ac48254890c69f2cf10ec89f5a9a", // basic
  "c3e8bf7966fcbced40eb2745d3481fd741e6b88f36fda344afac52b5ba591309", // basic
  "c599f044fe873ecf9722785350e0bd30950c0f94c0017085d661f442784c6e67", // basic
  "c8c2b488fa6d3062f4efdae6fd72aa8e3d8b9780c4aea9743748259e1865a8ea", // basic
  "cc904d0f24f4f03002bba859183838e342ca6ee76158834c104c9e63a11ea3ca", // basic
  "cd1f26c946d7c3c4fe517f75503bcc61e0151f3bd724c0823fe084135ad48187", // basic
  "ce5b2f9fbddda9d5f2dff3e6229d5585ec622f399fe42224c7c81ab7fd1013ab", // basic
  "d786845ed6987b7605ea874b42083c1a6b58f8ca987347413961304f0d96f1f7", // basic
  "e1efba89b05ca18dc40145fd228995698787eeb224ad375124184e90006e84be", // basic
  "eee5e9c20e7efc21bb619cb3dafa0d073732502f0c62e63f17d9a4700ac11676", // basic
  "ef99456f26c4c96b35a399c149236cd8dfa1845fc6328acf003f5d6e1e4f3661", // basic
  "fd64cb39c03da0222df2f7cdaf6d8b78039edae64ba781c95b48a6b25152d8de", // basic
  "10dfceed2fdebaa6725a7c65a7e7177827c9206aaa239e9f5fc1522546e86e50", // marketing
  "1a0af7290dca4f198511b0a05129c89467a59f48859680530ede412159ae2ab5", // marketing
  "2ec5615f56745685b6de59bcfda331c2175af7853b0ed419fdee815ff1a786dd", // marketing
  "383e70f8be9faf02faf8dc1cdda0c0dfc45ce1d60448c5ab621934f0b07f0ae7", // marketing
  "4b3a563d544c7b31992e8ea06ab6fdbf6420934a33f1e0b382e808f630410fac", // marketing
  "4d66f7c85e9f2e6c9074e515d9c3153ad33d0ecc30dbf69645c89adcb7d2070d", // marketing
  "5a10b25b50da3e96934af6f0678a98beb0e1c6a698b933da41846bcff5c9258f", // marketing
  "67718a72d146b9873e5af39e7fa39ceae2543748fe61a1c699b85ac78b7cc3b3", // marketing
  "730c33505fd24093c391956a886e53f42b21a2347664cb3d3ef8451aa927ebc0", // marketing
  "765d5cd36fdf831f56af68bdc7da1ec3ae2d8fc2667ccd772aa6aa97b9efbe89", // marketing
  "7f049d96d993de3c62d8d57d83cd9cd8f3ec5eaa49ed26e3bbb89307524326f9", // marketing
  "8c3f77172a92a74daf7890900e2a51320c01298fcad1f37121c9c010d893af2e", // marketing
  "92e52af7cb72afa90963a44912f34d13a1415c9875124c83b1f925e61eaffa3c", // marketing
  "97c4c7c527487752de80cff2736d79879269fbd3c57bb2bff63585a3b275c121", // marketing
  "9944765aec68f14873870afd32b4c44379ec72883838f44f18d9f34ea84842b9", // marketing
  "a4e971e043e4f76d0ba2af30b91656f55fc9ab77183d8b178afc3f735e32a1e1", // marketing
  "a77817e4a61df79f337801a9e3007abe7f6df2dcb02e42564a10530d82a7d96d", // marketing
  "c150d7ffd9efc2aba0330ae01fd3042cb963fa4befde64a38539b117979c1e90", // marketing
  "c24bd4c89c88150923bc048d78f8729861bfd342025dc3cf1bf73cd7e7accd9d", // marketing
  "c863daf70b9ed36e52234a479a149b68a51004174ee553de4d900789aee777d9", // marketing
  "d65d2587cc0942a2efc0522a4fe47b36b373e08327dda2ff78aa2e9cfebb938b", // marketing
  "d82dfb3a310c06720336acf5690763415dd87cd13a0ad9815d9cfb305a17dcab", // marketing
  "ea8faa753b77775f72da564ff00b0826f6c6b5cbb429b1b534e140d74e1c378a", // marketing
  "ecca6e9b52e5e938d4f695128f5052338100326ea925e25d493a005fbb060560", // marketing
  "f24e4eba6dd562c3cb5bccb388d2d6a1b2abee5e9e461db39339b7e796660bad", // marketing
  "fb5a38d407ece6fe4d9c35144fcb1f0ace36e740e0bb1ca46494095e739e5aa5", // marketing
];
// Each non-blank line of each agreement version, as lineKey writes it.
const SHIPPED_AGREEMENT_LINES = [
  "000937a12ef5", "004b95b451e8", "00c13f1faa9a", "00d35c550e79", "010d4111368d", "016398c67852",
  "017378da834c", "017571b90d67", "017ce1a87459", "018a37cfa0c8", "0219d79fc956", "022adb205c7c",
  "023380a4dc6a", "0295c1c9b127", "02b1e3edf14b", "02db9a32805a", "02eb7058c482", "038d5c85981a",
  "03af4f002d1f", "04a8989a57ac", "0516d1aa6de4", "052f1046f2ea", "053f161722cf", "05fd1a38b84d",
  "061dbe15a58c", "06604f6958c4", "06623d071797", "066b425963c7", "06774721be52", "069c9e5f7e4d",
  "069e701d246c", "06cd57ae58ea", "06ed8fc3f1bc", "07392001ebf5", "0742a850ec60", "07a5c4d42eac",
  "07bfd1c4cba8", "07f445af7a65", "086909a7c65e", "08717c849c34", "08996a76525d", "08a4e8cd2f47",
  "08b0bb8daf9b", "08b9ee82f5dc", "09127585bdc0", "09dcec3685fb", "0a0635195048", "0a0c9cd73ddb",
  "0a458c7a222f", "0a47075cd469", "0a470b5fb347", "0a70c21580b9", "0add9aeff7e0", "0c47d1096eb6",
  "0cfb94b42c78", "0d3ea2dbdb55", "0d9f56b3eb29", "0da462b2d4df", "0e2efafdecbd", "0e8ff1a68979",
  "0f4a7af7687c", "0f550a6c19e0", "0f79bec49551", "0f8cad1af12b", "0f93d83d86f6", "0fd05b85433e",
  "100012fc9a45", "102f27a7750b", "10308bf9117e", "103bdfabf175", "103be7378994", "104bd0bc1bc2",
  "10573df624f8", "10cded5550ab", "111bd265e1f3", "119cc4ae7652", "11cbe17d7f6f", "1252fc1bc4cd",
  "125ccafc4f5e", "129f43ef6508", "12e0eecad06e", "1308d33b1bb0", "1351891d5985", "13723fb3f9f7",
  "137bfd7183fe", "13f16bc0e713", "147a01dc8ad9", "1492549c5468", "14dac1e3bf7d", "1567745c91fc",
  "1574b4af6b59", "158a08841571", "1618da78d5ac", "1630915b3857", "16372ab24312", "163b8dfd8fcb",
  "1640d3b6f7f8", "1688396d8b7d", "16d5cf78f49f", "16de9763907d", "171cc2216979", "178e96a4e02a",
  "17a6856d1e2e", "182154c8449b", "182fe4f3da6d", "18fa8493d63d", "19420a5fc51d", "195d1b0cfaf1",
  "19c61cfbf7b8", "19eb5627854a", "19ff43a3e282", "1a1728c801f5", "1a70283b149a", "1a9b9e904213",
  "1aec0be76c08", "1b01f2de33cd", "1b55c270ad16", "1b8976b77bc7", "1c435645d462", "1c4b4c57d430",
  "1c70d0d766e2", "1c961613d009", "1ca50efaf5a8", "1d322968da5d", "1d626b621818", "1e076119bc4b",
  "1e38c8f320bd", "1e5d60663879", "1e60a2222318", "1e639c2bac75", "1f723ca6fec6", "1f892836b41d",
  "1fa50c9e4a78", "1fd47a48f3da", "200170d079b4", "201b0d4823af", "203ba213de43", "20b2d6f08ca2",
  "20c4d9650176", "214f460d7e96", "21d9982a4e95", "2212c186ecd8", "2270e122092d", "22c499257757",
  "22c8a009b6b3", "22d9f4107506", "231739e95a46", "250787050e48", "25247689b427", "263ab8494ac0",
  "26412017d54b", "26613def45eb", "26ceca0bcfd0", "2705ed21cf20", "27110d95d274", "273592289d94",
  "274eb8ce6221", "276d7dccb414", "27d2fc081b4b", "27f4302b00de", "286d0b0d9c6a", "28b1d2bd6d05",
  "28ced4006b33", "290e73eef969", "2996964bfd91", "299ce2092012", "29c64c163fa0", "29cefd6d863d",
  "29f166bdc706", "2ac9ed6ca608", "2ad7bf40ae59", "2af3ab290334", "2b1b1570e82f", "2b5142e00d63",
  "2b5cea34c656", "2b70652b15c3", "2be86c95e411", "2c75637e23e7", "2d40da3289bf", "2dbcd512e341",
  "2e957b81483c", "2ebdb27a0fb3", "2ed5bb6cdcad", "2f1257147a0a", "2f6cbac7aaf0", "2f791d48fa5e",
  "2fa950609d6e", "2fb773ec693c", "2fc36904441d", "3006ed5681b7", "309ff1255ea5", "30a4772b1ceb",
  "30bb7ee3da5b", "30bbee4c1fb9", "30c7ee2ea341", "3119490fedce", "314a283090a3", "31a54244b090",
  "31bbb3f77fb8", "32025ce1897a", "320cfb26a66b", "32461c51167d", "3262f71bd3cb", "327b573ef100",
  "32a8e4105a3d", "32e763fa6e00", "3306598d72aa", "3312ae4018b5", "336df39b182a", "33c23e68c076",
  "33f7512d26ed", "349dd8a5ae15", "3540a2e1d3af", "35afa0867c83", "35bf276abd22", "35e3c83bbebd",
  "35eb4a7e17e7", "36f8d1bf9fa4", "378eae3a10f5", "37aa88f371b5", "37bede49c5ba", "37c2efa2fc8b",
  "37f450494a8e", "3863391941b2", "387615c72f8f", "388575c0503a", "38dc870f533c", "396e02937487",
  "398310461c69", "3a1004523950", "3aee4ee51625", "3b6ad996d469", "3bc84f7653bc", "3befbfd56e53",
  "3befed8c86ba", "3c49e6dd317a", "3cb9773519a3", "3d9f492eb45e", "3da21d1116cc", "3da3d6cbfce1",
  "3ddbdfba14de", "3e008c1173fc", "3e1d02c8da11", "3e21dcc28b66", "3e7500d7d786", "3eb5228977e5",
  "3ec1b262a2be", "3f460fcefe84", "3f76840cffac", "408939834968", "409bfbde6b2b", "41183f16acc1",
  "41230308174e", "4205124c97a0", "420e9b5a2886", "4267b732ae4f", "42ca0eee7d5b", "42eedc3cef11",
  "42f423c9492b", "439cd4f704f2", "442a656b44ab", "4448cc5995a1", "444d12259822", "446e67cce0a4",
  "4478959e6f9c", "449c48de3952", "44e679bb5a32", "4535553576e1", "45459c0945dd", "4597158c6ee6",
  "45cfde32ede4", "46a4a8d65e69", "46b4b8950f37", "46e4cca7d70b", "46f7b11836aa", "4708affb2a97",
  "47dd403b295f", "47efa2d3c457", "488f437f115c", "489e7053b63c", "48e27e80417c", "48e649901d1b",
  "49065325ade5", "49107a7de65b", "49351ecbbaf9", "49691191b2e0", "4973d7445f56", "49885e09924b",
  "4a117c3cefba", "4a3af51ea5e9", "4a63d1621b1e", "4a79f7031284", "4a9333a07a44", "4ab6b87da575",
  "4b886229c3bb", "4bb6cc3dcd21", "4be1247f5e9f", "4c755db8f1fb", "4c7c7083c526", "4c894b9ce413",
  "4cf1d2127e37", "4d35f2616768", "4dae949ccfe8", "4e8774561a7d", "4ed88df38b9c", "4f233e714315",
  "4f9df3196791", "4fea7aa3ab24", "502cd03c2759", "50a254ff4205", "50c055f19d7b", "514284a5c749",
  "51b55436c4ce", "51f0e4b3954c", "52273061c023", "5231de6b935c", "524b0896f399", "52a009225e33",
  "536691597cd5", "54b24376ee17", "54cb547f7113", "54ef78fdeefc", "557a5784825b", "557dde286df5",
  "55a1d829ffcf", "562081e90ea8", "563eca720163", "569a67f5fb03", "56ba313a9217", "575a9fc439b2",
  "57b25a6606ef", "57e9680c9b42", "580d4ca93b5e", "58381c9ac038", "585ac3dab4ce", "585b13441c47",
  "58aa89f73000", "58eb1abed046", "5904f337a98c", "590eb91ebc9d", "5916e13cb1ca", "598335250e11",
  "59dbc4f4bf4f", "5a076e047b78", "5a122b73578b", "5a7ef0280d90", "5ad2da63b7d2", "5b126ad23bcf",
  "5bab3679ef27", "5bb33c04075e", "5c12cef16050", "5c3e156e908e", "5c5ca17cdda3", "5c733789efb6",
  "5d23813cc4da", "5d41acbbc89f", "5d44e2334ab8", "5d661f13f5c9", "5d73f1558b44", "5d78c691f05f",
  "5db52ac8e21a", "5ddc5d175bc6", "5e170e8405ca", "5e44322cb6fd", "5e52d1556662", "5f49d0143bd1",
  "5f7b2fc69091", "5fc121a74d6d", "5fdcfe7b04a5", "60269f0674f3", "607c2e689f0c", "60cfde6b5b14",
  "60f730bc46b3", "610a6a74739e", "610d568cc9b6", "615db1e9f441", "61e06e3ae86b", "61e98a40e291",
  "626aed294d65", "6314876b71b0", "63a853665623", "63d3e0c126dd", "64276567e3f3", "643241e0fa66",
  "645b253cff2b", "645dddc3ad40", "64f327ce1242", "650a45aca300", "65223164a5a7", "6556725fd52d",
  "65800ace6f14", "65826f9de27c", "65cc3f493cd4", "65d6246f850d", "662f087d4939", "66415173fd24",
  "666ae7354c21", "669123005658", "669722191722", "68892c98d0c3", "68b9d81ec4b1", "68d42ad0e958",
  "68fe99b89cbb", "6945a1d36c6a", "697bc3db783b", "6a2fc7fa400c", "6a84f194d250", "6aad235e44c7",
  "6b4e28e94d91", "6bf9f3f273e6", "6bfff02c6d33", "6c2c50c1ed7f", "6c3a6616d7af", "6c54db2ed872",
  "6c9a2bdf2585", "6cb917d498af", "6cf75ec3fb48", "6d2136fefef3", "6d41f94b9ccb", "6d4e36a7d64c",
  "6d9a07eac2e7", "6d9f48bdab06", "6dab0be85ba3", "6df7901b8d77", "6e8a09cbed17", "6e9df200119a",
  "6ed25b3e55e8", "6f25aa29d991", "6fc4d4042187", "709458e81f66", "70b6ec178a6b", "70f185174468",
  "714e5aac2ba8", "720f904dcaf0", "72a0a230cbbf", "72c592569db1", "72e61a32daf3", "738607197341",
  "73c47b90b2b8", "73c8fa918cb7", "73cee641a53b", "73e869f54b48", "743be744ac24", "745006c98cc8",
  "747e2f8e6933", "74ab31748f3c", "74d952e7e7b2", "755a66b95cef", "755e53e0fa9d", "75b78ea66b91",
  "75da855fbf31", "7690d74d87b9", "76b4aedfcf98", "77388329f3db", "776107bda060", "777aabc41766",
  "77d5336e75f4", "780a750ce39b", "783c0a5778fd", "7856b83d2a18", "7880782ba5f1", "79836cfa9c73",
  "79b6b7dde584", "79d502ddb7fb", "79e8747457c8", "7ac539fc8371", "7b1b4ac838c4", "7b3d4830d928",
  "7b4744da3eda", "7bbb42590b3e", "7bd0019699d0", "7bf869814254", "7c632671f262", "7d4088883f4c",
  "7d56aacebf84", "7dc81e159328", "7de494ccb416", "7e39b93a45a1", "7eb42e003f25", "7ecb492f380b",
  "7edee847f5bd", "7ee2adec9382", "7eeceee94969", "7f4c578e8139", "80a99a9596cb", "810996e7da8f",
  "817c8bdfee31", "827e3ccbb662", "828753c3bac9", "82dfcd9c4cd4", "82e1f40b14f7", "8319a0d6b85b",
  "8372b2e1d4aa", "83b8fc031cd3", "83c4a98e671c", "83d3457f4571", "84142f394dbc", "84165dddc091",
  "841cb63d677f", "848887267657", "8509faa003a8", "85137cb42822", "851934486978", "8559a90b01b7",
  "8582fcc3987f", "85ab234405f5", "86ef094532e5", "86f416e2e063", "86ff2d79d8e9", "876e936ea4b9",
  "87811ee4872b", "882e39ef3b0e", "8841e821e155", "88bb8d83f03b", "88e826630b9d", "890791d6c77d",
  "890b7a72484a", "89343cdbb4bb", "89e986bba3c4", "89fe15dd5659", "8a29a1a5ebc8", "8a6525f70b45",
  "8a95e984ff96", "8acc2e419d67", "8adf775adc67", "8b27ea9750b1", "8b327b2dc3fc", "8b600b688709",
  "8b9ddb830ccf", "8c80f6c55eb2", "8ca0c6e1dd4c", "8cbfa50ae2a3", "8cc805a89168", "8cc885a440e2",
  "8ccd46dfbe0e", "8cf8207d3e2e", "8d33e1425772", "8d98064ce345", "8e1b457ceee2", "8e1ff34de0ca",
  "8e3efd8a3990", "8f09a17be699", "8f3803139a9a", "8f6387233f6c", "8f9b725a217c", "8ff07ec9c798",
  "9062cc2044ae", "908f98a70fbd", "90eab5a4bc22", "9121baefb528", "9177e1b1daeb", "91a454d13a02",
  "923cf0199737", "927a22b3e825", "927ee733aadb", "92bdee6991a4", "92dabe42bbed", "93136a2bb71b",
  "9336b1bcc087", "9354d888f302", "93ea07d45ac2", "9407e0cf1d02", "944220bd1c06", "9495671d464c",
  "94b4eaf0996e", "94bee180ad69", "94bf06addb85", "94ed253db459", "95fb56afa28a", "961e41aab1f5",
  "9629b57aa25c", "969420caf53a", "96aefb8a0fe9", "96c2ca59be94", "97335d5f60bc", "9749c68e545a",
  "9761f076aeb5", "9770173be48a", "97aa553c8699", "97b8d370be12", "97d26a40de66", "98208000663b",
  "983816d149b9", "98cd3cb282c1", "9922d927bd9e", "9943e3c8204a", "9965c732c054", "99ad135b9480",
  "99d56b8811d8", "99d8eb3642f8", "9a300cf85dfb", "9ac7a8f46085", "9b459ec1ac31", "9b71c982f04b",
  "9b9ed18c7ee5", "9ba1f528bf24", "9bb4ad3515d7", "9bbc06c2a568", "9c0b1f78eea1", "9c416566038a",
  "9c715e0d0fc6", "9d20c3cde6a7", "9d2158ebcbbc", "9d479b58fa43", "9d7c03fd9bb4", "9d7c2696a8f8",
  "9db72824dc01", "9de0af366f4f", "9de6007cbece", "9e010b7cdacd", "9e3027b68126", "9e8b560dbe4b",
  "9e8cee7d717b", "9e8ec56d8f30", "9eabc800a93d", "9eefe17fdeea", "9f9d7aa28b0e", "a0d63d057254",
  "a0e11a72e1b0", "a0f4ed508f38", "a125c48c8b2f", "a13f503ad55a", "a142733601e7", "a1caad2293d3",
  "a1d969f73983", "a2924b0746f6", "a29a8e0e7d25", "a2fd3bc9815d", "a307ad344ef2", "a31ea1ccf24c",
  "a340f975cf3a", "a38fc0b27585", "a49ac94ae9c3", "a502ccfa98d5", "a510e4a8bc23", "a512164311dc",
  "a5753ff60d29", "a5cc9de4ae25", "a63dbda1d225", "a64307074140", "a6b020d25b73", "a6bfb5055262",
  "a6d57aaf4795", "a7322d578017", "a794f4cb1bf5", "a7c91889cec0", "a85022d0be42", "a8bafe328382",
  "a902d9801fa6", "a90399ceb4e4", "a968ac271a9b", "a9e344540c08", "abb5980c218c", "abf514c1b607",
  "ac48c934c9f0", "ac74741a9a1f", "ad047d306d80", "adebb9dc93f3", "ae3b4225558a", "ae9baf1f331e",
  "aee32e5f59ce", "aeea394485c4", "af85bafac2fa", "afafd4fa7c63", "afc2dc1d82d2", "afc79183e7d4",
  "afd7925d0709", "afd7a9909a24", "b00b632ad432", "b01cfec8a0d1", "b08065bb6bf3", "b0a473ec0bcd",
  "b163433c5d5e", "b164f6241da2", "b1bf6d35352a", "b1c42450becd", "b1ee7abe4436", "b22013ebfd4b",
  "b22478996e84", "b28a023e8980", "b2b7a1f720d8", "b2d5cbcbbf9f", "b30624495787", "b318fc05fab5",
  "b3366ca7c0cd", "b34fafef9a2a", "b3718c765b9b", "b385f8ebd6da", "b39d61849b9a", "b3a49833cdcf",
  "b3bec8167130", "b433941230d5", "b495c0fb37f0", "b497e2ec6f1d", "b4d366567488", "b53c5731149c",
  "b54bcf7118dd", "b631153981f0", "b6314dd2e573", "b64d7f923ca3", "b69587278b30", "b6d295bae546",
  "b7a002bf169e", "b7a17cc56b1d", "b7df376a07d9", "b85d3381ef94", "b86c7c59565d", "b8b334952464",
  "b8fc0735ca4e", "b8ffb08908dc", "b918bc30bf66", "b93aeb06e911", "b9525537d631", "b958f4794898",
  "b9865198db77", "b9c3862abe2e", "ba28bdbd8ddf", "ba63078d201a", "ba6b1a2502c9", "ba962064daf2",
  "babb8eb9285f", "bac206fcebca", "baf660deaffb", "bb6158067d76", "bb7b8097cf95", "bbe19daedbad",
  "bc5fdeabc158", "bc6c89500fef", "bca398138474", "bd0e3592dce2", "bd31fde37339", "bd4f165509d9",
  "bd7ebaefa745", "bd8e15365c45", "bda524d5e4c7", "be1054297998", "be1ec56d66a3", "be5fcaf56b75",
  "beadedd7a38f", "bec3ba489471", "bec4c0f12198", "bece65a96cd5", "bed61dc85627", "bf8605e222c3",
  "bf9a486a86b2", "bfd8d2451b81", "c00f79298c5a", "c00fd3d57143", "c015fc5f96b2", "c03ce4c1aef3",
  "c05c499f3479", "c15853f50c7d", "c2466e0ef458", "c2b136d2addb", "c2c70b5299bc", "c30201e3be1e",
  "c319150f0de8", "c34b4ccf81f7", "c38f3dd6d3e2", "c46e6dc04d20", "c473785be330", "c4989f167dd0",
  "c4bcb8d3f3bc", "c4d649af1776", "c4e3d29633e2", "c52bacbb16be", "c55e507b657d", "c5812d25587a",
  "c593cdba1c80", "c59f9bea5237", "c6192e5c7c92", "c686c0e09036", "c691906c90e1", "c6e8e98abf10",
  "c7d0697b4d54", "c7d37cd689e6", "c831b00a096d", "c88f564f63f9", "c898db77dd47", "c916828c2ace",
  "c978603a4f27", "c997fda98d67", "ca095a6988ae", "caadaf3f0e41", "cab3603a2b6c", "cab85f6c4084",
  "cad85ee6d5ec", "cb748d9207b3", "cb82e74c9e00", "cbb8411c71d9", "cc14c907304b", "cccb92d8466e",
  "cd315b70a7ff", "cdbaeb03e35c", "ce1b000b404c", "ce350fdeb1eb", "ce5f5b8990ce", "ceb198ca798f",
  "cec0b430c8bb", "cef364ecb98a", "cfb90c807ad4", "d08635b4ab27", "d0af1aaab6b8", "d0bae659bd08",
  "d0d254f181d9", "d0dca89057b6", "d1ce72a8f1e1", "d20a213ab420", "d277fc9391a7", "d2bd311d8cea",
  "d324d2f4739c", "d3622c87245b", "d3760c6756b5", "d3d35ee2c353", "d3e6ad528010", "d4a06f28fdf0",
  "d4a39c81f342", "d4d45e19c469", "d50ba17064e2", "d547de1d13cb", "d586e0da3494", "d615e8a0d6b4",
  "d61f997d24cc", "d63fde3435de", "d6f63fba0d6a", "d73a365afb36", "d7c5120634e4", "d84affcc334a",
  "d86bd9b08828", "d879ddfd19db", "d881e8e391fd", "d89b1c2ad883", "d8a4fcc9174f", "d9078a4b5db8",
  "d9ad6c4d2f1f", "d9ba436211a3", "d9f1fde12ebb", "d9ff4ab6100d", "db009ccb5af5", "db3d0aee0f1f",
  "db90f5246442", "db9e266d5479", "dbed26a7d51d", "dc65cb644333", "dd13dc50f2de", "dd1a8ef86438",
  "dd1b5d33668f", "dd35a7c3e78f", "dd394e1918a1", "dd74b3a093f4", "dd89f9fb95e1", "dddfa9e36fa8",
  "ddf227030346", "de0081d9bf08", "de88da66e40d", "de9bf817aa12", "dec126ebce45", "dee2ae0fe93c",
  "df07d44249ef", "df40fb988ae2", "df9add53612b", "e02ac0fb329b", "e06c96245340", "e0dbc9f57eba",
  "e104d343ad84", "e1710434913e", "e18d6a014863", "e1cb364e4525", "e1efaddffe24", "e1f4068faffc",
  "e21a6c3dabe9", "e22570dbb019", "e24381763d71", "e272efc162c8", "e2a8d967b8f9", "e2ced98a6d3c",
  "e2e7b45891e9", "e4a5369dee2f", "e4f922a53fcd", "e51a90bfb0dc", "e5ab06f40d0d", "e6336a75f9b9",
  "e63dcf365f47", "e66761ac154a", "e751b9233b58", "e7a2c53182fa", "e7b96460d33d", "e7c57b73f4cc",
  "e7d0eba934eb", "e83a6419f417", "e8ffbf4db2d5", "e921ccc6ded4", "e94eec4e3e6b", "e9b69f7d4b44",
  "e9fe22d6c8ae", "ead96f6b1983", "eafc6a0a1c27", "eb86b537bea4", "eba2794738b1", "ebc283bd0451",
  "ebfd2f445654", "ec1e3ae8b3c0", "ec71f1f20574", "eca735946d79", "ecf48da7fd03", "edc2d9b72546",
  "ee0546e93ada", "ee1174ec5e3e", "ee1c4b88eba3", "ee2ac4495bbf", "ee41d448f5f6", "ee8c68493be8",
  "ee9138f6aafb", "eeaabbb0dde6", "ef0181b6eaec", "ef3505cad548", "ef3d5106db11", "ef47f3b27067",
  "ef8aa2ba957c", "efce407da382", "efd125ebfdcb", "f02c16ab546a", "f0701cdc9547", "f0af98efcf60",
  "f170241e5345", "f1b41a51f285", "f1b547600608", "f1cddab7c3ae", "f234b1c5ec7d", "f269850d3e0d",
  "f26ec8288c1f", "f28a54ca5f04", "f2b554f17efc", "f2b90654c798", "f323e48c69e6", "f33f1fa241d7",
  "f34dc323f4c1", "f37d1e9332b5", "f3b3d6eff427", "f3b7f6e7adfe", "f3cd38ac23b7", "f4254f4dbcec",
  "f42a49d1e1e6", "f48bb8f0553d", "f4ca7a7d81b8", "f4dcfdcd6ac9", "f5986bd3a596", "f5dbc60023aa",
  "f633e29fc989", "f6410b268710", "f69735ea7e02", "f767e9a566d5", "f78bac5e7f3f", "f79eb4ee7c7a",
  "f7a32a448f3c", "f7e951976ebb", "f8356fccc8d0", "f863535e5d75", "f895596dd25b", "f91162c05f2c",
  "f93d8682a62c", "fa4566e13c1c", "faf3fc60861e", "fc267ebd2696", "fc3db64d9c9c", "fc700e8e66e0",
  "fc8dad83444b", "fd3e697324fb", "fd48ae99e332", "fd6de70b5d53", "fd8d93bf29e4", "fdb842c32165",
  "fe05d7d88da3", "fe3d1c77ff5e", "fea2779b177d", "fed070e6ff9c", "fedac9a3c9aa", "ff1447285eb6",
  "ff6b15534dfa", "ffad9e90a63f",
];
const SHIPPED_STYLE_HASHES = [
  "67cccbb2f94703307a50241eba151f3ca893610dec1420f5937d89d883379ae7", // .claude/output-styles/simple-english.md
  "87c998a7415c6e7f6104ac5c306833bea153d98c0ce86fe8eefc50309a479a0e", // .claude/output-styles/simple-english.md
];
// Each file of each skill folder of each version, as the first 12 hex digits of its sha256.
const SHIPPED_SKILL_FILES = new Set([
  "02cb1b64b1ff", "02f08897e4aa", "03ed3a126f4a", "04224240fae9", "046b4bd69a6a", "05d3653065ca",
  "065625e03d08", "06e3d0a6f3e9", "07a726d3f66d", "07b0534b579c", "0805baf6623c", "0810080788be",
  "0874890cd0f1", "08f18652938e", "09720c455076", "0a267edd483e", "0aa61c7a7936", "0c5e55c0992d",
  "0d542e0c8804", "0d56d0088c7f", "0d6363e62136", "0db92e69da50", "0e0a054840cd", "0fc3b1416907",
  "107ef2245c8b", "112da3383243", "12f7ec21a574", "130a0298371e", "13e26ba98361", "145cccee75b2",
  "1498815fc390", "14c7d2241281", "15c9055c00d7", "1608ea77fbb6", "17b4fc4f78ef", "17d689ab70e8",
  "1861a1aab062", "18975ae41e73", "18fd6b0c9de5", "197992c755dd", "1a21370da52e", "1ab606b3e452",
  "1b21638f0fd2", "1b3116585d80", "1cacd144f333", "1d085fd205c5", "1dd71471a341", "1ddd7028b19d",
  "1f27be8b80e9", "1f99fc001f88", "2091ae71f7ce", "210c730e815b", "210eaecc0536", "2197326faff4",
  "21a74ee29263", "21dc1125905f", "21e4cd4940cf", "21ed7c99fb11", "2317c6b61a0b", "24a42d2b770a",
  "250ae03c7b01", "25134019649f", "256f5425b602", "257b85f668db", "261671ea41ed", "265eea6c1b35",
  "26da0169afe1", "2793b68cd67f", "27f7b079b531", "27fb81d27731", "285fec5c1671", "2aa2836c5c1e",
  "2ac7dcee52aa", "2b4bdd84dee6", "2b844b74f3f8", "2baad60cdb25", "2cdb900b74f5", "2e47b8a86a68",
  "2e7ff5e5bf31", "2e84084a30c5", "2eb2259b9530", "2efa772709b7", "2f783f62a622", "2fc3597707d8",
  "303e1ac457e7", "3234f201ab18", "339c6c8d94a1", "33da4f9bb104", "3479ba24987c", "34ce566c5a05",
  "350fa9c6f4cb", "3556dc8beef5", "35f1799c69a7", "362190c7d3f4", "37defe4f29d1", "38347be136da",
  "3869418a784e", "389b5c2c6a96", "389ecf2dcaf8", "38a5cfcb5033", "38e7de4049f3", "39006087d565",
  "397b81639710", "3b5c586c356d", "3c3cd7ce5e31", "3c4e1b15717a", "3db1f710b0d6", "3dc1d38a2d1f",
  "3edbdf9889c9", "3f26a342c4de", "3f3e54cae72b", "401f65d709ce", "460429f1d0cf", "4610ff358be2",
  "4753dc17755c", "47e6b148b606", "48e0d02a8a01", "494426367a30", "498e24fd2c27", "49c727db10a8",
  "49f073653ac3", "4a16fff7c261", "4a8678058c17", "4abcab5b8ee9", "4abe51a54188", "4b82bd146e1d",
  "4d16bbf46b97", "4e780c380249", "4e8bc700acb2", "4eb05b2c8948", "4ff23f8943af", "501691487b4a",
  "505616ebf73d", "51319196939e", "5213f799fe30", "52707e218c63", "530e0dec4408", "54a74498cf5f",
  "55e690ab981e", "56283668947a", "5636d8347312", "56682ea98d78", "567efd379af6", "56adecdc40af",
  "56eeabaa3f6d", "57b92682554b", "57da67f12c93", "581571c0e4ad", "58220fe7abc8", "587609a76b46",
  "5878eb11019b", "58f73473ab3a", "592277edb7fd", "59fd621b7fb6", "5a0cf93f13f1", "5a35f7d8a2dd",
  "5a5760e23c48", "5ad8d9a00529", "5c7bf583c2aa", "5d55c96ae985", "5dac6a99cbc4", "5dcdf4e6693e",
  "60790fbfe2fd", "60ee849849a7", "63c002257ee1", "644457c4c4f7", "64cbea818db2", "65e5d753ceb4",
  "6664fe3422ff", "667d87198dcd", "668cb10d0d75", "66b426f8b45f", "6736c4cf60a5", "67bf16323a5b",
  "68658cb949db", "695fde57b9b0", "6d5feb22da4d", "6ecc6b40ff82", "710d78cb5190", "71be31e1c44c",
  "7293a994851b", "72e73c57d79e", "7322cf8dda42", "73d3d76667f7", "7539325c705c", "75a9acc8a6b9",
  "761a40b9de8d", "7759deb0302d", "77be96ba858b", "781677a0319a", "78288242aae2", "7a8ea193e6c5",
  "7abc28f3d304", "7b04f16b6e4c", "7b55cdd6eda6", "7bdf487f45a0", "7d6a76274607", "7e6327a75ce8",
  "7e7469ca1b7e", "81b541672293", "83371582d4b5", "833f8ba49193", "843db9b10fea", "843e8ce38ae8",
  "850b018a6b22", "853ab37e23b7", "85e8d154751d", "85e947d8461e", "861709bcc4e7", "8638974ced71",
  "8671a9627eb2", "868d96f850ef", "872abbfd1450", "87e14749104b", "88016418b43b", "88b3308be536",
  "88cfa5d4d962", "89ed0d9a8802", "8a3a2d301bb2", "8ab1d4a4d16e", "8adcfcc020a3", "8b6aa55b3255",
  "8bb429d14c0e", "8bbf4bb01717", "8ccbf9209977", "8ce8be46653f", "8daab3852907", "8db4a13a428c",
  "8dd024f6a380", "8f2a8870df26", "8f2c1eee6abe", "8f367433afe7", "9057c207550f", "9216714f5560",
  "923062ddfd0e", "927c5bb0ba9c", "9288b1ff7258", "93167cd0e38a", "93366c6d6b51", "9360752370da",
  "937756b4bab7", "93d9bf9d9e62", "93f54f13767b", "945d8d523ee7", "95afe21035cb", "96aef9d20c46",
  "96bea201747c", "98de7e524fa6", "9a3854be402a", "9a506816d87e", "9abcc58e651d", "9ad0a871f866",
  "9b09e6c8ed7d", "9b1795fb8bd2", "9b25db8150a8", "9ba4d6f4722b", "9c403c75eef7", "9c757a09bc03",
  "9cb80c3c3068", "9cfaa988c957", "9d4c5c53d8f1", "9d5049c7a7ce", "9daafe59171e", "9fbc1793b63f",
  "a028c1d36163", "a0be737841d8", "a0c4f4739e1a", "a1049663d7ed", "a129c60e4874", "a13e82d8e3eb",
  "a276d8709676", "a3b871663906", "a400b0385c11", "a5703f1a6ed0", "a5dd4f0555a7", "a6abb64251f7",
  "a74a2a6146c3", "a7b7730ed04d", "a836d0768014", "a93cdb67d287", "aa1a42ab6dde", "aa1e6dfab074",
  "aa45ef69db47", "aa4defe80e6d", "aa975f5c9710", "ab42e1073860", "abb7e697bc35", "ac9621c65f00",
  "acbbc222a4f1", "accd7fc589ad", "ad0470a25f60", "ae0cb018f48a", "ae80df8da7e0", "af8ca9fd3796",
  "b090ad1be7ad", "b0ad24ef9ee2", "b101e851252a", "b1a14945fd70", "b29fb89922f9", "b2b3fd7c58c6",
  "b2f9d3efc041", "b3142cf1b0aa", "b4caad0b50ca", "b52b518968e6", "b59910d37cce", "b61ef403cc45",
  "b6aab09860db", "b6f62a929dbd", "b70d71e24e40", "b74ffc15b537", "b7790538c333", "b7c552a884f6",
  "b86e206f8c72", "b8a615c3ec53", "b946fa87e143", "b96a97c869cb", "b9969c011688", "b9f359aa2ba9",
  "ba0b853771cb", "ba6dae79b058", "bac1f91cee19", "bbcc356c0af3", "bbfb8f7c359c", "bce84c2c3c31",
  "bcfc7105f40d", "bd5f232b5485", "becdf4bcde17", "bf10c6d4d531", "bf4606970333", "bffa706b760c",
  "c05f1e85b890", "c0a7b87f47c8", "c1868455fab3", "c261c03a7ae1", "c27bef59d463", "c2b7c71b8436",
  "c2c4c8d559af", "c3b3e7d3e1b3", "c4f31e68acdb", "c5b04daf23d1", "c5b4bbe5f58e", "c61e72b00bfb",
  "c6498edd9d34", "c64e83199f03", "c655977dc2ec", "c65c367c776b", "c68bc6f57b0a", "c868d9f84181",
  "c95da2868f39", "c99d940b0ccd", "ca3fb8c09fec", "cc3cd9700d63", "cc5c48888810", "cc66ed229d89",
  "cd6dba9a9961", "cde5678572f2", "ce15fee18ae5", "ce987f6cf797", "cf3636761d8a", "d08a2652ac14",
  "d0a744c71dd5", "d1172df11f68", "d122a064465c", "d2595ceeb3b9", "d26a8241f999", "d2fc76f40ecc",
  "d3197faf96bc", "d47b12e263ad", "d56f58f7aad5", "d5723941f34e", "d5bfbd2ef51f", "d64b9282b956",
  "d69febc4ff02", "daa421558b66", "dac5d53f88f2", "db143b969b45", "dbf69e95e79c", "de4ee1bf5152",
  "de6975316107", "df4f820d4c63", "df90dba20b66", "e0cdfeffc41a", "e18522629c6a", "e300129cd44b",
  "e302d40542bc", "e3115b0fdfb3", "e352480236d7", "e38f10edfaa6", "e39f980e026f", "e3cc50387e95",
  "e426647b7b4c", "e433a8cb6dc5", "e4e3356d4c81", "e581c8501176", "e66ff635a488", "e6e6587b03fe",
  "e748d9f91d5b", "e7d56048a38d", "e7dda932da4b", "e80334592d38", "e821093e54db", "e91bece099b6",
  "e999335222a3", "ea0bb0d50cbc", "eacec7255276", "ecb863ecc449", "ede89555d9b0", "ee5060116dbf",
  "ef36efee235e", "efc7bdb0a7b3", "f028c53b6b31", "f1033e181845", "f1e273f56ce7", "f227c1dad78d",
  "f33fd6db0cbd", "f38d676340dc", "f4869ebd81e1", "f59abb54e1cf", "f5a619b368f4", "f67c8827c460",
  "f71f31b1151d", "f80245be8e17", "f851af7a5d62", "f8fdd30f09fd", "f98541b9fe5f", "faac631f5459",
  "fab12236ec60", "fafa84b8c3a6", "fb2dd2130b5b", "fbb775e4044e", "fbf4d70b0224", "fc5db396eb43",
  "fc9fa661fd59", "fcda1b7963ce", "fe5c6a4e1d00", "fe89e2e071d7", "fe99260a03ca", "febd0aca9557",
  "fef9cc5ece0a", "ff4e1134091a",
]);
// </generated>

// Content hashes (sha256) of the hooks and the region-stripped agreement body as PRIOR
// releases shipped them, so update can tell "an old shipped version" from "the user edited
// this". A file matching one of these is a shipped copy and refreshes; anything else is
// reported, never overwritten. The generated block above holds each version in the template
// history; the hashes written here by hand also cover copies that never were in a commit.
const PRIOR_HOOK_HASHES = [
  ...SHIPPED_HOOK_HASHES,
  "1e0d8302a6fb8cddf83f2532f2bf23c1a164de32ddacf7ef0690726d8cce91e5",
  // Version 14, before the owned review wait check.
  "3375cc44cd341354ff91b295c57f8e1f021f4d60c11d1ab4f2aa3f48021b1b90",
  "cdddae08aded3c71010368b13879bbe40b2c120109e3488b47511fc9ccd5895d",
  // cloud-guard.mjs as version 11 shipped it, before cloud mode allowed a push to main.
  "0319b718a4cb50b6a46cd7faebf9c7f0cd962c52a53b58fc85f21b7910d5bd44",
  // context-recovery.mjs as version 13 shipped it, before it injected the memory index.
  "87f2503d1d12a78c61bf69674b582d623af0c76ea22e98ac20d7f3380d8af2ff",
  // engine.mjs as version 13 stood before `goal done` and the runtime fallback, in that order.
  "605a114f5b33baa658d502187eb160f45062df6f85195204d7925af4b2397cfd",
  // engine.mjs as version 13 first rendered it, before it learned to hand the CLI to node
  // when the host runtime is a single-file binary.
  "60194e71c7801ce6ef7daba1ef0e3045255140b0b1ae1e8c3d5b30215daa4508",
  // keep-going.mjs as version 12 shipped it, the last version before the engine split.
  "c1b93ba6cddea6b49ff63a9c5e962f7d71747dbb4c3f58023315d8a8a7b3daeb",
  "d88112cc8eff3de2c2fd9b9a35cf37605e13e0ce8803ed4da4302530fabe6a75", // Version 11 keep-going wording, before owned-work waits.
  // board-commit.mjs and context-recovery.mjs as they stood before F007 added the cancelled
  // and blocked lanes: the commit-message parser named only the four flow folders, and the
  // recovery summary could not see a blocked ticket at all.
  "83915bbd6a9a251fb9a5dc47e67b398691c3336ea4372d81263b9de381c46a54",
  "5848d72459f0c628fa926bea8883921a5e77d04e4efa9f0a23354f82e5d708ed",
  "072f46e7ce062841f44f739d9f4aa571cf4b95ad847eb17f83288cbde6a5ce54",
  "86c78aedb00682e6e450198a59592e0f600a3275d0030f5caa1458e4cb000018",
  // Shipped through the app's embed between commits; found verbatim in real projects.
  "763b5ee1e9ee1b1a218dbc06a228f0b5a5b06f322a617d2a541376e2bdfdc15e",
  // The version before a stop inside a continuation had to move the board to be allowed,
  // and before the hook named `ticket wait` as the way to record a real human dependency.
  "46f5a61a2843e71c0da567a5a45f8a5ab2f092fbdf50ce5cb5a6307af40ecd8d",
  // board-commit.mjs as B003 first shipped it, before its only mid-operation guard was
  // `symbolic-ref -q HEAD` - which succeeds all the way through a merge, so the hook staged
  // the board, had its pathspec commit refused, and left it to ride the user's merge commit.
  "0b45029f4a0997b08a4dc8052e6d7327fa73afbb762b616f00b2ec9e32638ce8",
  // .githooks/commit-msg as B003 first shipped it, before the ticket-id check was narrowed
  // to the subject line: under `git commit -v` it read the diff in git's comment block.
  "b00eff970751c43a958812775bea0e394e90ea726d510b98c5c459743fd86988",
  // board-commit.mjs before F012 taught its commit message the word "progress" for a change
  // to .factory/progress.md.
  "fda1ac395f0a4133c06c7d877faf47dc7bffc08d9df79fbb87a4ea33450f29d0",
  // Version 20, before M12: engine, claude, codex, board-commit, verify-reminder, cloud-guard,
  // .codex/hooks.json and the OpenCode plugin, in that order.
  "b6936ddcfbd4c291f775d19682817f3412c1fe5df85228650b4a8ce154cd2d6b",
  "e6e8576390fd7884333c850db6b40ec79ae2a12a641db62e04ec28c7d05b5882",
  "8704cb98748c7b2b72a000cefdda8bbd825ab61fd29936ce09ef6d830f87c902",
  "c980ad3c7fab9b71c997d114e6a253f4ffca47fbfdee94d9807af75e0c69e9a8",
  "5cdcae180fde06162c5e02e1d665c2c787b65e92cf893bc9c8e74484192503c4",
  "570c5343f4221c21e0d4a32f191a3b30edef7dd7429e1e2213b2f0c810539883",
  "0352eefac7d8bc4760fe978ecd1645a1b175736f153dab8748a4fd82f575a84e",
  "30acb139ef80eb51c6fe1ac3149be3c2a72b8b49249da72542f41dfa22bc0c06",
  // context-recovery.mjs from version 14 to version 20, before it read CR-only line endings.
  "ca7b988867db8a87485055d0c6b1dc7aafa25b6c2a8ae5e1c2df2645948be1d3",
];
const PRIOR_AGREEMENT_HASHES = [
  ...SHIPPED_AGREEMENT_HASHES,
  // Version 20, before "Questions and defaults" and the heartbeat rule.
  "5b0f995f9dfbe5f4fb34e1b2e6b0d5196b027d0152cea95c408b74f7472ac4c8",
  // Version 16, before work modes were separated from machine location.
  "639d2eb28ebaf1fe3a7bb13aece0ac0e8809367e70a4bb55f62a9b05a93b1991",
  // Version 14 as rendered before the project-skills paragraph.
  "7e51683c09e11d49ec74d6c0dcaa7d72772c5b421a8434f67a0e37618e6b24d7",
  // Version 13 final, before the memory index commands were written in.
  "2248490b1c8bdbfe859deb2f125bfdede067f7e078a90f986e0a27daf05d574f",
  // Version 13 as rendered in the harness repository before `goal done`.
  "5d3b34f5b4b5fc6fb3162d4f062b1398d77447def7b70a421e7a7c52b01945b6",
  // Version 13 as rendered in the harness repository before the OpenCode live-process note.
  "a81c08d8ed26fd6288a14ef66d7c0d000293c80d8adb9fecd8d9dab47ac7d88a",
  // Version 13 as rendered in the harness repository before the Codex adapter paragraph.
  "4e2e2dab24263e1a84ed36d357e79fd7426182e33c203e0d86a5b17f73480f75",
  // Version 13 as first rendered in the harness repository, before session claims were written in.
  "ce5b2f9fbddda9d5f2dff3e6229d5585ec622f399fe42224c7c81ab7fd1013ab",
  // Version 12: before the pre-handoff rule was bound to the goal and "How you write" moved
  // into the simple-english skill's region block.
  "77ddb3276aa76bd558c8c40f172b60ab0749c8cb1a044c389f7e15d65a8c6f49",
  "122b561feeea87bf71725706df338260d8dda82e9fea78e268b1a2f46737b630", // Version 11, before the owned-work wait fix.
  "ba1d72b759e3c0cec7a1499739a9c206bce5ac48254890c69f2cf10ec89f5a9a",
  "07f98389d1f39b79bcc3a951b64f5463cf38fbaed80dd7499c39f4117b2bf4ce",
  "339ffc942af04e256115ef92431f0a6216024d47089733930cdcbe19ced12b7d",
  "24f2de6e0d09a0e7af2d98e7729aac6d68fedbd5afbd84e61abbf32a413eecc1",
  "a48384a0989a4ee8bf011cd865081cda5a671fea2e7ccb4dda0c0f96c65e25c1",
  "67cf91cd55ad07d13a7932c08e77cc1c1f1536cbc3fcfdc22b26aee11bdc760c",
  "c3e8bf7966fcbced40eb2745d3481fd741e6b88f36fda344afac52b5ba591309",
  "967e90b827675e4cc180f9d01518ea653b3f85521f7874cdd6c075ff89e1cba0",
  "04faa24ae17b775edcdb5fa4046c16f5328025e4b73b30ceec622c7163628a9b",
  "594c9e02a5ddf6149e5ea0de090c07742f360785437ce12548b4d2d0a1b713ca",
  "869558e094a289565c65a45b418e246fad9fc1166ebe0f21c068a537f8186f81",
  "06cd10478aeb0f782b5f9d3dba95c4af4fa1ed5af8b68f53ca09d43fc67cd44d",
  "0d8a5965a68b1c367cb654ece2ee73c13487e803a799071367daefe13191e691",
  // Shipped through the app's embed between commits; found verbatim in real projects.
  "0db3a9cc0ace59168e40288e493528c4914e8109b267c9a607bc3fe5d427947b",
  "d60fe8f4ce850392dfd396445a2e525651f7e0d5ec9293bb0782ef85f25dca4d",
  "0d3b01c7adf5edcf657362e0984cbc1f744abe1c1030f7520581b96016527bd2",
  // The version before F006 made ceremony proportional: instruction priority, a session-goal
  // bound on the loop, proportional subagents and planning, tiered verification, targeted
  // checks, the unrelated-defect rule, and the external state boundary.
  "79751f79fc080bf4a625f27f641b95dcb7dca7045c7bec0cbb438c7be5c89dd4",
  // The version before F015 added cloud mode: no .factory/config, no outbox, and no paragraph
  // on where a question goes when nobody is at the keyboard.
  "877bf371c8e89939383bd6e08fd9e8fca4a644d51506d4772448c382aca22b17",
];

/** The three directories of shipped hook scripts, and what makes a file in each one a hook.
 *
 *  `.factory/hooks/` is where harness hooks live, beside the CLI: the stop decision is one
 *  engine with one thin adapter per host, so none of it belongs under one host's folder.
 *  `.claude/hooks/` is empty in the template since version 13 and stays listed so the retired
 *  keep-going.mjs is still recognised in projects that have it. `.githooks/` is reached by git
 *  rather than by an agent, through core.hooksPath, and its files are made executable because
 *  git runs them directly. */
const HOOK_DIRS = [
  { rel: ".claude/hooks", keep: (f) => f.endsWith(".mjs"), mode: 0o644, inSettings: true },
  { rel: `${HOME}/hooks`, keep: (f) => f.endsWith(".mjs"), mode: 0o644, inSettings: true },
  // Codex's wiring. One file, refreshed under the same ownership rule as a hook script.
  { rel: ".codex", keep: (f) => f === "hooks.json", mode: 0o644, inSettings: false },
  // Cursor's wiring, the same way: cursor-agent reads the project's .cursor/hooks.json.
  { rel: ".cursor", keep: (f) => f === "hooks.json", mode: 0o644, inSettings: false },
  // OpenCode's wiring: the plugin file itself, loaded by OpenCode from this folder.
  { rel: ".opencode/plugins", keep: (f) => f === "keep-going.js", mode: 0o644, inSettings: false },
  { rel: ".githooks", keep: (f) => !f.startsWith("."), mode: 0o755, inSettings: false },
];

/** Every hook file the template ships, by name. refreshHooks reads the names from the
 *  template folders, but a project's own `.factory/cli.mjs` has no template folders beside
 *  it, and that copy still has to say which hooks the project is missing. So the names live
 *  here too, and a test holds this list to the template folders. */
const SHIPPED_HOOKS = [
  `${HOME}/hooks/engine.mjs`,
  `${HOME}/hooks/claude.mjs`,
  `${HOME}/hooks/codex.mjs`,
  `${HOME}/hooks/cursor.mjs`,
  ".codex/hooks.json",
  ".cursor/hooks.json",
  ".opencode/plugins/keep-going.js",
  `${HOME}/hooks/board-commit.mjs`,
  `${HOME}/hooks/context-recovery.mjs`,
  `${HOME}/hooks/verify-reminder.mjs`,
  `${HOME}/hooks/cloud-question.mjs`,
  `${HOME}/hooks/cloud-guard.mjs`,
  ".githooks/commit-msg",
  ".githooks/pre-push",
  ".githooks/pre-commit",
];

/** Hook files earlier versions shipped and this one does not. A project that still has one
 *  is on the old wiring: update removes a copy that matches a shipped version, so the file
 *  and its settings entry do not fire beside their replacement, and reports an edited one. */
const RETIRED_HOOKS = [
  // Version 13 split the stop hook into .factory/hooks/engine.mjs and claude.mjs.
  ".claude/hooks/keep-going.mjs",
];

/** Skill folders a version took out, with the sha256 of each SKILL.md the harness shipped in
 *  them. update removes a folder that holds only one of those, and names a changed one. */
const RETIRED_SKILLS = {
  // Version 45 merged browser into browser-qa.
  browser: [
    "8daab385290716f0280dad380af40707c9baa91026cb1438c0ad1e01f12f4fd8",
    "a5703f1a6ed049577c638d1343d9a8c4c335bb3e77fb02152c99e0f200a0da1d",
    "a836d07680146c29465211de037a12f64307e89a98eb9cae4ef4dd918a79eea4",
    "fe89e2e071d7a76c6eb674ac525b7b1341acefad179a425eb180bce2002064be",
  ],
};

function retireSkills(root) {
  const report = {};
  for (const [name, hashes] of Object.entries(RETIRED_SKILLS)) {
    const dir = path.join(skillsDir(root), name);
    if (!fs.existsSync(dir)) continue;
    const files = dirFiles(dir);
    const shipped = files.size === 1 && files.has("SKILL.md") && hashes.includes(sha256(files.get("SKILL.md")));
    report[`.claude/skills/${name}`] = shipped && removeInside(root, ".claude/skills", name) ? "retired" : "kept-yours";
  }
  return report;
}

/** What update says about each retired hook or skill it removes. */
const RETIRED_HOOK_NOTES = {
  ".claude/hooks/keep-going.mjs": `its replacement is in ${HOME}/hooks/`,
  ".claude/skills/browser": "browser-qa hands a page to the user now",
};

/** The shipped hook scripts a settings.json entry can name, so "ours" and "theirs" can be
 *  told apart there. Git hooks are reached by core.hooksPath and never named in
 *  settings.json, so they are not in this list. Retired names are here too: an entry that
 *  names one is the factory's old entry, to be replaced rather than kept beside the new. */
function shippedHookScripts() {
  const names = RETIRED_HOOKS.map((rel) => path.basename(rel));
  for (const { rel, keep, inSettings } of HOOK_DIRS) {
    if (inSettings) names.push(...shippedHookNames(rel, keep));
  }
  return names;
}

/** The hook files the template ships in one folder. A project's own `.factory/cli.mjs` has no
 *  template folders beside it, so it reads the names from SHIPPED_HOOKS instead - without
 *  them, uninstall from inside a project left hooks wired to deleted scripts (audit C4). */
function shippedHookNames(rel, keep) {
  const from = path.join(templateRoot(), ...rel.split("/"));
  if (fs.existsSync(from)) return fs.readdirSync(from).filter(keep);
  return SHIPPED_HOOKS.filter((h) => path.posix.dirname(h) === rel).map((h) => path.posix.basename(h)).filter(keep);
}

/** Refresh the hooks the template ships, under the same ownership rule as skills: a hook
 *  matching any factory-shipped version is rewritten to current, a hook the user edited is
 *  reported as theirs and left alone. A hook a project never had is simply written, which is
 *  how an existing project gets a hook that shipped after it was created.
 *  Returns rel path -> refreshed/kept-yours/already-current. */
function refreshHooks(root, skip = []) {
  const report = {};
  for (const { rel: dirRel, keep, mode } of HOOK_DIRS) {
    const from = path.join(templateRoot(), ...dirRel.split("/"));
    if (!fs.existsSync(from)) continue;
    for (const name of fs.readdirSync(from).filter(keep)) {
      const shipped = fs.readFileSync(path.join(from, name));
      const rel = `${dirRel}/${name}`;
      // The wiring of a host this project does not use.
      if (skip.includes(rel)) continue;
      const file = path.join(root, rel);
      const write = () => {
        if (DRY_RUN) return;
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, shipped);
        fs.chmodSync(file, mode);
      };
      if (!fs.existsSync(file)) {
        write();
        report[rel] = "refreshed";
        continue;
      }
      const theirs = fs.readFileSync(file);
      if (theirs.equals(shipped)) report[rel] = "already-current";
      else if (PRIOR_HOOK_HASHES.includes(sha256(theirs))) {
        write();
        report[rel] = "refreshed";
      } else report[rel] = "kept-yours";
    }
  }
  for (const rel of RETIRED_HOOKS) {
    const file = path.join(root, rel);
    if (!fs.existsSync(file)) continue;
    // A hook the project edited can still import the retired file. Removing it would break
    // their hook, so it stays with theirs.
    const imported = Object.keys(report).some((other) =>
      report[other] === "kept-yours" && path.dirname(other) === path.dirname(rel) &&
      fs.readFileSync(path.join(root, other), "utf8").includes(`./${path.basename(rel)}`));
    if (!imported && PRIOR_HOOK_HASHES.includes(sha256(fs.readFileSync(file)))) {
      if (!DRY_RUN) fs.rmSync(file, { force: true });
      report[rel] = "retired";
    } else report[rel] = "kept-yours";
  }
  return report;
}

/** Point git at the hooks the template ships. A git hook only runs when core.hooksPath says
 *  where to look, and nothing else sets it, so the CLI does - explicitly, and only on a
 *  repository whose top level is this project.
 *
 *  `create` makes a directory that is not a repository yet, so it reports "pending" and
 *  prints the one command that finishes the job; `init` and `update` run on a repository
 *  and set it. A hooksPath already pointing somewhere else is the project's own choice and
 *  is left alone. */
function enableGitHooks(dir) {
  if (!fs.existsSync(path.join(dir, ".githooks"))) return null;
  const git = (...a) => spawnSync("git", a, { cwd: dir, encoding: "utf8", timeout: 10_000 });
  const top = git("rev-parse", "--show-toplevel");
  // A subdirectory of some other repository is not this project's repository: setting
  // core.hooksPath there would point that repository at a folder it does not have.
  // Compared through realpath, because git answers with symlinks resolved and a temp
  // directory on macOS is reached through one.
  const real = (p) => {
    try {
      return fs.realpathSync(p);
    } catch {
      return path.resolve(p);
    }
  };
  if (top.status !== 0 || real(top.stdout.trim()) !== real(dir)) return "pending";
  const current = git("config", "--local", "--get", "core.hooksPath");
  const value = current.status === 0 ? current.stdout.trim() : "";
  if (value === ".githooks") return "already-current";
  if (value) return "kept-yours";
  if (DRY_RUN) return "enabled";
  return git("config", "--local", "core.hooksPath", ".githooks").status === 0 ? "enabled" : "pending";
}

const HOOKS_PATH_HINT = "git init && git config core.hooksPath .githooks";

/** Whether this repository has no core.hooksPath at all. Asked only when enableGitHooks had
 *  no .githooks to point git at, so the answer is what the project has right now. A directory
 *  that is not a repository has nothing to point, and answers false. */
function hooksPathUnset(dir) {
  const git = (...a) => spawnSync("git", a, { cwd: dir, encoding: "utf8", timeout: 10_000 });
  if (git("rev-parse", "--show-toplevel").status !== 0) return false;
  return git("config", "--local", "--get", "core.hooksPath").status !== 0;
}

/** The text for what update could not put on disk. */
function missingLines(missing) {
  if (!missing.length) return "";
  const names = missing.map((m) =>
    m === "core.hooksPath" ? "  core.hooksPath (git is not pointed at .githooks)" : `  ${m}`);
  return `\n\nstill missing on disk, so the durability hooks do not run:\n${names.join("\n")}\n` +
    "  to put them back: run factory update from the harness, or reopen the project in the app";
}

/** The other half of enableGitHooks: unset core.hooksPath, but only when it still names the
 *  folder the harness put there. */
function disableGitHooks(dir) {
  const git = (...a) => spawnSync("git", a, { cwd: dir, encoding: "utf8", timeout: 10_000 });
  const current = git("config", "--local", "--get", "core.hooksPath");
  if (current.status !== 0 || current.stdout.trim() !== ".githooks") return false;
  return git("config", "--local", "--unset", "core.hooksPath").status === 0;
}

/** Refresh the markdown files the template ships in one .claude/ folder: the output styles and
 *  the subagents. Each belongs to the harness the way a hook does: a missing one is written,
 *  one that matches a shipped version is brought up to date, and one the user rewrote is
 *  theirs and stays. Returns rel path -> refreshed/kept-yours/already-current. */
function refreshClaudeFiles(root, folder, prior) {
  const from = path.join(templateRoot(), ".claude", folder);
  const report = {};
  if (!fs.existsSync(from)) return report;
  for (const name of fs.readdirSync(from).filter((f) => f.endsWith(".md"))) {
    const shipped = fs.readFileSync(path.join(from, name));
    const rel = `.claude/${folder}/${name}`;
    const file = path.join(root, rel);
    const write = () => {
      if (DRY_RUN) return;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, shipped);
    };
    if (!fs.existsSync(file)) {
      write();
      report[rel] = "refreshed";
      continue;
    }
    const theirs = fs.readFileSync(file);
    if (theirs.equals(shipped)) report[rel] = "already-current";
    else if (prior.includes(sha256(theirs))) {
      write();
      report[rel] = "refreshed";
    } else report[rel] = "kept-yours";
  }
  return report;
}

// Content hashes of output styles the factory shipped before. A copy that matches one is
// replaced by the current style, and each other copy is the project's own.
const PRIOR_STYLE_HASHES = [
  ...SHIPPED_STYLE_HASHES,
  // simple-english.md as shipped up to version 33, before the ANSWER FIRST paragraph.
  "67cccbb2f94703307a50241eba151f3ca893610dec1420f5937d89d883379ae7",
];

// Codex reads the skills of a repository from .agents/skills and never from .claude/skills
// (https://developers.openai.com/codex/skills). One relative link hands it the same folder, so
// both runtimes read one copy of each skill.
const CODEX_SKILLS = ".agents/skills";
const CODEX_SKILLS_TARGET = "../.claude/skills";

/** What stands at .agents/skills: null, "ours" for the harness's link, or what the user has. */
function codexSkillsAt(root) {
  const file = path.join(root, CODEX_SKILLS);
  let stat;
  try {
    stat = fs.lstatSync(file);
  } catch (e) {
    // .agents is a file, so nothing can go inside it.
    if (e.code === "ENOTDIR") return { kind: "file", what: ".agents is a file" };
    return null;
  }
  if (!stat.isSymbolicLink()) return { kind: "theirs", what: `${CODEX_SKILLS} is a ${stat.isDirectory() ? "folder" : "file"} of yours` };
  const target = fs.readlinkSync(file);
  return target === CODEX_SKILLS_TARGET ? { kind: "ours" } : { kind: "theirs", what: `${CODEX_SKILLS} is a link to ${target}` };
}

/** Link .agents/skills to .claude/skills. Never touches anything else in .agents/: a folder or
 *  a link the user put at .agents/skills is theirs and stays. Returns
 *  linked/already-current/kept-yours/failed. */
function linkCodexSkills(root) {
  const at = codexSkillsAt(root);
  if (at) return at.kind === "ours" ? "already-current" : "kept-yours";
  if (DRY_RUN) return "linked";
  try {
    fs.mkdirSync(path.join(root, ".agents"), { recursive: true });
    fs.symlinkSync(CODEX_SKILLS_TARGET, path.join(root, CODEX_SKILLS), "dir");
    return "linked";
  } catch {
    return "failed";
  }
}

/** What the user reads when the link is not there, or null when it is. */
function codexSkillsNote(root, state) {
  if (state === "failed") return `could not link ${CODEX_SKILLS} to ${CODEX_SKILLS_TARGET}, so Codex does not list the harness skills. To fix it, run: mkdir -p .agents && ln -s ${CODEX_SKILLS_TARGET} ${CODEX_SKILLS}`;
  if (state !== "kept-yours") return null;
  return `${codexSkillsAt(root).what}, so Codex does not list the harness skills in .claude/skills. The harness leaves it. ` +
    `To give Codex the harness skills, move your skills into .claude/skills and replace it with a link: ln -s ${CODEX_SKILLS_TARGET} ${CODEX_SKILLS}`;
}

/** Merge the template's hook registrations into the project's settings.json additively:
 *  an entry naming a factory-shipped hook script is the factory's and is updated or added,
 *  everything else is the user's and stays. An unparseable file is reported and left. */
function mergeSettings(root) {
  const shippedFile = path.join(templateRoot(), ".claude", "settings.json");
  if (!fs.existsSync(shippedFile)) return null;
  const shippedText = fs.readFileSync(shippedFile, "utf8");
  const file = path.join(root, ".claude", "settings.json");
  if (!fs.existsSync(file)) {
    if (!DRY_RUN) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, shippedText);
    }
    return "refreshed";
  }
  const text = fs.readFileSync(file, "utf8");
  if (text === shippedText) return "already-current";
  let theirs;
  try {
    theirs = JSON.parse(text);
  } catch {
    return "kept-yours";
  }
  const shipped = JSON.parse(shippedText);
  let changed = false;
  if (typeof theirs.hooks !== "object" || theirs.hooks === null) theirs.hooks = {};
  // One command at a time, on the exact shipped path: a project command in a harness group, or
  // a script whose name ends like a harness hook, stays (audit UPD-C2).
  const kept = JSON.parse(JSON.stringify(theirs.hooks));
  stripOurHooks(kept);
  for (const [event, entries] of Object.entries(shipped.hooks || {})) kept[event] = [...entries, ...(Array.isArray(kept[event]) ? kept[event] : [])];
  if (JSON.stringify(kept) !== JSON.stringify(theirs.hooks)) {
    theirs.hooks = kept;
    changed = true;
  }
  // The output style is how the agent speaks, and the agreement says which one. A project
  // with no choice of its own gets the harness's. A project that named a different style
  // chose it, so that choice stands - which is also how a user turns this off.
  if (shipped.outputStyle && !theirs.outputStyle) {
    theirs.outputStyle = shipped.outputStyle;
    changed = true;
  }
  if (!changed) return "already-current";
  if (!DRY_RUN) fs.writeFileSync(file, JSON.stringify(theirs, null, 2) + "\n");
  return "refreshed";
}

// OpenCode loads a project plugin only when .opencode/opencode.json names it - a file in
// .opencode/plugins/ alone is not read on 1.18.27. The same ownership rule as settings.json:
// our entry is added or kept beside the project's own, an unparseable file is left alone.
const OPENCODE_CONFIG = ".opencode/opencode.json";
const OPENCODE_PLUGIN = "./.opencode/plugins/keep-going.js";

function mergeOpenCodeConfig(root) {
  const shippedFile = path.join(templateRoot(), ...OPENCODE_CONFIG.split("/"));
  if (!fs.existsSync(shippedFile)) return null;
  const shippedText = fs.readFileSync(shippedFile, "utf8");
  const file = path.join(root, ...OPENCODE_CONFIG.split("/"));
  if (!fs.existsSync(file)) {
    if (!DRY_RUN) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, shippedText);
    }
    return "refreshed";
  }
  const text = fs.readFileSync(file, "utf8");
  if (text === shippedText) return "already-current";
  let theirs;
  try {
    theirs = JSON.parse(text);
  } catch {
    return "kept-yours";
  }
  const plugins = Array.isArray(theirs.plugin) ? theirs.plugin : [];
  if (plugins.some((p) => String(Array.isArray(p) ? p[0] : p).includes("plugins/keep-going.js"))) return "already-current";
  theirs.plugin = [...plugins, OPENCODE_PLUGIN];
  if (!DRY_RUN) fs.writeFileSync(file, JSON.stringify(theirs, null, 2) + "\n");
  return "refreshed";
}

/** Take our plugin entry back out of a project's OpenCode config. A file with nothing else
 *  in it but the schema line was ours, and goes. Returns what happened, or null if nothing. */
function stripOpenCodeConfig(root) {
  const file = path.join(root, ...OPENCODE_CONFIG.split("/"));
  if (!fs.existsSync(file)) return null;
  let theirs;
  try {
    theirs = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
  const plugins = Array.isArray(theirs.plugin) ? theirs.plugin : [];
  const mine = plugins.filter((p) => !String(Array.isArray(p) ? p[0] : p).includes("plugins/keep-going.js"));
  if (mine.length === plugins.length) return null;
  if (mine.length) theirs.plugin = mine;
  else delete theirs.plugin;
  const rest = Object.keys(theirs).filter((k) => k !== "$schema");
  if (!rest.length) {
    fs.rmSync(file, { force: true });
    return "removed";
  }
  fs.writeFileSync(file, JSON.stringify(theirs, null, 2) + "\n");
  return "stripped";
}

/** Does a settings.json the project owns carry entries the harness put there? */
function settingsHasOurs(root) {
  return Boolean(readOurSettings(root));
}

function readOurSettings(root) {
  const file = path.join(root, ".claude", "settings.json");
  let theirs;
  try {
    theirs = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
  const ours = (entry) => (entry?.hooks || []).some((h) => ourCommand(h?.command));
  let shipped = {};
  for (const t of shippedTemplates(root).reverse()) {
    try {
      shipped = JSON.parse(fs.readFileSync(path.join(t, ".claude", "settings.json"), "utf8"));
    } catch {}
  }
  const hasHook = Object.values(theirs.hooks || {}).some((entries) => (entries || []).some(ours));
  const hasStyle = Boolean(shipped.outputStyle) && theirs.outputStyle === shipped.outputStyle;
  if (!hasHook && !hasStyle) return null;
  return { file, theirs, ours, hasStyle };
}

/** Take the harness's hook commands out of a hooks map, one command at a time: a command
 *  the project put in the same matcher group stays, and only a group left empty goes. Cursor's
 *  hooks.json has no groups: each entry is one command, and ours goes whole
 *  (audit C4). Returns whether anything was taken out. */
/** A command that runs a hook the harness shipped: its exact path, not a name that ends alike. */
function ourCommand(command) {
  return shippedHookScripts().some((s) =>
    new RegExp(`(^|[\\s"'/])\\.(?:factory|claude)/hooks/${s.replace(/[.]/g, "\\.")}(?=["'\\s]|$)`).test(String(command || "")));
}

function stripOurHooks(hooks) {
  const ours = (h) => ourCommand(h?.command);
  let changed = false;
  for (const [event, groups] of Object.entries(hooks || {})) {
    if (!Array.isArray(groups)) continue;
    const left = groups
      .filter((g) => !ours(g))
      .map((g) => (Array.isArray(g?.hooks) && g.hooks.some(ours) ? { ...g, hooks: g.hooks.filter((h) => !ours(h)) } : g))
      .filter((g) => !Array.isArray(g?.hooks) || g.hooks.length);
    if (JSON.stringify(left) === JSON.stringify(groups)) continue;
    changed = true;
    if (left.length) hooks[event] = left;
    else delete hooks[event];
  }
  return changed;
}

/** Take our hook entries back out of a .codex/hooks.json or .cursor/hooks.json that holds the
 *  project's own hooks too. A file with nothing left but its description or version was ours,
 *  and goes. With dry, only says whether there is anything to take out. Returns what happened,
 *  or null if nothing. */
const CODEX_HOOKS = ".codex/hooks.json";
const CURSOR_HOOKS = ".cursor/hooks.json";
const HOST_HOOK_FILES = [CODEX_HOOKS, CURSOR_HOOKS];
function stripHostHooks(root, rel, dry = false) {
  const file = path.join(root, rel);
  let theirs;
  try {
    theirs = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
  if (!stripOurHooks(theirs.hooks)) return null;
  if (dry) return "stripped";
  if (theirs.hooks && !Object.keys(theirs.hooks).length) delete theirs.hooks;
  if (!Object.keys(theirs).filter((k) => k !== "description" && k !== "version").length) {
    fs.rmSync(file, { force: true });
    return "removed";
  }
  fs.writeFileSync(file, JSON.stringify(theirs, null, 2) + "\n");
  return "stripped";
}

// Claude Code is wired in each project. Another host gets its wiring only where it is used: its
// command is on the PATH, or the project has files of that host that the harness did not write.
// .factory/config records the choice, so an update on another machine does not flip it (D159).
const HOSTS = {
  codex: { commands: ["codex"], files: [CODEX_HOOKS, `${HOME}/hooks/codex.mjs`] },
  cursor: { commands: ["cursor-agent", "cursor"], files: [CURSOR_HOOKS, `${HOME}/hooks/cursor.mjs`] },
  opencode: { commands: ["opencode"], files: [OPENCODE_CONFIG, ".opencode/plugins/keep-going.js"] },
};

function onPath(command) {
  return String(process.env.PATH || "").split(path.delimiter).filter(Boolean).some((dir) => {
    try {
      fs.accessSync(path.join(dir, command), fs.constants.X_OK);
      return fs.statSync(path.join(dir, command)).isFile();
    } catch {
      return false;
    }
  });
}

/** A file of a host that holds what some harness version wrote there. */
function shippedHostFile(root, rel) {
  const bytes = fs.readFileSync(path.join(root, rel));
  const shipped = path.join(templateRoot(), rel);
  return PRIOR_HOOK_HASHES.includes(sha256(bytes)) || (fs.existsSync(shipped) && bytes.equals(fs.readFileSync(shipped)));
}

/** The hosts this run wires, Claude Code first: --hosts, else the recorded choice, else what
 *  the machine and the project show. Read before a template file is copied in. */
function wantedHosts(root, flags) {
  let names;
  if (flags.hosts !== undefined) {
    names = String(flags.hosts).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    const unknown = names.filter((n) => n !== "claude" && !HOSTS[n]);
    if (unknown.length) fail("bad-args", `--hosts names a host the harness does not wire: ${unknown.join(", ")}. Use: claude, ${Object.keys(HOSTS).join(", ")}`);
  } else if (root && readConfig(root).hosts) {
    names = readConfig(root).hosts.split(",").map((s) => s.trim());
  } else {
    const own = (name) => root && fs.existsSync(path.join(root, `.${name}`)) &&
      [...dirFiles(path.join(root, `.${name}`)).keys()].some((rel) => !shippedHostFile(root, `.${name}/${rel}`));
    // Detection only adds or keeps a host: wiring that is in the project stays, because the PATH
    // of the app that runs update can miss a host (B072). Only --hosts or a recorded choice removes.
    const present = (n) => root && HOSTS[n].files.some((rel) => fs.existsSync(path.join(root, rel)));
    names = Object.keys(HOSTS).filter((n) => HOSTS[n].commands.some(onPath) || own(n) || present(n));
  }
  return ["claude", ...Object.keys(HOSTS).filter((n) => names.includes(n))];
}

/** Write one `key: value` line into .factory/config, in place of the old one. */
function setConfig(root, key, value) {
  const file = path.join(root, PATHS.config);
  const body = fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/\n*$/, "") : "";
  const lines = body ? body.split("\n").filter((l) => !l.startsWith(`${key}:`)) : [];
  const next = [...lines, `${key}: ${value}`].join("\n") + "\n";
  if (fs.existsSync(file) && fs.readFileSync(file, "utf8") === next) return false;
  if (!DRY_RUN) fs.writeFileSync(file, next);
  return true;
}

/** Record the hosts, and take out the wiring of each other host. A host goes only when each
 *  of its files is the harness's copy; a changed file keeps the whole host, and is named. */
function pruneHosts(root, hosts) {
  const recorded = setConfig(root, "hosts", hosts.join(", "));
  const removed = [];
  const kept = [];
  for (const [name, host] of Object.entries(HOSTS)) {
    if (hosts.includes(name)) continue;
    const present = host.files.filter((rel) => fs.existsSync(path.join(root, rel)));
    const changed = present.filter((rel) => !shippedHostFile(root, rel));
    if (changed.length) {
      kept.push(...changed);
      continue;
    }
    for (const rel of present) if (removeInside(root, path.dirname(rel), path.basename(rel))) removed.push(rel);
  }
  if (!DRY_RUN)
    for (const rel of [".codex", ".cursor", ".opencode/plugins", ".opencode"]) {
      try {
        if (fs.readdirSync(path.join(root, rel)).length === 0) fs.rmdirSync(path.join(root, rel));
      } catch {}
    }
  return { chosen: hosts, removed, kept, recorded };
}

/** Take the harness's hook entries and output style back out of a settings.json the
 *  project owns, and leave every other key exactly as it was. */
function stripOurSettings(root) {
  const found = readOurSettings(root);
  if (!found) return;
  const { file, theirs, hasStyle } = found;
  stripOurHooks(theirs.hooks);
  if (theirs.hooks && !Object.keys(theirs.hooks).length) delete theirs.hooks;
  if (hasStyle) delete theirs.outputStyle;
  // A file with nothing left in it was ours all along - an older template's settings.json,
  // repointed by an update since - so it goes rather than staying behind as `{}`.
  if (!Object.keys(theirs).length) {
    fs.rmSync(file, { force: true });
    return "removed";
  }
  fs.writeFileSync(file, JSON.stringify(theirs, null, 2) + "\n");
  return "stripped";
}

/** One line per retired tool this project still teaches, and where to get the fix. */
function driftLines(drift) {
  if (!drift.length) return "";
  return (
    "\n\n" +
    drift
      .map(
        (d) =>
          `  the harness retired ${d.skill}, and ${d.lingering.length} file${d.lingering.length === 1 ? " here still teaches" : "s here still teach"} its tool:\n` +
          d.lingering.map((f) => `    ${f}`).join("\n") +
          `\n  only a rewrite fixes those - ${FACTORY} skills drift ${d.skill} has the prompt`,
      )
      .join("\n\n")
  );
}

/** The file holding this project's agreement, relative to the root. */
function agreementFile(root) {
  return fs.existsSync(path.join(root, HOME, "working-agreement.md")) ? `${HOME}/working-agreement.md` : "AGENTS.md";
}

/** The agreement body with the skills region taken out and blank runs normalised. The
 *  region is rendered per project from whatever skills are installed, so two agreements
 *  can only be compared around it. */
function strippedAgreement(text) {
  const open = text.indexOf(SKILLS_OPEN);
  const close = text.indexOf(SKILLS_CLOSE);
  const body = open !== -1 && close > open ? text.slice(0, open) + text.slice(close + SKILLS_CLOSE.length) : text;
  return body.replace(/\n{3,}/g, "\n\n").replace(/\n*$/, "\n");
}

// A block a tool writes into AGENTS.md by itself, such as the one `next dev` keeps there. It
// is neither the harness's words nor the project's: a refresh keeps it, and no comparison
// counts it.
const TOOL_BLOCK = /<!-- BEGIN:([\w.-]+) -->[\s\S]*?<!-- END:\1 -->\n?/g;

/** The agreement as `.factory/working-agreement.md` must spell it. Claude Code resolves an
 *  import from the file that holds it, so beside the board the import of project.md drops
 *  the folder. */
function besideImport(text) {
  return text.replace(new RegExp(`^@${HOME}/project\\.md$`, "m"), "@project.md");
}

/** The agreement as it compares with what the harness shipped: no skills region, no tool
 *  block, and the import spelled as AGENTS.md spells it. */
function agreementBody(text) {
  return strippedAgreement(text.replace(TOOL_BLOCK, "").replace(/^@project\.md$/m, `@${HOME}/project.md`));
}

const lineKey = (line) => sha256(line.trimEnd()).slice(0, 12);

/** The lines of this project's agreement that no harness version ever shipped: the project's
 *  own words, which belong in project.md. A line an older version shipped is the harness's
 *  even when the current version changed it, so a project on an old version is not told to
 *  move harness text. */
function agreementExtras(root) {
  const shippedFile = path.join(templateRoot(), "AGENTS.md");
  const file = path.join(root, agreementFile(root));
  if (!fs.existsSync(file)) return [];
  const known = new Set([...SHIPPED_AGREEMENT_LINES, ...(fs.existsSync(shippedFile) ? fs.readFileSync(shippedFile, "utf8").split("\n").map(lineKey) : [])]);
  return agreementBody(fs.readFileSync(file, "utf8"))
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l) => l.trim() && !known.has(lineKey(l)));
}

/** AGENTS.md holds the harness's words only (D135), so update brings it to the current
 *  version whenever every line in it is one the harness shipped. A line the harness never
 *  shipped is the project's: the file stays, and update names the lines to move to
 *  project.md. The skills region is re-rendered and a tool block is put back. */
function refreshAgreement(root) {
  const shippedFile = path.join(templateRoot(), "AGENTS.md");
  const rel = agreementFile(root);
  const file = path.join(root, rel);
  if (!fs.existsSync(shippedFile) || !fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, "utf8");
  const body = agreementBody(text);
  const shipped = fs.readFileSync(shippedFile, "utf8");
  if (body === strippedAgreement(shipped)) return "already-current";
  const record = path.join(root, HOME, "template-agreement");
  const prior = ACTIVE_TEMPLATE === "marketing" && fs.existsSync(record) ? fs.readFileSync(record, "utf8").trim() : null;
  if (sha256(body) !== prior && !PRIOR_AGREEMENT_HASHES.includes(sha256(body)) && agreementExtras(root).length) return "kept-yours";
  if (DRY_RUN) return "refreshed";
  const blocks = text.match(TOOL_BLOCK) || [];
  const next = rel === "AGENTS.md" ? shipped : besideImport(shipped);
  fs.writeFileSync(file, blocks.length ? `${next.trimEnd()}\n\n${blocks.map((b) => b.trimEnd()).join("\n\n")}\n` : next);
  writeRegion(root);
  rememberMarketingAgreement(root);
  return "refreshed";
}

/** A file of the project's own, written once when it is missing: the rules in project.md,
 *  the recipe and the feature map in verify.md. Update never changes it. */
function ensureProjectFile(root, rel) {
  const from = path.join(templateRoot(), rel);
  if (fs.existsSync(path.join(root, rel)) || !fs.existsSync(from)) return null;
  if (!DRY_RUN) fs.copyFileSync(from, path.join(root, rel));
  return "written";
}

function cmdUpdate(positional, flags) {
  const from = path.resolve(positional[0] || flags.project || process.cwd());
  const root = findRoot(from);
  if (!root) {
    fail("not-a-project", `${from} is not a factory project (looked for ${HOME}/tickets/todo upwards)`, {
      command: "factory init <directory>",
    });
  }
  setFactoryPrefix(root);
  refuseNewerProject(root);
  DRY_RUN = Boolean(flags["dry-run"]);
  const detected = flags.hosts === undefined && !readConfig(root).hosts;
  const hostNames = wantedHosts(root, flags);
  const otherHosts = Object.entries(HOSTS).filter(([n]) => !hostNames.includes(n)).flatMap(([, h]) => h.files);

  const cliStale = !cliIsCurrent(root);
  // A ./factory that is not a shim the harness wrote is the project's own file (audit UPD-C3).
  const ownShim = fs.existsSync(path.join(root, "factory")) && !isShim(path.join(root, "factory"));
  // One backup: the hand copies of older roll-outs go, and a new version copies what it replaces.
  if (!DRY_RUN) {
    for (const rel of oldBackups(root)) removeInside(root, PATHS.state, path.basename(rel));
    if (cliStale) backupHarness(root);
  }
  // null, not [], when there are no templates beside this copy: "none were stale" and "none
  // could be looked at" are different answers and only one of them is safe to call current.
  const retiredSkills = retireSkills(root);
  if (!DRY_RUN && Object.values(retiredSkills).includes("retired")) writeRegion(root);
  const stale = haveTemplates() ? staleSkills(root) : null;
  // The other surfaces follow the same ownership rule and the same null: without templates
  // there is nothing honest to compare against.
  const hooks = haveTemplates() ? refreshHooks(root, otherHosts) : null;
  const hosts = pruneHosts(root, hostNames);
  if (detected) hosts.note = `hosts kept as found: ${hostNames.join(", ")}. To choose them: factory update --hosts claude,codex`;
  const styles = haveTemplates() ? refreshClaudeFiles(root, "output-styles", PRIOR_STYLE_HASHES) : null;
  const agents = haveTemplates() ? refreshClaudeFiles(root, "agents", SHIPPED_AGENT_HASHES) : null;
  // A link, not a copy: it needs no templates, so the project's own CLI makes it too.
  const codexSkills = linkCodexSkills(root);
  const codexNote = codexSkillsNote(root, codexSkills);
  const settings = haveTemplates() ? mergeSettings(root) : null;
  const opencode = haveTemplates() && hostNames.includes("opencode") ? mergeOpenCodeConfig(root) : null;
  const agreementBody = haveTemplates() ? refreshAgreement(root) : null;
  const projectRules = haveTemplates() ? ensureProjectFile(root, `${HOME}/project.md`) : null;
  const verifyFile = haveTemplates() ? ensureProjectFile(root, PATHS.verify) : null;
  const support = refreshTemplateSupport(root);
  // The folder `factory agent start` writes into. Made rather than copied, for the same
  // reason the ticket tree is: an empty directory does not survive a copy.
  if (!DRY_RUN) keepDir(path.join(root, HOME, "agents"));
  // refreshHooks may have just written .githooks/ into a project that never had it, so
  // pointing git at it belongs here and not only in init.
  const gitHooks = enableGitHooks(root);
  // A hook that commits the board is worth nothing while git is told to ignore the board.
  // An existing project has its own .gitignore and, until now, nothing ever looked at it.
  const ignore = ignoreBoard(root);
  const warning = boardIgnoredWarning(ignore.blocked);
  // Without templates the hooks could not be written, so name the ones not on disk. The
  // names come from SHIPPED_HOOKS because the template folder is not here to read.
  const notRefreshed = haveTemplates() ? [] : NOT_REFRESHED;
  const missing = haveTemplates() ? [] : [
    ...SHIPPED_HOOKS.filter((rel) => !otherHosts.includes(rel) && !fs.existsSync(path.join(root, rel))),
    ...(gitHooks === null && hooksPathUnset(root) ? ["core.hooksPath"] : []),
  ];

  // A skill can be brought up to date by copying a folder. A tool the harness retired
  // cannot: the words live in the project's own README, memory and scripts, and only a
  // person or an agent can rewrite those. So update names them rather than pretending.
  const drift = [];
  for (const r of RETIRED) {
    if (installedSkills(root).some((s) => s.name === r.name)) continue;
    const lingering = findLingering(root, r);
    if (lingering.length) drift.push({ skill: r.name, lingering });
  }

  const written = { ...(hooks || {}), ...(styles || {}), ...(agents || {}), ...support, ...retiredSkills };
  const refreshedHooks = Object.entries(written).filter(([, s]) => s === "refreshed").map(([f]) => f);
  const retiredHooks = Object.entries(written).filter(([, s]) => s === "retired").map(([f]) => f);
  const keptHooks = Object.entries(written).filter(([, s]) => s === "kept-yours").map(([f]) => f);
  const kept = [
    ...(haveTemplates() ? projectOwnedSkills(root).map((n) => `.claude/skills/${n}`) : []),
    ...(haveTemplates() ? editedSkills(root).flatMap((n) => editedSkillFiles(root, n)) : []),
    ...keptHooks,
    ...(settings === "kept-yours" ? [".claude/settings.json"] : []),
    ...(opencode === "kept-yours" ? [OPENCODE_CONFIG] : []),
    ...(agreementBody === "kept-yours" ? [agreementFile(root)] : []),
    ...(codexSkills === "kept-yours" ? [CODEX_SKILLS] : []),
    ...(ownShim ? ["factory"] : []),
    ...hosts.kept,
  ];
  const extraLines = agreementBody === "kept-yours" ? agreementExtras(root) : [];
  const divergence = agreementBody === "kept-yours"
    ? `${agreementFile(root)} has lines the harness never shipped, so update leaves it. ` +
      `Move these lines to ${HOME}/project.md, then run update again:\n` +
      extraLines.map((l) => `      ${l}`).join("\n")
    : null;
  const surfaces = {
    cli: cliStale ? "refreshed" : "already-current",
    skills: stale === null ? null : stale.length ? "refreshed" : "already-current",
    hooks,
    outputStyles: styles,
    agents,
    codexSkills,
    hosts,
    ...(ACTIVE_TEMPLATE === "marketing" ? { templateSupport: support } : {}),
    settings,
    opencode,
    gitHooks,
    gitignore: ignore.state,
    ...(ignore.blocked?.length ? { boardIgnored: ignore.blocked } : {}),
    ...(drift.length ? { drift } : {}),
    agreement: agreementBody,
    projectRules,
    verify: verifyFile,
  };
  const updated =
    cliStale || Boolean(stale?.length) || refreshedHooks.length > 0 || retiredHooks.length > 0 || settings === "refreshed" || opencode === "refreshed" ||
    agreementBody === "refreshed" || projectRules === "written" || verifyFile === "written" || gitHooks === "enabled" || ignore.state === "refreshed" ||
    codexSkills === "linked" || hosts.removed.length > 0 || hosts.recorded;

  if (!updated) {
    return out(
      // null, not [], so a reader of `skills` alone cannot mistake "could not look" for
      // "nothing stale".
      { status: "ok", command: "update", project: root, updated: false, version: VERSION, skills: stale, surfaces,
        ...(DRY_RUN ? { dryRun: true } : {}),
        ...(kept.length ? { kept } : {}), ...(divergence ? { divergence, extraLines } : {}),
        ...(codexNote ? { codexSkillsNote: codexNote } : {}),
        ...(warning ? { warning } : {}), ...(stale ? {} : { note: NO_TEMPLATES, notRefreshed, missing }) },
      `${root} already has this harness's CLI${stale ? " and skills" : ""}` +
        (kept.length ? `\n\nkept as yours: ${kept.join(", ")}` : "") +
        (codexNote ? `\n  ${codexNote}` : "") +
        (gitHooks === "pending" ? `\n\n.githooks is shipped but idle - run: ${HOOKS_PATH_HINT}` : "") +
        (divergence ? `\n  ${divergence}` : "") +
        driftLines(drift) +
        (stale ? "" : `\n\n${NO_TEMPLATES}`) +
        missingLines(missing) +
        boardIgnoredLines(ignore.blocked),
    );
  }

  const files = [];
  const lines = [];
  if (cliStale) {
    if (!DRY_RUN) installCli(root, true);
    files.push(PATHS.cli, PATHS.version, ...(ownShim ? [] : ["factory"]));
    lines.push(`  ${PATHS.cli}`, `  ${PATHS.version} -> ${VERSION}`, ...(ownShim ? [] : ["  factory"]));
  }
  const skills = stale || [];
  // A dry run names the file the region would land in without rewriting it.
  const agreement = !skills.length ? null : DRY_RUN ? agreementFile(root) : refreshSkills(root, skills);
  for (const name of skills) {
    files.push(`.claude/skills/${name}`);
    lines.push(`  .claude/skills/${name}`);
  }
  // One line for one file: the refresh of the agreement names it below (audit UPD-L4).
  if (agreement && agreementBody !== "refreshed") lines.push(`  ${agreement} rewritten`);
  for (const f of refreshedHooks) {
    files.push(f);
    lines.push(`  ${f}`);
  }
  for (const f of retiredHooks) lines.push(`  ${f} removed - ${RETIRED_HOOK_NOTES[f]}`);
  for (const f of hosts.removed) lines.push(`  ${f} removed - not a host of this project`);
  if (hosts.recorded) lines.push(`  ${PATHS.config} (hosts: ${hostNames.join(", ")})`);
  if (hosts.note) lines.push(`  ${hosts.note}`);
  if (settings === "refreshed") {
    files.push(".claude/settings.json");
    lines.push("  .claude/settings.json (factory hook entries and output style merged, yours kept)");
  }
  if (opencode === "refreshed") {
    files.push(OPENCODE_CONFIG);
    lines.push(`  ${OPENCODE_CONFIG} (the stop plugin named in the plugin list, yours kept)`);
  }
  if (agreementBody === "refreshed") {
    files.push(agreementFile(root));
    lines.push(`  ${agreementFile(root)}`);
  }
  if (projectRules === "written") {
    files.push(`${HOME}/project.md`);
    lines.push(`  ${HOME}/project.md (written once - the rules of this project go here)`);
  }
  if (verifyFile === "written") {
    files.push(PATHS.verify);
    lines.push(`  ${PATHS.verify} (written once - how to start and drive the product, and its feature map)`);
  }
  if (ignore.state === "refreshed") {
    files.push(".gitignore");
    lines.push("  .gitignore (the board's text tracked; state, logins and images kept out)");
  }
  if (codexSkills === "linked") {
    files.push(CODEX_SKILLS);
    lines.push(`  ${CODEX_SKILLS} -> ${CODEX_SKILLS_TARGET} (Codex lists the harness skills)`);
  }
  if (gitHooks === "enabled") lines.push("  core.hooksPath -> .githooks");
  if (gitHooks === "pending") lines.push(`  .githooks is shipped but idle - run: ${HOOKS_PATH_HINT}`);
  if (kept.length) lines.push(`  kept as yours: ${kept.join(", ")}`);
  if (codexNote) lines.push(`  ${codexNote}`);
  if (divergence) lines.push(`  ${divergence}`);
  const driftText = driftLines(drift);
  if (driftText) lines.push(driftText.trimStart());

  out(
    { status: "ok", command: "update", project: root, updated: true, version: VERSION, files, skills: stale, agreement,
      surfaces, ...(DRY_RUN ? { dryRun: true } : {}), ...(retiredHooks.length ? { retired: retiredHooks } : {}),
      ...(kept.length ? { kept } : {}), ...(divergence ? { divergence, extraLines } : {}),
      ...(codexNote ? { codexSkillsNote: codexNote } : {}),
      ...(warning ? { warning } : {}), ...(stale ? {} : { note: NO_TEMPLATES, notRefreshed, missing }) },
    // "updated" alone would be a lie while hooks are still missing: say what this copy
    // could refresh, then what is not there.
    (DRY_RUN ? `would update ${root} - nothing written` : missing.length ? `updated what ${PATHS.cli} can refresh in ${root}` : `updated ${root}`) +
      `\n\n${lines.join("\n")}\n\n` +
      (stale ? "" : `${NO_TEMPLATES}${missingLines(missing)}\n\n`) +
      `the board and ${PATHS.memory} were not touched` +
      boardIgnoredLines(ignore.blocked),
  );
}

// Add the harness to a repository that already exists. Never overwrites anything
// the project already has: an existing AGENTS.md, README or .gitignore is left alone
// and reported, so adopting the harness cannot damage the project.
/** The directories a project needs, made rather than copied.
 *
 *  They used to arrive with the template, which meant trusting empty directories to survive
 *  git, a vendoring copy, and an installer - and the installer dropped them, so a packaged
 *  app scaffolded projects with no ticket tree at all. A directory is cheap to make and
 *  impossible to lose this way. */
function makeTree(dir) {
  for (const d of [
    ...ALL_STATUSES.map((s) => path.join(HOME, "tickets", s)),
    path.join(HOME, "milestones"),
    path.join(HOME, "artifacts", "design"),
    path.join(HOME, "plans"),
    path.join(HOME, "agents"),
    path.join(HOME, "state"),
  ]) {
    keepDir(path.join(dir, d));
  }
}

/** Make a directory the board needs, with the .gitkeep that makes git carry it. Git tracks
 *  files and not directories, so a directory made without one is a directory that is not in
 *  the clone - and `factory agent start` then writes into a folder nobody else has. */
function keepDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const keep = path.join(dir, ".gitkeep");
  if (!fs.existsSync(keep)) fs.writeFileSync(keep, "");
}

function cmdInit(positional, flags) {
  const dir = path.resolve(positional[0] || flags.project || process.cwd());
  if (!fs.existsSync(dir)) fail("no-such-directory", `${dir} does not exist`);
  if (fs.existsSync(path.join(dir, HOME, "tickets", "todo"))) {
    fail("already-a-project", `${dir} is already a factory project`, {
      command: "./factory next",
    });
  }

  wantedSkills(flags);
  // Read before a file is copied in: a host folder here now holds the project's own files.
  const hostNames = wantedHosts(dir, flags);
  const template = path.join(templateRoot());
  const added = [];
  const skipped = [];

  // Read before a single file is copied in: a skill folder standing here now is the
  // project's own, whatever the template happens to call it. dropUnwanted is handed this
  // set and leaves every name in it alone.
  const theirSkills = new Set(fs.existsSync(skillsDir(dir)) ? fs.readdirSync(skillsDir(dir)) : []);

  // Only the harness's own surface. The project keeps its package.json, README, tests.
  //
  // Merge rather than copy-or-skip. A project that already has a `.claude/` - its own
  // skills, its own settings - would otherwise be handed none of the harness's, and the
  // working agreement would name skills that were never installed.
  const merge = (from, to, rel) => {
    if (!fs.existsSync(from)) return;
    if (!fs.existsSync(to)) {
      const scratch = path.join(template, HOME, "state") + path.sep;
      fs.cpSync(from, to, { recursive: true, filter: (f) => !f.startsWith(scratch) || path.basename(f) === ".gitkeep" });
      added.push(rel);
      return;
    }
    if (!fs.statSync(from).isDirectory()) {
      skipped.push(rel);
      return;
    }
    // A skill folder that is already there and carries no harness: true stamp is the
    // project's, whole. Walking into it would leave harness files inside a folder no
    // harness command will ever take back, or stamp a folder that only held their files.
    if (path.dirname(rel) === ".claude/skills" && !readSkill(path.dirname(to), path.basename(to))?.ours) {
      skipped.push(rel);
      return;
    }
    for (const entry of fs.readdirSync(from))
      merge(path.join(from, entry), path.join(to, entry), `${rel}/${entry}`);
  };
  for (const name of ["AGENTS.md", ".claude", ...Object.keys(HOSTS).filter((n) => hostNames.includes(n)).map((n) => `.${n}`), ".githooks", HOME,
    ...(ACTIVE_TEMPLATE === "marketing" ? [".agents", "brand", "plans", "campaigns", "VENDOR.md"] : [])])
    merge(path.join(template, name), path.join(dir, name), name);

  // merge() leaves a file that already exists, which for settings.json meant a repo with
  // its own Claude Code settings got the harness without the stop hook or the output
  // style. Merging is additive and keeps every entry the project wrote.
  const settingsRel = ".claude/settings.json";
  if (skipped.includes(settingsRel)) {
    const merged = mergeSettings(dir);
    if (merged === "refreshed") {
      skipped.splice(skipped.indexOf(settingsRel), 1);
      added.push(`${settingsRel} (the hook and the output style merged into yours)`);
    }
  }
  // The same for OpenCode's config: a project with its own gets our plugin added to its list.
  if (skipped.includes(OPENCODE_CONFIG) && mergeOpenCodeConfig(dir) === "refreshed") {
    skipped.splice(skipped.indexOf(OPENCODE_CONFIG), 1);
    added.push(`${OPENCODE_CONFIG} (the stop plugin added to yours)`);
  }

  makeTree(dir);

  declareTemplate(dir);
  pruneHosts(dir, hostNames);

  // The shim is the one thing init does overwrite - it has to point at the CLI just
  // installed - so it is reported as written, not as left alone.
  const shimState = installCli(dir, true);
  const hadShim = shimState === true;
  if (shimState === "theirs") {
    added.push(`${PATHS.cli} (your ./factory is not a factory shim and stays - run node ${PATHS.cli})`);
    skipped.push("factory");
  } else added.push(PATHS.cli, hadShim ? "factory (your existing shim now points at the new CLI)" : "factory");

  // A repository with its own AGENTS.md keeps it and gets the agreement beside it, with one
  // pointer appended. That is an edit, so AGENTS.md moves out of "left alone" and is named
  // the way settings.json and CLAUDE.md already are - a file this run changed.
  const beside = placeAgreement(dir);
  if (beside) {
    added.push(beside);
    const agreementRel = "AGENTS.md";
    if (skipped.includes(agreementRel)) skipped.splice(skipped.indexOf(agreementRel), 1);
    added.push(`${agreementRel} (the pointer added to the one already there)`);
  }
  // A repository that already keeps a .claude/ is merged folder by folder, so each optional
  // skill arrives as its own line in the report and is then taken back out again. Reporting
  // the copy would name a folder that is not there by the time the report is read.
  // init is the takeover of a project that exists, so it turns the optional adopt skill on.
  for (const name of dropUnwanted(dir, { ...flags, with: [flags.with, "adopt"].filter(Boolean).join(",") }, theirSkills)) {
    const at = added.indexOf(`.claude/skills/${name}`);
    if (at !== -1) added.splice(at, 1);
  }
  // A new project gets this through the shipped .gitignore. An existing repo has its own,
  // and it has to say the same three things: the board's text is trackable, and the scratch
  // state, the logins and the captured images are not.
  const ignore = ignoreBoard(dir);
  const warning = boardIgnoredWarning(ignore.blocked);
  if (ignore.state === "refreshed") added.push(".gitignore (state, logins and images kept out; the board's text tracked)");
  // A git hook only runs when core.hooksPath names the folder it is in. An adopted project
  // is a repository already, so this is the run that can set it.
  // The hooks in the repository's own hooks folder stop running when core.hooksPath moves,
  // so they are listed before it moves (B043).
  const gitDirHooks = (() => {
    const r = spawnSync("git", ["rev-parse", "--git-path", "hooks"], { cwd: dir, encoding: "utf8", timeout: 10_000 });
    const folder = r.status === 0 ? path.resolve(dir, r.stdout.trim()) : null;
    return folder && fs.existsSync(folder) ? fs.readdirSync(folder).filter((f) => !f.endsWith(".sample")) : [];
  })();
  const gitHooks = enableGitHooks(dir);
  if (gitHooks === "enabled") added.push("core.hooksPath -> .githooks");
  // Said, never refused: a git hook that does not run is a guard the user thinks they have.
  const hookWarnings = [];
  const preCommit = path.join(dir, ".githooks/pre-commit");
  const shippedPreCommit = path.join(template, ".githooks/pre-commit");
  if (fs.existsSync(preCommit) && fs.existsSync(shippedPreCommit) && !fs.readFileSync(preCommit).equals(fs.readFileSync(shippedPreCommit))) {
    hookWarnings.push(`the credentials guard is not active: .githooks/pre-commit is yours and stays, so git does not refuse a commit that stages ${PATHS.credentials}. Add the check from ${path.join(TEMPLATES, "basic/.githooks/pre-commit")} to your hook.`);
  }
  if (gitHooks === "kept-yours") {
    const current = spawnSync("git", ["config", "--local", "--get", "core.hooksPath"], { cwd: dir, encoding: "utf8", timeout: 10_000 }).stdout.trim();
    hookWarnings.push(`the credentials guard is not active: core.hooksPath points at ${current}, so git does not run .githooks/pre-commit, which refuses a commit that stages ${PATHS.credentials}. Call .githooks/pre-commit from your own pre-commit hook.`);
  }
  if (gitHooks === "enabled" && gitDirHooks.length) {
    hookWarnings.push(`core.hooksPath now points at .githooks, so git no longer runs your hooks in .git/hooks: ${gitDirHooks.join(", ")}. Move them to .githooks to keep them. uninstall points git back.`);
  }
  const codexSkills = linkCodexSkills(dir);
  const codexNote = codexSkillsNote(dir, codexSkills);
  if (codexSkills === "linked") added.push(`${CODEX_SKILLS} -> ${CODEX_SKILLS_TARGET} (Codex lists the harness skills)`);
  const linked = linkClaudeToAgents(dir);
  if (linked === "written") added.push("CLAUDE.md");
  else if (linked === "appended") added.push("CLAUDE.md (the import added to the one already there)");
  refreshTemplateSupport(dir);
  rememberMarketingAgreement(dir);

  // The list is read back off the disk before it is printed. Init once named a skill under
  // "left alone" and deleted it in the same run, and the report is the reason nobody
  // noticed: a claim about a file that is never checked against the file is a check that
  // passes without checking. Anything that did not survive is named as gone instead of
  // being quietly dropped, so the next such bug arrives with a witness.
  const here = (rel) => fs.existsSync(path.join(dir, rel));
  const left = skipped.filter(here);
  const gone = skipped.filter((rel) => !here(rel));

  // With nothing to list, the line says nothing was touched - which is a claim, and the
  // shim is the one file that makes it untrue.
  const none = hadShim
    ? "nothing existing was touched but ./factory, which has to point at the new CLI"
    : "nothing existing was touched";
  const note =
    (left.length ? `left alone (already present): ${left.join(", ")}` : none) +
    (gone.length ? `\n\ngone (init must never remove these - please report it): ${gone.join(", ")}` : "");

  out(
    { status: "ok", command: "init", template: ACTIVE_TEMPLATE, project: dir, added, skipped: left, gitHooks, codexSkills, layout: layout(),
      ...(codexNote ? { codexSkillsNote: codexNote } : {}),
      gitignore: ignore.state, ...(ignore.blocked?.length ? { boardIgnored: ignore.blocked } : {}),
      ...(warning ? { warning } : {}), ...(hookWarnings.length ? { hookWarnings } : {}), ...(gone.length ? { gone } : {}), next: { kind: ACTIVE_TEMPLATE === "marketing" ? "marketing-setup" : "adopt" } },
    `initialised ${dir}\n\n${added.map((f) => "  + " + f).join("\n")}\n\n${note}\n\n` +
      (gitHooks === "pending" ? `not a git repo yet - for the commit-msg warning run:\n  ${HOOKS_PATH_HINT}\n\n` : "") +
      (gitHooks === "kept-yours" ? "core.hooksPath already points elsewhere - yours, so it stays\n\n" : "") +
      hookWarnings.map((w) => `warning: ${w}\n\n`).join("") +
      (codexNote ? `warning: ${codexNote}\n\n` : "") +
      `everything the harness owns is in ${PATHS.home}, including memory.md\n\n` +
      (ACTIVE_TEMPLATE === "marketing" ? "next: use marketing-setup to read existing material and agree the company setup" : `next: use the adopt skill to map this project's existing decisions\n      and todos into ${PATHS.tickets} and ${PATHS.memory}`) +
      boardIgnoredLines(ignore.blocked),
  );
}

function cmdTicketNew(root, positional, flags) {
  const title = positional[0];
  if (!title) fail("bad-args", 'factory ticket new needs a title: factory ticket new "Add login"');
  oneLine(title, "the title");
  oneLine(flags.owner, "--owner");
  oneLine(flags.milestone, "--milestone");
  oneLine(flags["blocked-by"], "--blocked-by");
  oneLine(flags.serves, "--serves");

  // The brief lines the ticket serves. Only a project with a brief writes the line at all.
  const { brief, serves } = parseServes(root, flags.serves);
  const servesLine = !brief && !serves.length ? null : `serves:${serves.length ? " " + servesValue(serves) : ""}`;
  oneLine(flags.touches, "--touches");
  const touches = flags.touches === undefined ? [] : parseTouches(root, flags.touches);

  const typeKey = (flags.type || "feature").toLowerCase();
  const letter = TYPES[typeKey];
  if (!letter) {
    fail("bad-args", `--type must be one of: ${Object.keys(TYPES).join(", ")}`);
  }

  withBoardLock(root, () => {
    // An ambiguous board hands out ids nothing can trust, so it is refused before one is.
    const tickets = readTickets(root);
    refuseIfAmbiguous(tickets);
    const id = allocateId(tickets, letter);

    const blockedBy = (flags["blocked-by"] || "")
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

    const known = new Set(tickets.map((t) => t.id.toUpperCase()));
    const unknown = blockedBy.filter((b) => !known.has(b));
    if (unknown.length) {
      fail("unknown-blocker", `no such ticket: ${unknown.join(", ")}`, {
        command: `${FACTORY} ticket list`,
      });
    }

    // Stored uppercased, so a hand-typed `--milestone m1` and the file it names agree.
    const milestone = (flags.milestone || "").toUpperCase();
    if (milestone) {
      const ids = readMilestones(root).map((m) => m.id.toUpperCase());
      if (!ids.includes(milestone)) {
        fail("unknown-milestone", `no milestone ${flags.milestone}`, {
          command: `${FACTORY} milestone new "<title>"   # then retry, or drop --milestone`,
        });
      }
    }

    // An owner named here is a person, and the ticket leaves the agent's queue at birth -
    // which is how work gets filed for somebody else without ever being handed out.
    const owner = String(flags.owner || AGENT_OWNER).trim() || AGENT_OWNER;

    const front = [
      "---",
      `id: ${id}`,
      `title: ${title}`,
      `milestone: ${milestone}`,
      `blocked-by: [${blockedBy.join(", ")}]`,
      "waiting-on:",
      `owner: ${owner}`,
      ...(servesLine ? [servesLine] : []),
      ...(touches.length ? [`touches: [${touches.join(", ")}]`] : []),
      "---",
    ].join("\n");

    const body = `

## Goal

One sentence on what has to become true.

## Done when

- [ ] Something you can observe being true or false
- [ ] Another one

## Steps

${STEPS[typeKey].map((s) => `- [ ] ${s}`).join("\n")}
`;

    const rel = path.join(HOME, "tickets", "todo", `${id}-${slugify(title)}.md`);
    // wx: a filename collision is a bug or a race, and either way overwriting a ticket
    // in silence is worse than erroring loudly.
    fs.writeFileSync(path.join(root, rel), front + body, { flag: "wx" });

    const after = [
      ...tickets,
      { id, title, milestone, blockedBy, owner, serves, touches, status: "todo", path: rel, waitingOn: "" },
    ];
    const { open, done } = boardCounts(after);
    // A board that only grows since work was last handed out is worth one gentle line.
    const last = readLastNext(root);
    const growing = last && typeof last.open === "number" && open > last.open && done === last.done;
    const hint = growing
      ? `The board is growing: ${open} open now against ${last.open} at the last ${FACTORY} next, and done/ has not moved. Filing is fine - just make sure building keeps pace.`
      : undefined;

    // The new ticket, and every ticket it just declared it waits on - naming a blocker is
    // exactly the act that turns one of them into a hub, so this is the moment to say so.
    const warnings = shapeWarnings(root, after, [id, ...blockedBy], milestone || null);

    out(
      { status: "ok", command: "ticket new", item: id, title, path: rel, status_folder: "todo", owner, open, done,
        ...(hint ? { hint } : {}), ...(warnings.length ? { warnings } : {}), layout: layout() },
      `created ${id}  ${title}\n  ${rel}` +
        (owner === AGENT_OWNER ? "" : `\n  owned by ${owner} - ${FACTORY} next will skip it`) +
        (hint ? `\n  ${hint}` : "") +
        warningLines(warnings),
    );
  });
}

// The repair for two files claiming one id in the same folder: give one of them a fresh
// id and the filename to match. Runs under the lock, because it is an id allocation.
/** Rewrite one frontmatter key on a ticket in place, adding it when an older ticket
 *  does not have the line yet. The body is never touched. */
function setField(root, ticket, key, value) {
  const file = path.join(root, ticket.path);
  const text = fs.readFileSync(file, "utf8");
  const m = text.match(FRONT_RE);
  if (!m) fail("bad-ticket", `${ticket.id} has no frontmatter`, { command: `${FACTORY} ticket show ${ticket.id}` });
  const eol = m[0].match(/\r\n?|\n/)[0];
  const line = value ? `${key}: ${value}` : `${key}:`;
  const has = new RegExp(`^${key}:.*$`, "m");
  // A function, so a `$` in the value is written as it is (audit CLI-M1).
  const front = has.test(m[1]) ? m[1].replace(has, () => line) : `${m[1]}${eol}${line}`;
  // Whole or not at all: a temp file beside it, then a rename.
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, `---${eol}${front}${eol}---${eol}` + text.slice(m[0].length));
  fs.renameSync(temp, file);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

/** Replace a named `## ` section of a ticket body, or append it when it is absent.
 *  A ticket is the only durable record of a piece of work, so what a session learned
 *  about it - the checks it ran, the commits that closed it - is written here rather
 *  than said in a transcript that a compaction throws away. */
function sectionRange(text, heading) {
  const start = text.search(new RegExp(`^## ${heading}[ \\t]*$`, "m"));
  if (start < 0) return null;
  // Search from one character in, so the heading line itself is not the match found.
  const after = text.slice(start + 1).search(/^## /m);
  return { start, end: after < 0 ? text.length : start + 1 + after };
}

function setSection(root, ticket, heading, lines) {
  const file = path.join(root, ticket.path);
  const text = fs.readFileSync(file, "utf8");
  const block = `## ${heading}\n\n${lines.join("\n")}\n\n`;
  const at = sectionRange(text, heading);
  const next = at ? text.slice(0, at.start) + block + text.slice(at.end) : text.replace(/\n*$/, "\n\n") + block;
  fs.writeFileSync(file, next.replace(/\n*$/, "\n"));
}

/** The list lines already under a `## ` heading, so a second run appends rather than
 *  overwrites the first. */
function readSection(root, ticket, heading) {
  const text = fs.readFileSync(path.join(root, ticket.path), "utf8");
  const at = sectionRange(text, heading);
  if (!at) return [];
  return text
    .slice(at.start, at.end)
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.startsWith("- "));
}

/** The commits that name this ticket's id. 118 of 238 commits named no ticket once, so
 *  for that half there was no way to tell which code closed which work. Deriving it on
 *  every move is what stops the record depending on somebody remembering. */
function ticketCommits(root, id) {
  const run = spawnSync("git", ["log", "--grep", id, "-i", "--format=%h %s", "--max-count=40"], {
    cwd: root,
    encoding: "utf8",
    timeout: 10_000,
  });
  if (run.status !== 0 || !run.stdout) return [];
  // A board commit is record keeping, not the work, and the board-commit hook may fold it
  // into the next one: its hash does not stay.
  return run.stdout.trim().split("\n").filter((line) => line && !/^\S+ board:/.test(line)).reverse();
}

/** Write a dated green line into the ticket's `## Checks` section. */
function recordChecks(root, ticket, ran, clear = false) {
  const line = `- ${today()} green: ${ran.join(", ")}`;
  const lines = clear ? [line] : [...readSection(root, ticket, "Checks").filter((l) => l !== line), line];
  setSection(root, ticket, "Checks", lines);
}

/** Which checks ran green, and when. Three tickets of 154 carried this, so "it passed"
 *  lived in a transcript and died with it. */
function cmdTicketChecks(root, positional, flags) {
  const [id, ...commands] = positional;
  if (!id) {
    fail("bad-args", `${FACTORY} ticket checks <id> "<command>"...   # the checks you ran and watched exit 0`);
  }
  let receipt = null;
  let receiptCommands = [];
  if (flags.receipt) {
    try {
      receipt = JSON.parse(fs.readFileSync(path.resolve(root, flags.receipt), "utf8"));
    } catch {
      fail("bad-receipt", "the check receipt must be a readable JSON file");
    }
    const text = (s) => typeof s === "string" && s.trim() && !/[\r\n]/.test(s);
    // The receipt verify run writes keeps each command and exit code in checks[], and a
    // repository scope as a word. Read it as one passing command, or refuse it below.
    if (receipt && Array.isArray(receipt.checks) && receipt.command === undefined) {
      const pass = receipt.result === "pass" && receipt.checks.length && receipt.checks.every((c) => text(c?.command) && c.exitCode === 0);
      if (pass) receiptCommands = receipt.checks.map((c) => c.command);
      receipt = { ...receipt, command: pass ? receiptCommands.join(" && ") : undefined,
        exitCode: pass ? 0 : 1, scope: typeof receipt.scope === "string" ? [receipt.scope] : receipt.scope };
    }
    if (!receipt || !text(receipt.command) || !text(receipt.environment) ||
        !/^[a-f0-9]{40,64}$/.test(receipt.revision || "") ||
        !(receipt.worktree === "clean" || /^[a-f0-9]{64}$/.test(receipt.worktree || "")) ||
        !Array.isArray(receipt.scope) || !receipt.scope.length || !receipt.scope.every(text) ||
        receipt.exitCode !== 0 || !Number.isFinite(receipt.durationMs) || receipt.durationMs < 0 ||
        !text(receipt.startedAt) || !Number.isFinite(Date.parse(receipt.startedAt))) {
      fail("bad-receipt", "receipt needs command, environment, revision, worktree (clean or SHA-256), scope, exitCode 0, startedAt and durationMs");
    }
    // Keep only the contract, not arbitrary fields or secrets from a caller's file.
    receipt = Object.fromEntries(["command", "environment", "revision", "worktree", "scope", "exitCode", "startedAt", "durationMs"].map((key) => [key, receipt[key]]));
  }
  const ran = [...commands, ...(receiptCommands.length ? receiptCommands : receipt ? [receipt.command] : [])].map((c) => oneLine(String(c), "a command").trim()).filter(Boolean);
  if (!ran.length) {
    fail("bad-args", "name the commands you ran and watched exit 0", {
      command: `${FACTORY} ticket checks ${id} "pnpm lint" "pnpm typecheck" "pnpm test:cov" "pnpm build"`,
    });
  }
  withBoardLock(root, () => {
    const ticket = findTicket(root, id);
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    recordChecks(root, ticket, ran, flags.clear);
    if (receipt) {
      const entry = `- ${JSON.stringify(receipt)}`;
      const receipts = readSection(root, ticket, "Check receipts");
      setSection(root, ticket, "Check receipts", [...receipts.filter((line) => line !== entry), entry]);
    }
    out(
      { status: "ok", command: "ticket checks", item: ticket.id, date: today(), checks: ran, receipt, attestation: "caller-reported", path: ticket.path },
      `${ticket.id}  checks recorded: ${ran.join(", ")}`,
    );
  });
}

// ─────────────────────────────────────────── evidence

// The files that prove a ticket or a milestone - verify reports, screenshots, logs - named in
// the item itself, so a person reading it can open the proof and the app can show it. The
// user asked for this on 2026-09-03: "put the ticket like a field that references the artifact
// that verifies it, optional, and it could be multiple". A section rather than frontmatter,
// written the way `## Checks` and `## Commits` are.
const LOCAL_ONLY = " (local only)";

/** The `## Evidence` lines of a ticket or a milestone, parsed: `- <date> <path> - <note>`,
 *  with the local-only mark for a file git ignores. */
function readEvidence(root, item) {
  return readSection(root, item, "Evidence").flatMap((line) => {
    const local = line.endsWith(LOCAL_ONLY);
    const m = (local ? line.slice(0, -LOCAL_ONLY.length) : line).match(/^- (\d{4}-\d{2}-\d{2}) (.+?)(?: - (.*))?$/);
    return m ? [{ date: m[1], path: m[2], note: m[3] || "", local }] : [];
  });
}

function evidenceLine(root, rel, note) {
  const local = Boolean(ignoredPaths(root, [rel])?.length);
  return `- ${today()} ${rel}` + (note ? ` - ${note}` : "") + (local ? LOCAL_ONLY : "");
}

/** Add the files not yet listed to the item's `## Evidence`, and return the paths added.
 *  The same path is never listed twice, so a move can link what a hand already linked. */
function addEvidence(root, item, files) {
  const have = new Set(readEvidence(root, item).map((e) => e.path));
  const fresh = files.filter(({ rel }) => !have.has(rel));
  if (fresh.length) {
    setSection(root, item, "Evidence", [...readSection(root, item, "Evidence"), ...fresh.map(({ rel, note }) => evidenceLine(root, rel, note))]);
  }
  return fresh.map(({ rel }) => rel);
}

/** The files under .factory/artifacts/ whose name carries the id as a whole token:
 *  verify-F061.md, F061-rail.png, f061-parity.png, and never F0611. */
function artifactsNaming(root, id) {
  const dir = path.join(root, HOME, "artifacts");
  if (!fs.existsSync(dir)) return [];
  const token = new RegExp(`(^|[^A-Za-z0-9])${id}(?![A-Za-z0-9])`, "i");
  const found = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (token.test(e.name)) found.push(path.relative(root, full).split(path.sep).join("/"));
    }
  };
  walk(dir);
  return found;
}

/** `ticket evidence <id> <path> ["<what it shows>"]`, and the same for a milestone. */
function cmdEvidence(root, kind, positional) {
  const [id, given, note] = positional;
  if (!id || !given) {
    fail("bad-args", `${FACTORY} ${kind} evidence <id> <path> ["<what it shows>"]   # a file that proves it`);
  }
  const rel = path.relative(root, path.resolve(root, given)).split(path.sep).join("/");
  const outside = (r) => r.startsWith("../") || r === ".." || path.isAbsolute(r);
  if (outside(rel)) fail("outside-project", `${given} is outside the project. Copy the proof into ${PATHS.artifacts} first.`);
  if (!fs.existsSync(path.join(root, rel))) fail("no-such-file", `no file at ${given}`);
  // A link inside the project that points out of it is outside too (B072).
  if (outside(path.relative(fs.realpathSync(root), fs.realpathSync(path.join(root, rel))).split(path.sep).join("/"))) {
    fail("outside-project", `${given} is a link to a file outside the project. Copy the proof into ${PATHS.artifacts} first.`);
  }
  withBoardLock(root, () => {
    const item =
      kind === "ticket"
        ? findTicket(root, id)
        : readMilestones(root).find((m) => m.id.toUpperCase() === String(id).toUpperCase());
    if (!item) fail(`no-such-${kind}`, `no ${kind} with id ${id}`);
    const added = addEvidence(root, item, [{ rel, note: String(note || "").replace(/\s+/g, " ").trim() }]);
    const evidence = readEvidence(root, item);
    out(
      { status: "ok", command: `${kind} evidence`, item: item.id, file: rel, added: added.length > 0, evidence, path: item.path },
      added.length ? `${item.id}  evidence recorded: ${rel}` : `${item.id}  already lists ${rel}`,
    );
  });
}

/** A ticket that needs a person, said in the one place `next` and the stop hook both
 *  read. Announcing it in prose and ending the turn is what this replaces. */
function cmdTicketWait(root, positional, flags) {
  const [id, what] = positional;
  if (!id) fail("bad-args", `${FACTORY} ticket wait <id> "<what you need from the user, and the default you take without an answer>" [--tried "<what you tried>"] [--to requester|admin]   # or --clear`);
  if (!flags.clear && !what) {
    fail("bad-args", "say what the ticket waits on, in one line, and the default you take if the user does not answer - or pass --clear", {
      command: `${FACTORY} ticket wait ${id} "an admin token from /settings/api-tokens - default: I test against the sandbox" --tried "the CLI and the API have no command that makes a token"`,
    });
  }
  if (flags.to && !QUESTION_TO.includes(flags.to)) fail("bad-flag", `--to must be one of: ${QUESTION_TO.join(", ")}`);
  withBoardLock(root, () => {
    const ticket = findTicket(root, id);
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    if (ticket.status === "done") fail("already-done", `${ticket.id} is in done/; nothing waits on it`);
    const value = flags.clear ? "" : redact(root, what.replace(/\s+/g, " ").trim());
    setField(root, ticket, "waiting-on", value);
    // What the agent tried with its own tools before the step went to the user. It leaves
    // with the wait, so an old attempt never stands beside a new question.
    const tried = value ? redact(root, oneLine(String(flags.tried || ""), "the tried text").replace(/\s+/g, " ").trim()) : "";
    if (tried || ticket.tried) setField(root, ticket, "tried", tried);
    const body = { status: "ok", command: "ticket wait", item: ticket.id, waitingOn: value, ...(tried ? { tried } : {}), path: ticket.path };
    let human = value
      ? `${ticket.id} waits on the user: ${value}` + (tried ? `\n  tried: ${tried}` : "") + `\n  next skips it, and the stop hook counts this as a legitimate stop`
      : `${ticket.id} waits on nobody - it is back in the queue`;
    // One question asked on two tickets is asked twice. Said, never refused.
    const same = value.toLowerCase();
    const twins = value
      ? readTickets(root).filter((t) => t.id !== ticket.id && t.status !== "done" && t.waitingOn.replace(/\s+/g, " ").trim().toLowerCase() === same)
      : [];
    const warnings = [];
    if (twins.length) {
      warnings.push(`${twins.map((t) => t.id).join(", ")} already ${twins.length === 1 ? "waits" : "wait"} on the same question. Ask it once: clear this wait, or block ${ticket.id} on that ticket.`);
    }
    // A wait names the default the agent takes without an answer. Said, never refused (B044).
    if (value && !/\bdefault:/i.test(value)) {
      warnings.push(`this wait names no default. Add it: ${FACTORY} ticket wait ${ticket.id} "<question> - default: <what you do>". A reversible choice is no wait: take the default and continue.`);
    }
    // A step for the user names what the agent tried first. Said, never refused.
    if (value && !tried) {
      warnings.push(`this wait names nothing you tried. Try your own tools first: search, the CLI, the API, a headless browser. Then add --tried "<what you tried and why it failed>".`);
    }
    if (warnings.length) {
      body.warning = warnings.join(" ");
      human += warnings.map((w) => `\n  warning: ${w}`).join("");
    }
    // In cloud mode the wait is also the question itself, sent to whoever can answer it.
    if (value) {
      const to = flags.to || (ADMIN_WORDS.test(value) ? "admin" : "requester");
      if (outboxAppend(root, { kind: "question", to, ticket: ticket.id, text: value, ...(tried ? { tried } : {}) })) {
        body.to = to;
        body.outbox = PATHS.outbox;
        human += `\n  sent to the ${to} through ${PATHS.outbox}`;
      }
    }
    out(body, human);
  });
}

/** Who holds a ticket, said where every session can read it.
 *
 *  Measured on 2026-08-31: one session claimed a ticket at 10:30 and held it all day, and
 *  because nothing recorded that, every other session's `next` kept handing the same ticket
 *  back. An owner is the record that was missing. Named for a person, the work is theirs and
 *  `next` walks past it for everybody; named for a session, `next --as <that name>` still
 *  returns it to the session that claimed it and to nobody else. --clear hands it back. */
function cmdTicketOwn(root, positional, flags) {
  const [id, ...rest] = positional;
  if (!id) fail("bad-args", `${FACTORY} ticket own <id> <owner>   # or --clear to hand it back to the agent`);
  const given = oneLine(String(flags.owner || rest.join(" ") || ""), "the owner").replace(/\s+/g, " ").trim();
  if (!flags.clear && !given) {
    fail("bad-args", "say who owns it, or pass --clear", {
      command: `${FACTORY} ticket own ${id} "Ali"`,
    });
  }
  withBoardLock(root, () => {
    const ticket = findTicket(root, id);
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    const owner = flags.clear ? AGENT_OWNER : given;
    setField(root, ticket, "owner", owner);
    const theirs = owner.toLowerCase() !== AGENT_OWNER;
    const body = { status: "ok", command: "ticket own", item: ticket.id, owner, agentOwned: !theirs, path: ticket.path };
    let human = theirs
      ? `${ticket.id} belongs to ${owner}\n  ${FACTORY} next skips it; ${FACTORY} next --as ${owner} still returns it`
      : `${ticket.id} is back with the agent - ${FACTORY} next can hand it out again`;

    const excused = theirs && excusedFromMilestones(root, ticket, `work ${owner} owns`);
    if (excused) {
      body.excusedFrom = excused.milestones;
      human += `\n  ${excused.message}`;
    }
    out(body, human);
  });
}

/** Ordering between tickets, on a ticket that already exists. Without this the only
 *  way to record an order found mid-build is prose, which nothing reads. */
function cmdTicketBlock(root, positional, flags) {
  const [id, ...rest] = positional;
  if (!id) fail("bad-args", `${FACTORY} ticket block <id> <blocker-ids...>   # or --clear`);
  withBoardLock(root, () => {
    const tickets = readTickets(root);
    const ticket = tickets.find((t) => t.id.toUpperCase() === String(id).toUpperCase());
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    const on = (flags.on ? flags.on.split(",") : rest)
      .flatMap((v) => String(v).split(","))
      .map((v) => v.trim().toUpperCase())
      .filter(Boolean);
    if (!flags.clear && !on.length) fail("bad-args", "name at least one blocker, or pass --clear");
    const known = new Set(tickets.map((t) => t.id.toUpperCase()));
    const unknown = on.filter((b) => !known.has(b));
    if (unknown.length) fail("unknown-blocker", `no such ticket: ${unknown.join(", ")}`, { command: `${FACTORY} ticket list` });
    if (on.includes(ticket.id.toUpperCase())) fail("bad-args", `${ticket.id} cannot block itself`);
    const value = flags.clear ? "[]" : `[${on.join(", ")}]`;
    setField(root, ticket, "blocked-by", value);
    out(
      { status: "ok", command: "ticket block", item: ticket.id, blockedBy: flags.clear ? [] : on, path: ticket.path },
      flags.clear ? `${ticket.id} is blocked by nothing` : `${ticket.id} is blocked by ${on.join(", ")}`,
    );
  });
}

/** Who runs this command: --as names a person or the app, else the session of the host. */
function callerOf(flags) {
  return flags?.as ? safeSession(String(flags.as)) : sessionIdentity();
}

/** A ticket that a live other session holds is not moved without --take. A caller with no
 *  name at all is a person at a terminal, and a person may move any ticket. Returns the
 *  session that loses the ticket, or null. */
function guardHeld(root, ticket, flags) {
  const me = callerOf(flags);
  const ours = new Set([...envSessions(), ...(me ? [me] : [])]);
  const holder = holderOf(root, ticket);
  if (holder && !ours.has(holder) && me && !flags.take) {
    const age = Math.max(0, Math.floor((heartbeatAge(root, holder) || 0) / 60_000));
    fail("held", `${ticket.id} is held by session ${holder}, which ran a command ${age} min ago. Leave it with that session and take other work. To take it over on purpose, run the same command with --take.`, {
      command: `${FACTORY} next`,
    });
  }
  if (holder && !ours.has(holder)) return holder;
  // A dead session's ticket is free, and that session still hears who moved it.
  return ticket.session && !ours.has(ticket.session) && ["in-progress", "in-review"].includes(ticket.status) ? ticket.session : null;
}

function cmdTicketMove(root, positional, flags = {}) {
  const [id, status] = positional;
  if (!id || !status) fail("bad-args", "factory ticket move <id> <" + ALL_STATUSES.join("|") + ">");
  if (!ALL_STATUSES.includes(status)) {
    fail("bad-status", `status must be one of: ${ALL_STATUSES.join(", ")}`);
  }
  const me = callerOf(flags);
  if (flags.as) beat(root, me);

  withBoardLock(root, () => {
    const ticket = findTicket(root, id);
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    const from = guardHeld(root, ticket, flags);
    const { body, human } = moveTicket(root, ticket, status, me, from);
    out(body, human);
  });
}

/** factory ticket done <id> "<check>"...: record the checks, then move the ticket to done,
 *  with the same warnings as the separate commands. */
function cmdTicketDone(root, positional, flags = {}) {
  const [id, ...commands] = positional;
  if (!id) fail("bad-args", `${FACTORY} ticket done <id> "<command>"...   # the checks you ran and watched exit 0`);
  const ran = commands.map((c) => oneLine(String(c), "a command").trim()).filter(Boolean);
  const me = callerOf(flags);
  if (flags.as) beat(root, me);
  withBoardLock(root, () => {
    const ticket = findTicket(root, id);
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    const from = guardHeld(root, ticket, flags);
    if (ran.length) recordChecks(root, ticket, ran);
    const { body, human } = moveTicket(root, ticket, "done", me, from);
    out(
      { ...body, command: "ticket done", ...(ran.length ? { checks: ran } : {}) },
      (ran.length ? `${ticket.id}  checks recorded: ${ran.join(", ")}\n` : "") + human,
    );
  });
}

/** factory ticket release <id>: give a held ticket back. It stays in its folder with no
 *  session, so the next session that asks gets it. */
function cmdTicketRelease(root, positional, flags = {}) {
  const [id] = positional;
  if (!id) fail("bad-args", `${FACTORY} ticket release <id>`);
  const me = callerOf(flags);
  withBoardLock(root, () => {
    const ticket = findTicket(root, id);
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    const from = guardHeld(root, ticket, flags);
    const held = Boolean(ticket.session) || Boolean(readClaim(root, ticket.id));
    if (ticket.session) setField(root, ticket, "session", "");
    dropClaim(root, ticket.id);
    if (from) noteTaken(root, from, ticket.id, me ? `${me} (released)` : "a person (released)");
    out(
      { status: "ok", command: "ticket release", item: ticket.id, released: held, previousSession: ticket.session || null, path: ticket.path },
      held
        ? `${ticket.id} is free: it stays in ${ticket.status} with no session, and ${FACTORY} next gives it to the next session that asks`
        : `${ticket.id} is held by no session`,
    );
  });
}

/** Move one ticket and say what the move did. The caller holds the board lock. */
function moveTicket(root, ticket, status, session, takenFrom) {
  if (takenFrom) noteTaken(root, takenFrom, ticket.id, `${session || "a person"} (moved to ${status})`);
  if (ticket.status === status) {
    // The one same-place move that does something: a session taking an in-progress ticket
    // over on purpose. The old session's id is said back, so the takeover is on the record.
    if (status === "in-progress" && session && session !== ticket.session && !envSessions().has(ticket.session)) {
      setField(root, ticket, "session", session);
      writeClaim(root, ticket.id, session, "move");
      return {
        body: { status: "ok", command: "ticket move", item: ticket.id, from: status, to: status, path: ticket.path, claimed: true, session, previousSession: ticket.session || null },
        human: `${ticket.id} stays in in-progress - this session holds it now` + (ticket.session ? ` (it was held by ${ticket.session})` : ""),
      };
    }
    return {
      body: { status: "ok", command: "ticket move", item: ticket.id, from: status, to: status, path: ticket.path },
      human: `${ticket.id} is already in ${status}`,
    };
  }
  {
    const from = path.join(root, ticket.path);
    const rel = path.join(HOME, "tickets", status, ticket.file);
    // git does not keep an empty folder, so a status nobody used since the last clone is a
    // folder that is not there.
    fs.mkdirSync(path.join(root, HOME, "tickets", status), { recursive: true });

    // The fields change first, each write whole, and the rename is the one step that moves the
    // ticket: a kill in between leaves the ticket where it was, never in in-progress with no
    // session (audit CLI-M7).
    // Moving a ticket is the proof that whatever it waited on arrived. Clearing it here
    // is what stops a stale `waiting-on` from parking work forever.
    const moved = { ...ticket };
    if (ticket.waitingOn) setField(root, moved, "waiting-on", "");
    if (ticket.tried) setField(root, moved, "tried", "");
    // Who is building it. Set when a session starts on it, cleared when it goes back to the
    // queue, and left alone on the way through review, so the record of who built it stays.
    // A child agent that moves its parent's ticket keeps the parent's id on it.
    // A session that takes a ticket over holds it, in review too. A session that moves a ticket
    // with no session to in-review or done puts its own id on it, so the record names who
    // closed it and the stop hook of every other session leaves the move out of its progress.
    const keep = ticket.session && envSessions().has(ticket.session);
    const closes = status === "in-review" || status === "done";
    // A session that finishes a ticket after it asked shows that its goal does not wait (B076).
    if (closes && session) freeGoal(root, session);
    const takes = session && !keep && (status === "in-progress" || (closes && (takenFrom || !ticket.session)));
    if (takes) setField(root, moved, "session", session);
    else if (status === "todo" && ticket.session) setField(root, moved, "session", "");
    fs.renameSync(from, path.join(root, rel));
    moved.path = rel;
    // The claim tells every other checkout who holds it now.
    const holder = takes ? session : ticket.session;
    if ((status === "in-progress" || status === "in-review") && holder) writeClaim(root, ticket.id, holder, "move");
    else dropClaim(root, ticket.id);

    // The commits that closed this ticket, written into the ticket itself. A move is the
    // one moment the CLI is certain to be called, so deriving it here is what keeps the
    // record from depending on an agent remembering to write it.
    const commits = ticketCommits(root, ticket.id);
    if (commits.length) setSection(root, moved, "Commits", commits.map((c) => `- ${c}`));

    // The proof the ticket collected on its way here: any artifact named with the id that the
    // ticket does not list yet is linked now, so a verify report or a screenshot attaches
    // itself without anyone remembering to write the line.
    const linked =
      status === "in-review" || status === "done"
        ? addEvidence(root, moved, artifactsNaming(root, ticket.id).map((f) => ({ rel: f, note: "" })))
        : [];

    const body = { status: "ok", command: "ticket move", item: ticket.id, from: ticket.status, to: status, path: rel };
    // A jump past an unfinished blocker is said, never refused (audit CLI-M8).
    const doneNow = new Set(readTickets(root).filter((t) => t.status === "done").map((t) => t.id.toUpperCase()));
    const openBlockers = ["in-progress", "in-review", "done"].includes(status) ? ticket.blockedBy.filter((b) => !doneNow.has(b.toUpperCase())) : [];
    if (openBlockers.length) body.blockersOpen = `${openBlockers.join(", ")} ${openBlockers.length === 1 ? "is" : "are"} not in done, and ${ticket.id} names ${openBlockers.length === 1 ? "it" : "them"} in blocked-by.`;
    if (status === "in-progress" && holder) body.session = holder;
    if (takenFrom) body.takenFrom = takenFrom;
    if (ticket.waitingOn) body.waitingOnCleared = ticket.waitingOn;
    if (commits.length) body.commits = commits;
    if (linked.length) body.evidenceLinked = linked;
    // The two moves a person waits to hear about: built, and shipped.
    if ((status === "in-review" || status === "done") &&
        outboxAppend(root, { kind: "status", ticket: ticket.id, title: ticket.title, from: ticket.status, to: status })) {
      body.outbox = PATHS.outbox;
    }
    let human = `${ticket.id}  ${ticket.status} -> ${status}`;
    if (body.blockersOpen) human += `\n  warning: ${body.blockersOpen}`;
    if (takenFrom) human += `\n  it was held by session ${takenFrom}, which hears of this move at its next command`;
    if (ticket.waitingOn) human += `\n  wait cleared: ${ticket.waitingOn}`;
    if (commits.length) human += `\n  ${commits.length} commit${commits.length === 1 ? "" : "s"} recorded in the ticket`;
    if (linked.length) human += `\n  evidence linked: ${linked.join(", ")}`;

    // in-review means the checks ran green and the change is committed. Neither is the
    // CLI's to judge, but a ticket arriving there with no record of either is worth
    // saying once, while the session still remembers what it ran.
    if ((status === "in-review" || status === "done") && !readSection(root, moved, "Checks").length) {
      body.checksMissing = true;
      human += `\n  no checks recorded - ${FACTORY} ticket checks ${ticket.id} "<the commands you watched exit 0>"`;
    }

    // Exit code 0 proves the command, not the feature. A "Done when" line that names an
    // environment needs one real run there, with a file that shows it. Said, never refused.
    if (status === "done" && !readEvidence(root, moved).length) {
      const named = environmentLines(root, moved);
      if (named.length) {
        body.evidenceMissing = true;
        body.warning =
          `${named.length === 1 ? 'a "Done when" line names' : `${named.length} "Done when" lines name`} an environment and ${ticket.id} links no evidence. ` +
          `Run it once on that environment, keep a screenshot or a log, and record it: ${FACTORY} ticket evidence ${ticket.id} <path> "<what it shows>". ` +
          "For a user-facing ticket, a second agent uses the feature through the feature map before done.";
        human += `\n  warning: ${body.warning}\n    ${named[0]}`;
      }
    }

    // The feature map grows with the work: a user-facing ticket at done gets its entry, so the
    // next checker can use the feature as a user. Said, never refused.
    if (status === "done" && environmentLines(root, moved).length && !featureMapNames(root, ticket)) {
      body.featureMapMissing =
        `${ticket.id} is user-facing and ${PATHS.verify} has no feature map entry for it. Add one under "## Feature map": ` +
        "how a user gets to it, how to use it, and its known traps.";
      human += `\n  warning: ${body.featureMapMissing}`;
    }

    // The user learns at once that a feature is ready, not at the end of the goal.
    if (status === "done") {
      const ready = syncReady(root);
      if (ready.length) {
        body.ready = ready;
        human += ready.map((r) => `\n  ${readyLine(r)}`).join("") +
          "\n  Tell the user this now, in your next message: what is ready, where, and the steps to try it. Do not wait for the report.";
      }
    }

    // Cancelling is a decision, and the ticket is the only durable place it can live. The
    // file stays exactly where a search will find it; what changes is that nothing waits on
    // it any more - including whatever was ordered behind it.
    if (status === "cancelled") {
      const waiting = readTickets(root).filter(
        (t) => OPEN_STATUSES.includes(t.status) && t.blockedBy.some((b) => b.toUpperCase() === ticket.id.toUpperCase()),
      );
      body.hint =
        `Write why in ${rel} under "## Notes" - the file is the record of the decision, which is the reason ` +
        `it is cancelled and not deleted.` +
        (waiting.length
          ? ` ${waiting.map((t) => t.id).join(", ")} still ${waiting.length === 1 ? "names" : "name"} it in blocked-by and a cancelled ticket never reaches done/, ` +
            `so they are stuck until you run ${FACTORY} ticket block <id> --clear or cancel them too.`
          : "");
      if (waiting.length) body.blocking = waiting.map((t) => t.id);
      human += `\n  ${body.hint}`;

      const excused = excusedFromMilestones(root, ticket, "a cancelled ticket");
      if (excused) {
        body.excusedFrom = excused.milestones;
        human += `\n  ${excused.message}`;
      }
    }

    // A ticket landing in done/ is where sessions drift: the report gets written and the
    // turn ends with the board still full. So this move, of all moves, never goes silent -
    // it says what is left and names the next command.
    if (status === "done") {
      const all = readTickets(root);
      const open = all.filter((t) => OPEN_STATUSES.includes(t.status));
      const milestone = ticket.milestone
        ? readMilestones(root).find((m) => m.id.toUpperCase() === ticket.milestone.toUpperCase())
        : null;
      // A milestone with no file of its own can still be completed by its tickets, so it is
      // judged the old way rather than not at all.
      // A skill written on the way to done goes into the agreement now, so the next session
      // reads it without anyone running sync by hand.
      const synced = syncProjectSkills(root);
      if (synced) {
        body.skillsSynced = synced;
        human += `\n  the agreement now lists what this project learned: ${synced.join(", ")}`;
      }
      const standing = ticket.milestone
        ? milestoneStanding(milestone || { id: ticket.milestone, requires: [] }, all)
        : null;
      if (standing?.complete) {
        const where = milestone ? milestone.path : "the milestone's own file";
        // Said exactly: work nothing here could move was excused, and the sentence has to
        // carry that or it claims a done/ folder that anyone can see is not full.
        const reach = standing.stranded.length ? ", less what is cancelled or owned by a person," : "";
        const met = standing.declared
          ? `every ticket ${ticket.milestone} requires${reach} is in done/`
          : `every ticket in it${reach} is in done/`;
        const aside = standing.excused.length
          ? ` ${standing.excused.map((e) => `${e.item} (${e.owner === AGENT_OWNER ? e.status : e.owner + "'s"})`).join(", ")} ` +
            `${standing.excused.length === 1 ? "does" : "do"} not block it.`
          : "";
        body.milestoneComplete = ticket.milestone;
        body.milestoneStanding = standing;
        body.hint =
          `${reportHint()} ${ticket.milestone} is complete - ${met}, which is a natural place to verify.${aside} ` +
          `Triage what verifying finds: a finding that breaks a ticket's "Done when" becomes a ticket; ` +
          `everything else goes under "## Parked findings" in ${where}. Two proof-fix rounds per milestone ` +
          `at the most - append "Proof rounds: N" there as you go. Then ${FACTORY} next.`;
        human += `\n\n  ${body.hint}`;
      } else if (open.length) {
        body.hint = `${open.length} ticket${open.length === 1 ? "" : "s"} still open - run ${FACTORY} next in the same turn. ${reportHint()}`;
        human += `\n  ${body.hint}`;
      } else {
        body.hint = `${reportHint()} The board is empty - ${FACTORY} next has the close-out.`;
        human += `\n  ${body.hint}`;
      }
    }

    return { body, human };
  }
}

/** The line every move to done/ carries: the user reads the report, not the ticket. */
function reportHint() {
  return `Report once for the goal, not for each ticket: when the goal is done, run ${FACTORY} report "<what they asked for, in their words>" "<what works now>" "<what comes next>", then put those bullets in your reply - the user does not see this output.`;
}

/** A few plain bullets for the user, printed and kept. The user asked for this on 2026-09-02:
 *  "you requested this feature, here is the progress on it, in bullet points, less technical
 *  than the tickets". The file is the board's, tracked like memory.md, newest report on top,
 *  so a person who was away reads the top and knows where things stand. */
// The one line that turns a file write into a report the user reads. Measured on 2026-09-03:
// 15 reports written, 1 reached a visible reply, because the agent took this output as the
// printing. The user never sees a tool result.
const REPORT_HINT = "Now put these bullets in your reply to the user, word for word - they do not see this output.";

// Local time: the person reading this is on this machine, not in UTC.
function localStamp() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

/** Put a block at the top of progress.md, under its fixed heading, and return the block. */
function progressPrepend(root, lines) {
  const block = lines.join("\n") + "\n";
  const file = path.join(root, PATHS.progress);
  const head = "# Progress\n\nThe latest report is at the top. Each one says what you asked for and where it stands.\n\n";
  // Under the board lock, and the head is cut only when it is there: a file a person wrote
  // keeps every word (audit C3).
  withBoardLock(root, () => {
    // A CRLF or CR file is read as LF and written back in its own endings (B046).
    const raw = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
    const eol = (raw.match(/\r\n?|\n/) || ["\n"])[0];
    const text = raw.replace(/\r\n?/g, "\n");
    const prior = text.startsWith(head) ? text.slice(head.length) : text;
    fs.writeFileSync(file, (head + block + (prior ? "\n" + prior : "")).replace(/\n/g, eol));
  });
  return block;
}

function cmdReport(root, positional, flags) {
  const [asked, ...bullets] = positional.map((p) => redact(root, p));
  if (!asked || !bullets.length) {
    fail("bad-args", `report needs what the user asked for, then at least one bullet: ${FACTORY} report "<asked>" "<bullet>"...`, {
      command: "factory help report",
    });
  }
  const ticket = flags.ticket ? String(flags.ticket).toUpperCase() : null;
  // Counts the user reads in the report: the size, the work outside the brief, and the board
  // ids in product text. Each one is a fact to weigh, not a verdict.
  const tickets = readTickets(root);
  const brief = briefStanding(root, tickets);
  const size = productSize(root);
  const ids = productTextIds(root).found;
  const waste = projectWaste(root);
  const facts = [
    ...(size ? [`Size: ${sizeLine(size, sizeNumbers(root))}`] : []),
    ...(brief?.outside ? [`${plural(brief.outside, "open ticket")} ${brief.outside === 1 ? "is" : "are"} outside the brief and ${brief.outside === 1 ? "waits" : "wait"} for your yes: ${brief.tickets.join(", ")}`] : []),
    ...(brief?.noTicket ? [`${plural(brief.noTicket, "line")} of the brief ${brief.noTicket === 1 ? "has" : "have"} no ticket: ${brief.lines.join(", ")}`] : []),
    ...(ids.length ? [`${plural(ids.length, "board id")} in product text: ${FACTORY} verify ids`] : []),
    ...(waste?.count ? [wasteLine(waste)] : []),
    ...syncReady(root).map(readyLine),
  ];
  const block = progressPrepend(root, [
    `## ${localStamp()}${ticket ? ` - ${ticket}` : ""}`,
    `You asked for: ${asked}`,
    ...[...bullets, ...facts].map((line) => `- ${line}`),
  ]);
  // What needs the user, with what the agent tried first: each open wait of the board.
  const needsUser = tickets
    .filter((t) => OPEN_STATUSES.includes(t.status) && t.waitingOn)
    .map((t) => ({ item: t.id, on: t.waitingOn, tried: t.tried }));
  const body = { status: "ok", command: "report", path: PATHS.progress, ticket, asked, bullets, ...(needsUser.length ? { needsUser } : {}), ...(size ? { size } : {}), ...(brief ? { brief } : {}), ...(ids.length ? { productTextIds: ids.length } : {}), ...(waste?.count ? { waste: { count: waste.count, bytes: waste.bytes } } : {}), text: block, hint: REPORT_HINT };
  let human = block.trimEnd() + `\n\n  kept in ${PATHS.progress}`;
  if (needsUser.length) {
    human += "\n  needs the user:" + needsUser.map((w) => `\n    ${w.on}\n      tried: ${w.tried || "nothing recorded - try your own tools, then ticket wait --tried"}`).join("") +
      "\n  Say each of these in your reply, with what you tried.";
  }
  // In cloud mode the reply reaches nobody, so the report goes out the same way a question does.
  if (outboxAppend(root, { kind: "report", ticket, asked, bullets })) {
    body.outbox = PATHS.outbox;
    human += `\n  sent through ${PATHS.outbox}`;
  }
  out(body, human + `\n  ${REPORT_HINT}`);
}

function cmdTicketList(root, flags) {
  let tickets = readTickets(root);
  refuseIfAmbiguous(tickets);
  if (flags.status) {
    if (!ALL_STATUSES.includes(flags.status)) fail("bad-status", `status must be one of: ${ALL_STATUSES.join(", ")}`);
    tickets = tickets.filter((t) => t.status === flags.status);
  }
  if (flags.milestone) {
    tickets = tickets.filter((t) => (t.milestone || "").toUpperCase() === flags.milestone.toUpperCase());
  }
  // "What is Ali holding?" is the question the 2026-08-31 stall could not answer.
  if (flags.owner) {
    const who = flags.owner.trim().toLowerCase();
    tickets = tickets.filter((t) => t.owner.toLowerCase() === who);
  }

  const human = tickets.length
    ? tickets
        .map(
          (t) =>
            `  ${t.id.padEnd(6)} ${t.status.padEnd(12)} ${t.title}` +
            (t.owner === AGENT_OWNER ? "" : `  (${t.owner})`),
        )
        .join("\n")
    : "  no tickets";

  out({ status: "ok", command: "ticket list", count: tickets.length, tickets }, human);
}

function cmdTicketShow(root, positional) {
  const id = positional[0];
  if (!id) fail("bad-args", "factory ticket show <id>");
  const ticket = findTicket(root, id);
  if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);

  const contents = fs.readFileSync(path.join(root, ticket.path), "utf8");
  out({ status: "ok", command: "ticket show", ...ticket, evidence: readEvidence(root, ticket), contents }, contents);
}

function cmdMilestoneNew(root, positional) {
  const title = positional[0];
  if (!title) fail("bad-args", 'factory milestone new needs a title: factory milestone new "First release"');
  oneLine(title, "the title");

  withBoardLock(root, () => {
    const dir = path.join(root, HOME, "milestones");
    fs.mkdirSync(dir, { recursive: true });
    let max = 0;
    for (const f of fs.readdirSync(dir)) {
      const m = f.match(/^M(\d+)-/);
      if (m) max = Math.max(max, Number(m[1]));
    }
    const id = "M" + (max + 1);
    const rel = path.join(HOME, "milestones", `${id}-${slugify(title)}.md`);

    fs.writeFileSync(
      path.join(root, rel),
      `---\nid: ${id}\ntitle: ${title}\nrequires: []\n---\n\n${RUNS_LINE}\n\n## Goal\n\n${MILESTONE_GOAL_PLACEHOLDER}\n\n## Ships when\n\n- [ ] \n`,
      { flag: "wx" },
    );

    const hint = `Write the Goal and the "Ships when" list in ${rel} now, before any tickets - a title alone is not a milestone. When one path runs end to end, write its command or url on the "${RUNS_LINE}" line.`;
    const requires = `Once the tickets exist, name the ones it will not ship without: ${FACTORY} milestone requires ${id} <ids>. Leave it empty and every ticket in the milestone counts, less what is cancelled or owned by a person.`;
    out(
      { status: "ok", command: "milestone new", item: id, title, path: rel, hint, requires },
      `created ${id}  ${title}\n  ${rel}\n  ${hint}\n  ${requires}`,
    );
  });
}

function cmdMilestoneList(root) {
  const tickets = readTickets(root);
  const milestones = readMilestones(root).map(({ body, ...m }) => {
    const standing = milestoneStanding(m, tickets);
    return {
      ...m,
      tickets: { total: standing.total, done: standing.done },
      standing,
      goalUndefined: !m.goal,
    };
  });

  const width = Math.max(0, ...milestones.map((m) => m.title.length));
  const human = milestones.length
    ? milestones
        .map(
          (m) =>
            `  ${m.id.padEnd(5)} ${m.title.padEnd(width)}  ${m.tickets.done}/${m.tickets.total} done` +
            (m.goalUndefined ? "  undefined" : "") +
            (m.standing.complete ? "  complete" : ""),
        )
        .join("\n")
    : "  no milestones";
  out({ status: "ok", command: "milestone list", count: milestones.length, milestones,
    open: tickets.filter((t) => OPEN_STATUSES.includes(t.status)).length }, human);
}

/** Name the tickets a milestone will not ship without.
 *
 *  Completion used to mean "no ticket of mine is outside done/", which a single cancelled or
 *  person-owned ticket made permanently unreachable. Saying which outcomes are actually
 *  required is the fix, and it belongs on the milestone because that is where the shipping
 *  decision lives. */
function cmdMilestoneRequires(root, positional, flags) {
  const [id, ...rest] = positional;
  if (!id) fail("bad-args", `${FACTORY} milestone requires <id> <ticket-ids...>   # or --clear`);
  withBoardLock(root, () => {
    const wanted = String(id).toUpperCase();
    const milestone = readMilestones(root).find((m) => m.id.toUpperCase() === wanted);
    if (!milestone) fail("no-such-milestone", `no milestone with id ${id}`, { command: `${FACTORY} milestone list` });

    const ids = (flags.requires ? flags.requires.split(",") : rest)
      .flatMap((v) => String(v).split(","))
      .map((v) => v.trim().toUpperCase())
      .filter(Boolean);
    if (!flags.clear && !ids.length) fail("bad-args", "name at least one ticket, or pass --clear");

    const tickets = readTickets(root);
    const unknown = ids.filter((r) => !tickets.some((t) => t.id.toUpperCase() === r));
    if (unknown.length) fail("no-such-ticket", `no such ticket: ${unknown.join(", ")}`, { command: `${FACTORY} ticket list` });
    // A required ticket in some other milestone would make one milestone's completion
    // depend on work nobody reading it can see.
    const elsewhere = ids.filter((r) => {
      const t = tickets.find((x) => x.id.toUpperCase() === r);
      return (t.milestone || "").toUpperCase() !== milestone.id.toUpperCase();
    });
    if (elsewhere.length) {
      fail("wrong-milestone", `${elsewhere.join(", ")} ${elsewhere.length === 1 ? "is" : "are"} not in ${milestone.id}`, {
        command: `${FACTORY} ticket list --milestone ${milestone.id}`,
      });
    }

    const file = path.join(root, milestone.path);
    const text = fs.readFileSync(file, "utf8");
    const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
    if (!m) fail("bad-milestone", `${milestone.id} has no frontmatter`, { command: `${FACTORY} milestone show ${milestone.id}` });
    const line = `requires: [${flags.clear ? "" : ids.join(", ")}]`;
    const has = /^requires:.*$/m;
    const front = has.test(m[1]) ? m[1].replace(has, line) : `${m[1]}\n${line}`;
    fs.writeFileSync(file, `---\n${front}\n---\n` + text.slice(m[0].length));

    const after = milestoneStanding({ ...milestone, requires: flags.clear ? [] : ids }, tickets);
    out(
      { status: "ok", command: "milestone requires", item: milestone.id, requires: flags.clear ? [] : ids,
        standing: after, path: milestone.path },
      flags.clear
        ? `${milestone.id} requires nothing by name - every ticket in it counts again, less what is cancelled or owned by a person`
        : `${milestone.id} requires ${ids.join(", ")}\n  ${after.outstanding.length} still outstanding` +
          (after.excused.length ? `; ${after.excused.map((e) => e.item).join(", ")} no longer block it` : ""),
    );
  });
}

/** What is actually left before this milestone ships, in one or two lines. */
function standingLine(milestone, standing) {
  if (!standing.total) return null;
  const named = standing.declared
    ? `requires ${milestone.requires.join(", ")}`
    : "requires every ticket in it, less what is cancelled or owned by a person";
  const who = (o) => `${o.item} (${o.owner === AGENT_OWNER ? o.status : o.owner})`;
  const lines = [`  ${named}`];
  // A ghost or a ticket in another milestone holds the milestone open on its own, and each
  // says so on its own line - so the outstanding line is only printed when it has names.
  if (standing.complete) lines.push("  complete");
  else if (standing.outstanding.length) lines.push(`  still outstanding: ${standing.outstanding.map(who).join(", ")}`);
  else if (!standing.missing.length) lines.push("  nothing outstanding - nothing it requires can reach done/");

  const gone = standing.missing.filter((r) => !standing.elsewhere.some((e) => e.item.toUpperCase() === r));
  if (gone.length)
    lines.push(`  requires ${gone.join(", ")}, which ${gone.length === 1 ? "is" : "are"} not on the board at all`);
  if (standing.elsewhere.length)
    lines.push(
      `  requires ${standing.elsewhere.map((e) => `${e.item} (in ${e.milestone || "no milestone"})`).join(", ")}, ` +
        `which ${standing.elsewhere.length === 1 ? "is" : "are"} not in ${milestone.id}`,
    );
  if (standing.excused.length) lines.push(`  not blocking it: ${standing.excused.map(who).join(", ")}`);
  return lines.join("\n");
}

function cmdMilestoneShow(root, positional) {
  const id = positional[0];
  if (!id) fail("bad-args", "factory milestone show <id>");
  const wanted = String(id).toUpperCase();
  const milestone = readMilestones(root).find((m) => m.id.toUpperCase() === wanted);
  if (!milestone) {
    fail("no-such-milestone", `no milestone with id ${id}`, { command: `${FACTORY} milestone list` });
  }

  const all = readTickets(root);
  const tickets = all.filter((t) => (t.milestone || "").toUpperCase() === milestone.id.toUpperCase());
  const groups = ALL_STATUSES.map((status) => ({
    status,
    tickets: tickets.filter((t) => t.status === status).map(({ id, title }) => ({ id, title })),
  }));
  const counts = { total: tickets.length, done: tickets.filter((t) => t.status === "done").length };
  const standing = milestoneStanding(milestone, all);

  // A milestone with no goal is the thing a fresh session most needs told, so it leads the hint.
  const hint = milestone.goal
    ? `${FACTORY} next`
    : `${milestone.id} has no Goal. Write the Goal and the "Ships when" list in ${milestone.path} - a title alone is not a milestone.`;

  const human = [
    `${milestone.id}  ${milestone.title}`,
    `  ${milestone.path}`,
    "",
    milestone.body.trim() || "  (empty)",
    "",
    ...groups.map((g) =>
      [
        `${g.status} (${g.tickets.length})`,
        ...(g.tickets.length ? g.tickets.map((t) => `  ${t.id.padEnd(6)} ${t.title}`) : ["  none"]),
      ].join("\n"),
    ),
    "",
    `${counts.done}/${counts.total} done`,
    standingLine(milestone, standing),
    `  ${hint}`,
  ]
    .filter((l) => l !== null)
    .join("\n");

  out(
    {
      status: "ok",
      command: "milestone show",
      id: milestone.id,
      title: milestone.title,
      path: milestone.path,
      goal: milestone.goal,
      goalUndefined: !milestone.goal,
      body: milestone.body,
      counts,
      groups,
      requires: milestone.requires,
      standing,
      evidence: readEvidence(root, milestone),
      hint,
    },
    human,
  );
}

// The user's stop outranks the loop. `pause` quiets the keep-going hook; a `factory next` from
// the session that set it or from a shell with no session id lifts it, and so does `goal continue`.
// ─────────────────────────────────────────── agents

// A spawned agent's brief lived in the orchestrator's transcript and nowhere else, so a
// compaction erased it - and AGENTS.md tells the orchestrator to respawn a stalled agent
// "with the same brief". Twice that could not be done and the work was redone by hand.
// So a brief is a file, under .factory/agents/ rather than .factory/state/: state is
// per-session scratch and untracked, while a brief has to survive both a compaction and
// a delete. The record is transient in one sense only - it stops being in flight - and
// that is a field in the file, not a reason to keep the file somewhere disposable.
function agentsDir(root) {
  return path.join(root, HOME, "agents");
}

function agentName(given) {
  const name = String(given || "")
    .trim()
    .replace(/\.md$/, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!name) fail("bad-args", "an agent needs a name, such as build-F003 or verify-F003");
  return name;
}

function readAgents(root) {
  const dir = agentsDir(root);
  if (!fs.existsSync(dir)) return [];
  const agents = [];
  for (const file of fs.readdirSync(dir).sort()) {
    if (!file.endsWith(".md")) continue;
    let text;
    try {
      text = fs.readFileSync(path.join(dir, file), "utf8");
    } catch (e) {
      if (e.code === "ENOENT") continue;
      throw e;
    }
    const { data, body } = parseFrontmatter(text);
    const at = sectionRange(body, "Brief");
    const brief = (at ? body.slice(at.start, at.end).replace(/^## Brief[ \t]*\n/, "") : body).trim();
    agents.push({
      name: data.agent || file.replace(/\.md$/, ""),
      ticket: data.ticket || null,
      kind: data.kind || null,
      started: String(data.started || "").trim(),
      finished: String(data.finished || "").trim(),
      inFlight: !String(data.finished || "").trim(),
      brief,
      path: path.join(PATHS.agents, file),
    });
  }
  return agents;
}

function cmdAgentStart(root, positional, flags) {
  const name = agentName(positional[0] || flags.name);
  const brief = String(flags.brief || positional.slice(1).join(" ") || "").replace(/\s+/g, " ").trim();
  if (!brief) {
    fail("bad-args", "say what the agent was asked to do, in the words it was given", {
      command: `${FACTORY} agent start build-F003 --ticket F003 --brief "make F003's Done when list true"`,
    });
  }
  const ticket = flags.ticket ? String(flags.ticket).toUpperCase() : "";
  if (ticket && !findTicket(root, ticket)) fail("no-such-ticket", `no ticket with id ${ticket}`);
  fs.mkdirSync(agentsDir(root), { recursive: true });
  const file = path.join(agentsDir(root), `${name}.md`);
  // A second start under the name of an agent in flight replaces its brief, and says so (CLI-L14).
  const replaced = fs.existsSync(file) && !/^finished:[ \t]*\S/m.test(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(
    file,
    [
      "---",
      `agent: ${name}`,
      `ticket: ${ticket}`,
      `kind: ${flags.kind || ""}`,
      `started: ${new Date().toISOString()}`,
      "finished:",
      "---",
      "",
      "## Brief",
      "",
      brief,
      "",
    ].join("\n"),
  );
  const rel = path.join(PATHS.agents, `${name}.md`);
  out(
    { status: "ok", command: "agent start", agent: name, ticket: ticket || null, path: rel, ...(replaced ? { replaced: true } : {}) },
    `${name} is in flight, brief at ${rel}\n  when it reports: ${FACTORY} agent done ${name}` +
      (replaced ? `\n  warning: ${name} was in flight already; its old brief is replaced` : ""),
  );
}

function cmdAgentDone(root, positional) {
  const name = agentName(positional[0]);
  const file = path.join(agentsDir(root), `${name}.md`);
  if (!fs.existsSync(file)) {
    fail("no-such-agent", `no brief for ${name}`, { command: `${FACTORY} agent list` });
  }
  const text = fs.readFileSync(file, "utf8");
  const stamp = new Date().toISOString();
  const has = /^finished:.*$/m;
  fs.writeFileSync(file, has.test(text) ? text.replace(has, `finished: ${stamp}`) : text);
  const rel = path.join(PATHS.agents, `${name}.md`);
  out(
    { status: "ok", command: "agent done", agent: name, finished: stamp, path: rel },
    `${name} is no longer in flight; its brief stays at ${rel}`,
  );
}

function cmdAgentList(root, flags) {
  const all = readAgents(root);
  const agents = flags.all ? all : all.filter((a) => a.inFlight);
  const human = agents.length
    ? agents
        .map((a) => `  ${a.name.padEnd(22)} ${a.ticket || "-"}  started ${a.started || "?"}${a.inFlight ? "" : "  finished"}\n    ${a.brief.split("\n")[0]}`)
        .join("\n")
    : flags.all
      ? "no agent briefs recorded"
      : "no agent is in flight";
  out({ status: "ok", command: "agent list", agents, inFlight: all.filter((a) => a.inFlight).length }, human);
}

const PAUSE_FILE = ["state", "hook-pause"];

function cmdPause(root) {
  const p = path.join(root, HOME, ...PAUSE_FILE);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  // The pause is the user's stop, and it is global: every session's hook goes quiet. So the
  // file says which session set it, and the next resume says so too. A pause with no name
  // on it came from a person's own shell.
  const session = sessionIdentity();
  fs.writeFileSync(p, new Date().toISOString() + "\n" + (session ? `session: ${session}\n` : ""));
  out(
    { status: "ok", command: "pause", path: path.join(HOME, ...PAUSE_FILE), ...(session ? { session } : {}) },
    `paused - the keep-going nudge stays quiet until this session or a shell with no session id runs ${FACTORY} next, or a session runs ${FACTORY} goal continue` +
      (session ? `\n  set by session ${session} - the pause is the user's stop; if the user did not say stop, undo it with ${FACTORY} next` : ""),
  );
}

// A session whose goal is finished says so here, and the stop decision lets that session go
// while the marker stands. It is the sanctioned end of a goal - per session, visible in
// progress.md - so an agent never reaches for the user's pause to end a push. Plain `next`
// by the same session clears it: asking for work is the start of the next goal.
const GOAL_DONE_PREFIX = "goal-done-";
function goalDoneFile(root, session) {
  return path.join(root, HOME, "state", GOAL_DONE_PREFIX + (session || "session"));
}

// "Continue" from the user means every active milestone, not the last ticket (D108). The
// session records that here; goal done then looks at every milestone with open work.
const GOAL_ALL_PREFIX = "goal-all-";
function goalAllFile(root, session) {
  return path.join(root, HOME, "state", GOAL_ALL_PREFIX + (session || "session"));
}

// The milestones of a session's goal: the ones it worked in, or every one with open work
// after `goal continue`.
function goalScope(root, session, tickets) {
  const all = fs.existsSync(goalAllFile(root, session));
  const milestones = new Set(
    tickets.filter((t) => t.milestone && (all ? OPEN_STATUSES.includes(t.status) : session && t.session === session)).map((t) => t.milestone),
  );
  return { all, milestones };
}

// ─────────────────────────────────────────── ask: a question that belongs to no ticket

// A plan that waits for approval, or a product choice, belongs to no ticket. Without a place on
// the board the stop hook cannot see it, and pushes the agent to build past it. The questions
// live in one state file, numbered across the project, each tied to the session that asked.
const QUESTIONS_FILE = ["state", "questions.json"];

function readQuestions(root) {
  try {
    const data = JSON.parse(fs.readFileSync(path.join(root, HOME, ...QUESTIONS_FILE), "utf8"));
    return { last: Number(data.last) || 0, questions: Array.isArray(data.questions) ? data.questions : [] };
  } catch {
    return { last: 0, questions: [] };
  }
}

function writeQuestions(root, data) {
  const file = path.join(root, HOME, ...QUESTIONS_FILE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
}

const isOpen = (q) => !q.answer && !q.cleared;

/** A question and the default that its text names: "x - default: y", or "x? Default: y". */
function splitDefault(text) {
  const m = String(text || "").match(/^(.*?)(?:\s+-\s+|(?<=[.?!;:)])\s+)default:\s*(.+)$/i);
  return m ? { question: m[1].trim(), default: m[2].trim() } : { question: String(text || "").trim(), default: "" };
}

/** The default of a question: its --default, or the one its text names. A question with a
 *  default holds no work (B076): the agent took the default, and the user can change it. */
const questionDefault = (q) => q.default || splitDefault(q.text).default;

/** The goal no longer waits on the questions of this session: the user said continue, or the
 *  session finished a ticket after it asked. The questions stay open (B076). */
function freeGoal(root, session) {
  const data = readQuestions(root);
  const held = data.questions.filter((q) => isOpen(q) && q.blocksGoal && q.session === (session || ""));
  for (const q of held) delete q.blocksGoal;
  if (held.length) writeQuestions(root, data);
  return held.map((q) => q.n);
}

/** The open questions of one session. shared adds the questions asked with no session id: a
 *  host whose shell has no session id asks them, and only that host's hook says so. */
function openQuestions(root, session, shared = false) {
  return readQuestions(root).questions.filter((q) => isOpen(q) && (q.session === (session || "") || (shared && !q.session)));
}

const questionLine = (q) => `Q${q.n} ${q.text}` + (q.default ? ` - default: ${q.default}` : "") + (q.blocksGoal ? " (the goal waits on it)" : "") + (q.session ? `  [session ${q.session}]` : "");

function cmdAsk(root, positional, flags) {
  const session = sessionIdentity();
  if (flags.list) {
    const open = readQuestions(root).questions.filter(isOpen);
    return out({ status: "ok", command: "ask", questions: open }, open.length ? open.map(questionLine).join("\n") : "no open question");
  }
  if (flags.answer !== undefined) {
    const n = Number(String(flags.answer).replace(/^q/i, ""));
    const answer = positional.join(" ").replace(/\s+/g, " ").trim();
    if (!answer) fail("bad-args", `say the answer: ${FACTORY} ask --answer ${flags.answer} "<what the user said>"`);
    return withBoardLock(root, () => {
      const data = readQuestions(root);
      const q = data.questions.find((x) => x.n === n);
      if (!q) fail("no-such-question", `no question Q${flags.answer}`, { command: `${FACTORY} ask --list` });
      if (!isOpen(q)) fail("already-answered", `Q${n} is not open`);
      q.answer = answer;
      q.answeredAt = new Date().toISOString();
      writeQuestions(root, data);
      out({ status: "ok", command: "ask", answered: q }, `Q${n} answered: ${answer}\n  continue the work that waited on it`);
    });
  }
  if (flags.clear) {
    return withBoardLock(root, () => {
      const data = readQuestions(root);
      const n = positional.length ? Number(String(positional[0]).replace(/^q/i, "")) : null;
      const cleared = data.questions.filter((q) => isOpen(q) && (n === null ? q.session === (session || "") : q.n === n));
      for (const q of cleared) q.cleared = new Date().toISOString();
      writeQuestions(root, data);
      out({ status: "ok", command: "ask", cleared: cleared.map((q) => q.n) }, cleared.length ? `cleared ${cleared.map((q) => `Q${q.n}`).join(", ")}` : "no open question to clear");
    });
  }
  const text = oneLine(positional.join(" "), "the question").replace(/\s+/g, " ").trim();
  if (!text) {
    fail("bad-args", `${FACTORY} ask "<question>" --tried "<what you tried>" [--default "<what you do>"] [--blocks-goal]   # or --list, --answer <n> "<text>", --clear [<n>]`);
  }
  const tried = oneLine(String(flags.tried || ""), "the tried text").replace(/\s+/g, " ").trim();
  const dflt = oneLine(String(flags.default || ""), "the default").replace(/\s+/g, " ").trim();
  withBoardLock(root, () => {
    const data = readQuestions(root);
    // The same question two times is one question (B076).
    const twin = data.questions.find((x) => isOpen(x) && String(x.text).toLowerCase() === text.toLowerCase());
    if (twin) {
      return out({ status: "ok", command: "ask", question: twin, duplicate: true }, `Q${twin.n} already asks this, and it is open. No new question.`);
    }
    const hasDefault = Boolean(dflt || splitDefault(text).default);
    const q = {
      n: data.last + 1,
      session: session || "",
      text,
      ...(tried ? { tried } : {}),
      ...(dflt ? { default: dflt } : {}),
      ...(flags["blocks-goal"] && !hasDefault ? { blocksGoal: true } : {}),
      at: new Date().toISOString(),
    };
    data.last = q.n;
    data.questions.push(q);
    writeQuestions(root, data);
    const body = { status: "ok", command: "ask", question: q, path: path.join(HOME, ...QUESTIONS_FILE) };
    let human =
      `Q${q.n} waits on the user: ${text}` + (tried ? `\n  tried: ${tried}` : "") +
      (q.blocksGoal
        ? "\n  the goal waits on it: the stop hook lets this session stop and tells the user"
        : hasDefault
        ? "\n  it has a default, so it holds no work: take the default and continue. The user can change it on the desk"
        : `\n  continue the work that needs no answer. When nothing else in the goal can be built, ask all open questions in one batch, and stop`);
    if (!tried) {
      body.warning = `this question names nothing you tried. Try your own tools first: search, the CLI, the API, a headless browser. Then ask again with --tried "<what you tried>".`;
      human += `\n  warning: ${body.warning}`;
    }
    const to = flags.to && QUESTION_TO.includes(flags.to) ? flags.to : ADMIN_WORDS.test(text) ? "admin" : "requester";
    if (outboxAppend(root, { kind: "question", to, question: q.n, text, ...(tried ? { tried } : {}) })) {
      body.outbox = PATHS.outbox;
      human += `\n  sent to the ${to} through ${PATHS.outbox}`;
    }
    out(body, human);
  });
}

// ─────────────────────────────────────────── desk: what waits on the user, in one folder

// The user looks in one folder of the project to see what waits on them, and answers there
// (D191). desk/ holds one small file for each open item: a ticket wait, a question, a ticket in
// review where review gates are on, a ready feature and an open plan review. The harness keeps
// the list of the files it wrote in .factory/state/desk.json and never touches another file in
// desk/. An answer goes into the ticket or the question, and the next command of an agent says
// it one time. The sync runs on most commands, so it is cheap and it never throws.
const DESK = "desk";
const DESK_STATE = ["state", "desk.json"];
const DESK_NO_DEFAULT = "none - the work waits for you";
const DESK_OK_NOTE = '"ok" takes the default, and this item has no default. Write your answer, or "drop".';
const DESK_CLOSED_NOTE = "this item is closed, so the answer was not used. Delete this file.";
// While this process holds the desk lock, the render at exit does not wait for it.
let DESK_LOCKED = false;
// The user's own desk command does not take the notice that is for the agent.
let DESK_QUIET = false;

/** The state of the desk. A part of it that has the wrong shape counts as missing: the files
 *  in desk/ are adopted again (adoptDeskFiles), so a broken state is never an error. */
function readDeskState(root) {
  let s = {};
  try {
    s = JSON.parse(fs.readFileSync(path.join(root, HOME, ...DESK_STATE), "utf8"));
  } catch {}
  if (!s || typeof s !== "object" || Array.isArray(s)) s = {};
  const strings = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);
  const str = (v) => (typeof v === "string" ? v : "");
  const files = {};
  if (s.files && typeof s.files === "object" && !Array.isArray(s.files)) {
    for (const [name, e] of Object.entries(s.files)) {
      if (!e || typeof e !== "object" || typeof e.key !== "string" || !Number.isInteger(e.n) || !deskFileName(name)) continue;
      files[name] = { key: e.key, n: e.n, kind: str(e.kind), item: str(e.item), question: str(e.question), default: str(e.default), text: str(e.text), ...(e.closed === true ? { closed: true } : {}) };
    }
  }
  const answers = Array.isArray(s.answers) ? s.answers.filter((a) => a && typeof a === "object" && typeof a.item === "string").map((a) => ({ item: a.item, question: str(a.question), answer: typeof a.answer === "string" ? a.answer : null, at: str(a.at) })) : [];
  const status = s.status && typeof s.status === "object" && typeof s.status.key === "string" && Number.isFinite(s.status.at) ? { key: s.status.key, at: s.status.at } : null;
  const last = Number.isInteger(s.last) && s.last > 0 ? s.last : 0;
  return { last: Math.max(last, ...Object.values(files).map((e) => e.n)), files, reviewed: strings(s.reviewed), seen: strings(s.seen), answers, status };
}

/** A name the desk can own: one file in desk/, no path, not the status file. */
const deskFileName = (name) => typeof name === "string" && name.endsWith(".md") && name === path.basename(name) && !name.includes("\\") && name !== "00-status.md";

function writeDeskState(root, s) {
  const file = path.join(root, HOME, ...DESK_STATE);
  const text = JSON.stringify(s, null, 1) + "\n";
  try {
    if (fs.readFileSync(file, "utf8") === text) return;
  } catch {}
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.${process.pid}.tmp`, text);
  fs.renameSync(`${file}.${process.pid}.tmp`, file);
}

function withDeskLock(root, fn) {
  DESK_LOCKED = true;
  try {
    return withDirLock(path.join(root, HOME, "state", "desk.lock"), fn);
  } finally {
    DESK_LOCKED = false;
  }
}

/** What waits on the user now, each with a key that changes when the question changes. */
function deskItems(root, state) {
  const gates = fs.existsSync(path.join(root, ".claude", "skills", "review-gates"));
  const items = [];
  const tickets = readTickets(root);
  // A review mark ends when the ticket leaves in-review: a later review is a new item.
  state.reviewed = state.reviewed.filter((id) => tickets.some((t) => t.id === id && t.status === "in-review"));
  for (const t of tickets) {
    if (!OPEN_STATUSES.includes(t.status)) continue;
    if (t.waitingOn) {
      const m = splitDefault(t.waitingOn);
      items.push({ key: `ticket:${t.id}:${t.waitingOn}`, kind: "ticket", item: t.id, question: m.question, default: m.default, tried: t.tried });
    } else if (gates && t.status === "in-review" && !state.reviewed.includes(t.id)) {
      items.push({ key: `review:${t.id}`, kind: "review", item: t.id, question: `Review ${t.id}: ${t.title}`, default: "", tried: "" });
    }
  }
  for (const q of readQuestions(root).questions.filter(isOpen)) {
    // A question can name its default in its own text, as a ticket wait does.
    const m = q.default ? { question: String(q.text || "").trim(), default: q.default } : splitDefault(q.text);
    items.push({ key: `question:${q.n}`, kind: "question", item: `Q${q.n}`, question: m.question, default: m.default, tried: q.tried || "" });
  }
  let ready = [];
  try {
    ready = JSON.parse(fs.readFileSync(path.join(root, PATHS.state, "ready.json"), "utf8"));
  } catch {}
  ready = Array.isArray(ready) ? ready : [];
  state.seen = state.seen.filter((f) => ready.some((r) => r?.feature === f));
  for (const r of ready) {
    if (r?.at && r.feature && !state.seen.includes(r.feature)) items.push({ key: `ready:${r.feature}`, kind: "ready", item: "ready", question: r.feature, where: r.url || r.getTo || "" });
  }
  try {
    const r = JSON.parse(fs.readFileSync(path.join(root, PATHS.state, "review.json"), "utf8"));
    const pid = Number(r.pid);
    if (r.url && Number.isInteger(pid) && pid > 0 && pidAlive(pid)) items.push({ key: `plan:${r.url}`, kind: "plan", item: "plan", question: String(r.title || "a plan"), url: String(r.url), pages: (Array.isArray(r.pages) ? r.pages : []).map(String) });
  } catch {}
  return items;
}

function deskText(root, item, note = "") {
  if (item.kind === "ready") return redact(root, `# Ready to try: ${item.question}\n\n${item.where ? `where: ${item.where}\n\n` : ""}seen:\n`);
  if (item.kind === "plan") {
    return redact(root, `# Plan to review: ${item.question}\n\nurl: ${item.url}\n` + item.pages.map((p) => `page: ${p}\n`).join("") +
      "\nOpen the url to read the plan and answer it. The page files stay after the review ends. This file goes away when the review closes.\n");
  }
  return redact(
    root,
    `# ${item.question}\n\nfrom: ${item.item} (${item.kind === "question" ? "question" : "ticket"})\ndefault: ${item.default || DESK_NO_DEFAULT}\ntried: ${item.tried || "-"}\n` +
      (note ? `note: ${note}\n` : "") + "\nanswer:\n",
  );
}

/** The answer of a desk file: the text after the first `answer:` or `seen:` line start, and
 *  each non-empty line after it to the end of the file. "" when there is none. */
function deskAnswer(text) {
  const lines = String(text).replace(/\r\n?/g, "\n").split("\n");
  const at = lines.findIndex((l) => /^(answer|seen):/i.test(l));
  if (at < 0) return "";
  return [lines[at].replace(/^(answer|seen):/i, ""), ...lines.slice(at + 1)].map((l) => l.trim()).filter(Boolean).join(" ");
}

/** Put a note line above the answer line, and keep the answer of the user as it is. */
function deskNoted(text, note) {
  const lines = String(text).replace(/\r\n?/g, "\n").split("\n");
  const at = lines.findIndex((l) => /^(answer|seen):/i.test(l));
  lines.splice(at < 0 ? lines.length : at, 0, `note: ${note}`);
  return lines.join("\n");
}

/** Use one answer on one item. Returns { done } or { why } when it cannot be used. */
function deskApply(root, state, item, answer) {
  const word = answer.trim().toLowerCase();
  if (item.kind === "plan") return { why: `a plan review is view-only: open ${item.url}` };
  if (item.kind === "ready") {
    state.seen.push(item.question);
    return { done: "seen" };
  }
  if (word === "ok" && !item.default) return { why: DESK_OK_NOTE };
  const said = redact(root, word === "drop" ? "" : word === "ok" ? `ok - take the default: ${item.default}` : answer.replace(/\s+/g, " ").trim());
  const at = new Date().toISOString();
  const why = withBoardLock(root, () => {
    if (item.kind === "question") {
      const data = readQuestions(root);
      const q = data.questions.find((x) => `Q${x.n}` === item.item);
      if (!q || !isOpen(q)) return `${item.item} is no longer open`;
      if (said) {
        q.answer = said;
        q.answeredAt = at;
      } else q.cleared = at;
      writeQuestions(root, data);
      return "";
    }
    const t = readTickets(root).find((x) => x.id === item.item && OPEN_STATUSES.includes(x.status));
    if (!t) return `${item.item} is no longer open`;
    if (!FRONT_RE.test(fs.readFileSync(path.join(root, t.path), "utf8"))) return `${t.id} has no frontmatter`;
    if (said) setSection(root, t, "Answer from the user", [...readSection(root, t, "Answer from the user"), `- ${today()} - question: "${item.question}" - answer: "${said}"`]);
    if (item.kind === "review") state.reviewed.push(t.id);
    else {
      setField(root, t, "waiting-on", "");
      if (t.tried) setField(root, t, "tried", "");
    }
    return "";
  });
  if (why) return { why };
  state.answers.push({ item: item.item, question: redact(root, item.question), answer: said || null, at });
  return { done: !said ? "dropped" : word === "ok" ? "default" : "answered" };
}

/** The item that a file of the harness shape is for: its from: line names a ticket or a
 *  question, and the heading names a ready feature or a plan. null for any other file. */
function deskFileItem(root, text, items) {
  const t = String(text).replace(/\r\n?/g, "\n");
  const from = t.match(/^from:[ \t]*([A-Za-z]\d+)[ \t]*\((ticket|question)\)[ \t]*$/m);
  if (from) {
    const id = from[1].toUpperCase();
    const kinds = from[2] === "question" ? ["question"] : ["ticket", "review"];
    return { id, item: items.find((i) => kinds.includes(i.kind) && i.item.toUpperCase() === id) || null };
  }
  const head = t.match(/^# (Ready to try|Plan to review): (.+)$/m);
  if (!head) return null;
  const kind = head[1] === "Ready to try" ? "ready" : "plan";
  return { id: head[2], item: items.find((i) => i.kind === kind && redact(root, i.question) === head[2].trim()) || null };
}

/** Take into the state each file of the harness shape that the state does not list: a file the
 *  user renamed, or each file after the state was lost. The file of an open item becomes its file,
 *  so no copy is made. An old file of a closed item goes when it holds no answer; with an answer it
 *  stays, with a note (renderDesk). Another file in desk/ is the user's and is left alone. */
function adoptDeskFiles(root, state, items) {
  const dir = path.join(root, DESK);
  let names = [];
  try {
    names = fs.readdirSync(dir).filter((n) => deskFileName(n) && !state.files[n]).sort();
  } catch {}
  for (const name of names) {
    let text;
    try {
      if (!fs.lstatSync(path.join(dir, name)).isFile()) continue;
      text = fs.readFileSync(path.join(dir, name), "utf8");
    } catch {
      continue;
    }
    items ??= deskItems(root, state);
    const found = deskFileItem(root, text, items);
    if (!found) continue;
    const answer = deskAnswer(text);
    const n = Number((name.match(/^(\d+)-/) || [])[1]) || ++state.last;
    state.last = Math.max(state.last, n);
    if (!found.item) {
      if (answer) state.files[name] = { key: `closed:${found.id}`, n, kind: "closed", item: found.id, question: "", default: "", text: "" };
      else removeInside(root, DESK, name);
      continue;
    }
    const had = Object.keys(state.files).find((f) => !state.files[f].closed && state.files[f].key === found.item.key);
    if (had) {
      let old = null;
      try {
        old = fs.readFileSync(path.join(dir, had), "utf8");
      } catch {}
      // The listed file stays the item's file, unless this one holds the only answer.
      if (old !== null && (!answer || deskAnswer(old))) continue;
      if (old !== null && old === state.files[had].text) removeInside(root, DESK, had);
      delete state.files[had];
    }
    const it = found.item;
    // With no answer the file counts as written by the harness, so it is brought up to date.
    state.files[name] = { key: it.key, n, kind: it.kind, item: it.item, question: redact(root, it.question), default: redact(root, it.default || ""), text: answer ? "" : text };
  }
  return items;
}

/** Use each answer that the user wrote in a desk file, and remove the file of each used one. An
 *  answer that cannot be used stays, with one note line that says why. */
function applyDeskFiles(root, state) {
  let items = adoptDeskFiles(root, state, null);
  for (const [name, e] of Object.entries(state.files)) {
    if (e.closed) continue;
    let text;
    try {
      text = fs.readFileSync(path.join(root, DESK, name), "utf8");
    } catch {
      continue;
    }
    const answer = text === e.text ? "" : deskAnswer(text);
    if (!answer) continue;
    items ??= deskItems(root, state);
    const item = items.find((i) => i.key === e.key);
    if (!item) continue;
    const r = deskApply(root, state, item, answer);
    if (r.why) {
      if (!text.includes(`note: ${r.why}`)) fs.writeFileSync(path.join(root, DESK, name), deskNoted(text, r.why));
      continue;
    }
    removeInside(root, DESK, name);
    delete state.files[name];
  }
}

/** Does a desk file still have its shape: the heading, and the answer line (the url of a plan)? */
const deskShaped = (text, kind) => /^# \S/.test(text) && (kind === "plan" ? /^url:/m : /^(answer|seen):/m).test(text);

/** Write desk/ for what is open now. A file of the user is never touched, and a file that holds
 *  an answer the harness could not use stays, with a note. */
function renderDesk(root, state) {
  const dir = path.join(root, DESK);
  try {
    if (!fs.lstatSync(dir).isDirectory()) return;
  } catch {}
  const read = (name) => {
    try {
      return fs.readFileSync(path.join(dir, name), "utf8");
    } catch {
      return null;
    }
  };
  const write = (name, text) => {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  };
  const items = adoptDeskFiles(root, state, null) || deskItems(root, state);
  const open = new Set(items.map((i) => i.key));
  for (const [name, e] of Object.entries(state.files)) {
    if (!e.closed && open.has(e.key)) continue;
    const text = read(name);
    if (text === null || text === e.text || !deskAnswer(text)) {
      if (text !== null) removeInside(root, DESK, name);
      delete state.files[name];
    } else if (!e.closed) {
      e.closed = true;
      write(name, deskNoted(text, DESK_CLOSED_NOTE));
    }
  }
  const byKey = new Map(Object.entries(state.files).filter(([, e]) => !e.closed).map(([name, e]) => [e.key, name]));
  for (const item of items) {
    const want = deskText(root, item);
    const name = byKey.get(item.key);
    if (name) {
      const e = state.files[name];
      const text = read(name);
      // A file the user emptied or cut short, with no answer in it, is written again.
      if (text === null || text === e.text || (!deskAnswer(text) && !deskShaped(text, item.kind))) {
        if (text !== want) write(name, want);
        e.text = want;
      }
      Object.assign(e, { question: redact(root, item.question), default: redact(root, item.default || "") });
      continue;
    }
    if (!Object.keys(state.files).length) state.last = 0;
    // Letters and numbers of any script stay; anything else, a path separator too, is a dash.
    const slug = Array.from(redact(root, item.question).normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "")).slice(0, 40).join("").replace(/-+$/, "") || "item";
    const named = (n) => (item.kind === "ready" || item.kind === "plan" ? `${item.kind}-${slug}${n ? `-${n}` : ""}.md` : `${String(n).padStart(2, "0")}-${item.item}-${slug}.md`);
    let n = ++state.last;
    let file = named(item.kind === "ready" || item.kind === "plan" ? 0 : n);
    while (state.files[file] || fs.existsSync(path.join(dir, file))) file = named((n = ++state.last));
    write(file, want);
    state.files[file] = { key: item.key, n, kind: item.kind, item: item.item, question: redact(root, item.question), default: redact(root, item.default || ""), text: want };
  }
  deskStatus(root, state, write);
}

/** desk/00-status.md: is an agent at work, and what is left. View-only, and never an item. The
 *  estimate reads git history (about 0.2 s on a board of 200 tickets), so the file is written
 *  again only when a board file or the desk count changed, or after 5 minutes. */
const DESK_STATUS = "00-status.md";
function deskStatus(root, state, write) {
  const counts = deskCounts(Object.values(state.files).filter((e) => !e.closed));
  const sources = [...[...ALL_STATUSES].map((s) => path.join(root, HOME, "tickets", s)), path.join(root, PATHS.milestones), path.join(root, HOME, ...QUESTIONS_FILE), path.join(root, HOME, ...GOAL_START)];
  const tickets = readTickets(root);
  for (const t of tickets) if (OPEN_STATUSES.includes(t.status)) sources.push(path.join(root, t.path));
  let newest = 0;
  for (const f of sources) {
    try {
      newest = Math.max(newest, fs.statSync(f).mtimeMs);
    } catch {}
  }
  const key = JSON.stringify([newest, counts]);
  const file = path.join(root, DESK, DESK_STATUS);
  if (state.status?.key === key && Date.now() - state.status.at < 5 * 60_000 && fs.existsSync(file)) return;
  const standing = boardStanding(root, tickets);
  const { open, inProgress, estimate } = standing;
  const known = new Set(readMilestones(root).map((m) => m.id.toUpperCase()));
  const milestones = standing.milestones.sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)) || a.id.localeCompare(b.id));
  const loose = open.filter((t) => !known.has((t.milestone || "").toUpperCase())).length;
  const stateDir = path.join(root, HOME, "state");
  let names = [];
  try {
    names = fs.readdirSync(stateDir);
  } catch {}
  const startFile = path.join(root, HOME, ...GOAL_START);
  const clock = (ms) => new Date(ms).toTimeString().slice(0, 5);
  const short = (t) => (t.length > 70 ? t.slice(0, 67) + "..." : t);
  const live = inProgress.filter((t) => t.lastSeenMinutes !== null && t.lastSeenMinutes < 30);
  const goal = names.some((n) => n.startsWith(GOAL_ALL_PREFIX))
    ? "every active milestone (the user said continue)"
    : fs.existsSync(startFile) ? `started ${new Date(fs.statSync(startFile).mtimeMs).toISOString().slice(0, 16).replace("T", " ")} UTC` : "";
  const lines = [
    "# Status",
    "",
    `updated: ${localStamp()}. The harness writes this file again when the board changes. Do not edit it.`,
    ...(goal ? [`goal: ${goal}`] : []),
    "working now:",
    ...(live.length ? live.slice(0, 5).map((t) => `- ${t.item} ${short(t.title)} (session ${t.session.slice(0, 8)}, seen ${clock(Date.now() - t.lastSeenMinutes * 60_000)})`) : ["- no agent works now"]),
    ...(live.length > 5 ? [`- and ${live.length - 5} more`] : []),
    "open by milestone:",
    ...milestones.slice(0, 8).map((m) => `- ${m.id} ${short(m.title)}: ${m.open} open`),
    ...(milestones.length > 8 ? [`- and ${milestones.length - 8} more`] : []),
    ...(loose ? [`- no milestone: ${loose} open`] : []),
    ...(milestones.length || loose ? [] : ["- nothing is open"]),
    estimateLine(estimate),
    `waits on you: ${counts.wait}` + (deskLine(counts) ? ` - ${deskLine(counts)}` : ""),
  ];
  write(DESK_STATUS, redact(root, lines.join("\n") + "\n"));
  state.status = { key, at: Date.now() };
}

/** Use the answers in desk/, then write desk/ for what is open now. It never throws. */
function syncDesk(root) {
  try {
    withDeskLock(root, () => {
      const state = readDeskState(root);
      applyDeskFiles(root, state);
      renderDesk(root, state);
      writeDeskState(root, state);
    });
  } catch {}
}

/** At the start of a command in a project: use a new answer of the user, tell an agent each new
 *  answer one time, and write the desk again when the command ends. */
function deskStart(root) {
  try {
    const s = readDeskState(root);
    const pending = Object.entries(s.files).some(([name, e]) => {
      if (e.closed) return false;
      try {
        const text = fs.readFileSync(path.join(root, DESK, name), "utf8");
        return text !== e.text && deskAnswer(text) !== "";
      } catch {
        return false;
      }
    });
    if (pending || fs.readdirSync(path.join(root, DESK)).some((n) => deskFileName(n) && !s.files[n])) syncDesk(root);
  } catch {}
  try {
    // Only an agent hears it, and only in plain output: a hook reads --json and shows nobody.
    const mine = envSessions();
    if (!DESK_QUIET && !JSON_MODE && mine.size && readDeskState(root).answers.length) {
      // The answer to a question goes to the session that asked it, and the answer on a ticket to
      // the session that holds it. When that session is not live, or there is none, the first
      // agent that runs a command hears it.
      const questions = readQuestions(root).questions;
      const tickets = readTickets(root);
      const owner = (a) => {
        const q = /^Q\d+$/.test(a.item) ? questions.find((x) => `Q${x.n}` === a.item) : null;
        const t = q ? null : tickets.find((x) => x.id === a.item);
        const session = q ? q.session || "" : t ? t.session || readClaim(root, t.id)?.session || "" : "";
        return session && sessionAlive(root, session) ? session : "";
      };
      const told = withDeskLock(root, () => {
        const state = readDeskState(root);
        const forMe = (a) => {
          const to = owner(a);
          return !to || mine.has(to);
        };
        const answers = state.answers.filter(forMe);
        state.answers = state.answers.filter((a) => !forMe(a));
        writeDeskState(root, state);
        return answers;
      });
      for (const a of told) {
        process.stderr.write(
          a.answer
            ? `Answer from the user on ${a.item}: "${a.answer}" (the question: "${a.question}"). Act on it now.\n`
            : `The user dropped the question on ${a.item} with no answer (the question: "${a.question}"). It waits no more. Continue without it.\n`,
        );
      }
    }
  } catch {}
  process.once("exit", (code) => {
    // A refused command changed nothing, so it writes nothing. One try, no wait: this process
    // can still hold a lock that only its own exit frees.
    if (code || DESK_LOCKED) return;
    const lock = path.join(root, HOME, "state", "desk.lock");
    try {
      fs.mkdirSync(path.dirname(lock), { recursive: true });
      fs.mkdirSync(lock);
    } catch {
      return;
    }
    try {
      fs.writeFileSync(path.join(lock, "owner"), `${process.pid} exit`);
      const state = readDeskState(root);
      renderDesk(root, state);
      writeDeskState(root, state);
    } catch {
    } finally {
      fs.rmSync(lock, { recursive: true, force: true });
    }
  });
}

function deskCounts(entries) {
  const waits = entries.filter((e) => !["ready", "plan"].includes(e.kind));
  return { wait: waits.length, noDefault: waits.filter((e) => !e.default).length, ready: entries.filter((e) => e.kind === "ready").length, plan: entries.filter((e) => e.kind === "plan").length };
}

function deskLine(c) {
  const parts = [
    ...(c.noDefault ? [`${c.noDefault} need you`] : []),
    ...(c.wait - c.noDefault ? [`${c.wait - c.noDefault} on default`] : []),
    ...(c.ready ? [`${c.ready} ready`] : []),
    ...(c.plan ? [`${c.plan} plan`] : []),
  ];
  return parts.length ? `desk: ${parts.join(" · ")}` : "";
}

/** For a shell status line, every few seconds: one short line or nothing, and exit 0 always. */
function cmdDeskLine(flags) {
  let counts = { wait: 0, noDefault: 0, ready: 0, plan: 0 };
  try {
    const root = findRoot(flags.project || process.cwd());
    if (root) {
      syncDesk(root);
      counts = deskCounts(Object.values(readDeskState(root).files).filter((e) => !e.closed));
    }
  } catch {}
  const line = deskLine(counts);
  if (JSON_MODE) out({ status: "ok", command: "desk", line, counts }, line);
  else if (line) process.stdout.write(line + "\n");
}

function cmdDesk(root, positional) {
  // "desk ok" takes the default of each item that has one.
  if (positional.length === 1 && positional[0].toLowerCase() === "ok") {
    syncDesk(root);
    const taken = withDeskLock(root, () => {
      const state = readDeskState(root);
      applyDeskFiles(root, state);
      const done = [];
      for (const item of deskItems(root, state)) {
        const name = Object.keys(state.files).find((f) => !state.files[f].closed && state.files[f].key === item.key);
        if (!name || !item.default || ["ready", "plan"].includes(item.kind) || !deskApply(root, state, item, "ok").done) continue;
        removeInside(root, DESK, name);
        delete state.files[name];
        done.push(item.item);
      }
      renderDesk(root, state);
      writeDeskState(root, state);
      return done;
    });
    return out({ status: "ok", command: "desk", result: "default", taken }, taken.length ? `${taken.join(", ")} ${taken.length === 1 ? "takes its" : "take their"} default\n  the agent reads it at its next factory command` : "no item with a default is on the desk");
  }
  const [ref, ...rest] = positional;
  const entries = () => Object.entries(readDeskState(root).files).map(([file, { text, ...e }]) => ({ ...e, file: `${DESK}/${file}` })).sort((a, b) => a.n - b.n);
  if (ref !== undefined) {
    const answer = rest.join(" ").trim();
    if (!answer) fail("bad-args", `say the answer: ${FACTORY} desk ${ref} "<your answer>", or "ok" for the default, or "drop"`, { command: `${FACTORY} help desk` });
    const r = withDeskLock(root, () => {
      const state = readDeskState(root);
      applyDeskFiles(root, state);
      const wanted = String(ref).replace(/^desk\//, "");
      const name = Object.keys(state.files).find((f) => !state.files[f].closed && (state.files[f].n === Number(wanted) || f === wanted || f === `${wanted}.md`));
      const item = name && deskItems(root, state).find((i) => i.key === state.files[name].key);
      const result = item ? deskApply(root, state, item, answer) : { why: `no open item ${ref} on the desk` };
      if (result.done) {
        removeInside(root, DESK, name);
        delete state.files[name];
      }
      renderDesk(root, state);
      writeDeskState(root, state);
      return { ...result, item };
    });
    if (r.why) fail(r.item ? "not-applied" : "no-such-item", r.why, { command: `${FACTORY} desk` });
    const words = redact(root, { answered: `answered ${r.item.item}`, default: `${r.item.item} takes the default: ${r.item.default}`, dropped: `dropped the question on ${r.item.item}`, seen: `seen: ${r.item.question}` }[r.done]);
    return out(
      { status: "ok", command: "desk", item: r.item.item, kind: r.item.kind, result: r.done, items: entries() },
      words + (r.done === "seen" ? "" : "\n  the agent reads it at its next factory command"),
    );
  }
  syncDesk(root);
  const all = entries();
  const live = all.filter((e) => !e.closed);
  const counts = deskCounts(live);
  const tag = (e) => (e.kind === "ready" ? "ready" : e.kind === "plan" ? "plan" : e.default ? `default: ${e.default}` : "no default");
  const row = (e) => `  ${String(e.n).padStart(2, "0")}  ${e.item.padEnd(6)} ${e.question}  (${tag(e)})\n      ${e.file}`;
  const group = (title, list) => (list.length ? [` ${title}`, ...list.map(row)] : []);
  const look = live.filter((e) => ["ready", "plan"].includes(e.kind));
  const needs = live.filter((e) => !look.includes(e) && !e.default);
  const onDefault = live.filter((e) => !look.includes(e) && e.default);
  const lines = live.length
    ? [`${DESK}/ - ${deskLine(counts).replace(/^desk: /, "")}. Write after "answer:" in the file, or run ${FACTORY} desk <n> "<answer>".`,
      ...group("Need you:", needs), ...group(`On default - the work continues. Change one, or take all: ${FACTORY} desk ok`, onDefault), ...group("To look at:", look)]
    : ["the desk is empty: nothing waits on you"];
  const closed = all.filter((e) => e.closed);
  if (closed.length) lines.push("  not used, the item is closed (delete the file):", ...closed.map((e) => `      ${e.file}`));
  out({ status: "ok", command: "desk", items: all, counts, line: deskLine(counts) }, lines.join("\n"));
}

function cmdGoalContinue(root) {
  const session = sessionIdentity();
  const marker = goalAllFile(root, session);
  fs.mkdirSync(path.dirname(marker), { recursive: true });
  fs.writeFileSync(marker, new Date().toISOString() + "\n");
  // Continue after a goal done starts the next goal, as a plain next does (B042). It is the
  // user's own word, so it also lifts the user's pause, whichever session set it.
  fs.rmSync(goalDoneFile(root, session), { force: true });
  fs.rmSync(path.join(root, HOME, ...PAUSE_FILE), { force: true });
  const freed = withBoardLock(root, () => freeGoal(root, session));
  out(
    { status: "ok", command: "goal continue", session: session || null, ...(freed.length ? { freed } : {}) },
    (freed.length ? `${freed.map((n) => `Q${n}`).join(", ")} no longer ${freed.length === 1 ? "holds" : "hold"} the goal: the user said continue. ` : "") + `the goal is every active milestone now; ${FACTORY} goal done is refused while any of them has work this session can build`,
  );
}

function cmdGoalDone(root, positional) {
  const summary = positional.join(" ").trim();
  if (!summary) {
    fail("bad-args", `goal done needs what was finished: ${FACTORY} goal done "<what you finished>"`, { command: "factory help goal" });
  }
  const session = sessionIdentity();
  // A goal is not done while its milestones hold work this session can build. Its milestones
  // are the ones it worked in, or every active one after `goal continue`. Work that waits on
  // a person, is blocked, belongs to a person or is held by another session does not count.
  const tickets = readTickets(root);
  const doneIds = new Set(tickets.filter((t) => t.status === "done").map((t) => t.id.toUpperCase()));
  const { all, milestones: scope } = goalScope(root, session, tickets);
  const open = tickets.filter((t) =>
    // A ticket this session builds counts, with or without a milestone (audit CLI-H5).
    (scope.has(t.milestone) || (session && t.session === session && t.status === "in-progress")) &&
    ["todo", "in-progress", "in-review"].includes(t.status) && mine(t, "") && !t.waitingOn &&
    !(session && t.session && t.session !== session && t.status !== "todo") &&
    t.blockedBy.every((b) => doneIds.has(b.toUpperCase())),
  );
  // A target in the goal that is not met and does not wait on the user is still work.
  const inScope = (id) => [...scope].some((m) => m.toUpperCase() === id.toUpperCase());
  const climbing = allTargets(root).filter((t) => (all || inScope(t.item)) && !t.met && !t.stop);
  if (open.length || climbing.length) {
    const parts = [];
    if (open.length) parts.push(`${open.map((t) => `${t.id} (${t.status})`).join(", ")}${open.some((t) => t.milestone) ? ` in ${[...new Set(open.map((t) => t.milestone).filter(Boolean))].join(", ")}` : ""} can still be built.`);
    for (const t of climbing) parts.push(`The target of ${t.item} is ${targetLine(t)}: ${FACTORY} target run ${t.item} after each change.`);
    fail(
      "goal-open",
      `goal done is refused: ${parts.join(" ")} ` +
        `Finish it, or record what only the user can give with ${FACTORY} ticket wait <id> "<what you need>".`,
      { command: `${FACTORY} next` },
    );
  }
  fs.rmSync(goalAllFile(root, session), { force: true });
  fs.rmSync(path.join(root, HOME, ...GOAL_START), { force: true });
  const marker = goalDoneFile(root, session);
  fs.mkdirSync(path.dirname(marker), { recursive: true });
  fs.writeFileSync(marker, new Date().toISOString() + "\n" + summary + "\n");
  const block = progressPrepend(root, [
    `## ${localStamp()} - goal done`,
    `${session ? `Session ${session}` : "A session"} finished its goal: ${summary}`,
  ]);
  out(
    { status: "ok", command: "goal done", session: session || null, summary, path: PATHS.progress, text: block },
    block.trimEnd() +
      `\n\n  kept in ${PATHS.progress}\n  the stop hook lets this session end its turn now; ${FACTORY} next starts the next goal and clears this`,
  );
}


// ─────────────────────────────────────────── verify: run the checks, write the receipt

// The one receipt the reminder trusts as a repository anchor is one this command wrote by
// running the checks itself. A caller-reported receipt says what somebody remembers; this
// says what exited 0, on which commit, in which tree. The user chose this on 2026-09-12
// (D105) after the M10 reminder found no trusted anchor at all.
function cmdVerifyRun(root, positional, flags) {
  const commands = positional.map((c) => String(c).trim()).filter(Boolean);
  if (!commands.length) {
    fail("bad-args", `name the checks to run: ${FACTORY} verify run "npm test" "npm run typecheck"`, { command: "factory help verify" });
  }
  // The default name carries the second and the pid, so two runs in one minute keep both
  // receipts (audit CLI-M4). A named label is rewritten on purpose by a rerun.
  const label = flags.label || `${new Date().toISOString().replace(/\.\d+Z$/, "").replace(/[T:]/g, "-")}-${process.pid}`;
  if (!/^[A-Za-z0-9._-]+$/.test(label)) fail("bad-args", "--label takes letters, digits, dot, dash and underscore only");
  const scope = !flags.scope || flags.scope === "repository"
    ? "repository"
    : flags.scope.split(",").map((s) => s.trim()).filter(Boolean);
  if (Array.isArray(scope) && !scope.length) fail("bad-args", "--scope takes repository or a comma-separated list of paths");
  const git = (...args) => spawnSync("git", args, { cwd: root, encoding: "utf8", timeout: 30_000, maxBuffer: 64 * 1024 * 1024 });
  const head = git("rev-parse", "HEAD");
  if (head.status !== 0 || !/^[a-f0-9]{40,64}$/.test((head.stdout || "").trim())) {
    fail("not-a-repository", "verify run needs a git repository with at least one commit; the receipt names the commit it tested", { command: "git log -1" });
  }
  // A heavy check waits its turn before anything is measured, so the receipt names the tree
  // the checks really ran on.
  const heavy = Boolean(flags.heavy);
  const lockWaitMs = heavy ? takeHeavyLock(root, commands.join(" && ")) : 0;
  const revision = git("rev-parse", "HEAD").stdout.trim();
  // The tree is measured before the checks run, so a build output cannot change the answer.
  const status = git("status", "--porcelain", "--untracked-files=all").stdout || "";
  const worktree = status.trim()
    ? crypto.createHash("sha256").update(status).update(git("diff", "HEAD").stdout || "").digest("hex")
    : "clean";
  const environment = `${os.platform()} ${os.release()} ${os.arch()} node ${process.version}`;
  const startedAt = new Date();
  const checks = [];
  for (const command of commands) {
    const began = Date.now();
    // A Mac that sleeps kills a long check halfway (P12). caffeinate -i keeps it awake for as
    // long as the check runs, and passes its exit code through.
    const opts = { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 };
    const r = process.platform === "darwin"
      ? spawnSync("caffeinate", ["-i", "/bin/sh", "-c", command], opts)
      : spawnSync(command, { ...opts, shell: true });
    const exitCode = r.status === null ? -1 : r.status;
    const tail = `${r.stdout || ""}${r.stderr || ""}`.slice(-1500).trimEnd();
    checks.push({ command, exitCode, durationMs: Date.now() - began, tail });
    if (!JSON_MODE) process.stderr.write(`${exitCode === 0 ? "ok   " : "FAIL "}${command}  (${Date.now() - began} ms)\n`);
  }
  const failed = checks.filter((c) => c.exitCode !== 0);
  const receipt = {
    scope,
    result: failed.length ? "fail" : "pass",
    revision,
    worktree,
    environment,
    startedAt: startedAt.toISOString(),
    durationMs: Date.now() - startedAt.getTime(),
    heavy,
    lockWaitMs,
    checks,
    attestation: "executed",
  };
  const file = path.join(root, HOME, "artifacts", `verify-${label}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(receipt, null, 2) + "\n");
  const rel = path.relative(root, file);
  const lines = checks.map((c) => `  ${c.exitCode === 0 ? "ok  " : "FAIL"} ${c.command}`);
  const next = failed.length
    ? `fix ${failed.length === 1 ? "the failing check" : "the failing checks"} and run it again; a failed receipt never moves the verification anchor`
    : scope === "repository"
      ? `commit ${rel}; the push reminder anchors on it from then on: git add ${rel} && git commit -m "Record verification receipt"`
      : `scoped receipt: evidence for ${scope.join(", ")} only, it never moves the repository anchor`;
  out(
    { status: failed.length ? "fail" : "ok", command: "verify run", path: rel, receipt, failed: failed.map((c) => c.command), next },
    `verify run  ${receipt.result}  ${revision.slice(0, 7)}  worktree ${worktree === "clean" ? "clean" : "dirty " + worktree.slice(0, 12)}\n${lines.join("\n")}\n  wrote ${rel}\n  ${next}`,
  );
  if (failed.length) process.exit(1);
}


// ─────────────────────────────────────────── target: a measured goal and its score history

// A milestone may name a score command and a threshold in a `target:` block. The CLI runs the
// command the user agreed on, stores the number, and compares it with the user's threshold; it
// judges nothing itself (D012). The ledger is tracked in git like the board: it is the record
// of the climb, and a session on another machine continues from it.
const TARGET_PLATEAU = 5;

/** The `target:` block of a milestone's frontmatter, as raw `key: value` strings, or null. */
function parseTarget(text) {
  const m = text.match(FRONT_RE);
  if (!m) return null;
  const lines = m[1].split(/\r\n?|\n/);
  const at = lines.findIndex((l) => /^target:\s*$/.test(l));
  if (at < 0) return null;
  const raw = {};
  for (const line of lines.slice(at + 1)) {
    const kv = line.match(/^\s+([A-Za-z][\w-]*):\s*(.*)$/);
    if (!kv) break;
    // Only a value quoted whole loses its quotes: `"./score.sh" "arg two"` stays (audit CLI-L2).
    raw[kv[1]] = kv[2].trim().replace(/^(["'])((?:(?!\1).)*)\1$/, "$2");
  }
  return raw;
}

function checkTarget(raw) {
  const count = (v, fallback) => (v === undefined || v === "" ? fallback : /^\d+$/.test(v) && Number(v) > 0 ? Number(v) : NaN);
  const target = {
    command: raw.command || "",
    threshold: raw.threshold !== undefined && raw.threshold !== "" ? Number(raw.threshold) : NaN,
    direction: raw.direction || "up",
    plateau: count(raw.plateau, TARGET_PLATEAU),
    cap: count(raw.cap, null),
  };
  const errors = [];
  if (!target.command) errors.push("command is missing");
  if (!Number.isFinite(target.threshold)) errors.push("threshold must be a number");
  if (!["up", "down"].includes(target.direction)) errors.push("direction must be up or down");
  if (Number.isNaN(target.plateau)) errors.push("plateau must be a whole number above 0");
  if (Number.isNaN(target.cap)) errors.push("cap must be a whole number above 0");
  return { target, error: errors.join(", ") };
}

// What decides success. The plateau limit and the run cap stay out: raising them is how the
// user answers a stop, and that is not a changed target.
function targetHash(t) {
  return crypto.createHash("sha256").update(JSON.stringify([t.command, t.threshold, t.direction])).digest("hex");
}

function readLedger(root, id) {
  const file = path.join(root, PATHS.targets, `${id}.jsonl`);
  if (!fs.existsSync(file)) return [];
  const lines = [];
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    try {
      if (line.trim()) lines.push(JSON.parse(line));
    } catch {}
  }
  return lines;
}

/** Where the climb of one milestone stands, or null when it has no target block. The climb is
 *  the runs after the last `target reset`. */
function targetState(root, milestone) {
  const raw = parseTarget(fs.readFileSync(path.join(root, milestone.path), "utf8"));
  if (!raw) return null;
  const { target, error } = checkTarget(raw);
  const id = milestone.id;
  const entries = readLedger(root, id);
  const reset = entries.findLastIndex((l) => l.reset);
  const runs = entries.slice(reset + 1).filter((l) => !l.reset);
  const hash = error ? null : targetHash(target);
  const base = reset >= 0 ? entries[reset].hash : runs[0]?.hash;
  const better = (a, b) => (target.direction === "down" ? a < b : a > b);
  const meets = (n) => (target.direction === "down" ? n <= target.threshold : n >= target.threshold);
  let best = null;
  let bestAt = -1;
  // A run that broke a case that passed before never becomes the best (B056).
  runs.forEach((r, i) => {
    if (r.regressions?.length) return;
    if (best === null || better(r.score, best)) {
      best = r.score;
      bestAt = i;
    }
  });
  const stale = runs.length ? runs.length - 1 - bestAt : 0;
  const met = !error && best !== null && meets(best);
  const changed = Boolean(hash && base && base !== hash);
  const scores = runs.slice(-10).map((r) => r.score).join(", ");
  const kept = bestAt >= 0 && runs[bestAt].revision ? `, revision ${runs[bestAt].revision.slice(0, 7)}` : "";
  const standing = `best ${best} of ${target.threshold} (scores: ${scores})`;
  const regressions = runs.at(-1)?.regressions || [];
  let stop = null;
  if (error) {
    stop = { reason: "invalid", question: `${id} target block is not valid: ${error}. Fix the block in ${milestone.path} - default: I run no climb until it is fixed` };
  } else if (changed) {
    stop = {
      reason: "changed",
      question: `${id} target changed after its first run: the command, threshold or direction differs. Start a new climb on the new target (${FACTORY} target reset ${id}), or put the old block back? - default: I run nothing until you answer`,
    };
  } else if (regressions.length) {
    // An old win that breaks stops the climb, also when the target was met before (B056).
    const one = regressions.length === 1;
    stop = {
      reason: "regression",
      question: `${id} target regression: the last run broke ${one ? "a case" : "cases"} that passed before: ${regressions.join(", ")}. Fix ${one ? "it" : "them"} and start a new climb (${FACTORY} target reset ${id}), or stop? - default: I stop the climb and keep the best run${kept}`,
    };
  } else if (!met && target.cap && runs.length >= target.cap) {
    stop = {
      reason: "cap",
      question: `${id} target hit its run cap: ${runs.length} runs of ${target.cap}, ${standing}. Raise the cap or stop? - default: I stop the climb and keep the best run${kept}`,
    };
  } else if (!met && stale >= target.plateau) {
    stop = {
      reason: "plateau",
      question: `${id} target plateau: ${stale} runs with no new best, ${standing}. Keep climbing, change the approach, or stop? - default: I stop the climb and keep the best run${kept}`,
    };
  }
  return {
    item: id,
    title: milestone.title,
    path: milestone.path,
    ledger: `${PATHS.targets}${id}.jsonl`,
    target,
    hash,
    entries: entries.length,
    runs,
    best,
    met,
    stale,
    changed,
    regressions,
    stop,
    meets,
  };
}

function targetLine(s) {
  if (s.met) return `met, best ${s.best} of ${s.target.threshold}`;
  if (s.best === null) return `not met, no run yet (threshold ${s.target.threshold})`;
  return `not met, best ${s.best} of ${s.target.threshold}`;
}

// The parts of a state a reader wants; the comparison function stays inside.
const targetBody = ({ meets, ...s }) => s;

function allTargets(root) {
  return readMilestones(root).map((m) => targetState(root, m)).filter(Boolean);
}

function findMilestone(root, id) {
  if (!id) fail("bad-args", `name the milestone: ${FACTORY} target run <milestone>`, { command: "factory help target" });
  const m = readMilestones(root).find((x) => x.id.toUpperCase() === String(id).toUpperCase());
  if (!m) fail("no-such-milestone", `no milestone with id ${id}`, { command: `${FACTORY} milestone list` });
  return m;
}

function requireTarget(root, milestone) {
  const s = targetState(root, milestone);
  if (!s) {
    fail("no-target", `${milestone.id} has no target: block in ${milestone.path}`, { command: "factory help target" });
  }
  return s;
}

// A stop is a question for the user. In cloud mode it goes out once, however often it is met.
function askTarget(root, s) {
  if (readConfig(root).mode !== "cloud") return;
  const file = path.join(root, PATHS.outbox);
  const sent = fs.existsSync(file) && fs.readFileSync(file, "utf8").split("\n").some((l) => {
    try {
      const e = JSON.parse(l);
      return e.ticket === s.item && e.text === s.stop.question;
    } catch {
      return false;
    }
  });
  if (!sent) outboxAppend(root, { kind: "question", to: "requester", ticket: s.item, text: s.stop.question });
}

function cmdTargetRun(root, positional) {
  const milestone = findMilestone(root, positional[0]);
  const stopped = (s) => {
    if (!s.stop) return;
    askTarget(root, s);
    out(
      { status: "stopped", command: "target run", item: s.item, stop: s.stop, target: s.target },
      `target run ${s.item}  stopped, nothing ran\n  ${s.stop.question}\n  This waits on the user. Ask once, then take the default.`,
    );
    process.exit(1);
  };
  const first = requireTarget(root, milestone);
  stopped(first);
  // A score run is a heavy check: it waits for the machine's heavy lock (F067). Another
  // session can run the target while this one waits, so the state is read again after.
  const lockWaitMs = takeHeavyLock(root, first.target.command);
  const before = requireTarget(root, milestone);
  stopped(before);
  const { target } = before;
  const opts = { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 };
  // Same as verify run: a Mac that sleeps kills a long score run halfway.
  const r = process.platform === "darwin"
    ? spawnSync("caffeinate", ["-i", "/bin/sh", "-c", target.command], opts)
    : spawnSync(target.command, { ...opts, shell: true });
  const valid = (o) =>
    o && typeof o === "object" && Number.isFinite(o.score) &&
    (o.cases === undefined || (o.cases && typeof o.cases === "object" && !Array.isArray(o.cases) &&
      Object.values(o.cases).every((v) => typeof v === "boolean" || Number.isFinite(v))));
  let line = null;
  for (const text of String(r.stdout || "").split("\n").reverse()) {
    try {
      // A bare number is a score too, so `factory size --number` can be a score command.
      const o = JSON.parse(text);
      const parsed = typeof o === "number" ? { score: o } : o;
      if (valid(parsed)) {
        line = parsed;
        break;
      }
    } catch {}
  }
  if (r.status !== 0 || !line) {
    const why = r.status !== 0
      ? `the score command exited ${r.status === null ? "on a signal" : r.status}`
      : 'the score command printed no number and no line like {"score": n, "cases": {...}}';
    const tail = `${r.stdout || ""}${r.stderr || ""}`.slice(-1500).trimEnd();
    if (JSON_MODE) out({ status: "error", command: "target run", item: before.item, error: { code: "no-score", message: why }, tail }, "");
    else process.stderr.write(`error: ${why}; nothing was recorded\n${tail ? tail + "\n" : ""}`);
    process.exit(1);
  }
  const cases = line.cases || {};
  const passed = (v) => v === true || (typeof v === "number" && before.meets(v));
  const won = new Set(before.runs.flatMap((run) => Object.entries(run.cases || {}).filter(([, v]) => passed(v)).map(([k]) => k)));
  // A case the new output does not name is not a regression (audit CLI-L1).
  const regressions = [...won].filter((k) => k in cases && !passed(cases[k])).sort();
  const git = (...args) => spawnSync("git", args, { cwd: root, encoding: "utf8", timeout: 30_000 });
  const head = git("rev-parse", "HEAD");
  const revision = head.status === 0 ? head.stdout.trim() : null;
  // The board's own files change on every run, so they do not make the tree dirty.
  const dirty = revision ? Boolean(git("status", "--porcelain", "--", ".", `:(exclude)${HOME}`).stdout.trim()) : null;
  const entry = {
    at: new Date().toISOString(),
    revision,
    dirty,
    score: line.score,
    cases,
    hash: before.hash,
    lockWaitMs,
    ...(regressions.length ? { regressions } : {}),
  };
  const file = path.join(root, PATHS.targets, `${before.item}.jsonl`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify(entry) + "\n");
  const s = targetState(root, milestone);
  if (s.stop) askTarget(root, s);
  const lines = [`target run ${s.item}  score ${line.score}  ${targetLine(s)}  (run ${s.runs.length})`, `  wrote ${s.ledger}`];
  if (regressions.length) lines.push(`  regression: ${regressions.join(", ")} passed in an earlier run and ${regressions.length === 1 ? "fails" : "fail"} now. Fix ${regressions.length === 1 ? "it" : "them"} first.`);
  if (s.stop) lines.push(`  stop: ${s.stop.question}`, "  This waits on the user. The stop hook lets the turn end.");
  else if (s.met) lines.push(`  the target is met; ${FACTORY} goal done passes once the rest of the goal is finished`);
  else lines.push(`  make one change toward the target, then ${FACTORY} target run ${s.item}`);
  out(
    { status: regressions.length ? "fail" : "ok", command: "target run", item: s.item, score: line.score, met: s.met, best: s.best, runs: s.runs.length, regressions, stop: s.stop, target: s.target, path: s.ledger },
    lines.join("\n"),
  );
  if (regressions.length) process.exit(1);
}

function cmdTargetShow(root, positional) {
  const states = positional[0] ? [requireTarget(root, findMilestone(root, positional[0]))] : allTargets(root);
  if (!states.length) return out({ status: "ok", command: "target show", targets: [] }, "no milestone has a target: block");
  const blocks = states.map((s) => {
    const t = s.target;
    const head = `${s.item}  ${s.title}  ${targetLine(s)}  (${t.direction}, ${s.runs.length} runs, plateau ${s.stale} of ${t.plateau}, ${t.cap ? `run cap ${t.cap}` : "no run cap"})`;
    const rows = s.runs.map((r, i) => {
      const all = Object.values(r.cases || {});
      const ok = all.filter((v) => v === true || (typeof v === "number" && s.meets(v))).length;
      return `  ${String(i + 1).padEnd(4)} ${String(r.score).padEnd(8)} ${`${ok}/${all.length}`.padEnd(6)} ${(r.revision || "-").slice(0, 7).padEnd(8)} ${r.at}` +
        (r.regressions?.length ? `  regression: ${r.regressions.join(", ")}` : "");
    });
    return [head, ...(rows.length ? ["  run  score    cases  revision time", ...rows] : []), ...(s.stop ? [`  stop: ${s.stop.question}`] : [])].join("\n");
  });
  out({ status: "ok", command: "target show", targets: states.map(targetBody) }, blocks.join("\n\n"));
}

function cmdTargetReset(root, positional) {
  const milestone = findMilestone(root, positional[0]);
  const s = requireTarget(root, milestone);
  if (s.stop?.reason === "invalid") fail("bad-target", s.stop.question);
  const note = positional.slice(1).join(" ").trim();
  const file = path.join(root, PATHS.targets, `${s.item}.jsonl`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify({ reset: true, at: new Date().toISOString(), hash: s.hash, ...(note ? { note } : {}) }) + "\n");
  out(
    { status: "ok", command: "target reset", item: s.item, path: s.ledger, ...(note ? { note } : {}) },
    `${s.item} starts a new climb on its current target block\n  the runs before it stay in ${s.ledger}\n  next: ${FACTORY} target run ${s.item}`,
  );
}


// ─────────────────────────────────────────── slots: a number for each parallel agent

// Agents that run side by side took each other's ports, stack names and databases (F072). A
// slot is a small number that no other live agent of the user on this machine holds, across
// every project, because ports belong to the machine. The project turns it into its ports and
// names, for example web = 3000 + slot * 10, and writes that rule in .factory/project.md. A
// slot belongs to a session and a name under it, because one orchestrator session briefs
// several agents. It frees itself when its session has no heartbeat for 30 minutes.
function slotDir() {
  if (process.env.FACTORY_SLOT_DIR) return path.resolve(process.env.FACTORY_SLOT_DIR);
  if (process.platform === "win32") return path.join(os.tmpdir(), "factory-slots");
  return `/tmp/factory-slots-${process.getuid()}`;
}

function slotRecords() {
  const dir = slotDir();
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /^\d+\.json$/.test(f))
    .map((f) => {
      const file = path.join(dir, f);
      let rec = null;
      try {
        rec = JSON.parse(fs.readFileSync(file, "utf8"));
      } catch {}
      const live = Boolean(rec && rec.root && rec.session && fs.existsSync(rec.root) && sessionAlive(rec.root, rec.session));
      return { slot: Number(f.slice(0, -5)), file, rec, live };
    })
    .sort((a, b) => a.slot - b.slot);
}

function slotOwner(flags) {
  const session = flags.session ? safeSession(flags.session) : sessionIdentity();
  if (!session) fail("no-session", "no session id: pass --session <id> or set FACTORY_SESSION", { command: "factory help slot" });
  const name = flags.as === undefined ? "main" : oneLine(String(flags.as), "--as").trim();
  if (!name) fail("bad-args", "--as needs a name", { command: "factory help slot" });
  return { session, name };
}

function cmdSlotTake(root, flags) {
  const { session, name } = slotOwner(flags);
  // One taker at a time on the machine: a dead slot handed back while two agents ask went to
  // both of them without it.
  withDirLock(path.join(slotDir(), ".lock"), () => {
    const records = slotRecords();
    const held = records.find((r) => r.live && r.rec.root === root && r.rec.session === session && r.rec.name === name);
    if (held) return out({ status: "ok", command: "slot take", slot: held.slot, name, again: true }, `slot ${held.slot} (${name}) - already yours`);
    const busy = new Set(records.filter((r) => r.live).map((r) => r.slot));
    let n = 1;
    while (busy.has(n)) n++;
    fs.writeFileSync(path.join(slotDir(), `${n}.json`), JSON.stringify({ root, session, name, since: new Date().toISOString() }));
    out({ status: "ok", command: "slot take", slot: n, name, again: false }, `slot ${n} (${name})\n  Turn it into your ports and names with the rule in ${PATHS.home}project.md. Free it when the work ends: ${FACTORY} slot free${name === "main" ? "" : ` --as ${name}`}`);
  });
}

function cmdSlotFree(root, flags) {
  const { session, name } = slotOwner(flags);
  const held = withDirLock(path.join(slotDir(), ".lock"), () => {
    const mine = slotRecords().filter((r) => r.rec && r.rec.root === root && r.rec.session === session && r.rec.name === name);
    for (const r of mine) fs.rmSync(r.file, { force: true });
    return mine;
  });
  out({ status: "ok", command: "slot free", freed: held.map((r) => r.slot), name }, held.length ? `slot ${held.map((r) => r.slot).join(", ")} (${name}) is free` : `no slot held as ${name}`);
}

function cmdSlotList() {
  const all = slotRecords().filter((r) => r.rec);
  out(
    { status: "ok", command: "slot list", slots: all.map((r) => ({ slot: r.slot, root: r.rec.root, session: r.rec.session, name: r.rec.name, since: r.rec.since, live: r.live })) },
    all.length ? all.map((r) => `${r.slot}  ${r.live ? "live" : "free"}  ${r.rec.name}  ${r.rec.session}  ${r.rec.root}`).join("\n") : "(no slots taken)",
  );
}

// ─────────────────────────────────────────── memory: an index a session reads

// memory.md is three parts. `## Index` is generated: one line per decision that is still true,
// and it is all a session reads at the start. `## Entries` holds every live decision in full,
// dated, under a `### D012 - date - title` heading. `# Try it yourself` is the person's section
// and is kept as it is. A superseded or retired entry keeps every word and moves to
// memory-archive.md, where `show` still finds it. The index is capped, because a file every
// session reads must stay short. Without retire, the only way to free a line was supersede,
// and agents merged unrelated decisions into one entry to get one (H1, D104).
const MEMORY_INDEX_WARN = 100;
const MEMORY_INDEX_TARGET = 120;
const MEMORY_HEAD = "# Memory\n\nDecisions that stay true after the task that produced them. Read the Index at the start of a session. Open an entry with `factory memory show <id>` when a ticket touches it. Write a decision the moment the user makes one with `factory memory add`.\n";
const MEMORY_INDEX_NOTE = "One line per live decision, newest last. Generated: `factory memory index` rebuilds it. `factory memory supersede` and `factory memory retire` remove a line.";
const MEMORY_ARCHIVE_HEAD = "# Memory archive\n\nDecisions that are no longer true: superseded by a newer one, or retired. Generated by `factory memory`. Open one with `factory memory show <id>`.\n";
const MEMORY_TRY = "# Try it yourself";
const ENTRY_RE = /^### (D\d{3,}) - (\d{4}-\d{2}-\d{2}) - (.+)$/;

/** The `# Try it yourself` section of memory.md, or "" when it is missing or holds only the
 *  placeholder lines of the old template. */
function trySection(root) {
  const file = path.join(root, PATHS.memory);
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/\r\n?/g, "\n") : "";
  const at = text.search(new RegExp(`^${MEMORY_TRY}\\s*$`, "m"));
  if (at === -1) return "";
  const section = text.slice(at).trimEnd();
  return section.split("\n").slice(1).some((l) => l.trim() && !l.includes("<")) ? section : "";
}

/** verify.md is still the template: missing, or its recipe still has a placeholder line. */
function verifyIsTemplate(root) {
  const file = path.join(root, PATHS.verify);
  return !fs.existsSync(file) || /^- Start from zero: </m.test(fs.readFileSync(file, "utf8"));
}

/** The file as parts. `shape` is "new", "old" (dated bullets, the shape before version 14),
 *  or "empty". `tail` is everything from `# Try it yourself` on, verbatim. */
function memoryRead(root) {
  const file = path.join(root, PATHS.memory);
  // Read with LF endings; memoryWrite writes the file's own ending back (CRLF lost every entry).
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/\r\n?/g, "\n") : "";
  const cut = text.search(new RegExp(`^${MEMORY_TRY}\\s*$`, "m"));
  let head = cut === -1 ? text : text.slice(0, cut);
  let tail = cut === -1 ? "" : text.slice(cut);
  // A dated `## ` section that was appended after the person's section is a decision block,
  // not a way to try the project: it goes back with the entries, and the tail ends before it.
  const stray = tail.search(/^## \d{4}-\d{2}-\d{2}\s*-/m);
  if (stray !== -1) {
    head += "\n" + tail.slice(stray);
    tail = tail.slice(0, stray);
  }
  const entries = [];
  if (/^## Entries\s*$/m.test(head)) {
    const at = head.search(/^## Entries\s*$/m);
    const body = head.slice(at).replace(/^## Entries[^\n]*\n?/, "");
    // Text the file holds outside the parts this command writes is a person's, and stays
    // where it was: around the index, and above the first entry (audit C2).
    const first = body.search(/^### D\d{3,} - /m);
    const keep = { ...aroundIndex(head.slice(0, at)), lead: first === -1 ? body : body.slice(0, first) };
    const archive = path.join(root, PATHS.memoryArchive);
    const archived = fs.existsSync(archive) ? memoryParseEntries(fs.readFileSync(archive, "utf8").replace(/\r\n?/g, "\n")) : [];
    const here = memoryParseEntries(body);
    // An id in both files is a crash between the two writes: the archive is written first. A
    // retire was then complete. A supersede was not, when its new decision never reached
    // memory.md: the live copy wins, and the half-written archive copy goes.
    const ids = new Set([...here, ...archived].map((e) => e.id));
    const twice = new Set(here.map((e) => e.id));
    const done = (e) => e.retired || ids.has(e.supersededBy);
    const keepArchived = archived.filter((e) => !twice.has(e.id) || done(e));
    const won = new Set(keepArchived.map((e) => e.id));
    entries.push(...here.filter((e) => !won.has(e.id)), ...keepArchived);
    entries.sort((a, b) => a.id.localeCompare(b.id));
    return { shape: "new", entries, tail, keep, moved: here.filter(memoryDead).length };
  }
  const old = /^- \d{4}-\d{2}-\d{2}:/m.test(head) || /^## \d{4}-\d{2}-\d{2}/m.test(head);
  return { shape: old ? "old" : "empty", entries, tail, head, ...(old ? {} : { keep: aroundIndex(head) }) };
}

/** The `### D012 - date - title` entries of a text, each with its text and its state. */
function memoryParseEntries(body) {
  const entries = [];
  let current = null;
  for (const line of body.split("\n")) {
    const m = line.match(ENTRY_RE);
    if (m) {
      current = { id: m[1], date: m[2], title: m[3].trim(), lines: [] };
      entries.push(current);
    } else if (current) current.lines.push(line);
  }
  for (const e of entries) {
    e.text = e.lines.join("\n").trim();
    e.supersededBy = memoryMark(e.text).supersededBy;
    e.retired = memoryMark(e.text).retired;
    delete e.lines;
  }
  return entries;
}

/** The state line that supersede or retire appends as the last line of an entry. A decision
 *  whose own text has such a line elsewhere stays live. */
function memoryMark(text) {
  const last = text.split("\n").pop();
  return {
    supersededBy: (last.match(/^Superseded by: (D\d{3,})\s*$/) || [])[1] || null,
    retired: /^Retired: \d{4}-\d{2}-\d{2} - /.test(last),
  };
}

/** A decision that is no longer true: it leaves the index and lives in the archive. */
function memoryDead(e) {
  return Boolean(e.supersededBy || e.retired);
}

/** The text before and after the generated `## Index` section. */
function aroundIndex(text) {
  const start = text.search(/^## Index\s*$/m);
  if (start === -1) return { pre: text, post: "" };
  const body = text.indexOf("\n", start) + 1 || text.length;
  const after = text.slice(body).search(/^#{1,2} /m);
  return { pre: text.slice(0, start), post: after === -1 ? "" : text.slice(body + after) };
}

function memoryIndexLines(entries) {
  return entries.filter((e) => !memoryDead(e)).map((e) => `- ${e.id} ${e.date} - ${e.title}`);
}

function memoryWrite(root, entries, tail, keep = {}) {
  const index = memoryIndexLines(entries);
  const kept = (text) => (text?.trim() ? [text.replace(/^\n+|\n+$/g, ""), ""] : []);
  const out = [
    keep.pre?.trim() ? keep.pre.replace(/\n*$/, "\n") : MEMORY_HEAD,
    "## Index",
    "",
    MEMORY_INDEX_NOTE,
    "",
    ...(index.length ? index : ["- (no decisions yet)"]),
    "",
    ...kept(keep.post),
    "## Entries",
    "",
    ...kept(keep.lead),
    ...entries.filter((e) => !memoryDead(e)).flatMap(memoryEntryLines),
  ].join("\n");
  const file = path.join(root, PATHS.memory);
  const eol = ((fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "").match(/\r\n?|\n/) || ["\n"])[0];
  const text = out.replace(/\n{3,}/g, "\n\n").replace(/\n*$/, "\n") + (tail ? "\n" + tail.replace(/\n*$/, "\n") : "");
  // The archive first: a crash between the two writes leaves an entry in both files, never in
  // neither, and memoryRead keeps one copy.
  const dead = entries.filter(memoryDead);
  const archive = path.join(root, PATHS.memoryArchive);
  if (dead.length || fs.existsSync(archive)) {
    const body = [MEMORY_ARCHIVE_HEAD, ...dead.flatMap(memoryEntryLines)].join("\n");
    fs.writeFileSync(archive, body.replace(/\n{3,}/g, "\n\n").replace(/\n*$/, "\n").replace(/\n/g, eol));
  }
  fs.writeFileSync(file, text.replace(/\n/g, eol));
  return index.length;
}

function memoryEntryLines(e) {
  return [`### ${e.id} - ${e.date} - ${e.title}`, "", e.text, ""];
}

function memoryNextId(entries) {
  const top = entries.reduce((n, e) => Math.max(n, Number(e.id.slice(1))), 0);
  return "D" + String(top + 1).padStart(3, "0");
}

function memoryRequireNew(root) {
  const mem = memoryRead(root);
  if (mem.shape === "old") {
    fail("memory-old-shape", `${PATHS.memory} is in the shape before version 14 - dated bullets with no index. Write each decision as "### D001 - <date> - <title>" under "## Entries", then run ${FACTORY} memory index.`, {
      command: "factory memory index",
    });
  }
  return mem;
}

function cmdMemoryAdd(root, positional, flags, supersedes) {
  const [title, ...rest] = positional;
  if (!title || !title.trim()) {
    fail("bad-args", `memory ${supersedes ? "supersede <id>" : "add"} needs a title: ${FACTORY} memory add "<title>" ["<text>"]`, { command: "factory help memory" });
  }
  oneLine(title, "the title");
  // Read, change and write under the board lock: 8 parallel adds kept 5 without it (audit C1).
  withBoardLock(root, () => {
    const mem = memoryRequireNew(root);
    let old = null;
    if (supersedes) {
      old = mem.entries.find((e) => e.id === supersedes);
      if (!old) fail("no-such-entry", `no memory entry ${supersedes}`, { command: "factory memory list" });
      if (old.supersededBy) fail("already-superseded", `${supersedes} was already superseded by ${old.supersededBy}`, { command: "factory memory list" });
      if (old.retired) fail("already-retired", `${supersedes} is retired`, { command: `factory memory show ${supersedes}` });
    }
    const id = memoryNextId(mem.entries);
    const text = [rest.join(" ").trim(), supersedes ? `Supersedes: ${supersedes}` : ""].filter(Boolean).join("\n\n");
    const mark = memoryMark(text);
    // A line that reads as a heading of this file would forge an entry or cut the file (CLI-M3).
    const heading = text.split("\n").find((l) => ENTRY_RE.test(l) || /^## (Index|Entries)\s*$/.test(l) || l.trim() === MEMORY_TRY);
    if (heading) {
      fail("bad-args", `the text has a line that reads as a heading of ${PATHS.memory}: ${JSON.stringify(heading)}. Reword or indent that line.`, { command: "factory help memory" });
    }
    if (mark.supersededBy || mark.retired) {
      fail("bad-args", "the text ends with a line that marks a decision as superseded or retired. Put that line elsewhere in the text.", { command: "factory help memory" });
    }
    mem.entries.push({ id, date: today(), title: title.trim(), text, supersededBy: null });
    if (old) {
      old.supersededBy = id;
      old.text = `${old.text}\n\nSuperseded by: ${id}`.trim();
    }
    const count = memoryWrite(root, mem.entries, mem.tail, mem.keep);
    const warn = count >= MEMORY_INDEX_WARN ? memoryWarn(count) : null;
    // A decision such as "no GitHub Actions" leaves a CI ticket open unless somebody looks.
    const naming = ticketsNaming(root, decisionWords(title));
    const hint = `These open tickets name the same thing. Check each one against the decision before other work. Cancel or change the ones that the decision removes: ${FACTORY} ticket move <id> cancelled, with the reason in the ticket.`;
    out(
      { status: "ok", command: supersedes ? "memory supersede" : "memory add", id, title: title.trim(), supersedes: supersedes || null, index: count, path: PATHS.memory, ...(warn ? { warning: warn } : {}),
        ...(naming.length ? { tickets: naming.map((t) => ({ item: t.id, status: t.status, title: t.title })), hint } : {}) },
      `${id}  ${title.trim()}${supersedes ? `\n  supersedes ${supersedes}, which leaves the index` : ""}\n  index: ${plural(count, "line")}` + (warn ? `\n  warning: ${warn}` : "") +
        (naming.length ? naming.map((t) => `\n  ${t.id.padEnd(6)} ${t.status.padEnd(12)} ${t.title}`).join("") + `\n  ${hint}` : ""),
    );
  });
}

// Words that say what a decision does, not what it is about.
const STOP_WORDS = new Set(("a an and any are as at be but by can do does don for from has have i in into is it its me my no " +
  "nor not of on only or our so than that the them then there these they this to too us use want we were will with " +
  "without you your keep remove drop add stop never need needs should must instead").split(" "));

/** The main words of a decision title: whole words, lowercased, without stop words. */
function decisionWords(title) {
  return [...new Set(String(title).toLowerCase().match(/[a-z0-9]+/g) || [])].filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

/** A word and its plural or singular form: login, logins; class, classes; story, stories. */
function wordForms(w) {
  const forms = [w, w + "s", w + "es"];
  if (w.endsWith("ies")) forms.push(w.slice(0, -3) + "y");
  else if (w.endsWith("es")) forms.push(w.slice(0, -2), w.slice(0, -1));
  else if (w.endsWith("s")) forms.push(w.slice(0, -1));
  if (w.endsWith("y")) forms.push(w.slice(0, -1) + "ies");
  return forms;
}

/** Does the feature map of verify.md name this ticket: its id, or two main words of its title? */
function featureMapNames(root, ticket) {
  const file = path.join(root, PATHS.verify);
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  const at = text.search(/^## Feature map\s*$/m);
  if (at === -1) return false;
  const map = text.slice(at).toLowerCase();
  if (map.includes(ticket.id.toLowerCase())) return true;
  const have = new Set(map.match(/[a-z0-9]+/g) || []);
  const words = decisionWords(ticket.title);
  return words.filter((w) => wordForms(w).some((f) => have.has(f))).length >= Math.min(2, words.length);
}

/** The features a user can try, from the feature map of verify.md. An entry is ready when
 *  each ticket its heading names is done. `.factory/state/ready.json` keeps each ready feature
 *  with its date, so the agent tells the user one time, at once, and a viewer can list them.
 *  The first run in a project records what is there with no date: old, not news.
 *  Returns the features that became ready in this call. */
function syncReady(root) {
  const file = path.join(root, PATHS.verify);
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/\r\n?/g, "\n") : "";
  const at = text.search(/^## Feature map\s*$/m);
  if (at === -1) return [];
  const status = new Map(readTickets(root).map((t) => [t.id, t.status]));
  const record = path.join(root, PATHS.state, "ready.json");
  let known = null;
  try {
    known = JSON.parse(fs.readFileSync(record, "utf8"));
  } catch {}
  const first = !Array.isArray(known);
  const list = first ? [] : known;
  const fresh = [];
  for (const part of text.slice(at).split(/^### /m).slice(1)) {
    const feature = part.split("\n")[0].trim();
    if (!feature || feature.includes("<") || list.some((r) => r.feature === feature)) continue;
    const ids = (feature.match(/\b[FBC]\d{3}\b/g) || []).filter((id) => status.has(id));
    if (ids.some((id) => status.get(id) !== "done")) continue;
    const getTo = (part.match(/^- Get to it:[ \t]*(.+)$/m) || [])[1] || "";
    const entry = { feature, getTo: getTo.trim(), url: (getTo.match(/https?:\/\/[^\s),]+/) || [null])[0], at: first ? null : new Date().toISOString() };
    list.push(entry);
    if (!first) fresh.push(entry);
  }
  if (first || fresh.length) {
    fs.mkdirSync(path.dirname(record), { recursive: true });
    fs.writeFileSync(record, JSON.stringify(list, null, 1) + "\n");
  }
  return fresh;
}

/** What the agent tells the user about a feature that is ready, in one line. */
const readyLine = (r) => `Ready to try: ${r.feature}${r.getTo ? ` - ${r.getTo.length > 220 ? r.getTo.slice(0, 217) + "..." : r.getTo}` : ""}`;

/** Open tickets whose title or body has every main word of a decision, as whole words. */
function ticketsNaming(root, words) {
  if (!words.length) return [];
  return readTickets(root).filter((t) => {
    if (!OPEN_STATUSES.includes(t.status)) return false;
    const { body } = parseFrontmatter(fs.readFileSync(path.join(root, t.path), "utf8"));
    const have = new Set(`${t.title}\n${body}`.toLowerCase().match(/[a-z0-9]+/g) || []);
    return words.every((w) => wordForms(w).some((f) => have.has(f)));
  });
}

function memoryWarn(count) {
  const where = count >= MEMORY_INDEX_TARGET ? `the index has ${count} lines, at or above the target of ${MEMORY_INDEX_TARGET}` : `the index has ${count} lines; the target is ${MEMORY_INDEX_TARGET}`;
  return `${where}. Remove decisions that are no longer true: ${FACTORY} memory retire <id> "<why>"`;
}

/** Take a decision out of the index when it is no longer true and no new decision replaces
 *  it. Its text stays, with the reason, in the archive. */
function cmdMemoryRetire(root, positional) {
  const id = String(positional[0] || "").toUpperCase();
  const why = positional.slice(1).join(" ").trim();
  if (!/^D\d{3,}$/.test(id) || !why) {
    fail("bad-args", `memory retire needs an id and a reason: ${FACTORY} memory retire <id> "<why it is no longer true>"`, { command: "factory help memory" });
  }
  oneLine(why, "the reason");
  withBoardLock(root, () => {
    const mem = memoryRequireNew(root);
    const e = mem.entries.find((x) => x.id === id);
    if (!e) fail("no-such-entry", `no memory entry ${id}`, { command: "factory memory list" });
    if (e.supersededBy) fail("already-superseded", `${id} was already superseded by ${e.supersededBy}`, { command: "factory memory list" });
    if (e.retired) fail("already-retired", `${id} is already retired`, { command: `factory memory show ${id}` });
    e.retired = true;
    e.text = `${e.text}\n\nRetired: ${today()} - ${why}`.trim();
    const count = memoryWrite(root, mem.entries, mem.tail, mem.keep);
    out(
      { status: "ok", command: "memory retire", id, why, index: count, path: PATHS.memoryArchive },
      `${id} retired: it leaves the index and its text moves to ${PATHS.memoryArchive}\n  index: ${plural(count, "line")}`,
    );
  });
}

function cmdMemoryShow(root, positional) {
  const id = String(positional[0] || "").toUpperCase();
  // `memory show try`: the start-up facts of an older project, without the rest of the file.
  if (id === "TRY") {
    const section = trySection(root);
    if (!section) fail("no-such-entry", `${PATHS.memory} has no "${MEMORY_TRY}" section`, { command: `read ${PATHS.verify}` });
    return out({ status: "ok", command: "memory show", section: MEMORY_TRY, text: section }, section);
  }
  const mem = memoryRequireNew(root);
  const e = mem.entries.find((x) => x.id === id);
  if (!e) fail("no-such-entry", `no memory entry ${id || "(none given)"}`, { command: "factory memory list" });
  out({ status: "ok", command: "memory show", ...e }, `${e.id} - ${e.date} - ${e.title}\n\n${e.text}`);
}

function cmdMemoryList(root) {
  const mem = memoryRequireNew(root);
  const live = mem.entries.filter((e) => !memoryDead(e));
  out(
    { status: "ok", command: "memory list", index: live.map(({ id, date, title }) => ({ id, date, title })), count: live.length, target: MEMORY_INDEX_TARGET, entries: mem.entries.length },
    (live.length ? memoryIndexLines(mem.entries).join("\n") : "(no decisions yet)") + `\n\n  ${live.length} of a target of ${MEMORY_INDEX_TARGET} index lines, ${mem.entries.length} entries in all`,
  );
}

function cmdMemoryIndex(root) {
  withBoardLock(root, () => {
    const mem = memoryRequireNew(root);
    if (mem.shape === "empty") memoryWrite(root, [], mem.tail || memoryTemplateTail(), mem.keep);
    else memoryWrite(root, mem.entries, mem.tail, mem.keep);
    const count = memoryIndexLines(mem.entries).length;
    out({ status: "ok", command: "memory index", index: count, path: PATHS.memory }, `index rebuilt: ${plural(count, "line")}`);
  });
}

function memoryTemplateTail() {
  const shipped = path.join(templateRoot(), ".factory", "memory.md");
  if (!haveTemplates() || !fs.existsSync(shipped)) return "";
  const text = fs.readFileSync(shipped, "utf8");
  const cut = text.indexOf(MEMORY_TRY);
  return cut === -1 ? "" : text.slice(cut);
}

// A session that hit its usage limit cannot work until the limit resets, so its tickets are
// free at once rather than after the 30-minute heartbeat rule. Each one gets a hand-off note,
// so the next session starts where this one stopped. The mark under state/limited/ ends when
// the session asks for work again.
function limitedFile(root, session) {
  return path.join(root, HOME, "state", "limited", session);
}

/** Free text of an agent goes into a tracked file: a hand-off note, a wait, a tried line, a
 *  report. Each value of credentials.md and each key-shaped string is hidden first (B072). */
function credentialValues(root) {
  const file = path.join(root, PATHS.credentials);
  if (!fs.existsSync(file)) return [];
  const values = [];
  let fenced = false;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced;
      continue;
    }
    // Code, fenced or inline, is split at = : and @ too: a password sits inside a url there.
    const code = fenced ? [line.replace(/^[^=:]*[=:]/, "")] : [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    const parts = fenced ? [] : /^\s*\|/.test(line) ? line.split("|").slice(2) : [...line.matchAll(/[=:]\s*(.+)$/g)].map((m) => m[1]);
    const tokens = [...parts.flatMap((p) => p.split(/[\s/,|]+/)), ...code.flatMap((c) => c.split(/[\s/,|=:@]+/))];
    values.push(...tokens.map((v) => v.replace(/^["'`]+|["'`.]+$/g, "")).filter((v) => v.length >= 6));
  }
  return [...new Set(values)].sort((a, b) => b.length - a.length);
}

function redact(root, text) {
  if (!text) return text;
  let out = String(text);
  for (const v of credentialValues(root)) out = out.split(v).join("[hidden]");
  return out
    .replace(/\b(?:sk|pk|rk)-[A-Za-z0-9_-]{12,}/g, "[hidden]")
    .replace(/\b(?:ghp|gho|ghs|ghu|github_pat|xox[abpr])[-_][A-Za-z0-9_-]{12,}/g, "[hidden]")
    .replace(/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, "[hidden]")
    .replace(/\bAIza[0-9A-Za-z_-]{20,}/g, "[hidden]")
    .replace(/\b((?:api[-_ ]?)?(?:key|token|secret|password|passwd|bearer)\b[\s:=]+)([A-Za-z0-9_\-+/=.]{12,})/gi, "$1[hidden]");
}

function cmdSessionLimited(root, flags) {
  const session = flags.session ? safeSession(flags.session) : sessionIdentity();
  if (!session) fail("no-session", "no session id: pass --session <id> or set FACTORY_SESSION");
  let until = null;
  if (flags.until) {
    const at = /^\d+$/.test(flags.until) ? new Date(Number(flags.until) * 1000) : new Date(flags.until);
    if (isNaN(at)) fail("bad-args", `--until ${JSON.stringify(flags.until)} is not a time: give an ISO time or epoch seconds`);
    until = at.toISOString();
  }
  const note = redact(root, flags.note ? oneLine(String(flags.note), "--note").trim() : "");
  const at = new Date().toISOString();
  const git = spawnSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8", timeout: 10_000 });
  const changed = git.status === 0 ? git.stdout.split("\n").filter(Boolean) : [];
  const lines = [
    `- ${at}: session ${session} hit its usage limit. The ticket is free for another session.`,
    ...(until ? [`- The limit resets at ${until}.`] : []),
    ...(note ? [`- Note: ${note}`] : []),
    ...(git.status !== 0 ? ["- Changed files: not read, this is not a git repository."]
      : changed.length ? ["- Changed files (git status):", ...changed.map((l) => `  - ${l}`)] : ["- Changed files (git status): none."]),
  ];
  const freed = withBoardLock(root, () => {
    const mine = readTickets(root).filter((t) => (t.status === "in-progress" || t.status === "in-review") && t.session === session);
    for (const t of mine) {
      setField(root, t, "session", "");
      setSection(root, t, "Hand-off", lines);
    }
    // Its claims go too, the ones that next handed out and the ones other worktrees read.
    const claims = path.join(sharedDir(root), "claims");
    for (const file of fs.existsSync(claims) ? fs.readdirSync(claims) : []) {
      if (readClaim(root, file.replace(/\.json$/, ""))?.session === session) fs.rmSync(path.join(claims, file), { force: true });
    }
    return mine.map((t) => t.id);
  });
  const file = limitedFile(root, session);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ session, at, until, note, freed }) + "\n");
  out(
    { status: "ok", command: "session limited", session, until, freed, hint: `${FACTORY} next from another session takes the work over` },
    `session ${session} is limited` + (until ? ` until ${until}` : "") +
      (freed.length ? `\n  freed ${freed.join(", ")} with a hand-off note; another session takes it with ${FACTORY} next` : "\n  it held no ticket"),
  );
}

/** The `## Hand-off` text of a ticket, or "" when it has none. */
function handoffOf(root, ticket) {
  const text = fs.readFileSync(path.join(root, ticket.path), "utf8");
  const at = sectionRange(text, "Hand-off");
  return at ? text.slice(at.start, at.end).replace(/^## Hand-off[ \t]*\n/, "").trim() : "";
}

// The README that earlier versions put into each new project. It describes the harness, so
// a project that still has it has no product README.
const TEMPLATE_README_START = "# Project\n\n## Working with agents\n\nRead `AGENTS.md` first.";

/** What to say when the project root has no README of its own, or "". */
function readmeReminder(root) {
  const name = fs.readdirSync(root).find((f) => /^readme(\.[a-z]+)?$/i.test(f) && fs.statSync(path.join(root, f)).isFile());
  const template = name && fs.readFileSync(path.join(root, name), "utf8").replace(/\r\n?/g, "\n").startsWith(TEMPLATE_README_START);
  if (name && !template) return "";
  return (
    (name ? `${name} is still the harness template, so this project` : "This project") +
    " has no product README. A milestone is complete: write README.md now. Say what the product is, how to install it, how to run it, how to test it, and its limits."
  );
}

function wasteOnce(root, milestones, tickets) {
  const startFile = path.join(root, HOME, ...GOAL_START);
  // A goal is one goal-start file: goal done removes it, and the next goal writes a new one.
  const goal = fs.existsSync(startFile) ? `${fs.readFileSync(startFile, "utf8").trim()} ${fs.statSync(startFile).mtimeMs}` : "";
  if (!goal) return null;
  const file = path.join(root, HOME, "state", "waste-said");
  let said = {};
  try {
    said = JSON.parse(fs.readFileSync(file, "utf8")) || {};
  } catch {}
  const proposed = Array.isArray(said.milestones) ? said.milestones : [];
  const complete = milestones.filter((m) => !proposed.includes(m.id) && milestoneStanding(m, tickets).complete).map((m) => m.id);
  if (said.goal === goal && !complete.length) return null;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ goal, milestones: [...proposed, ...complete] }) + "\n");
  // One look from outside at each milestone end. The CLI proposes it and creates nothing.
  const newUserPass = complete.length
    ? { milestones: complete, hint: `${complete.join(", ")} ${complete.length === 1 ? "is" : "are"} complete. Propose the new-user pass of the verify skill to the user: one agent gets only the product and its README, installs it, uses it, and lists what is hard.` }
    : null;
  const waste = projectWaste(root);
  if (!waste?.count) return newUserPass ? { newUserPass } : null;
  const title = "Clean the waste of the project";
  return {
    ...(newUserPass ? { newUserPass } : {}),
    line: wasteLine(waste),
    count: waste.count,
    bytes: waste.bytes,
    ...(complete.length ? {
      cleanup: {
        title,
        doneWhen: [
          `${FACTORY} size --clean --yes ran, and the ticket names each path that it removed.`,
          `Each other list of ${FACTORY} size --waste is empty, or the ticket says why each item stays.`,
        ],
        hint: `${complete.join(", ")} ${complete.length === 1 ? "is" : "are"} complete. Propose this ticket to the user: ${FACTORY} ticket new "${title}" --type chore`,
      },
    } : {}),
  };
}

function cmdNext(root, flags) {
  // A plain next of a session claims what it hands out. The board lock makes two such calls
  // one after the other, so the second one sees the first claim and gets other work.
  const asker = flags?.session ? safeSession(flags.session) : sessionIdentity();
  if (!flags?.peek && asker) return withBoardLock(root, () => nextAnswer(root, flags));
  return nextAnswer(root, flags);
}

function nextAnswer(root, flags) {
  // --peek mutates nothing at all: the pause file stays, and nothing is recorded. Plain
  // `next` lifting the pause is the documented resume, and it says when it did.
  const peek = Boolean(flags?.peek);
  const pauseFile = path.join(root, HOME, ...PAUSE_FILE);
  // The pause is the user's stop. Only the session that set it, or a person's own shell, lifts
  // it with next: a plain next from another working session leaves it standing.
  const asker = flags?.session ? safeSession(flags.session) : sessionIdentity();
  let pausedBy = null;
  if (fs.existsSync(pauseFile)) pausedBy = (fs.readFileSync(pauseFile, "utf8").match(/^session: (.+)$/m) || [])[1] || null;
  const resumed = !peek && fs.existsSync(pauseFile) && (!asker || pausedBy === asker);
  if (resumed) fs.rmSync(pauseFile, { force: true });
  else pausedBy = null;
  // Asking for work starts the next goal, so the asking session's goal-done marker goes.
  if (!peek) fs.rmSync(goalDoneFile(root, asker), { force: true });
  // A limited session that asks for work again is past its limit.
  if (!peek && asker) fs.rmSync(limitedFile(root, asker), { force: true });
  if (!peek) recordGoalStart(root);
  // Whatever the board says, a broken install is the more urgent answer, so it rides along
  // with every shape `next` can return rather than only the ones that happen to be quiet.
  const stale = staleInstall(root);
  const behind = harnessBehind(root);

  const tickets = readTickets(root);
  // Handing out work from a contradictory board is worse than stopping.
  refuseIfAmbiguous(tickets);
  const doneIds = new Set(tickets.filter((t) => t.status === "done").map((t) => t.id.toUpperCase()));
  const cancelledIds = new Set(tickets.filter((t) => t.status === "cancelled").map((t) => t.id.toUpperCase()));
  const open = tickets.filter((t) => OPEN_STATUSES.includes(t.status));
  const counts = { ...boardCounts(tickets), ...(cancelledIds.size ? { cancelled: cancelledIds.size } : {}) };
  // Who is asking. A session that claimed work under its own name gets it back; every
  // other session, and a plain `next`, walks past it.
  const as = flags?.as ? String(flags.as).trim() : "";
  // Which session is asking. With it, an in-progress or in-review ticket another session is
  // building is held elsewhere and walked past, not handed out as "finish what is started".
  // Without --session the asker's own id from the environment counts, so a plain `next` inside
  // a session respects other sessions too (audit C10). A session with no heartbeat for 30
  // minutes holds nothing: its ticket is free work again.
  const session = flags?.session ? safeSession(flags.session) : sessionIdentity();
  // A child agent asks with its own id and its parent's id in the environment: both are the asker.
  const ours = flags?.session ? new Set([session]) : envSessions();

  // The same item in the same place three calls running is a loop, not progress. The
  // record lives in .factory/state/last-next; the stall is reported, never enforced.
  const record = (item, status) => {
    const prior = readLastNext(root);
    const same = prior && prior.item === item && prior.status === status && item !== null;
    const entry = {
      item,
      status,
      count: same ? prior.count + 1 : 1,
      since: same ? prior.since : new Date().toISOString(),
      ...counts,
    };
    if (!peek) {
      const file = path.join(root, HOME, "state", "last-next");
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(entry, null, 2) + "\n");
    }
    return entry;
  };

  const milestones = readMilestones(root);
  // After the first milestone end the project has a product, and a product has a README.
  const readme = milestones.some((m) => milestoneStanding(m, tickets).complete) ? readmeReminder(root) : "";
  // The tickets outside the brief, said once for each new list of them.
  const briefNow = briefStanding(root, tickets);
  const saidFile = path.join(root, HOME, "state", `brief-said-${asker || "session"}`);
  const saidKey = briefNow?.tickets.join(",") || "";
  const outsideBrief = briefNow?.outside && (!fs.existsSync(saidFile) || fs.readFileSync(saidFile, "utf8").trim() !== saidKey)
    ? { count: briefNow.outside, tickets: briefNow.tickets, hint: `They wait for the user's yes. Ask about them in one batch: ${FACTORY} brief outside.` }
    : null;
  if (outsideBrief && !peek) {
    fs.mkdirSync(path.dirname(saidFile), { recursive: true });
    fs.writeFileSync(saidFile, saidKey + "\n");
  }
  // The waste of the project is said one time for each goal, and a clean-up ticket is proposed
  // one time for each complete milestone. Only a plain next counts it: the stop hook peeks.
  const { newUserPass, ...wasteSaid } = (peek ? null : wasteOnce(root, milestones, tickets)) || {};
  const waste = wasteSaid.line ? wasteSaid : null;
  // An agreement kept at an old version and idle git hooks ride along with a plain next.
  const install = peek ? [] : installNotes(root).filter((n) => !n.startsWith("hooks that differ"));
  // The start-up facts of an older project, said one time for the project (B072).
  const trySaid = path.join(root, HOME, "state", "try-said");
  if (!peek && !fs.existsSync(trySaid) && verifyIsTemplate(root) && trySection(root)) {
    install.push(`the start-up facts of this project are in the "${MEMORY_TRY}" section of ${PATHS.memory} (${FACTORY} memory show try). Move them into the recipe of ${PATHS.verify} when you next use them.`);
    fs.mkdirSync(path.dirname(trySaid), { recursive: true });
    fs.writeFileSync(trySaid, new Date().toISOString() + "\n");
  }
  const say = (obj, human) => {
    const body = { command: "next", ...obj, ...counts, ...(install.length ? { install } : {}), ...(readme ? { readme } : {}), ...(waste ? { waste } : {}), ...(newUserPass ? { newUserPass } : {}), ...(outsideBrief ? { outsideBrief } : {}), ...(resumed ? { resumed: true, ...(pausedBy ? { pausedBy } : {}) } : {}), ...(stale ? { stale } : {}), ...(behind ? { behind } : {}) };
    out(body, human + (readme ? `\n\nreadme: ${readme}` : "") +
      (waste ? `\n\n${waste.line}` + (waste.cleanup ? `\n  ${waste.cleanup.hint}\n  Done when:${waste.cleanup.doneWhen.map((l) => `\n  - [ ] ${l}`).join("")}` : "") : "") +
      (newUserPass ? `\n${waste ? "" : "\n"}  ${newUserPass.hint}` : "") +
      (outsideBrief ? `\n\noutside the brief: ${plural(outsideBrief.count, "open ticket")} (${outsideBrief.tickets.join(", ")}). ${outsideBrief.hint}` : "") + (stale ? `\n\nstale install: ${stale.message}` : "") + (behind ? `\n\nharness behind: ${behind.message}` : "") +
      install.map((n) => `\n\ninstall: ${n}`).join(""));
  };

  const unblocked = [];
  const blocked = [];
  const waiting = [];
  const stalledOutside = []; // status blocked: needs a change nobody here can make
  const theirs = []; // owned by somebody who is not this agent
  const held = []; // in-progress or in-review under another session's id
  let holder;
  for (const t of open) {
    const missing = t.blockedBy.filter((b) => !doneIds.has(b.toUpperCase()));
    if (t.status === "blocked") stalledOutside.push(t);
    else if (!mine(t, as)) theirs.push(t);
    else if (session && (holder = holderOf(root, t)) && !ours.has(holder)) held.push({ ...t, session: holder });
    else if (t.waitingOn) waiting.push(t);
    else if (missing.length) blocked.push({ ...t, missing, dead: missing.filter((b) => cancelledIds.has(b.toUpperCase())) });
    else unblocked.push(t);
  }

  // A milestone groups related tickets; it is not a priority. Ordering by it would
  // park every ad-hoc ticket behind an entire epic, so the id decides, compared as text: a B or
  // C ticket comes before an F ticket of the same rank (audit CLI-L16, default D-record).
  // In a project with a brief, a ticket outside it is not agreed yet: it comes last, after
  // every ticket that serves a line of the brief.
  const briefIds = new Set((readBrief(root) || []).map((l) => l.id));
  const outside = (t) => briefNow !== null && !t.serves.some((s) => briefIds.has(s));
  unblocked.sort(
    (a, b) => outside(a) - outside(b) || STATUS_RANK[a.status] - STATUS_RANK[b.status] || a.id.localeCompare(b.id),
  );

  // An open question of this session (factory ask) waits on the user. Work in the session's
  // goal that needs no answer is still handed out. A question the goal itself waits on, such
  // as a plan approval, leaves nothing in the goal to build. With no known goal, every free
  // ticket counts, and the stop hook says it once.
  // A question with a default holds no work and stops nothing: the desk shows it (B076).
  const asked = openQuestions(root, session, Boolean(flags?.shared)).filter((q) => !questionDefault(q));
  const scope = goalScope(root, session, tickets);
  const inGoal = (t) => scope.all || !scope.milestones.size || (session && t.session === session) || scope.milestones.has(t.milestone);
  let handout = unblocked;
  if (asked.length) handout = asked.some((q) => q.blocksGoal) ? [] : unblocked.filter(inGoal);

  if (!handout.length) {
    record(null, null);
    // A milestone target that is not met is work even with no ticket left: one change, then
    // one scored run. A stopped climb is a question for the user, like a ticket wait.
    const targets = allTargets(root);
    const climbing = targets.find((t) => !t.met && !t.stop);
    if (climbing) {
      const reason = `${climbing.item} target ${targetLine(climbing)}${climbing.runs.length ? ` after ${climbing.runs.length} run${climbing.runs.length === 1 ? "" : "s"}` : ""}.`;
      const hint = `Make one change toward the target, then ${FACTORY} target run ${climbing.item}. It stores the score and says when the climb stops.`;
      return say(
        {
          action: "climb",
          item: climbing.item,
          title: climbing.title,
          path: climbing.path,
          reason,
          hint,
          target: { threshold: climbing.target.threshold, best: climbing.best, runs: climbing.runs.length, entries: climbing.entries, regressions: climbing.regressions },
        },
        `climb ${climbing.item}  ${climbing.title}\n  ${reason}\n  ${hint}`,
      );
    }
    const asking = targets.filter((t) => t.stop);
    for (const t of asking) waiting.push({ id: t.item, waitingOn: t.stop.question, target: true });
    for (const q of asked) waiting.push({ id: `Q${q.n}`, waitingOn: q.text, ...(q.tried ? { tried: q.tried } : {}), question: true });
    // No open work at all is not a dead end: it means the work has not been written
    // down yet. Say so, and say what to do about it.
    if (!open.length && !asking.length && !asked.length) {
      const fresh = tickets.length === 0;
      const reason = fresh
        ? "No tickets yet."
        : cancelledIds.size
          ? `Every ticket is in done/ or cancelled/ (${cancelledIds.size} cancelled).`
          : "Every ticket is in done/.";
      // The CLI reports the state of the board. Deciding what that means about this
      // particular project is the agent's job, so the instruction says what to weigh
      // rather than encoding a guess about which files matter.
      const hint = fresh && ACTIVE_TEMPLATE === "marketing"
        ? `Use marketing-setup to read existing material and agree the company context. Then use marketing-work to plan only the requested outcome: ${FACTORY} ticket new "<title>". Decisions go in ${PATHS.memory}.`
        : fresh
        ? `This project may already record work or decisions somewhere other than ${PATHS.tickets}. Look, and if it does, bring it in${fs.existsSync(path.join(skillsDir(root), "adopt")) ? " with the adopt skill" : ""} before planning anything new. If it does not, agree the work with the user and write it down: ${FACTORY} ticket new "<title>". Product decisions go in ${PATHS.memory}.`
        : `Agree the next batch of work with the user and write it down: ${FACTORY} ticket new "<title>". Product decisions go in ${PATHS.memory}.`;
      return say(
        { action: "plan", item: null, reason, hint },
        `plan\n  ${reason}\n  ${hint}`,
      );
    }

    // Genuinely stuck. Two different reasons, and they need different words: a ticket
    // waiting on a person is the one legitimate place to hand the turn back, so it is
    // named with what it needs rather than counted.
    const parts = [];
    if (blocked.length) {
      const on = [...new Set(blocked.flatMap((t) => t.missing))];
      parts.push(
        `${blocked.length} item${blocked.length === 1 ? "" : "s"} blocked, waiting on ${on.join(", ")}, which ${on.length === 1 ? "does" : "do"} not exist or ${on.length === 1 ? "is" : "are"} not in done/.`,
      );
    }
    // A blocker that was cancelled will never reach done/, so the ticket behind it is
    // parked for good unless somebody clears the order. That is not "blocked", it is broken.
    const dead = [...new Set(blocked.flatMap((t) => t.dead))];
    if (dead.length) {
      parts.push(
        `${dead.join(", ")} ${dead.length === 1 ? "was" : "were"} cancelled and will never reach done/, so ` +
          `${blocked.filter((t) => t.dead.length).map((t) => t.id).join(", ")} can never unblock: ${FACTORY} ticket block <id> --clear, or cancel ${blocked.filter((t) => t.dead.length).length === 1 ? "it" : "them"} too.`,
      );
    }
    // A ring of blocked-by is the one board state a session cannot read its way out of:
    // every ticket on it points at another that is also waiting, so counting what they wait
    // on says nothing. Name the ring, say the word, and name the way out.
    const rings = blockedCycles(open).filter((ring) =>
      ring.some((id) => blocked.some((t) => t.id.toUpperCase() === id)),
    );
    for (const ring of rings) {
      parts.push(
        `${[...ring, ring[0]].join(" -> ")} is a cycle: each waits on the next, so none of them can ever reach ` +
          `done/. Break it with ${FACTORY} ticket block <id> --clear on any one of them, or cancel them.`,
      );
    }
    for (const t of stalledOutside) parts.push(`${t.id} is blocked on something outside this board.`);
    for (const t of theirs) parts.push(`${t.id} belongs to ${t.owner}, not to you.`);
    for (const t of held) parts.push(t.status === "todo" ? `${t.id} was handed to another session, ${t.session}.` : `${t.id} is in ${t.status === "in-review" ? "review" : "progress"} under another session, ${t.session}.`);
    for (const t of waiting) parts.push(`${t.id} waits on you: ${t.waitingOn}` + (t.tried ? ` (tried: ${t.tried})` : ""));
    if (unblocked.length) {
      parts.push(`${unblocked.map((t) => t.id).join(", ")} ${unblocked.length === 1 ? "is" : "are"} free, but not in the goal while ${asked.map((q) => `Q${q.n}`).join(", ")} ${asked.length === 1 ? "waits" : "wait"}.`);
    }
    const reason = `Nothing unblocked. ${parts.join(" ")}`;
    return say(
      {
        action: "stop",
        item: null,
        reason,
        ...(waiting.length ? { waiting: waiting.map((t) => ({ item: t.id, on: t.waitingOn, ...(t.tried ? { tried: t.tried } : {}), ...(t.target ? { kind: "target" } : {}), ...(t.question ? { kind: "question" } : {}), ...(!t.target && !t.question && splitDefault(t.waitingOn).default ? { default: true } : {}) })) } : {}),
        ...(stalledOutside.length ? { blockedExternally: stalledOutside.map((t) => t.id) } : {}),
        ...(theirs.length ? { ownedElsewhere: theirs.map((t) => ({ item: t.id, owner: t.owner })) } : {}),
        ...(held.length ? { heldElsewhere: held.map((t) => ({ item: t.id, session: t.session })) } : {}),
        ...(dead.length ? { cancelledBlockers: dead } : {}),
        ...(rings.length ? { cycles: rings } : {}),
        hint: waiting.length
          ? `Nothing here is yours until the user answers. ${FACTORY} ticket move <id> <status> clears the wait when it arrives.` +
            (asking.length ? ` A target question clears on the user's answer: a raised plateau or cap in the block, or ${FACTORY} target reset <milestone>.` : "") +
            (asked.length ? ` Ask all open questions in one batch, and stop. ${FACTORY} ask --answer <n> "<answer>" records an answer.` : "")
          : theirs.length
            ? `Everything left belongs to somebody else. ${FACTORY} next --as <your name> if one of these is yours, or ${FACTORY} ticket own <id> --clear to take it back.`
            : held.length
              ? `Another session holds what is left. Leave it with that session. If that session is gone for certain, take it over on purpose: ${FACTORY} ticket move <id> in-progress --take.`
              : stalledOutside.length
              ? `${FACTORY} ticket move <id> todo puts one back in the queue when the outside change lands.`
              : rings.length
                ? `${FACTORY} ticket block <id> --clear on one ticket of the cycle, then ${FACTORY} next.`
                : `${FACTORY} ticket list`,
      },
      // One line for each reason, so two waits never run together.
      `stop\n  Nothing unblocked.\n  ${parts.join("\n  ")}`,
    );
  }

  const pick = handout[0];
  // Only work outside the brief is left. It waits for the user's yes, so next names the ask and
  // not a build. Nothing is refused: the user's yes makes the brief grow.
  if (outside(pick)) {
    record(pick.id, pick.status);
    // The ask holds the ticket like a hand-out, so a second session does not ask about it too.
    if (!peek && session && !(pick.session && ours.has(pick.session) && pick.status !== "todo")) writeClaim(root, pick.id, session, "next");
    const cloud = readConfig(root).mode === "cloud";
    const reason = `${pick.id} is outside the brief. It needs the user's yes before you build it.`;
    const ask = `${FACTORY} ticket wait ${pick.id} "<question> - default: <what you do>" --tried "<what you tried>"`;
    const yes = `After the user's yes: ${FACTORY} brief add "<the user's words>", then ${FACTORY} ticket serves ${pick.id} <the new line>, then ${FACTORY} ticket wait ${pick.id} --clear.`;
    const hint = cloud
      ? `Nobody is at the keyboard (mode: cloud). Record the question: ${ask}. The ticket then waits, and the user answers later.`
      : `Ask the user: ${ask}. The ticket then waits. ${yes}`;
    return say(
      { action: "ask", item: pick.id, title: pick.title, path: pick.path, milestone: pick.milestone, status: pick.status, reason, hint, owner: pick.owner, outside: handout.filter(outside).map((t) => t.id) },
      `ask ${pick.id}  ${pick.title}\n  ${pick.path}\n  ${reason}\n  ${hint}`,
    );
  }
  const why =
    pick.status === "in-progress" || pick.status === "in-review"
      ? `${pick.id} is already in ${pick.status}; finish it before starting anything new.`
      : pick.blockedBy.length
        ? `${pick.blockedBy.join(" and ")} ${pick.blockedBy.length === 1 ? "is" : "are"} in done/; ${pick.id} is the next unblocked item${pick.milestone ? ` in ${pick.milestone}` : ""}.`
        : `${pick.id} is the next unblocked item${pick.milestone ? ` in ${pick.milestone}` : ""}.`;

  // in-progress waits on a build; in-review waits on nobody - the agent verifies
  // and closes it itself. Only a review gate parks work for the user, so the hint
  // mentions the user exactly when that skill is installed - and never claims that
  // nothing waits on them while a ticket on this board says it does.
  const parked = waiting.length
    ? ` ${waiting.map((t) => t.id).join(" and ")} ${waiting.length === 1 ? "waits" : "wait"} on the user; ${pick.id} does not.`
    : " Nothing on this board waits on the user.";
  let hint =
    pick.status === "todo"
      ? `${FACTORY} ticket move ${pick.id} in-progress`
      : pick.status === "in-progress"
        ? `Finish what ${pick.id} is waiting on, then ${FACTORY} ticket move ${pick.id} in-review.`
        : `Review ${pick.id} against its Done when list. Low risk: check it yourself. Normal risk: green checks and one review (your own structured review or a second agent). Use blind verification only at a milestone end, before a push, or for high risk. Use browser-qa for a UI journey. Then ${FACTORY} ticket move ${pick.id} done.` +
          (fs.existsSync(path.join(root, ".claude", "skills", "review-gates"))
            ? " Only at a review gate before the handoff does it wait: ask, then stop. After the handoff, record it with ticket wait and continue."
            : parked);

  const entry = record(pick.id, pick.status);
  const pending = { todo: "in-progress", "in-progress": "in-review", "in-review": "done" }[pick.status];
  const stalled =
    entry.count >= 3 ? { item: pick.id, times: entry.count, since: entry.since } : null;
  if (stalled) {
    hint += ` Handed out ${entry.count} times without moving - the pending move is ${FACTORY} ticket move ${pick.id} ${pending}.`;
  }

  // Freed by a usage limit: the session that stopped left a note on where it stopped.
  // Only while no session took it since: a later holder's ticket has no fresh note (CLI-L15).
  const handoff = pick.status !== "todo" && !pick.session ? handoffOf(root, pick) : "";
  if (handoff) {
    hint = `Read the Hand-off section of ${pick.path} first: the last session stopped at its usage limit. Then ${FACTORY} ticket move ${pick.id} in-progress takes the ticket, and you continue from the note.`;
  }

  // A new goal with nothing that runs: the smallest end-to-end slice comes first.
  const home = pick.milestone ? milestones.find((m) => m.id.toUpperCase() === pick.milestone.toUpperCase()) : null;
  const firstSlice =
    home && home.runs === "" && !tickets.some((t) => t.status === "done" && (t.milestone || "").toUpperCase() === home.id.toUpperCase())
      ? `${home.id} has no done ticket and its "${RUNS_LINE}" line is empty. Build the smallest end-to-end slice first: one path a user can run, before any platform, pipeline or second service. Run it, then write its command or url on that line in ${home.path}. Save the commands that started and drove it into the recipe of ${PATHS.verify}.`
      : "";
  if (firstSlice) hint += ` ${firstSlice}`;

  // Free again because the session building it stopped running commands. Said with its id,
  // so the takeover is on the record before the move claims it.
  const freedFrom =
    session && pick.status === "in-progress" && pick.session && !ours.has(pick.session) ? pick.session : null;

  // The claim: a second session that asks now gets other work. A ticket this session already
  // holds by its move keeps that claim.
  if (!peek && session && !(pick.session && ours.has(pick.session) && pick.status !== "todo")) writeClaim(root, pick.id, session, "next");

  // The other work that can start now, beside the ticket handed out: the orchestrator starts
  // an agent for each one that touches other files.
  let alsoReady = handout.filter((t) => t !== pick && t.status === "todo" && inGoal(t) && !outside(t));
  // With a touches line on the board, each ready ticket is marked against the work that runs
  // and the ticket handed out: free, overlaps <ids> or unknown. Free tickets come first.
  const running = tickets.filter((t) => t.status === "in-progress" || t.status === "in-review");
  const marked = tickets.some((t) => t.touches.length);
  const pickMark = marked && pick.status === "todo" ? touchesMark(pick, running) : null;
  if (marked) {
    alsoReady = alsoReady.map((t) => ({ ...t, ...touchesMark(t, [...new Set([...running, pick])]) }));
    alsoReady = [...alsoReady.filter((t) => t.mark === "free"), ...alsoReady.filter((t) => t.mark !== "free")];
  }
  const markWords = (t) => (t.mark === "free" ? "free: start it now" : t.mark === "overlaps" ? `overlaps ${t.overlaps.join(", ")}: it waits` : "names no files: you judge");
  const parallel = `Start an agent for each one that touches other files than ${pick.id}, and take a slot for each: ${FACTORY} slot take --as <name>.`;

  const ordering = orderingProse(root, pick);
  // The shape of what is being handed out, said at the moment somebody is about to build
  // it. Never a refusal: a hub or a long chain is sometimes exactly right.
  const warnings = shapeWarnings(root, tickets, [pick.id], pick.milestone || null);

  say(
    {
      action: "implement",
      item: pick.id,
      title: pick.title,
      path: pick.path,
      milestone: pick.milestone,
      // The one payload where `status` is not the ok/error envelope: it is the TICKET's
      // board status, and the stop hook branches on it. Do not change its meaning.
      status: pick.status,
      reason: why,
      hint,
      owner: pick.owner,
      // How many todo tickets are free for this asker. The stop engine weighs it against the
      // background jobs that run: each job can hold one ticket, the rest is unstarted work.
      ready: handout.filter((t) => t.status === "todo" && !outside(t)).length,
      ...(asked.length ? { questions: asked.map((q) => ({ n: q.n, text: q.text, ...(q.default ? { default: q.default } : {}) })) } : {}),
      ...(held.length ? { heldElsewhere: held.map((t) => ({ item: t.id, session: t.session })) } : {}),
      ...(freedFrom ? { freedFrom } : {}),
      ...(handoff ? { handoff } : {}),
      // Whether the review-gates skill is installed here. The stop engine reads it from this
      // payload so it never has to know where a host keeps its skills.
      reviewGates: fs.existsSync(path.join(root, ".claude", "skills", "review-gates")),
      ...(stalled ? { stalled } : {}),
      ...(firstSlice ? { firstSlice: { milestone: home.id, path: home.path } } : {}),
      ...(ordering ? { ordering } : {}),
      ...(warnings.length ? { warnings } : {}),
      ...(pickMark ? pickMark : {}),
      ...(alsoReady.length ? { alsoReady: alsoReady.map((t) => ({ item: t.id, title: t.title, ...(marked ? { mark: t.mark, ...(t.overlaps ? { overlaps: t.overlaps } : {}) } : {}) })), parallel } : {}),
    },
    `implement ${pick.id}  ${pick.title}\n  ${pick.path}\n  ${why}` +
      (alsoReady.length && !marked ? `\n  also ready: ${alsoReady.map((t) => `${t.id} ${t.title}`).join(", ")}\n  ${parallel}` : "") +
      (alsoReady.length && marked ? `\n  also ready:${alsoReady.map((t) => `\n    ${t.id} ${t.title} - ${markWords(t)}`).join("")}\n  ${parallel}` : "") +
      (freedFrom ? `\n  it was held by session ${freedFrom}, which ran no factory command for 30 minutes; ${FACTORY} ticket move ${pick.id} in-progress takes it over` : "") +
      (handoff ? `\n  ${hint}\n\n  Hand-off:\n  ${handoff.replace(/\n/g, "\n  ")}` : "") +
      (stalled ? `\n  ${hint}` : firstSlice && !handoff ? `\n  ${firstSlice}` : "") +
      (ordering ? `\n\n  ${ordering.message}` : "") +
      warningLines(warnings),
  );
}

// ─────────────────────────────────────────── status: what runs, what is left, what needs the user

/** Hours from start to done for each ticket now in done/, read from git history: the first
 *  commit that has the ticket in in-progress/ (or its first commit) to the first commit that
 *  has it in done/. A ticket whose whole life is one commit has no duration and is left out. */
function doneHours(root, tickets) {
  const r = spawnSync("git", ["log", "--no-renames", "--format=%x00%ct", "--name-status", "--", `${HOME}/tickets`], {
    cwd: root, encoding: "utf8", timeout: 30_000, maxBuffer: 64 * 1024 * 1024,
  });
  if (r.status !== 0) return [];
  const seen = new Map();
  for (const chunk of r.stdout.split("\0").slice(1)) {
    const [stamp, ...lines] = chunk.split("\n");
    const at = Number(stamp) * 1000;
    for (const line of lines) {
      const m = line.match(/^[AM]\t(.+)$/);
      if (!m) continue;
      const [lane, file] = m[1].split("/").slice(-2);
      const s = seen.get(file) || {};
      s.first = Math.min(s.first ?? at, at);
      if (lane === "in-progress") s.started = Math.min(s.started ?? at, at);
      if (lane === "done") s.done = Math.min(s.done ?? at, at);
      seen.set(file, s);
    }
  }
  return tickets
    .filter((t) => t.status === "done")
    .map((t) => seen.get(t.file))
    .filter((s) => s?.done && s.done > (s.started ?? s.first))
    .map((s) => (s.done - (s.started ?? s.first)) / 3600_000);
}

/** What slows the agents down, as numbers only (F068, D012): the heavy lock wait and the check
 *  time from the verify receipts and the target ledgers, the slowest check, each check command
 *  that went red, the waits on the user, the usage-limit stops and the state of each target. */
function blockerNumbers(root, waiting, limited) {
  const dir = path.join(root, PATHS.artifacts);
  const receipts = (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => /^verify-.+\.json$/.test(f)).sort().flatMap((f) => {
    try {
      const r = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
      return Array.isArray(r.checks) ? [{ ...r, path: `${PATHS.artifacts}${f}` }] : [];
    } catch {
      return [];
    }
  });
  const targets = allTargets(root);
  const ms = (n) => (Number.isFinite(n) ? n : 0);
  let lockWaitMs = 0;
  let checkMs = 0;
  let slowest = null;
  const byCommand = new Map();
  for (const r of receipts) {
    lockWaitMs += ms(r.lockWaitMs);
    for (const c of r.checks) {
      checkMs += ms(c.durationMs);
      if (!slowest || ms(c.durationMs) > slowest.durationMs) slowest = { command: c.command, durationMs: ms(c.durationMs), receipt: r.path };
      const n = byCommand.get(c.command) || { command: c.command, red: 0, runs: 0 };
      n.runs++;
      if (c.exitCode !== 0) n.red++;
      byCommand.set(c.command, n);
    }
  }
  for (const t of targets) for (const e of readLedger(root, t.item)) lockWaitMs += ms(e.lockWaitMs);
  return {
    receipts: receipts.length,
    lockWaitMs,
    checkMs,
    slowest,
    red: [...byCommand.values()].filter((n) => n.red > 0).sort((a, b) => b.red - a.red || a.command.localeCompare(b.command)),
    waiting: waiting.length,
    limited: limited.length,
    targets: targets.map((t) => ({
      item: t.item,
      state: t.stop ? t.stop.reason : t.met ? "met" : "climbing",
      best: t.best,
      threshold: t.target.threshold,
      runs: t.runs.length,
    })),
  };
}

/** What makes this install differ from the harness, said by status and next: hooks that no
 *  version shipped (review 2d.3), an agreement that update keeps at an old version because it
 *  holds lines of the project (UPD-H2), and git hooks that git does not run (UPD-L6). */
function installNotes(root) {
  const notes = [];
  const changed = SHIPPED_HOOKS.filter((rel) => {
    const file = path.join(root, rel);
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return false;
    const bytes = fs.readFileSync(file);
    const shipped = path.join(templateRoot(), rel);
    return !PRIOR_HOOK_HASHES.includes(sha256(bytes)) && !(fs.existsSync(shipped) && bytes.equals(fs.readFileSync(shipped)));
  });
  if (changed.length) notes.push(`hooks that differ from the harness: ${changed.join(", ")}. They run with your rights; check each one.`);
  const extra = agreementExtras(root);
  if (extra.length) notes.push(`${agreementFile(root)} is kept at an old version: it has ${plural(extra.length, "line")} the harness never shipped. Move them to ${HOME}/project.md, then run factory update.`);
  if (fs.existsSync(path.join(root, ".githooks")) && hooksPathUnset(root)) notes.push(`git does not run .githooks/ here: ${HOOKS_PATH_HINT}`);
  return notes;
}

/** What runs, what is left and how long it takes, for status and the status file of the desk. */
function boardStanding(root, tickets) {
  const open = tickets.filter((t) => OPEN_STATUSES.includes(t.status));
  const round = (n) => Math.round(n * 10) / 10;
  const inProgress = tickets
    .filter((t) => t.status === "in-progress")
    .map((t) => {
      const age = t.session ? heartbeatAge(root, t.session) : null;
      return { item: t.id, title: t.title, session: t.session || null, lastSeenMinutes: age === null ? null : Math.floor(age / 60_000) };
    });
  const milestones = readMilestones(root)
    .map((m) => ({ id: m.id, title: m.title, open: open.filter((t) => (t.milestone || "").toUpperCase() === m.id.toUpperCase()).length }))
    .filter((m) => m.open > 0);
  const hours = doneHours(root, tickets).sort((a, b) => a - b);
  const mid = hours.length >> 1;
  const median = hours.length ? (hours.length % 2 ? hours[mid] : (hours[mid - 1] + hours[mid]) / 2) : null;
  // Work an agent can still build: blocked/ waits on the outside world.
  const left = open.filter((t) => t.status !== "blocked").length;
  const estimate = median === null ? null : { open: left, medianHours: round(median), hours: round(median * left), from: hours.length };
  return { open, inProgress, milestones, estimate };
}

const estimateLine = (estimate) =>
  estimate
    ? `estimate: about ${estimate.hours} h for ${estimate.open} open ticket${estimate.open === 1 ? "" : "s"} (median ${estimate.medianHours} h per ticket over ${estimate.from} done)`
    : "estimate: no estimate yet - no done ticket has a start and an end in git history";

function cmdStatus(root) {
  const tickets = readTickets(root);
  const { open, inProgress, milestones, estimate } = boardStanding(root, tickets);
  // A target that stopped is a question for the user, like a ticket wait (B057).
  const waiting = [
    ...open.filter((t) => t.waitingOn).map((t) => ({ item: t.id, on: t.waitingOn, ...(t.tried ? { tried: t.tried } : {}) })),
    ...allTargets(root).filter((t) => t.stop).map((t) => ({ item: t.item, on: t.stop.question, kind: "target" })),
    ...readQuestions(root).questions.filter(isOpen).map((q) => ({ item: `Q${q.n}`, on: q.text, ...(q.tried ? { tried: q.tried } : {}), kind: "question", session: q.session || null })),
  ];
  const limitedDir = path.join(root, HOME, "state", "limited");
  const limited = (fs.existsSync(limitedDir) ? fs.readdirSync(limitedDir) : []).flatMap((f) => {
    try {
      const m = JSON.parse(fs.readFileSync(path.join(limitedDir, f), "utf8"));
      return [{ session: m.session, until: m.until || null }];
    } catch {
      return [];
    }
  });

  const lines = ["status"];
  lines.push("  in progress:", ...(inProgress.length
    ? inProgress.map((t) => `    ${t.item.padEnd(6)} ${t.title}  - ` +
        (t.session ? `session ${t.session}, ` + (t.lastSeenMinutes === null ? "no heartbeat" : `last seen ${t.lastSeenMinutes} min ago`) : "no session"))
    : ["    nothing"]));
  lines.push("  open by milestone:", ...(milestones.length ? milestones.map((m) => `    ${m.id.padEnd(6)} ${m.title}  ${m.open} open`) : ["    no milestone has open tickets"]));
  lines.push(`  ${estimateLine(estimate)}`);
  lines.push("  waiting on the user:", ...(waiting.length ? waiting.map((w) => `    ${w.item.padEnd(6)} ${w.on}` + (w.tried ? `\n           tried: ${w.tried}` : "")) : ["    nothing"]));
  if (limited.length) lines.push("  at a usage limit:", ...limited.map((l) => `    session ${l.session}` + (l.until ? ` until ${l.until}` : "")));
  const brief = briefStanding(root, tickets);
  if (brief) {
    lines.push(`  outside the brief: ${plural(brief.outside, "open ticket")}${brief.outside ? ` - ${FACTORY} brief outside` : ""}`,
      `  brief lines with no ticket: ${brief.noTicket}${brief.noTicket ? ` (${brief.lines.join(", ")})` : ""}`);
  }
  // What the user can try now: the newest features of the feature map that became ready.
  let ready = [];
  try {
    ready = JSON.parse(fs.readFileSync(path.join(root, PATHS.state, "ready.json"), "utf8")).filter((r) => r.at).slice(-5).reverse();
  } catch {}
  if (ready.length) lines.push("  ready to try:", ...ready.map((r) => `    ${r.at.slice(0, 10)}  ${readyLine(r).slice("Ready to try: ".length)}`));
  const blockers = blockerNumbers(root, waiting, limited);
  const sec = (n) => `${(n / 1000).toFixed(1)} s`;
  lines.push(
    "  what slows the work:",
    `    heavy lock wait: ${sec(blockers.lockWaitMs)}`,
    `    check time: ${sec(blockers.checkMs)} over ${blockers.receipts} receipt${blockers.receipts === 1 ? "" : "s"}`,
    `    slowest check: ${blockers.slowest ? `${sec(blockers.slowest.durationMs)}  ${blockers.slowest.command}  (${blockers.slowest.receipt})` : "none"}`,
    `    red checks:${blockers.red.length ? "" : " none"}`,
    ...blockers.red.map((n) => `      ${n.command}  red ${n.red} of ${n.runs} runs`),
    `    waits on the user: ${blockers.waiting}`,
    `    usage-limit stops: ${blockers.limited}`,
    `    targets:${blockers.targets.length ? "" : " none"}`,
    ...blockers.targets.map((t) => `      ${t.item.padEnd(6)} ${t.state}  best ${t.best ?? "-"} of ${t.threshold}, ${t.runs} run${t.runs === 1 ? "" : "s"}`),
  );
  const install = installNotes(root);
  if (install.length) lines.push("  install:", ...install.map((n) => `    ${n}`));
  out({ status: "ok", command: "status", inProgress, milestones, estimate, waiting, limited, ...(ready.length ? { ready } : {}), ...(brief ? { brief } : {}), blockers, ...(install.length ? { install } : {}) }, lines.join("\n"));
}

// ─────────────────────────────────────────── brief: the user's request, line by line

// A product grows one small yes at a time, and the user never sees the total (D155). The brief
// keeps the request in the user's words, each ticket names the line it serves, and the tickets
// that serve no line go to the user as one list. It counts and lists. It never refuses work.
const BRIEF_HEAD = "# Brief\n\nThe request in the user's words, one need for each line. Each ticket names the lines it serves with `serves:` in its frontmatter, or `serves: outside`.\n\n";

/** The `R1. text` lines of .factory/brief.md, or null when the project has no brief. */
function readBrief(root) {
  const file = path.join(root, PATHS.brief);
  if (!fs.existsSync(file)) return null;
  return fs.readFileSync(file, "utf8").split(/\r\n?|\n/).flatMap((line) => {
    const m = line.match(/^(R\d+)[.:]\s+(.*\S)\s*$/);
    return m ? [{ id: m[1], text: m[2] }] : [];
  });
}

/** Open tickets that serve no line of the brief: no `serves:`, `outside`, or only ids it does not have. */
function outsideBrief(brief, tickets) {
  const ids = new Set(brief.map((l) => l.id));
  return tickets.filter((t) => OPEN_STATUSES.includes(t.status) && !t.serves.some((s) => ids.has(s)));
}

/** Each brief line with the count of tickets that serve it, and how many of those are done. */
function briefCoverage(brief, tickets) {
  return brief.map((l) => {
    const serving = tickets.filter((t) => t.status !== "cancelled" && t.serves.includes(l.id));
    return { ...l, tickets: serving.length, done: serving.filter((t) => t.status === "done").length };
  });
}

/** The brief counts for status, report and next, or null in a project with no brief. */
function briefStanding(root, tickets) {
  const brief = readBrief(root);
  if (!brief) return null;
  const outside = outsideBrief(brief, tickets);
  const noTicket = briefCoverage(brief, tickets).filter((l) => !l.tickets).map((l) => l.id);
  return { outside: outside.length, tickets: outside.map((t) => t.id), noTicket: noTicket.length, lines: noTicket };
}

/** Brief line ids, uppercased, or OUTSIDE. Each id must be a line of the brief. */
function parseServes(root, value) {
  const brief = readBrief(root);
  const serves = String(value || "").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
  const unknown = serves.filter((s) => s !== "OUTSIDE" && !brief?.some((l) => l.id === s));
  if (unknown.length) {
    fail("unknown-brief-line", brief
      ? `${unknown.join(", ")} ${unknown.length === 1 ? "is" : "are"} not a line of ${PATHS.brief}`
      : `${PATHS.brief} does not exist, so ${unknown.join(", ")} names no line of it`, { command: `${FACTORY} brief` });
  }
  if (serves.includes("OUTSIDE") && serves.length > 1) fail("bad-args", "serves takes brief lines or outside, not both");
  return { brief, serves };
}

function servesValue(serves) {
  return serves.includes("OUTSIDE") ? "outside" : `[${serves.join(", ")}]`;
}

/** Point a ticket at the brief lines it serves, or at outside. */
function cmdTicketServes(root, positional) {
  const [id, ...rest] = positional;
  if (!id || !rest.length) fail("bad-args", `${FACTORY} ticket serves <id> <R1,R2|outside>`, { command: "factory help ticket" });
  const { serves } = parseServes(root, rest.join(","));
  withBoardLock(root, () => {
    const ticket = findTicket(root, id);
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    setField(root, ticket, "serves", servesValue(serves));
    const hint = ticket.waitingOn ? `It still waits on the user. Clear the wait after the user's yes: ${FACTORY} ticket wait ${ticket.id} --clear` : "";
    out(
      { status: "ok", command: "ticket serves", item: ticket.id, serves: serves.map((s) => (s === "OUTSIDE" ? "outside" : s)), ...(hint ? { hint } : {}) },
      `${ticket.id}  serves ${servesValue(serves)}` + (hint ? `\n  ${hint}` : ""),
    );
  });
}

/** The paths of a touches list: relative to the project root, and inside it. A path that does
 *  not exist yet is fine: a ticket can make it. */
function parseTouches(root, value) {
  const list = String(value || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!list.length) fail("bad-args", "--touches takes paths from the project root, for example --touches src/api/,docs/setup.md");
  for (const p of list) {
    const inside = path.relative(root, path.resolve(root, p));
    if (path.isAbsolute(p) || inside === ".." || inside.startsWith(`..${path.sep}`) || path.isAbsolute(inside)) {
      fail("bad-touches", `${p} leaves the project root: name a folder or a file inside the project`);
    }
  }
  return list;
}

/** Two touches lists overlap when a path of one is equal to, or inside, a path of the other. */
function touchesOverlap(a, b) {
  const norm = (p) => path.posix.normalize(p.replace(/\\/g, "/")).replace(/\/+$/, "");
  return a.some((x) => b.some((y) => {
    const [p, q] = [norm(x), norm(y)];
    return p === q || p === "." || q === "." || p.startsWith(`${q}/`) || q.startsWith(`${p}/`);
  }));
}

/** free, overlaps <ids> or unknown: a ticket against the work that runs. A ticket with no
 *  touches line is unknown. A ticket of the work with no touches line is no conflict. */
function touchesMark(ticket, running) {
  if (!ticket.touches.length) return { mark: "unknown" };
  const hits = running.filter((t) => t !== ticket && t.touches.length && touchesOverlap(ticket.touches, t.touches)).map((t) => t.id);
  return hits.length ? { mark: "overlaps", overlaps: hits } : { mark: "free" };
}

/** Name the folders and files that a ticket changes. */
function cmdTicketTouches(root, positional) {
  const [id, ...rest] = positional;
  if (!id || !rest.length) fail("bad-args", `${FACTORY} ticket touches <id> <path,path>`, { command: "factory help ticket" });
  const touches = parseTouches(root, rest.join(","));
  withBoardLock(root, () => {
    const ticket = findTicket(root, id);
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    setField(root, ticket, "touches", `[${touches.join(", ")}]`);
    out({ status: "ok", command: "ticket touches", item: ticket.id, touches }, `${ticket.id}  touches ${touches.join(", ")}`);
  });
}

const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

function cmdBrief(root, positional, flags) {
  const sub = positional.shift();
  const file = path.join(root, PATHS.brief);
  if (sub === "set") {
    if (flags.file && !fs.existsSync(path.resolve(flags.file))) fail("bad-args", `no file ${flags.file}`);
    const text = flags.file ? fs.readFileSync(path.resolve(flags.file), "utf8") : positional.join("\n");
    // One brief line for each line of the text. A list marker is not the user's word.
    const lines = text.split(/\r\n?|\n/).map((l) => l.replace(/^\s*(?:[-*]|\d+[.)]|R\d+[.:])\s+/, "").trim()).filter(Boolean);
    if (!lines.length) fail("bad-args", `brief set needs the request: ${FACTORY} brief set "<the request, one need for each line>" or --file <path>`, { command: "factory help brief" });
    if (fs.existsSync(file) && !flags.force) {
      fail("brief-exists", `${PATHS.brief} exists, and tickets name its lines. Edit the file, or add --force to replace it`, { command: `${FACTORY} brief` });
    }
    fs.writeFileSync(file, BRIEF_HEAD + lines.map((l, i) => `R${i + 1}. ${l}`).join("\n") + "\n");
  } else if (sub === "add") {
    // The user's yes to work outside the brief makes the brief grow by one line.
    const text = positional.join(" ").trim();
    if (!text) fail("bad-args", `brief add needs the user's words: ${FACTORY} brief add "<text>"`, { command: "factory help brief" });
    oneLine(text, "the brief line");
    const id = withBoardLock(root, () => {
      const top = (readBrief(root) || []).reduce((n, l) => Math.max(n, Number(l.id.slice(1))), 0);
      const before = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : BRIEF_HEAD;
      fs.writeFileSync(file, before.replace(/\n*$/, "\n") + `R${top + 1}. ${text}\n`);
      return `R${top + 1}`;
    });
    return out({ status: "ok", command: "brief add", id, text, path: PATHS.brief }, `${id}  ${text}\n  added to ${PATHS.brief}. Point a ticket at it: ${FACTORY} ticket serves <id> ${id}`);
  } else if (sub && sub !== "outside") {
    fail("bad-args", "brief takes: set, add, outside, or nothing to print it", { command: "factory help brief" });
  }
  const brief = readBrief(root);
  if (!brief) fail("no-brief", `no brief: ${PATHS.brief} does not exist`, { command: `${FACTORY} brief set "<the request, one need for each line>"` });
  const tickets = readTickets(root);
  const outside = outsideBrief(brief, tickets);
  if (sub === "outside") {
    // A line that was removed from the brief keeps its id, and the row says it is gone.
    const ids = new Set(brief.map((l) => l.id));
    const label = (s) => (s === "OUTSIDE" ? "outside" : ids.has(s) ? s : `${s} (not in the brief)`);
    const rows = outside.map((t) => ({ item: t.id, status: t.status, title: t.title, serves: t.serves.length ? t.serves.map(label).join(", ") : "nothing" }));
    const say = outside.length ? `${plural(outside.length, "open ticket")} ${outside.length === 1 ? "is" : "are"} outside the brief` : "no open ticket is outside the brief";
    const hint = "They wait for the user's yes. Ask about all of them in one batch. Cancel each one the user does not want.";
    return out(
      { status: "ok", command: "brief outside", count: outside.length, tickets: rows, ...(outside.length ? { hint } : {}) },
      say + rows.map((r) => `\n  ${r.item.padEnd(6)} ${r.status.padEnd(12)} ${r.title}  (serves ${r.serves})`).join("") + (outside.length ? `\n  ${hint}` : ""),
    );
  }
  const lines = briefCoverage(brief, tickets);
  const noTicket = lines.filter((l) => !l.tickets).length;
  const twice = [...new Set(lines.map((l) => l.id).filter((id, i, all) => all.indexOf(id) !== i))];
  const warning = twice.length ? `${twice.join(", ")} ${twice.length === 1 ? "is" : "are"} in the brief more than once. Give each line its own id.` : "";
  out(
    { status: "ok", command: sub === "set" ? "brief set" : "brief", path: PATHS.brief, lines, noTicket, outside: outside.length, ...(warning ? { warning } : {}) },
    `brief  ${PATHS.brief}\n` +
      lines.map((l) => `  ${l.id}  ${l.text}\n      ${l.tickets ? `${plural(l.tickets, "ticket")}, ${l.done} done` : "no ticket"}`).join("\n") +
      `\n  ${plural(lines.length, "line")}, ${noTicket} with no ticket; ${plural(outside.length, "open ticket")} outside the brief` +
      (outside.length ? `: ${FACTORY} brief outside` : "") +
      (warning ? `\n  warning: ${warning}` : ""),
  );
}

// ─────────────────────────────────────────── size: the product in lines

// Nothing counted size, so nobody saw a product grow to three times the size it needed (D155).
// The count is what git tracks, less the harness, lock files and binary files. A milestone
// target can climb it down. The CLI does not judge the number (D012).
const LOCK_FILES = ["*.lock", "*-lock.json", "*-lock.yaml", "go.sum"];
// The files the harness writes outside .factory/ and .claude/ are not the product either.
const HARNESS_PATHS = [HOME, ".claude", ".agents", ".codex", ".cursor", ".opencode", ".githooks", "AGENTS.md", "CLAUDE.md", "factory"];
const GOAL_START = ["state", "goal-start"];

function gitIn(root, ...args) {
  return spawnSync("git", args, { cwd: root, encoding: "utf8", timeout: 60_000, maxBuffer: 256 * 1024 * 1024 });
}

/** The first next of a goal records the commit it started on; goal done clears it. */
function recordGoalStart(root) {
  const file = path.join(root, HOME, ...GOAL_START);
  if (fs.existsSync(file)) return;
  const head = gitIn(root, "rev-parse", "HEAD");
  if (head.status !== 0) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, head.stdout);
}

/** Tracked product lines, and the lines added and removed since the goal started. Null outside git. */
function productSize(root) {
  const only = ["--", ".", ...HARNESS_PATHS.map((p) => `:(exclude)${p}`), ...LOCK_FILES.map((g) => `:(glob,exclude)**/${g}`)];
  // numstat shows a binary file as "-  -", so the sum leaves it out.
  const sum = (r) => r.stdout.split("\n").reduce((a, l) => {
    const m = l.match(/^(\d+)\t(\d+)\t/);
    if (m) { a.added += Number(m[1]); a.removed += Number(m[2]); a.files++; }
    return a;
  }, { added: 0, removed: 0, files: 0 });
  const empty = gitIn(root, "hash-object", "-t", "tree", "/dev/null");
  const all = empty.status === 0 ? gitIn(root, "diff", "--numstat", empty.stdout.trim(), ...only) : empty;
  if (all.status !== 0) return null;
  const total = sum(all);
  const startFile = path.join(root, HOME, ...GOAL_START);
  const start = fs.existsSync(startFile) ? fs.readFileSync(startFile, "utf8").trim() : "";
  const since = start ? gitIn(root, "diff", "--numstat", start, ...only) : null;
  const delta = since?.status === 0 ? sum(since) : null;
  return { lines: total.added, files: total.files, start: delta ? start : null, added: delta?.added ?? null, removed: delta?.removed ?? null };
}

/** The `name: number` lines of the project's own size command in .factory/config, or null. */
// A size command that hangs must not hang size and report with it.
const SIZE_LIMIT_MS = Number(process.env.FACTORY_SIZE_LIMIT_MS) || 30_000;

function sizeNumbers(root) {
  const run = projectCommand(root, "size");
  if (!run) return null;
  // A failed command's numbers are not shown: they can be half a run.
  const numbers = run.failed ? [] : run.lines.flatMap((line) => {
    const m = line.match(/^\s*([^:]+?)\s*:\s*(-?\d+(?:\.\d+)?)\s*$/);
    return m ? [{ name: m[1], value: Number(m[2]) }] : [];
  });
  return { ...run, numbers };
}

function sizeLine(size, extra) {
  const delta = size.start ? `+${size.added} -${size.removed} since the goal started` : "no goal start recorded";
  return `${size.lines} lines, ${delta}` + (extra?.failed ? `; ${extra.failed}` : extra?.numbers.length ? `; ${extra.numbers.map((n) => `${n.name}: ${n.value}`).join(", ")}` : "");
}

// ─────────────────────────────────────────── waste: what does not belong in the repo

// An audit of 4 projects found the waste around the code, not in it (D158). size --waste lists
// it by kind and judges nothing. size --clean removes the kinds that are safe to remove.
const WASTE_KINDS = {
  ignored: "tracked files that .gitignore excludes",
  proofs: `proof files in ${PATHS.artifacts} older than 30 days that nothing links to`,
  copies: "exact copies of tracked files",
  long: "tracked files over 1,500 lines",
  binary: "tracked binary files over 1 MB",
  scratch: "update backups and dead scratch",
  readme: "a root README that is still the harness template",
};
const PROOF_AGE_MS = 30 * 24 * 60 * 60_000;

function bytesOf(full) {
  try {
    const st = fs.lstatSync(full);
    if (!st.isDirectory()) return st.size;
    return fs.readdirSync(full).reduce((n, name) => n + bytesOf(path.join(full, name)), 0);
  } catch {
    return 0;
  }
}

/** Old proof files that nothing links to. A link names the file, or a folder above it inside
 *  the artifacts folder. A verify receipt is left out: the push reminder reads it. A file that
 *  git tracks is marked, because only git can remove it for good. */
function oldProofs(root) {
  const links = [];
  const read = (full, all) => {
    for (const e of fs.existsSync(full) ? fs.readdirSync(full, { withFileTypes: true }) : []) {
      if (e.isDirectory()) read(path.join(full, e.name), all);
      else if (e.isFile() && (all || e.name.endsWith(".md"))) {
        const text = fs.readFileSync(path.join(full, e.name), "utf8");
        if (!text.includes("\0")) links.push(text);
      }
    }
  };
  read(path.join(root, PATHS.tickets), false);
  read(path.join(root, PATHS.milestones), false);
  read(path.join(root, PATHS.plans), true);
  for (const file of [PATHS.memory, PATHS.memoryArchive]) if (fs.existsSync(path.join(root, file))) links.push(fs.readFileSync(path.join(root, file), "utf8"));
  const text = links.join("\n");
  const names = (p) => new RegExp(`${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w.-])`).test(text);
  const tracked = new Set(gitIn(root, "ls-files", "-z", "--", PATHS.artifacts).stdout.split("\0").filter(Boolean));
  const found = [];
  const walk = (rel, linked) => {
    for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const r = `${rel}${e.name}`;
      if (e.isDirectory()) walk(`${r}/`, linked || names(r));
      else if (e.isFile() && e.name !== ".gitkeep" && !/^verify-[^/]+\.json$/.test(e.name) && !linked && !text.includes(e.name) &&
        Date.now() - fs.lstatSync(path.join(root, r)).mtimeMs >= PROOF_AGE_MS) found.push({ path: r, tracked: tracked.has(r) });
    }
  };
  if (fs.existsSync(path.join(root, PATHS.artifacts))) walk(PATHS.artifacts, false);
  return found;
}

/** The waste of the project, one list per kind. Null outside git. */
function projectWaste(root) {
  const lsIgnored = gitIn(root, "ls-files", "-z", "-ci", "--exclude-standard");
  if (lsIgnored.status !== 0) return null;
  const item = (rel, note) => ({ path: rel, bytes: bytesOf(path.join(root, rel)), ...(note ? { note } : {}) });
  const kinds = Object.fromEntries(Object.keys(WASTE_KINDS).map((k) => [k, []]));
  kinds.ignored = lsIgnored.stdout.split("\0").filter(Boolean).map((rel) => item(rel));
  kinds.proofs = oldProofs(root).map((p) => ({ ...item(p.path, p.tracked ? "tracked: remove it with git if you do not need it" : ""), tracked: p.tracked }));
  // The product files, as size counts them: no harness files and no lock files.
  const only = ["--", ".", ...HARNESS_PATHS.map((p) => `:(exclude)${p}`), ...LOCK_FILES.map((g) => `:(glob,exclude)**/${g}`)];
  const EMPTY_BLOB = "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391";
  const first = new Map();
  for (const line of gitIn(root, "ls-files", "-s", "-z", ...only).stdout.split("\0").filter(Boolean)) {
    const [meta, rel] = line.split("\t");
    const blob = meta.split(" ")[1];
    if (blob === EMPTY_BLOB) continue;
    if (first.has(blob)) kinds.copies.push(item(rel, `same as ${first.get(blob)}`));
    else first.set(blob, rel);
  }
  const empty = gitIn(root, "hash-object", "-t", "tree", "/dev/null").stdout.trim();
  for (const line of gitIn(root, "diff", "--numstat", "-z", empty, ...only).stdout.split("\0").filter(Boolean)) {
    const [added, , rel] = line.split("\t");
    if (added === "-") {
      const it = item(rel);
      if (it.bytes > 1_000_000) kinds.binary.push(it);
    } else if (Number(added) > 1500) kinds.long.push(item(rel, `${added} lines`));
  }
  kinds.scratch = [...oldBackups(root), ...deadScratch(root)].map((rel) => item(rel));
  const readme = fs.readdirSync(root).find((f) => /^readme(\.[a-z]+)?$/i.test(f));
  if (readme && readmeReminder(root)) kinds.readme.push(item(readme));
  const all = Object.values(kinds).flat();
  return { kinds, count: all.length, bytes: all.reduce((n, i) => n + i.bytes, 0) };
}

const megabytes = (bytes) => `${(bytes / 1_000_000).toFixed(1)} MB`;
const wasteLine = (waste) => `Waste: ${plural(waste.count, "file")}, ${megabytes(waste.bytes)}: ${FACTORY} size --waste`;

/** The output lines of the project's own `key:` command in .factory/config, or null. */
function projectCommand(root, key) {
  const command = readConfig(root)[key];
  if (!command) return null;
  const r = spawnSync(command, { cwd: root, encoding: "utf8", shell: true, timeout: SIZE_LIMIT_MS, maxBuffer: 64 * 1024 * 1024 });
  const timedOut = r.error?.code === "ETIMEDOUT";
  const failed = timedOut ? `the ${key} command passed its limit of ${SIZE_LIMIT_MS / 1000} s`
    : r.status !== 0 ? `${key} command failed (exit ${r.status === null ? r.signal : r.status})` : "";
  const stderr = String(r.stderr || "").split("\n").find((l) => l.trim())?.trim() || "";
  return { command, exitCode: r.status, lines: String(r.stdout || "").split("\n").filter((l) => l.trim()), ...(failed ? { failed, timedOut, stderr } : {}) };
}

function cmdWaste(root, flags) {
  const waste = projectWaste(root);
  if (!waste) fail("not-a-repository", "size --waste needs a git repository: it reads what git tracks", { command: "git init" });
  if (flags.clean) {
    // One call by mistake removes nothing: without --yes, clean only prints.
    DRY_RUN = !flags.yes || Boolean(flags["dry-run"]);
    const items = [...waste.kinds.scratch, ...waste.kinds.proofs.filter((it) => !it.tracked)];
    const bytes = items.reduce((n, i) => n + i.bytes, 0);
    const removed = [];
    for (const it of items) {
      const folder = it.path.startsWith(PATHS.state) ? PATHS.state : PATHS.artifacts;
      if (removeInside(root, folder, path.relative(path.join(root, folder), path.join(root, it.path)))) removed.push(it.path);
    }
    const head = `size --clean ${DRY_RUN ? "would remove" : "removed"} ${plural(removed.length, "path")}, ${megabytes(bytes)}: old update backups, dead scratch, and old proof files that git does not track and nothing links to. It never removes a tracked file and never untracks one.`;
    return out(
      { status: "ok", command: "size --clean", dryRun: DRY_RUN, removed, bytes },
      head + removed.map((p) => `\n  ${p}`).join("") +
        (DRY_RUN ? `\nNothing is removed. ${FACTORY} size --clean --yes removes these.` : "") +
        `\nThe other kinds stay a list: ${FACTORY} size --waste`,
    );
  }
  const extra = projectCommand(root, "waste");
  out(
    { status: "ok", command: "size --waste", count: waste.count, bytes: waste.bytes, kinds: waste.kinds, ...(extra ? { projectChecks: extra } : {}) },
    `waste  ${plural(waste.count, "file")}, ${megabytes(waste.bytes)}` +
      Object.entries(WASTE_KINDS).map(([k, label]) => {
        const items = waste.kinds[k];
        return `\n  ${label}: ${items.length}, ${megabytes(items.reduce((n, i) => n + i.bytes, 0))}` + items.map((i) => `\n    ${i.path}${i.note ? `  (${i.note})` : ""}`).join("") +
          (k === "ignored" && items.length ? "\n    A file added with git add -f can be intended. Untrack one by hand: git rm --cached <path>" : "");
      }).join("") +
      (extra ? `\n  project checks: ${extra.command}` + (extra.failed ? `\n    ${extra.failed}${extra.stderr ? `: ${extra.stderr}` : ""}` : "") + (extra.timedOut ? "" : extra.lines.map((l) => `\n    ${l}`).join("")) : "") +
      `\n  ${FACTORY} size --clean shows what it removes: the update backups, the dead scratch and the old proof files that git does not track. --yes removes them.`,
  );
}

function cmdSize(root, flags) {
  if (flags.waste || flags.clean) return cmdWaste(root, flags);
  const size = productSize(root);
  if (!size) fail("not-a-repository", "size needs a git repository: it counts the lines that git tracks", { command: "git init" });
  if (flags.number && !JSON_MODE) return process.stdout.write(`${size.lines}\n`);
  const extra = sizeNumbers(root);
  out(
    { status: "ok", command: "size", ...size, ...(extra ? { numbers: extra.numbers, sizeCommand: { command: extra.command, exitCode: extra.exitCode, ...(extra.failed ? { failed: extra.failed, stderr: extra.stderr } : {}) } } : {}) },
    `size  ${plural(size.lines, "line")} in ${plural(size.files, "tracked file")}, not the harness files, lock files or binary files\n  ` +
      (size.start ? `+${size.added} -${size.removed} since the goal started at ${size.start.slice(0, 7)}` : `no goal start recorded: the first ${FACTORY} next of a goal records it`) +
      (extra?.failed ? `\n  ${extra.failed}${extra.stderr ? `: ${extra.stderr}` : ""}` : "") +
      (extra && !extra.failed ? `\n  from the size command in ${PATHS.config}:` + extra.numbers.map((n) => `\n    ${n.name}: ${n.value}`).join("") : ""),
  );
}

// ─────────────────────────────────────────── ids: board ids in product text

// A ticket id in a README or a help text means nothing to a reader of the product. Only ids
// that are on this board count, so a key name such as F16 is not reported. Milestone ids are
// left out: M1 is also a chip, a road and a size.
function boardIds(root) {
  const ids = new Set(readTickets(root).map((t) => t.id.toUpperCase()));
  for (const e of memoryRead(root).entries) ids.add(e.id);
  return ids;
}

/** Each board id in README*, docs/ and the `product-text:` paths of .factory/config. */
function productTextIds(root) {
  const ids = boardIds(root);
  const files = [];
  const notes = [];
  const walk = (rel) => {
    const full = path.join(root, rel);
    if (!fs.existsSync(full)) return;
    if (!fs.statSync(full).isDirectory()) return files.push(rel);
    for (const name of fs.readdirSync(full).sort()) if (name !== "node_modules" && !name.startsWith(".")) walk(path.join(rel, name));
  };
  for (const name of fs.readdirSync(root).sort()) if (/^README/i.test(name)) walk(name);
  walk("docs");
  for (const rel of String(readConfig(root)["product-text"] || "").split(",").map((s) => s.trim()).filter(Boolean)) {
    const inside = path.relative(root, path.resolve(root, rel));
    if (inside.startsWith("..") || path.isAbsolute(inside)) notes.push(`product-text path ${rel} leaves the project, so it is not read`);
    else if (!fs.existsSync(path.join(root, inside))) notes.push(`product-text path ${rel} does not exist`);
    else walk(inside || ".");
  }
  const found = [];
  const read = new Set(files.map((rel) => rel.split(path.sep).join("/")));
  for (const rel of read) {
    const text = fs.readFileSync(path.join(root, rel), "utf8");
    if (text.includes("\0")) continue;
    text.split(/\r\n?|\n/).forEach((line, i) => {
      for (const m of line.matchAll(/\b[A-Z]+\d+\b/g)) if (ids.has(m[0])) found.push({ file: rel, line: i + 1, id: m[0] });
    });
  }
  // A string in the code can reach a user or a model: a help text, an error, a tool
  // description. A comment, a test name and a test folder stay the team's own.
  const tracked = gitIn(root, "ls-files", "-z", "--", ".", ...HARNESS_PATHS.map((p) => `:(exclude)${p}`));
  for (const rel of tracked.status === 0 ? tracked.stdout.split("\0").filter(Boolean) : []) {
    const lang = Object.values(SOURCE_LANGS).find((l) => l.exts.includes(path.extname(rel)));
    // The harness files of a project inside this one are not its product either.
    if (!lang || read.has(rel) || isTestPath(rel) || rel.split("/").includes(HOME)) continue;
    let text;
    try {
      text = fs.readFileSync(path.join(root, rel), "utf8");
    } catch {
      continue;
    }
    for (const lit of stringLiterals(text, lang)) {
      if (/\b(?:test|it|describe)\s*\(\s*$/.test(text.slice(Math.max(0, lit.at - 20), lit.at))) continue;
      for (const m of lit.text.matchAll(/\b[A-Z]+\d+\b/g)) {
        if (ids.has(m[0])) found.push({ file: rel, line: text.slice(0, lit.start + m.index).split("\n").length, id: m[0] });
      }
    }
  }
  return { found, notes };
}

// The quoting and the comments of each family of languages that verify ids reads.
const SOURCE_LANGS = {
  js: { exts: [".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx", ".mts", ".cts"], line: "//", block: true, quotes: ["'", '"', "`"], raw: [] },
  py: { exts: [".py"], line: "#", block: false, quotes: ["'", '"'], triple: true, raw: [] },
  go: { exts: [".go"], line: "//", block: true, quotes: ['"', "`", "'"], raw: ["`"] },
};

const isTestPath = (rel) =>
  rel.split("/").slice(0, -1).some((d) => ["test", "tests", "__tests__", "testdata", "spec", "e2e"].includes(d)) ||
  /(?:\.(?:test|spec)\.[^./]+|_test\.go|_test\.py)$/.test(rel) || /(?:^|\/)test_[^/]*\.py$/.test(rel);

/** The string literals of a source file, with their offsets. A comment is skipped, and so
 *  is the text of a comment marker inside a string. */
function stringLiterals(text, lang) {
  const found = [];
  let i = 0;
  while (i < text.length) {
    if (text.startsWith(lang.line, i)) {
      const end = text.indexOf("\n", i);
      i = end === -1 ? text.length : end;
    } else if (lang.block && text.startsWith("/*", i)) {
      const end = text.indexOf("*/", i + 2);
      i = end === -1 ? text.length : end + 2;
    } else if (lang.quotes.includes(text[i])) {
      const q = lang.triple && text.startsWith(text[i].repeat(3), i) ? text[i].repeat(3) : text[i];
      const multiline = q.length === 3 || q === "`";
      let j = i + q.length;
      while (j < text.length && !text.startsWith(q, j) && (multiline || text[j] !== "\n")) j += text[j] === "\\" && !lang.raw.includes(q) ? 2 : 1;
      found.push({ at: i, start: i + q.length, text: text.slice(i + q.length, j) });
      i = j + q.length;
    } else i++;
  }
  return found;
}

function cmdVerifyIds(root) {
  const { found, notes } = productTextIds(root);
  out(
    { status: found.length ? "found" : "ok", command: "verify ids", count: found.length, found, ...(notes.length ? { notes } : {}) },
    (found.length
      ? `${plural(found.length, "board id")} in product text:\n` + found.map((f) => `  ${f.file}:${f.line}  ${f.id}`).join("\n") +
          "\n  Say what the id means in words the reader knows, or remove it."
      : "no board id in product text") + notes.map((n) => `\n  ${n}`).join(""),
  );
  if (found.length) process.exit(1);
}

// ─────────────────────────────────────────── help

const HELP = {
  create: {
    usage: "factory create <directory> [--template basic|marketing] [--with <skill,...>] [--hosts <host,...>]",
    summary: "Create a new project from the basic or marketing template.",
    detail: "Defaults to basic. Marketing adds company setup and marketing skills to the shared board, memory, and host adapters. Open the new folder with your agent and use marketing-setup. No service account is required to create it. Refuses a non-empty directory. Claude Code is always wired. Codex, Cursor and OpenCode are wired only when their command is on the PATH, or init finds files of the host in the project. --hosts codex,cursor,opencode sets the list by hand, and .factory/config records it so a later update keeps it.",
  },
  uninstall: {
    usage: "factory uninstall [directory] [--force]",
    summary: "Remove the harness from a project, leaving the project's own files.",
    detail:
      "Deletes .factory/ (the board, memory.md and artifacts), the ./factory shim, the hook, the settings, the skills and subagents that came from the harness, and the .agents/skills link when the harness made it. A file the project wrote is left alone: an AGENTS.md or CLAUDE.md with your own content keeps everything except the lines the harness added. Refuses without --force and prints what it would remove. Follow with init to put a current harness back.",
  },
  init: {
    usage: "factory init [directory] [--template basic|marketing] [--with <skill,...>] [--hosts <host,...>]",
    summary: "Add the harness to a repository that already exists.",
    detail:
      "Writes AGENTS.md, memory.md, .claude/skills/, .claude/agents/, tickets/, milestones/ and the CLI, and links .agents/skills to ../.claude/skills so Codex lists the same skills. Never overwrites and never removes a file the project already has; anything present is left alone and listed as skipped, and a skill folder that was already there stays even when the harness ships an optional skill of the same name. The only exception is ./factory, which has to point at the CLI just installed, and it is reported. The .gitignore is the one file it adds to: the board's text has to be trackable for the Stop hook to commit it, so the rules that keep the scratch state, your logins and captured images out are appended and nothing else in the file is changed. It warns when a git hook cannot run: your own .githooks/pre-commit or a core.hooksPath that points elsewhere leaves the credentials guard off, and the hooks in .git/hooks stop running when core.hooksPath moves to .githooks. Follow it with the adopt skill to map existing decisions and todos into tickets.",
  },
  update: {
    usage: "factory update [directory] [--dry-run] [--hosts <host,...>]",
    summary: "Refresh a project's vendored CLI and its harness skills from this harness.",
    detail:
      "--dry-run gives the same report with nothing written, so a person can see what the update would touch first. Rewrites .factory/cli.mjs and .factory/version so a project adopted before a command existed gets it, and rewrites every installed harness skill under .claude/skills/ that no longer matches the templates, so a skill fix reaches projects that already exist. The same ownership rule covers the hooks, the output styles, the subagents in .claude/agents/, settings.json and the agreement body: what matches a factory-shipped version is refreshed, hook registrations in settings.json are merged additively around the entries the project added, a hook file this version no longer ships is removed when it matches a shipped version and its settings entry is replaced by the new one, and anything the user edited is reported as kept-yours and never overwritten. A shim that lost its exec bit gets it back. It links .agents/skills to ../.claude/skills, because Codex reads skills only from .agents/skills; a folder or another link already at .agents/skills is the project's, stays, and is reported, and nothing else in .agents/ is touched. The .gitignore is covered by the same rule: ignore lines earlier templates shipped that hid the board's own text are withdrawn and the ones the harness needs are appended, but a rule the project wrote is never rewritten - so git is asked afterwards whether the board is still trackable, and any path it would still refuse is reported as a warning rather than passed off as success. It names what it refreshed. A skill the project wrote itself is left byte-identical, an optional skill turned off stays off, and nothing missing is installed. The agreement's skills region is rewritten to match. The board and memory.md are never touched. A project already on this CLI and these skills is told so and nothing is written. Run from a project's own .factory/cli.mjs there are no templates to refresh skills from, and it says so. Refuses outside a project. Refuses, with nothing written, a project whose .factory/version is higher than this harness: use a newer harness. Before a new version changes a project, it copies the harness files that it can replace to .factory/state/update-backup/, in place of the earlier backup, and deletes the older .factory/state/update-backup-* folders. Each factory command also deletes the scratch files in .factory/state/ of a session with no heartbeat for 7 days.",
  },
  report: {
    usage: 'factory report [--ticket <id>] "<what the user asked for>" "<bullet>" ["<bullet>"...]',
    summary: "Tell the user where their request stands, in a few plain bullets. Run it when a ticket lands in done.",
    detail:
      "Keeps the report at the top of .factory/progress.md and prints it back, so a person who was away reads the top and knows. The agent must then put the same bullets in its reply: this output is a tool result, and the user never sees a tool result. The first argument is what the user asked for, in their words. Each further argument is one bullet: what works now and where it is live, what comes next, and what only the user can do, with what you tried. The output lists each open wait of the board under needsUser, with its tried text, so the reply can say it. Write it less technical than the ticket - the user reads this, the ticket is for the agent. The file is the board's and is tracked like memory.md, so the Stop hook commits it. Every move to done/ names this command in its hint. In cloud mode the report also goes out through .factory/state/outbox.jsonl, because nobody reads the reply. When the project is in git, the block ends with one size line: the tracked line count, and the lines added and removed since the goal started (factory size). It also says how many open tickets are outside the brief and how many brief lines have no ticket, when .factory/brief.md exists and the count is above 0, and how many board ids are in product text (factory verify ids), when there are any.",
  },
  memory: {
    usage: 'factory memory add "<title>" ["<text>"] | supersede <id> "<title>" ["<text>"] | retire <id> "<why>" | show <id> | list | index',
    summary: "The decisions file with an index a session reads and entries it opens by id. add writes a decision; supersede replaces one; retire removes one that is no longer true.",
    detail:
      ".factory/memory.md has two parts. `## Index` is generated: one line per decision that is still true, `- D012 <date> - <title>`, and it is all a session reads at the start. `## Entries` holds each live decision in full under `### D012 - <date> - <title>`. An older `# Try it yourself` section at the end is never touched: its place is now .factory/verify.md. add appends an entry with the next id and today's date and rebuilds the index; it warns from 100 index lines and always writes: 120 lines is a target, not a refusal, because a file every session reads must stay short and a decision must never be lost. Two commands free a line. supersede adds a new decision on the same topic and marks the old one `Superseded by:`. retire marks a decision that is no longer true, and that nothing replaces, `Retired: <date> - <why>`. Either way the old entry leaves the index and moves, every word kept, to .factory/memory-archive.md, where show still finds it. Do not merge unrelated decisions into one entry to free a line: that hides them. show prints one entry, from either file. list prints the index. index rebuilds it from the entries. add refuses on a file in the shape before version 14 (dated bullets) and says how to convert it. add and supersede then list each open ticket (todo, in-progress, in-review, blocked) whose title or body has every main word of the new title, as whole words in the singular or the plural, without stop words such as no, not, the or remove. Check each one against the decision, and cancel or change the ones that it removes. With no match nothing more is printed.",
  },
  brief: {
    usage: 'factory brief\nfactory brief set "<the request, one need for each line>" | --file <path> [--force]\nfactory brief add "<the user\'s words>"\nfactory brief outside',
    summary: "Keep the user's request as numbered lines, show which tickets serve each line, and list the tickets outside it.",
    detail:
      "set writes .factory/brief.md: one line R1, R2, ... for each line of the text, in the user's words. It refuses to replace a brief without --force, because tickets name its lines. brief prints each line with the count of tickets that serve it and how many of them are done, or no ticket. outside lists the open tickets that serve no line of the brief or say serves: outside, with a count: they wait for the user's yes, in one batch. Outside always means not yet agreed. add appends the next line, R<n>, after the user's yes, and prints its id: then point the ticket at it with ticket serves. brief warns when two lines have the same id. A ticket names its lines with ticket new --serves. A project with no brief sees none of this. Nothing refuses work.",
  },
  goal: {
    usage: 'factory goal done "<what you finished>"\nfactory goal continue',
    summary: "Say this session's goal is finished. The stop hook then lets this session end; other sessions are untouched.",
    detail:
      "Writes .factory/state/goal-done-<session> and puts the summary at the top of .factory/progress.md with the session id. The stop decision allows a stop for that session while the marker stands, so an agent whose goal is done and whose board still holds another goal's work ends its turn without touching the user's pause. The next plain `factory next` by the same session clears the marker, because asking for work is the start of the next goal. The session id comes from FACTORY_SESSION, CODEX_SESSION_ID, CURSOR_CONVERSATION_ID or CLAUDE_CODE_SESSION_ID; with none set the marker is shared by every unnamed session, which is the OpenCode case today, and only a host that says its shell has no session id reads it. goal done is refused while a milestone of the goal still has work this session can build: the milestones it worked in, or every milestone with open work after `goal continue`. A milestone target that is not met counts as such work until it is met or waits on the user (factory help target). Work that waits on a person, is blocked, belongs to a person or is held by another session does not count. continue is what the user saying cont or continue means: it writes .factory/state/goal-all-<session> and clears the goal-done marker, and the next goal done that passes removes it.",
  },
  verify: {
    usage: 'factory verify run [--heavy] [--scope repository|<paths>] [--label <name>] "<command>"...\nfactory verify ids',
    summary: "Run the named checks and write the receipt that proves them. A passing repository receipt is the anchor the push reminder trusts.",
    detail:
      "verify run executes each command in the project root through the shell, in order, under caffeinate -i on macOS so the Mac stays awake, and records its exit code, its duration and the last lines of its output. The receipt at .factory/artifacts/verify-<label>.json carries scope (repository, or the paths given with --scope), result (pass or fail), the full revision of HEAD, worktree (clean, or a SHA-256 of the uncommitted changes measured before the checks ran), the environment, startedAt, durationMs and the checks, with attestation: executed. A check that exits non-zero makes the result fail and the command exits 1; the receipt is still written so the failure is on record. Only a committed passing receipt with scope repository moves the verification anchor that verify-reminder.mjs uses to say what changed since the last verification, and only for commits that descend from its revision. A scoped receipt is evidence for its paths and nothing more. --label names the file; without it the file is named by the date and time. --heavy marks a full build, a full test suite or an end-to-end run: it takes a heavy lock first, so a limited number of heavy checks run at one time on this machine. `heavy: N` in .factory/config sets that number, 1 by default; the environment variable FACTORY_HEAVY overrides it on one machine, because the config file goes to every machine through git. The first lock is the file /tmp/factory-heavy-<uid>.lock (on Windows, factory-heavy.lock in the temp folder of the user), and lock N is /tmp/factory-heavy-<uid>-N.lock. They are shared by every project and every session of the user on the machine, whatever TMPDIR says. A value that is not a whole number of 1 or more stops with error bad-config. The environment variable FACTORY_HEAVY_LOCK_FILE names another first lock file; tests use it to get locks of their own. A process that cannot write the lock stops with error heavy-lock. A second caller waits until the first one ends, then runs. A heavy check that a heavy check started, such as target run inside a test suite, does not wait for its parent. A lock whose holder process is dead is freed, and a process removes the lock only while it still owns it. The receipt carries heavy (true or false) and lockWaitMs, the milliseconds it waited for the lock. Without --heavy, verify run never waits. This is the one place the CLI runs a check: ticket checks records what you report, verify run records what it saw exit 0. verify ids reads README* at the root, docs/ and each path in the `product-text:` line of .factory/config (comma-separated), and prints file:line and id for each id of this board - a ticket or a decision - that it finds. Milestone ids are not reported, because M1 is also a common name. A product-text path that does not exist, or that leaves the project, is named in one line and is not read. An id that is not on the board, such as a key name F16, is not reported. It exits 0 with nothing found and 1 with a finding. It writes no receipt, and nothing refuses work for a finding.",
  },
  target: {
    usage: 'factory target run <milestone>\nfactory target show [milestone]\nfactory target reset <milestone> ["<the user\'s answer>"]',
    summary: "Climb toward a measured target: run the milestone's score command, store the score, and say when to stop.",
    detail:
      "A milestone carries a target in its frontmatter: a `target:` line, then indented lines `command: <score command>`, `threshold: <number>`, and optional `direction: up|down` (default up), `plateau: <runs>` (default 5) and `cap: <runs>` (default none). The user agrees each value; the CLI judges nothing. run executes the command in the project root through the shell, under caffeinate -i on macOS, and reads the last stdout line that is JSON like {\"score\": 0.7, \"cases\": {\"inward-heelflip\": true, \"grind\": 0.8}}. A case is a pass-fail boolean or a number, and a number passes when it meets the threshold. A run is a heavy check: it waits for the heavy lock first, the same lock as verify run --heavy (factory help verify). It appends one line to .factory/targets/<milestone>.jsonl with the time, the full revision of HEAD, dirty (uncommitted changes outside .factory/), the score, the cases, a SHA-256 of the command, threshold and direction, and lockWaitMs, the milliseconds it waited for the lock. The ledger is tracked in git like the board. A command that fails or prints no score line records nothing and exits 1. A case that passed in an earlier run and fails now is a regression: the run is recorded and named, it exits 1, it never becomes the best run, and it stops the climb, also when the target was met before. The climb stops by itself and becomes a question for the user, with a default: at a regression, at the run cap, after `plateau` runs with no new best score, and when the command, threshold or direction changed after the first run (target changed). A stopped target runs nothing and exits 1; next lists the question under waiting, the stop hook lets the turn end, and in cloud mode the question goes out once through .factory/state/outbox.jsonl. Raising plateau or cap does not change the target; it clears a plateau or cap stop. reset starts a new climb on the current block - only on the user's answer - and the runs before it stay in the ledger. While a target is not met and not stopped and no ticket is buildable, next returns action 'climb' and the stop hook pushes once per new run; goal done is refused until the target is met or waits on the user. show prints each target's runs, best score and state; --json returns targets. The score command can also print a bare number as its last scored line, for example `./factory size --number` for a shrink goal with direction down.",
  },
  pause: {
    usage: "factory pause",
    summary: "Quiet the keep-going nudge until the session that set it, a shell with no session id or `goal continue` lifts it. Run it when the user says stop, and only then.",
    detail:
      "Writes .factory/state/hook-pause, which the Stop hook honors before it looks at the board. The user's stop outranks the loop, and this is how a session says so on disk. The pause is global - every session's hook goes quiet - so the file records which session set it, and the `factory next` that lifts it says who paused. It is never the answer to a push: a finished goal is `factory goal done`, a real human dependency is `factory ticket wait`. A plain `factory next` lifts the pause only when it comes from the session that set it or from a shell with no session id; `factory goal continue` from any session also lifts it. A plain next from another session leaves the pause in place.",
  },
  next: {
    usage: "factory next [--as <owner>] [--session <id>] [--shared] [--peek] [--json]",
    summary: "Return the next unblocked ticket, or say what to do instead. Lifts a pause only from the session that set it or a shell with no session id; --peek only reads.",
    detail:
      "Scans the ticket folders every call; there is no plan file. Unfinished work (in-progress, in-review) comes before new work, then the id compared as text, so B and C tickets come before F tickets. action is 'implement' (work to do), 'plan' (no open work, read the hint), 'climb' (no ticket is buildable and a milestone target is not met: make one change, then factory target run) or 'stop' (open work exists but every path is blocked, or a stopped target waits on the user). Four kinds of ticket are never handed out: cancelled work, work in blocked/ (it needs a change nobody here can make), a ticket with waiting-on set, and a ticket whose owner is a person rather than the agent - each is named in the stop reason instead of counted. --as <owner> says who is asking, so a session that claimed a ticket under its own name gets that ticket back while every other session still walks past it. --session <id> says which agent session is asking: an in-progress or in-review ticket whose `session:` field names a different session is held elsewhere - listed under heldElsewhere, never handed out, still counted by its milestone - and ready work is returned instead. The stop hook passes its own session id here. A plain next with a session id holds the ticket it hands out: for 30 minutes, another session that asks gets the next free ticket, or a stop that names the holder. A move ends that hold or turns it into the hold of the move. implement also carries alsoReady, the other free todo tickets of the goal, and parallel, the line that says to start an agent with a slot for each one that touches other files. When a ticket of the board has a `touches:` line, each alsoReady ticket, and a todo ticket handed out, carries mark: free (no path overlaps an in-progress or in-review ticket with a touches line, or the ticket handed out), overlaps (with the ids) or unknown (no touches line), and free tickets come first. Two tickets overlap when a path of one is equal to, or inside, a path of the other. A mark refuses nothing. Without --session, unfinished work comes first as before. Plain next from the session that set a pause, or from a shell with no session id, lifts the pause - asking for work is the declaration that the loop is back on, and the payload says resumed: true when it did. A plain next from another session leaves the pause in place; `goal continue` from any session lifts it. Plain next also records what it handed out in .factory/state/last-next, so the same item handed out three times without moving is flagged as stalled (reported, never enforced). --peek does neither: it answers without touching the pause or the record. It also warns about the shape of what it hands out: a ticket more than three others wait on, a ticket carrying more than seven acceptance checks, a milestone that is one long serial chain. Warnings, never refusals. Two reminders ride along. When the ticket's milestone has no done ticket and its `Runs end to end:` line is empty, the hint asks for the smallest end-to-end slice first, and the payload carries firstSlice; a milestone file with no such line brings no hint. When a milestone is complete and the project root has no README of its own, each result carries readme: a reminder to write a product README. The CLI reports board state and hands back an instruction; it never inspects your code or guesses about your project. A ticket that a usage limit freed (factory session limited) comes with its hand-off note as handoff. While the asking session has an open question (factory ask), next hands out only free work in the goal of that session and lists the questions as questions; a question with --blocks-goal leaves nothing to hand out, and stop lists it under waiting with kind question. --shared also counts the questions asked with no session id. implement carries ready, the number of free todo tickets. Every result carries a hint with the exact next command. When .factory/brief.md exists, next says once to each session, for each new list, which open tickets are outside the brief (outsideBrief): they wait for the user's yes. Tickets that serve a brief line come first, and an outside ticket is never in alsoReady. When only outside work is left, action is 'ask': ask the user with ticket wait, and after the user's yes use brief add and ticket serves. In mode: cloud the hint is the ticket wait alone. When a milestone is complete, a plain next proposes the new-user pass of the verify skill one time, as newUserPass. It creates nothing.",
  },
  ask: {
    usage: 'factory ask "<question>" --tried "<what you tried>" [--default "<what you do>"] [--blocks-goal] | --list | --answer <n> "<answer>" | --clear [<n>]',
    summary: "Record a question that belongs to no ticket, so the work goes on and the stop hook knows.",
    detail:
      "A plan that waits for approval or a product choice belongs to no ticket. ask records it in .factory/state/questions.json as Q<n>, tied to the session that asks. A question on one ticket is a ticket wait, not an ask. While the question is open, next still hands out free work in the goal of the session: the milestones it worked in, or every milestone after goal continue. When the session has no goal yet, every free ticket counts. --blocks-goal says that the goal itself waits on the answer, for example a plan approval: then nothing in the goal is free, next returns stop, and the stop hook lets the session stop. That hold ends when the user says continue (goal continue) or when the session moves a ticket to in-review or done; the question stays open. A question with a default, from --default or from `default:` in its text, holds no work and stops nothing: next does not list it, --blocks-goal has no effect on it, and the desk shows it under On default. A question with the same text as an open one is not recorded again. When nothing in the goal is free, the stop hook shows the question in its wait line. It also sends one system notification for each new batch of questions: osascript on macOS, notify-send on Linux. `notify: off` in .factory/config turns it off. With free work, the stop hook pushes once for each ticket, never 6 times. --list shows every open question. --answer <n> records the user's answer and closes the question. --clear closes the open questions of this session, or question <n>. Without --tried, ask warns and still records the question. In cloud mode the question also goes out through .factory/state/outbox.jsonl. status lists each open question under waiting on the user.",
  },
  status: {
    usage: "factory status [--json]",
    summary: "Show in one look what runs, what is left and what needs the user. Reads only.",
    detail:
      "Prints the in-progress tickets with the session building each one and when that session last ran a factory command, the open ticket count for each milestone that still has open tickets, a time estimate, and every waiting-on question: each ticket wait with its tried text, and each target that stopped and waits on the user (kind target). The estimate is the median time of the tickets in done/ - from the first commit that has a ticket in in-progress/ (or its first commit) to the first commit that has it in done/ - times the open tickets outside blocked/. With no done ticket in git history there is no estimate, and it says so. It also lists the sessions at a usage limit, with the reset time when known. Last, it shows what slows the work, as numbers only: the time waited for the heavy lock (all verify receipts and target runs), the total check time and the slowest check of the receipts in .factory/artifacts/verify-*.json, each check command that went red with how often, the open waits on the user, the usage-limit stops, and the state of each target: met, climbing, plateau, cap, changed, regression or invalid. --json returns the same data: inProgress, milestones, estimate (or null), waiting, limited and blockers (receipts, lockWaitMs, checkMs, slowest or null, red, waiting, limited, targets). When .factory/brief.md exists, it also prints how many open tickets are outside the brief and which brief lines have no ticket.",
  },
  desk: {
    usage: 'factory desk [--json]\nfactory desk <n> "<answer>"\nfactory desk ok\nfactory desk --line [--json]',
    summary: "Show what waits on the user, one file for each item in desk/, and take the answers.",
    detail:
      "desk/ at the project root holds one .md file for each open item: a ticket wait (01-F001-<slug>.md), a question of ask (02-Q1-<slug>.md), a ticket in review when the review-gates skill is on, a ready feature of the feature map that the user did not see (ready-<slug>.md) and an open plan review (plan-<slug>.md, with its url and the paths of its pages). desk/00-status.md says what an agent works on now, the open tickets of each milestone, the estimate of status and the count that waits; it is never an item. Git ignores desk/. A question file shows the question, then from:, default:, tried: and an empty answer: line. The user writes after answer:, or runs factory desk <n> \"<answer>\". Any text is the answer. ok takes the default; on an item with no default the command refuses it and the file gets a note. factory desk ok takes the default of each item that has one. The list has the groups Need you, On default and To look at. drop clears the wait or the question with no answer. An empty answer changes nothing. An answer on a ticket goes into its `## Answer from the user` section, and the wait is cleared, so next returns the ticket. An answer on a question is recorded as ask --answer does it. For a ready feature, any text after seen: takes it off the desk. A plan file is view-only and goes away when the review closes. Each factory command uses the answers in desk/ and writes the folder again when it ends. The next plain command of an agent (with a session id, and not --json) prints each new answer one time; factory desk itself never takes that notice. A number stays with its item while the item is open. The harness keeps the list of its own files in .factory/state/desk.json and never touches another file in desk/. A file that holds an answer it cannot use stays, with a note. --line prints one line for a shell status line, for example `desk: 1 need you · 2 on default · 1 ready`, or nothing when the desk is empty, and exits 0 also outside a project.",
  },
  size: {
    usage: "factory size [--number] [--json]\nfactory size --waste\nfactory size --clean [--yes]",
    summary: "Count the tracked lines of the product, and list the waste around it.",
    detail:
      "Counts the lines of the files that git tracks, less the harness files (.factory/, .claude/, AGENTS.md, CLAUDE.md, the factory shim and the host hook folders), lock files and binary files. The first factory next of a goal records the commit it started on, and goal done clears it. --number prints the line count alone, so a milestone target can use `./factory size --number` as its score command with direction down. A `size: <command>` line in .factory/config names a command of the project: each `name: number` line of its output shows here and in the report. It runs for 30 s at most. A command that passes its limit or exits with an error shows that in one line, with the exit code and the first line of its error output, and its numbers are not shown. The CLI does not judge any of these numbers. --waste is read-only and prints one list for each kind of waste, with a count and a size: tracked files that .gitignore excludes; proof files under .factory/artifacts/ older than 30 days that no ticket, milestone or memory entry names (a verify receipt is never one); exact copies of tracked files; tracked files over 1,500 lines; tracked binary files over 1 MB; old update backups and the scratch of dead sessions; a root README that is still the harness template. A `waste: <command>` line in .factory/config names a command of the project, such as knip or vulture: its output lines show under project checks, with the same 30 s limit and failure line as size. A proof file is linked when a ticket, a milestone, the memory file, the memory archive or a file under .factory/plans/ names the file or a folder above it inside .factory/artifacts/; a tracked old proof is listed with the note to remove it with git. --clean prints a first line with the count and the size, then each path: the update backups, the dead scratch, and the old proof files that git does not track. Without --yes it removes nothing; --yes removes them. It never removes a tracked file and never untracks one: a file added with git add -f can be intended. Everything else stays a list. A path outside .factory/state/ or .factory/artifacts/, or under a symbolic link, is never removed. --dry-run with --yes still removes nothing. The report has one Waste line when the count is above 0. A plain next says it one time for each goal, and proposes one clean-up ticket when a milestone is complete. It judges nothing and always exits 0.",
  },
  slot: {
    usage: "factory slot take [--as <name>] [--session <id>] | free [--as <name>] | list",
    summary: "A number for each agent that runs side by side, so their ports and names do not collide.",
    detail:
      "take gives the session a slot: the lowest whole number from 1 that no live agent of the user on this machine holds, across every project. --as names one agent under the session, for an orchestrator that briefs several agents: each name gets its own slot. Without --as the name is main. Asked again by the same session and name, take returns the same slot. The project turns the number into its ports, stack name and database name, for example web = 3000 + slot * 10, with the rule written once in .factory/project.md, and the orchestrator puts the number into each agent's brief. A slot is live while its session has a heartbeat younger than 30 minutes in its project; after that, take gives the number to the next caller. free gives the slot back at the end of the work. list prints each slot with its project, session, name and state. The slots are files under /tmp/factory-slots-<uid>/, whatever TMPDIR says; FACTORY_SLOT_DIR names another folder, for tests. take needs a session id: the host's own, FACTORY_SESSION or --session. The parallel-agents skill has the rules for agents that run side by side.",
  },
  session: {
    usage: 'factory session limited [--session <id>] [--until <time>] [--note "<text>"]',
    summary: "Hand on the work of a session that hit its usage limit.",
    detail:
      "limited frees each in-progress and in-review ticket of the session at once - no 30-minute wait - and writes a `## Hand-off` section into each: the time, the reset time, the note and the changed files from git status. The session is the one running the command, or --session. --until is the reset time, as an ISO time or epoch seconds. next gives a freed ticket to another session with its hand-off note, and that session takes it with ticket move <id> in-progress. When the limited session asks for work again, a ticket another session took is held there, so it gets other free work. The host hooks run this command: Claude Code's StopFailure hook on rate_limit and the Codex Stop hook. status lists the sessions at a usage limit.",
  },
  ticket: {
    usage: 'factory ticket new "<title>" [--type feature|bug|chore] [--milestone <id>] [--blocked-by <ids>] [--owner <who>] [--serves <R1,R2|outside>] [--touches <path,path>]\nfactory ticket move <id> <' + ALL_STATUSES.join("|") + '> [--take] [--as <name>]\nfactory ticket done <id> "<command>"... [--take] [--as <name>]\nfactory ticket release <id> [--take] [--as <name>]\nfactory ticket own <id> <owner> | --clear\nfactory ticket wait <id> "<what you need from the user> - default: <what you do>" [--tried "<what you tried>"] [--to requester|admin] | --clear\nfactory ticket block <id> <blocker-ids...> | --clear\nfactory ticket serves <id> <R1,R2|outside>\nfactory ticket touches <id> <path,path>\nfactory ticket list [--status <s>] [--milestone <id>] [--owner <who>]\nfactory ticket show <id>\nfactory ticket checks <id> [--receipt <json-file>] "<command>"...\nfactory ticket evidence <id> <path> ["<what it shows>"]',
    summary: "Create, list, show, move, close, release, own, and record checks and evidence on tickets.",
    detail:
      "Status is the folder, so a ticket file has no status field. The four flow folders are todo, in-progress, in-review and done. Two more sit off the flow and next never returns either: cancelled/ is work no longer wanted - the ticket stays on the board and stays searchable, because deleting the file destroys the record of deciding to drop it - and blocked/ is work whose progress needs a real external change. A cancelled ticket never reaches done/, so anything still naming it in blocked-by is stuck; cancelling says so and names the tickets to clear. Ids are F/B/C plus three digits, allocated as highest+1. Everything resolves by id, so renaming the slug is safe. Moving is a file move and never edits the contents, except that it clears waiting-on: the move is the proof that whatever the ticket waited for arrived. own records which person holds a ticket. It defaults to `agent`, and any other value is a person: next skips it for everyone, `next --as <that name>` still returns it to whoever claimed it, and `own <id> --clear` hands it back. A person's ticket never blocks a milestone. A session is different: a move to in-progress records the session running the command in the ticket's `session:` field (FACTORY_SESSION, or CLAUDE_CODE_SESSION_ID under Claude Code), a move to todo clears it, and it never changes what a milestone requires. A ticket is held by a live session: the session of an in-progress or in-review ticket, or the session that a plain next handed it to in the last 30 minutes. A session is live while it has a heartbeat younger than 30 minutes. Each move, done and release of a ticket that another live session holds exits 2, names the holder and points to next. --take does it on purpose: the taker holds the ticket now, and the old holder reads a warning at its next command. A child agent whose environment also names its parent's session id (a Codex child inside a Claude session) moves its parent's tickets, and the parent's id stays on them. --as <name> names a person or the app as the caller, and the name holds a ticket like a session. A command with no session id and no --as is a person at a terminal: the move goes through and the holder hears it. release gives a held ticket back: it stays in its folder with no session, and the next session that asks gets it. done records the checks it names, as checks does, and moves the ticket to done with the warnings of a move to done; the separate commands still work. Claims and heartbeats live in the git folder that every worktree of the repository shares (git rev-parse --git-common-dir, under factory/), so a ticket held in one worktree is held in all of them; a project with no git keeps them in .factory/state. wait records what a ticket needs from a person - a credential, an account, a product decision - so next skips it and the stop hook counts the stop as legitimate; announcing it in a message instead is what the hook refuses. A wait names the default the agent takes if the user does not answer. An order, a priority or a reversible choice is not a wait: take a default, record it with `factory memory add`, and keep building. --tried records, in the ticket's `tried:` field, what the agent tried with its own tools before the step went to the user; status and next show it with the question, and it leaves with the wait. wait warns when the same text already waits on another ticket, when the text names no `- default: <what you do>` and when there is no --tried, and it always records the wait. A move that clears a wait prints the question it cleared. In cloud mode (.factory/config says `mode: cloud`) wait also sends the question out through .factory/state/outbox.jsonl: --to says who answers it, and without --to a question about access, credentials, permissions, tokens, environments or deploys goes to the admin and anything else to the requester. block sets ordering on a ticket that already exists, because an order written as prose in the body binds nobody and next never reads it. new warns about shape - a blocker more than three tickets now wait on, a milestone that has become one serial chain - and warns only. checks --receipt accepts caller-reported JSON with command, environment, full revision, worktree (clean or SHA-256), scope array, exitCode 0, startedAt and durationMs. It does not execute commands or grant proof reuse. Legacy checks writes a dated green line into the ticket's `## Checks` section, and every move rewrites its `## Commits` section from the commits whose message names the id - both live in the ticket because a transcript does not survive a compaction. evidence adds a file that proves the ticket - a verify report, a screenshot, a log - to its `## Evidence` section as `- <date> <path> - <what it shows>`, marked `(local only)` when git ignores the file; it refuses a path that does not exist and never lists a path twice. A move to in-review or done links, by itself, every file under .factory/artifacts/ whose name carries the ticket id as a whole word (verify-F003.md, F003-reset-form.png) and says what it linked. A move to done warns, and still moves, when a Done-when line names an environment (a url, live, staging, production, dev) and the ticket links no evidence: exit code 0 proves the command, and one real run on that environment proves the feature. show --json returns the section as evidence: [{ date, path, note, local }], and its status field is the folder of the ticket, not ok. evidence refuses a path outside the project. --serves names the lines of .factory/brief.md that the ticket serves, for example --serves R1,R3, or --serves outside. A line that is not in the brief is an error. In a project with a brief, new writes a `serves:` line in each ticket. serves sets that line on a ticket that exists, for example after the user says yes to work outside the brief. --touches names the folders and files that the ticket changes, relative to the project root, in a `touches:` line; touches sets that line on a ticket that exists. A path that leaves the project root is an error; a path that does not exist yet is fine. It refuses no work.",
  },
  agent: {
    usage: 'factory agent start <name> --ticket <id> --brief "<what it was asked to do>" [--kind <kind>]\nfactory agent done <name>\nfactory agent list [--all]',
    summary: "Record a spawned agent's brief on disk, so a lost context can respawn it.",
    detail:
      "A brief written only in the orchestrator's transcript dies with the transcript, and the working agreement says to respawn a stalled agent with the same brief. start writes .factory/agents/<name>.md with the brief, the ticket and the start time; done stamps it finished and leaves the file; list names the agents still in flight. The folder is tracked in git, unlike .factory/state/, because a brief has to survive both a compaction and a delete.",
  },
  milestone: {
    usage: 'factory milestone new "<title>"\nfactory milestone list\nfactory milestone show <id>\nfactory milestone requires <id> <ticket-ids...> | --clear\nfactory milestone evidence <id> <path> ["<what it shows>"]',
    summary: "Create, list, and show milestones, name the tickets one will not ship without, and record its evidence.",
    detail:
      "Milestones carry no dates and no estimates. Tickets reference one by id. new scaffolds the file and hands back the path: its Goal and 'Ships when' list are written then, before any ticket, because a title alone is not a milestone. The scaffold has a `Runs end to end:` line for the command or the url of the first path that runs. requires names the milestone's required outcomes in its `requires:` frontmatter, and those tickets alone decide whether it is complete - everything else in the milestone is welcome and not load-bearing. With requires empty, every ticket in the milestone decides, less the ones nothing here can move: cancelled work and work a person owns. That is the whole point of the field. Completion used to mean 'no ticket of mine is outside done/', which one cancelled or handed-over ticket made permanently unreachable, so the signal that says 'this is the natural place to verify' would never fire again. list gives each milestone its ticket counts, marks one whose Goal is still the scaffold placeholder as undefined, and marks a complete one complete. show prints the file plus its tickets grouped by status, what it requires, what is still outstanding and what is no longer blocking it. evidence adds a file that proves the milestone - the verify report at its boundary, a screenshot - to its `## Evidence` section, the same line and the same rules as ticket evidence, and show --json returns it as evidence: [{ date, path, note, local }].",
  },
  skills: {
    usage: "factory skills [list|drift|enable <name>|disable <name>|sync]",
    summary: "Turn a project's harness skills on and off. Each change rewrites the agreement.",
    detail:
      "In a project, .factory/cli.mjs has no templates beside it. list and enable then read the templates of the harness that last installed this project (.factory/state/source), when that harness is still on this machine. Without it, list shows the installed skills only and enable says to run it from the harness or the app. sync re-renders the agreement's skills region so a project skill - a folder under .claude/skills/ whose SKILL.md says scope: project, written by this project's own agent from what a ticket taught it, with learned-from naming the tickets - is listed under Skills this project learned. A move to done runs the same render when a new project skill exists. update and uninstall never touch a project skill. A skill is a folder under .claude/skills/. On means the harness's copy is there, off means no folder is there, and yours means a folder by that name is there that the project wrote itself - it carries no harness: true stamp, and no harness command touches it. Enable copies it in, disable removes it, and both rewrite the agreement's skills region, so the agents' list and the disk never disagree. An optional skill starts off and is installed with --with at create or init, or with enable after. A skill marked default on starts on in every new project and is the same per-project switch: disable turns it off, and its words leave the agreement with it. A skill the agreement leans on cannot be turned off. Disable also names any memory lines or open tickets that still mention the skill's tool, so they can be reworded before an agent relearns it from them. Enable needs the harness's templates; from a project's vendored CLI only list and disable work. Enable, disable and sync refuse, with nothing written, a project whose .factory/version is higher than this harness.",
  },
  help: { usage: "factory help [command] [--json]", summary: "Show this help.", detail: "" },
};

function cmdHelp(positional) {
  const which = positional[0];
  if (which) {
    const entry = HELP[which];
    if (!entry) fail("no-such-command", `no command '${which}'`, { command: "factory help" });
    return out(
      { status: "ok", command: "help", subject: which, ...entry },
      `${entry.usage}\n\n${entry.summary}${entry.detail ? "\n\n" + entry.detail : ""}`,
    );
  }

  const commands = Object.entries(HELP).map(([name, e]) => ({ name, usage: e.usage, summary: e.summary }));
  // The overview is read in each session, so it names each command once, by its use. The
  // detail is in factory help <command>.
  const groups = { work: ["next", "ticket", "goal", "ask", "desk", "pause", "status", "report"], record: ["memory", "brief", "milestone", "agent", "session", "slot"], measure: ["verify", "target", "size"] };
  const grouped = Object.values(groups).flat();
  groups.setup = Object.keys(HELP).filter((name) => !grouped.includes(name));
  const human = [
    "factory - the work board of this project. factory help <command> for detail. Each command takes --json.",
    "",
    ...Object.entries(groups).map(([group, names]) => `  ${group.padEnd(8)} ${names.join(", ")}`),
    "",
    `Flow: ${STATUSES.join(" -> ")}. ${PARKED.join(" and ")} sit off it.`,
    `Mode: ${PATHS.config} says mode: local or mode: cloud. Missing means local.`,
    "Exit codes: 0 ok, 2 invalid request, 3 not a factory project, 4 unexpected error.",
  ].join("\n");

  const stale = staleInstall(findRoot(process.cwd()));
  const behind = harnessBehind(findRoot(process.cwd()));
  out(
    {
      status: "ok",
      command: "help",
      commands,
      exitCodes: { 0: "ok", 2: "invalid request", 3: "not a factory project", 4: "unexpected error" },
      // The flow, and the two folders off it. Kept apart because they mean different
      // things: one is the path work walks, the other is where work leaves the path.
      statuses: STATUSES,
      parkedStatuses: PARKED,
      modes: { file: PATHS.config, values: ["local", "cloud"], default: "local", outbox: PATHS.outbox },
      layout: layout(),
      ...(stale ? { stale } : {}),
      ...(behind ? { behind } : {}),
    },
    human +
      "\n\nPaths:\n" +
      Object.entries(layout())
        .map(([k, v]) => `  ${k.padEnd(11)} ${v}`)
        .join("\n") +
      (stale ? `\n\nstale install: ${stale.message}` : "") +
      (behind ? `\n\nharness behind: ${behind.message}` : ""),
  );
}

// ─────────────────────────────────────────── main

function main(argv) {
  // Before the parse, so a flag error answers in JSON too (audit CLI-L7).
  JSON_MODE = argv.includes("--json");
  const { positional, flags } = parseArgs(argv);
  JSON_MODE = Boolean(flags.json);

  const command = positional.shift();

  // `factory ticket new --help` is the help of ticket (audit CLI-L9).
  if (flags.help && command && command !== "help") return cmdHelp([command]);
  if (!command || flags.help || command === "help") return cmdHelp(positional);

  selectTemplate(command, positional, flags);
  DESK_QUIET = command === "desk";

  switch (command) {
    case "create":
      return cmdCreate(positional, flags);
    case "init":
      return cmdInit(positional, flags);
    case "uninstall":
      return cmdUninstall(positional, flags);
    case "update":
      return cmdUpdate(positional, flags);
    case "next":
      return cmdNext(requireRoot(flags), flags);
    case "pause":
      return cmdPause(requireRoot(flags));
    case "ask":
      return cmdAsk(requireRoot(flags), positional, flags);
    case "status":
      return cmdStatus(requireRoot(flags));
    case "desk":
      return flags.line ? cmdDeskLine(flags) : cmdDesk(requireRoot(flags), positional);
    case "brief":
      return cmdBrief(requireRoot(flags), positional, flags);
    case "size":
      return cmdSize(requireRoot(flags), flags);
    case "session": {
      const root = requireRoot(flags);
      const sub = positional.shift();
      if (sub === "limited") return cmdSessionLimited(root, flags);
      return fail("bad-args", "session takes: limited", { command: "factory help session" });
    }
    case "slot": {
      const root = requireRoot(flags);
      const sub = positional.shift();
      if (sub === "take") return cmdSlotTake(root, flags);
      if (sub === "free") return cmdSlotFree(root, flags);
      if (sub === "list" || !sub) return cmdSlotList();
      return fail("bad-args", "slot takes: take, free, list", { command: "factory help slot" });
    }
    case "memory": {
      const root = requireRoot(flags);
      const sub = positional.shift();
      if (sub === "add") return cmdMemoryAdd(root, positional, flags, null);
      if (sub === "supersede") return cmdMemoryAdd(root, positional.slice(1), flags, String(positional[0] || "").toUpperCase());
      if (sub === "retire") return cmdMemoryRetire(root, positional);
      if (sub === "show") return cmdMemoryShow(root, positional);
      if (sub === "list" || !sub) return cmdMemoryList(root);
      if (sub === "index") return cmdMemoryIndex(root);
      if (sub === "migrate") return fail("removed", "memory migrate left in version 43.");
      return fail("bad-args", "memory takes: add, supersede, retire, show, list, index", { command: "factory help memory" });
    }
    case "goal": {
      const root = requireRoot(flags);
      const sub = positional.shift();
      if (sub === "done") return cmdGoalDone(root, positional);
      if (sub === "continue") return cmdGoalContinue(root);
      return fail("bad-args", "goal takes: done, continue", { command: "factory help goal" });
    }
    case "verify": {
      const root = requireRoot(flags);
      const sub = positional.shift();
      if (sub === "run") return cmdVerifyRun(root, positional, flags);
      if (sub === "ids") return cmdVerifyIds(root);
      return fail("bad-args", "verify takes: run, ids", { command: "factory help verify" });
    }
    case "target": {
      const root = requireRoot(flags);
      const sub = positional.shift();
      if (sub === "run") return cmdTargetRun(root, positional);
      if (sub === "show") return cmdTargetShow(root, positional);
      if (sub === "reset") return cmdTargetReset(root, positional);
      return fail("bad-args", "target takes: run, show, reset", { command: "factory help target" });
    }
    case "report":
      return cmdReport(requireRoot(flags), positional, flags);
    case "skills":
      return cmdSkills(positional, flags);
    case "agent": {
      const root = requireRoot(flags);
      const sub = positional.shift();
      if (sub === "start") return cmdAgentStart(root, positional, flags);
      if (sub === "done") return cmdAgentDone(root, positional);
      if (sub === "list" || !sub) return cmdAgentList(root, flags);
      return fail("bad-args", "agent takes: start, done, list", { command: "factory help agent" });
    }
    case "ticket": {
      const root = requireRoot(flags);
      const sub = positional.shift();
      if (sub === "new") return cmdTicketNew(root, positional, flags);
      if (sub === "move") return cmdTicketMove(root, positional, flags);
      if (sub === "done") return cmdTicketDone(root, positional, flags);
      if (sub === "release") return cmdTicketRelease(root, positional, flags);
      if (sub === "wait") return cmdTicketWait(root, positional, flags);
      if (sub === "own") return cmdTicketOwn(root, positional, flags);
      if (sub === "block") return cmdTicketBlock(root, positional, flags);
      if (sub === "list") return cmdTicketList(root, flags);
      if (sub === "show") return cmdTicketShow(root, positional);
      if (sub === "serves") return cmdTicketServes(root, positional);
      if (sub === "touches") return cmdTicketTouches(root, positional);
      if (sub === "renumber") return fail("removed", "ticket renumber left in version 43.");
      if (sub === "checks") return cmdTicketChecks(root, positional, flags);
      if (sub === "evidence") return cmdEvidence(root, "ticket", positional);
      return fail("bad-args", "ticket takes: new, move, done, release, own, wait, block, serves, touches, checks, evidence, list, show", { command: "factory help ticket" });
    }
    case "milestone": {
      const root = requireRoot(flags);
      const sub = positional.shift();
      if (sub === "new") return cmdMilestoneNew(root, positional);
      if (sub === "list") return cmdMilestoneList(root);
      if (sub === "show") return cmdMilestoneShow(root, positional);
      if (sub === "requires") return cmdMilestoneRequires(root, positional, flags);
      if (sub === "evidence") return cmdEvidence(root, "milestone", positional);
      return fail("bad-args", "milestone takes: new, list, show, requires, evidence", { command: "factory help milestone" });
    }
    default:
      return fail("no-such-command", `no command '${command}'`, { command: "factory help" });
  }
}

// fail() exits by itself, so anything landing here is unexpected - a permissions error,
// a directory that is suddenly a file. It still comes out as the documented error shape
// and exit code, never as a raw stack trace.
try {
  main(process.argv.slice(2));
} catch (e) {
  const body = { status: "error", error: { code: "unexpected", message: e?.message || String(e) } };
  if (JSON_MODE) process.stdout.write(JSON.stringify(body, null, 2) + "\n");
  else process.stderr.write(`error: ${body.error.message}\n`);
  process.exit(EXIT.unexpected);
}
