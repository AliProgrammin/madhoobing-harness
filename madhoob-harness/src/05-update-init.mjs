
function retireSkills(root) {
  const report = {};
  for (const [name, hashes] of Object.entries(RETIRED_SKILLS)) {
    const dir = path.join(skillsDir(root), name);
    if (!fs.existsSync(dir)) continue;
    const files = dirFiles(dir);
    const isOurs = Boolean(readSkill(skillsDir(root), name)?.ours);
    const shipped =
      files.size > 0 &&
      files.has("SKILL.md") &&
      [...files.values()].every((bytes) => hashes.includes(sha256(bytes)) || (isOurs && SHIPPED_SKILL_FILES.has(sha256(bytes).slice(0, 12))));
    report[`.claude/skills/${name}`] = shipped && removeInside(root, ".claude/skills", name) ? "retired" : "kept-yours";
  }
  return report;
}

/** What update says about each retired hook or skill it removes. */
const RETIRED_HOOK_NOTES = {
  ".claude/hooks/keep-going.mjs": `its replacement is in ${HOME}/hooks/`,
  ".claude/skills/browser": "browser-qa hands a page to the user now",
  ".claude/skills/frontend-design": "duplicates the global skill",
  ".claude/skills/grill": "replaced by the vendored grilling skill",
  ".claude/skills/grill-me": "a second name for grilling: type /grilling",
  ".claude/skills/design-mock": "replaced by vendored impeccable skill",
  ".claude/skills/plan-review": "replaced by direct ./factory review (Interrogator) and .factory/tools/architecture-diagrams",
  ".claude/skills/create-prd": "consolidated into spec",
  ".claude/skills/customer-journey-map": "consolidated into product-discovery",
  ".claude/skills/identify-assumptions-existing": "consolidated into product-discovery",
  ".claude/skills/identify-assumptions-new": "consolidated into product-discovery",
  ".claude/skills/job-stories": "consolidated into spec",
  ".claude/skills/opportunity-solution-tree": "consolidated into product-discovery",
  ".claude/skills/prioritize-assumptions": "consolidated into product-discovery",
  ".claude/skills/prioritize-features": "consolidated into spec",
  ".claude/skills/user-stories": "consolidated into spec",
  ".claude/skills/value-proposition": "consolidated into product-discovery",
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
  codex: { commands: ["codex"], files: [CODEX_HOOKS, `${HOME}/hooks/codex.mjs`, `${HOME}/hooks/codex-guard.mjs`, `${HOME}/hooks/codex-recovery.mjs`] },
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
  // The line keeps its place, so that a second key written later does not reorder the file.
  const lines = body ? body.split("\n") : [];
  const at = lines.findIndex((l) => l.startsWith(`${key}:`));
  const kept = lines.filter((l, i) => i === at || !l.startsWith(`${key}:`));
  const next = (at < 0 ? [...kept, `${key}: ${value}`] : kept.map((l) => (l.startsWith(`${key}:`) ? `${key}: ${value}` : l))).join("\n") + "\n";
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
  // F144: one time, how many records the memory archive can take.
  const memorySort = memorySortNote(root);
  if (memorySort) lines.push(`  ${memorySort}`);

  out(
    { status: "ok", command: "update", project: root, updated: true, version: VERSION, files, skills: stale, agreement, ...(memorySort ? { memorySort } : {}),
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
  const quarantine = Boolean(flags.quarantine || flags.untrusted);
  const quarantined = quarantine ? quarantineInheritedAi(dir) : [];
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

  const scout = scoutRepo(dir, { quarantined });
  writeScoutReport(dir, scout);
  added.push(PATHS.scout);
  const inheritedAiInstructions = scout.inheritedAi.filter((x) => x.kind === "ai-instructions").map((x) => x.path);
  const inheritedAiWarning = !quarantine && inheritedAiInstructions.length
    ? `inherited AI instruction files found: ${inheritedAiInstructions.join(", ")}. Review them against real code before trusting, or re-run with ./factory init --quarantine to move them into ${HOME}/inherited-ai/.`
    : null;
  const scoutSummary = {
    file: PATHS.scout,
    warnings: scout.warnings,
    inheritedAi: scout.inheritedAi.length,
    suspiciousComments: scout.suspiciousComments.length,
    ghostCommits: scout.ghostCommits.length,
    skippedTests: scout.skippedTests.length,
    todoCount: scout.todoCounts.total,
    truthSources: scout.truthSources.total,
    summary: scout.summary,
  };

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
      scout: scoutSummary,
      ...(quarantined.length ? { quarantined } : {}),
      ...(inheritedAiWarning ? { inheritedAiWarning } : {}),
      ...(codexNote ? { codexSkillsNote: codexNote } : {}),
      gitignore: ignore.state, ...(ignore.blocked?.length ? { boardIgnored: ignore.blocked } : {}),
      ...(warning ? { warning } : {}), ...(hookWarnings.length ? { hookWarnings } : {}), ...(gone.length ? { gone } : {}), next: { kind: ACTIVE_TEMPLATE === "marketing" ? "marketing-setup" : "adopt" } },
    `initialised ${dir}\n\n${added.map((f) => "  + " + f).join("\n")}\n\n${note}\n\n` +
      (quarantined.length ? `quarantined into ${HOME}/inherited-ai/: ${quarantined.join(", ")}\n\n` : "") +
      `scout: ${PATHS.scout} (${scout.summary})\n\n` +
      (inheritedAiWarning ? `warning: ${inheritedAiWarning}\n\n` : "") +
      (gitHooks === "pending" ? `not a git repo yet - for the commit-msg warning run:\n  ${HOOKS_PATH_HINT}\n\n` : "") +
      (gitHooks === "kept-yours" ? "core.hooksPath already points elsewhere - yours, so it stays\n\n" : "") +
      hookWarnings.map((w) => `warning: ${w}\n\n`).join("") +
      (codexNote ? `warning: ${codexNote}\n\n` : "") +
      `everything the harness owns is in ${PATHS.home}, including memory.md\n\n` +
      (ACTIVE_TEMPLATE === "marketing" ? "next: use marketing-setup to read existing material and agree the company setup" : `next: use the adopt skill to map this project's existing decisions\n      and todos into ${PATHS.tickets} and ${PATHS.memory}`) +
      boardIgnoredLines(ignore.blocked),
  );
}

