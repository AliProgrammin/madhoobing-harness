#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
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
  const from = ["update", "uninstall", "scout"].includes(command) ? positional[0] : null;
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
  if (!haveTemplates()) return {};
  const index = path.join(root, HOME, "template-support.json");
  const before = fs.existsSync(index) ? fs.readFileSync(index, "utf8") : "{}";
  const previous = JSON.parse(before);
  const files = new Map();
  const toolsDir = path.join(templateRoot(), HOME, "tools");
  if (fs.existsSync(toolsDir)) for (const [rel, bytes] of dirFiles(toolsDir)) files.set(`${HOME}/tools/${rel}`, bytes);
  const vendorManifest = path.join(templateRoot(), HOME, "vendor-skills.json");
  if (fs.existsSync(vendorManifest)) files.set(`${HOME}/vendor-skills.json`, fs.readFileSync(vendorManifest));
  if (ACTIVE_TEMPLATE === "marketing") {
    const support = path.join(templateRoot(), ".claude/tools");
    if (fs.existsSync(support)) for (const [rel, bytes] of dirFiles(support)) files.set(`.claude/tools/${rel}`, bytes);
    for (const rel of ["VENDOR.md"]) {
      const source = path.join(templateRoot(), rel);
      if (fs.existsSync(source)) files.set(rel, fs.readFileSync(source));
    }
  }
  const allowed = (rel) =>
    !rel.split("/").some((s) => s === ".." || !s) &&
    (rel.startsWith(`${HOME}/tools/`) ||
      rel === `${HOME}/vendor-skills.json` ||
      (ACTIVE_TEMPLATE === "marketing" && (rel === "VENDOR.md" || rel.startsWith(".claude/tools/"))));
  const states = {};
  const next = {};
  for (const rel of new Set([...files.keys(), ...Object.keys(previous)])) {
    if (!allowed(rel)) continue;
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
  memoryDir: `${HOME}/memory/`,
  changesJson: `${HOME}/changes.json`,
  changesMd: `${HOME}/changes.md`,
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
  scout: `${HOME}/scout.md`,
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
    // A wrong call gets the syntax at once: no second call to read the help.
    const subject = /^factory help (\S+)$/.exec(next?.command || "")?.[1];
    const usage = subject && HELP[subject]?.usage;
    if (usage) process.stderr.write(`usage:\n${usage.split("\n").map((l) => "  " + l).join("\n")}\n`);
    if (next?.command) process.stderr.write(`${usage ? "detail" : "try"}: ${next.command}\n`);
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
    // F144: memory archive <id> --force "<why>" takes a reason. Everywhere else --force is a switch.
    if (name === "force" && positional[0] === "memory" && argv[i + 1] !== undefined && !argv[i + 1].startsWith("--")) {
      flags.force = argv[++i];
      continue;
    }
    if (["json", "help", "force", "peek", "clear", "all", "dry-run", "heavy", "remote", "list", "blocks-goal", "decided", "shared", "take", "number", "waste", "clean", "line", "mark-reported", "metrics", "no-open", "builtin", "write", "no-write", "ack", "quarantine", "untrusted", "open", "apply", "mark-ready", "short", "breaks-live", "archive", "auto"].includes(name)) {
      flags[name] = true;
    } else if (name === "yes") {
      // F128: --yes "<what occurs on yes>" on ask and ticket wait. Alone, as in size --clean --yes, it is a switch.
      const value = argv[i + 1];
      flags.yes = value !== undefined && !value.startsWith("--") ? argv[++i] : true;
    } else if (name === "evidence") {
      const file = argv[++i];
      if (file === undefined || file.startsWith("--")) {
        fail("bad-flag", `--${name} needs a value`);
      }
      const seenId = positional.some((p) => /^[FBC]\d{3,}$/i.test(p));
      let note = "";
      if (seenId && argv[i + 1] !== undefined && !argv[i + 1].startsWith("--")) {
        note = argv[++i];
      }
      if (!Array.isArray(flags.evidence)) flags.evidence = [];
      flags.evidence.push({ file, note });
    } else if (["project", "milestone", "blocked-by", "type", "status", "with", "on", "ticket", "brief", "kind", "name", "owner", "as", "requires", "to", "session", "template", "receipt", "label", "scope", "limit", "until", "note", "tried", "context", "default", "undo", "seen", "reversed", "answer", "serves", "file", "touches", "hosts", "behavior", "where", "check", "free-slot", "slot", "title", "port", "out", "format", "check-on", "transcript", "host", "since", "needs", "option", "told", "why", "recommend", "blocker", "state", "unpark", "recheck", "no-tests", "reviewed", "login", "waits"].includes(name)) {
      const value = argv[++i];
      if (value === undefined || value.startsWith("--")) {
        fail("bad-flag", `--${name} needs a value`);
      }
      if (name === "check" || name === "transcript" || name === "option") {
        if (!Array.isArray(flags[name])) flags[name] = [];
        flags[name].push(value);
      } else {
        // --with names a list, and a list said twice is one list. Every other flag is a
        // single value, and the last one written wins.
        flags[name] = name === "with" && flags.with ? `${flags.with},${value}` : value;
      }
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

/** Whether review-gates (and the 4-lane in-review flow) are enabled for this project:
 *  explicit `review-gates: on|off` in .factory/config, or the legacy review-gates skill. */
function hasReviewGates(root) {
  if (!root) return false;
  const raw = String(readConfig(root)["review-gates"] || "").trim().toLowerCase();
  if (raw === "on" || raw === "true" || raw === "yes") return true;
  if (raw === "off" || raw === "false" || raw === "no") return false;
  return fs.existsSync(path.join(root, ".claude", "skills", "review-gates"));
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

// F120: a question with --undo takes its default after the time limit. These words name a choice
// that the agent cannot undo, or that the user must own, so a question that names one of them
// never gets the mark. The list is a guard against a careless mark, not a proof. It follows
// ADMIN_WORDS and the four gates of the review-gates skill: destructive, external-facing,
// security-sensitive, and money or a stated limit.
const NO_UNDO_WORDS = [
  ["production or a live system", /\b(production|prod|deploy\w*|go(?:es|ing)? live|live (?:site|server|system|environment|database|data|users?|customers?)|release\w*|rollout|roll out|migrat\w*)\b/i],
  ["deleted or overwritten data", /\b(delet\w*|remov\w*|drop(?:s|ped|ping)? (?:the |a )?(?:table|database|column|schema|index|data|collection)\w*|drop(?:s|ped|ping)?|wipe\w*|purg\w*|truncat\w*|destroy\w*|eras\w*|overwrit\w*|force[- ]push\w*|reset --hard|rm -rf|data loss)\b/i],
  ["money or a paid plan", /(\$\s?\d|\b(money|pay|paid|payment\w*|price\w*|pricing|billing|bill(?:ed)?|invoice\w*|charg\w*|cost\w*|spend\w*|spent|purchas\w*|buy\w*|subscri\w*|credit card|refund\w*|paid plan|upgrad\w*|rent(?:s|ed|ing|al)?|usd|eur)\b)/i],
  ["secrets, credentials or access", /\b(secrets?|credentials?|passwords?|api[ -]?keys?|private keys?|ssh keys?|access tokens?|auth tokens?|api tokens?|permissions?|access control|access rights|(?:grant|revoke)\w* access)\b/i],
  ["a push or a publish to the outside", /\b(push\w*|publish\w*|upload\w*|ship(?:s|ped|ping)?|third[- ]party|post(?:ed|ing)? to|tweet\w*)\b/i],
  ["a message or an email to people", /\b(send\w*|sent|e-?mails?|e-?mailing|sms|slack|invit\w*|notify (?:the )?(?:users?|customers?|people|team|clients?))\b/i],
  ["a stated limit, budget or rule", /\b(limits?|budgets?|quotas?|exceed\w*|bypass\w*|waiv\w*|overrid\w*|no-verify|disabl\w*|turn(?:s|ed|ing)? off|switch(?:es|ed|ing)? off|(?:break|bend|ignore|skip|relax)\w* (?:the |a |this |our )?(?:rule|policy|check|test|hook|review)s?)\b/i],
];

/** The first word of NO_UNDO_WORDS that a text names, with its topic, or null. */
function noUndoWord(...texts) {
  for (const text of texts) {
    for (const [topic, pattern] of NO_UNDO_WORDS) {
      const m = String(text || "").match(pattern);
      if (m) return { word: m[0], topic };
    }
  }
  return null;
}

/** Refuse the --undo mark when the question has no default, or names a thing the agent cannot
 *  undo. Returns the cleaned undo text, or "" when there is no mark. */
function undoMark(given, { question, dflt, hint }) {
  if (given === undefined) return "";
  const undo = oneLine(String(given), "the undo text").replace(/\s+/g, " ").trim();
  if (!undo) fail("bad-args", `say how to reverse the choice: --undo "<how to reverse it>"`);
  if (!dflt) {
    fail("undo-needs-default", `--undo needs a default: after the time limit the CLI takes the default as the answer. Name it: ${hint}`);
  }
  const hit = noUndoWord(question, dflt, undo);
  if (hit) {
    fail(
      "cannot-undo",
      `--undo is refused: "${hit.word}" names ${hit.topic}. That choice waits for the user with no time limit. Ask without --undo. ` +
        `The word list is a guard against a careless mark, not a proof: a choice that you cannot undo never gets --undo.`,
    );
  }
  return undo;
}

// F120: the minutes after which a question with --undo takes its default. `default-after:` in
// .factory/config sets it; 0 or off turns it off; a missing or bad value is 30.
const DEFAULT_AFTER_MINUTES = 30;
function defaultAfterMinutes(root) {
  const raw = String(readConfig(root)["default-after"] ?? "").trim().toLowerCase();
  if (raw === "off" || raw === "no" || raw === "false") return 0;
  if (raw === "") return DEFAULT_AFTER_MINUTES;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_AFTER_MINUTES;
}

// A working agreement that names a skill the project does not have is worse than one that
// names none: the agent reaches for it, finds nothing, and improvises a substitute. So the
// CLI compares the two every time it is asked what to do, and says which are missing while
// there is still time to fix it.
function missingSkills(root) {
  if (!root) return [];
  const agreement = [path.join(root, HOME, "working-agreement.md"), path.join(root, "AGENTS.md")]
    .find((p) => fs.existsSync(p));
  if (!agreement) return [];
  const text = fs.readFileSync(agreement, "utf8");
  const named = [
    ...[...text.matchAll(/^- `([a-z0-9-]+)`/gm)].map((m) => m[1]),
    ...[...text.matchAll(/`\.claude\/skills\/([a-z0-9-]+)\/`/g)].map((m) => m[1]),
  ];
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

