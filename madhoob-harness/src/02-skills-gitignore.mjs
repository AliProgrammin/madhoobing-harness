// ─────────────────────────────────────────── skills

// A skill carries the words it needs in the agreement, so installing one and telling every
// agent about it are the same act. The folders on disk are the truth; this region is
// rendered from them, and nothing outside the markers is ever touched.
const SKILLS_OPEN = "<!-- factory:skills -->";
const SKILLS_CLOSE = "<!-- /factory:skills -->";

function skillsDir(dir) {
  return path.join(dir, ".claude", "skills");
}

// Upstream skills vendored verbatim into templates/basic/.claude/skills/. Their SKILL.md
// files stay untouched, so ownership and UI summaries live here instead of frontmatter.
const VENDOR_SKILLS = {
  grilling: { order: 1, summary: "interview the user in frontier rounds, each one a plan of answer cards, until every design decision is settled (from mattpocock/skills, changed)" },
  "create-prd": { order: 10, summary: "write a structured product requirements document (phuryn/pm-skills)" },
  "opportunity-solution-tree": { order: 11, summary: "map outcomes, opportunities, solutions, and experiments (phuryn/pm-skills)" },
  "identify-assumptions-new": { order: 12, summary: "surface product assumptions for a new product or feature (phuryn/pm-skills)" },
  "identify-assumptions-existing": { order: 13, summary: "surface assumptions for an existing product change (phuryn/pm-skills)" },
  "prioritize-assumptions": { order: 14, summary: "rank assumptions by risk and uncertainty (phuryn/pm-skills)" },
  "prioritize-features": { order: 15, summary: "prioritize candidate features against impact and effort (phuryn/pm-skills)" },
  "value-proposition": { order: 16, summary: "define customer jobs, pains, gains, and value proposition (phuryn/pm-skills)" },
  "customer-journey-map": { order: 17, summary: "map end-to-end user journey, touchpoints, and friction (phuryn/pm-skills)" },
  "user-stories": { order: 18, summary: "write clear user stories with acceptance criteria (phuryn/pm-skills)" },
  "job-stories": { order: 19, summary: "frame requirements as situation, motivation, and outcome (phuryn/pm-skills)" },
  impeccable: { order: 20, summary: "UI design, visual direction, mocks, critique, and frontend polish (pbakaus/impeccable)" },
  "install-anti-slop": { order: 21, summary: "install or update the anti-slop lint rules for TypeScript and JavaScript (dmmulroy/anti-slop)" },
  "migrate-oxlint-config": { order: 22, summary: "move a project to the Cloudflare Oxlint rule set, one rule per commit (cloudflare/oxlint-config)" },
};

function readSkill(from, name) {
  const file = path.join(from, name, "SKILL.md");
  if (!fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, "utf8");
  const { data } = parseFrontmatter(text);
  const vendor = VENDOR_SKILLS[name] || null;
  const agreement = text.match(/<!-- agreement\n([\s\S]*?)\n-->/);
  return {
    name,
    menu: data.menu || "",
    summary: data.menu || vendor?.summary || data.description || "",
    order: Number(data.order || vendor?.order || 999),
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
    // Stamped into every harness-written skill, or listed in VENDOR_SKILLS for verbatim
    // pinned upstream skills, so a project's own skills stay its own.
    ours: String(data.harness) === "true" || Boolean(vendor),
    vendor: Boolean(vendor),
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
          "Use `grilling`, `harness-cli`, and `verify` to agree the work, track it, and check the result.",
        ] : [
          "The loop runs on `grilling`, Product Design (`pm-skills`), `impeccable`, `./factory review` (Interrogator), and `verify`.",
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
const IGNORE_RULES = [PATHS.state, PATHS.credentials, ...["png", "jpg", "pptx", "mp4", "mov", "webm"].map((x) => `${HOME}/**/*.${x}`)];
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
    summary: s.summary || s.menu,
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
      if (rel.startsWith(".claude/skills/") || rel.startsWith(".claude/output-styles/") || rel === "AGENTS.md" || rel === `${HOME}/working-agreement.md`) continue;
      if (rel === PATHS.cli || rel === "factory" || rel.startsWith(`${HOME}/hooks/`)) continue;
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

