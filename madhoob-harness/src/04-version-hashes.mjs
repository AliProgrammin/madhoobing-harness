// ─────────────────────────────────────────── commands

const VERSION = "99";

// What each version brought, in the words a person reads when their project is behind.
// "Your harness is old" sends somebody looking; naming what they lack by waiting does not.
// Raise VERSION and add a line here whenever the template changes: test/template.lock holds
// the template's hash against VERSION, and the test that reads it fails until both move.
const VERSION_NOTES = {
  99: "Question cards hide only values from credentials.md, never words from its prose (B083)",
  98: "The wireframe-rounds skill: a new screen starts as gray wireframes in rounds, one decision each, and the real mocks come after the frame is locked. Step 3 of the work cycle names it.",
  97: "Question cards: the headline is the question; each card has a context of 12 words or more, real choices and a recommendation with its reason; yes-no, money, no-undo and limit cards never answer themselves after 3 days",
  96: "Single-process Stop hook, lean 8-skill pack, Architecture and release-readiness checks, OpenCode and Codex parity, release guardrails, and 16 domain CLI modules",
  95: "no lock inside a lock, a login is checked only on request, and no hold that the owner cannot see",
  94: "a ticket in review has 2 states only: work for an agent, or handed to the owner; the memory sort moves exact copies only; login checks run at the same time",
  93: "a login check that hangs cannot open a stop, the limit of milestones never hides free work, the automatic memory sort moves only run results and marked records, and a ticket in review cannot be left with a weak reason",
  92: "a ticket in review that an agent can prove is work, one card for a login that expired, at most 3 milestones in work, a memory with an archive, and a plan is shown only on the review page",
  91: "a proof file is found in each working copy and must be a real image or video, a milestone check goes stale after new work, a removed line cannot skip the ticket rules, and Later respects a session that holds a ticket",
  90: "a ticket has for whom and why and how to try it, a screenshot or a video on request, 3 first lines in each status, a milestone check, a mode for a known scope, a Later list, and a session that stopped by an error shows",
  89: "a second ask with the same text replaces its context, and a card that is written again keeps its first asking session",
  88: "each card carries a reference that comes back with the answer, an open page does not change, and typed text never approves a spend, a step with no undo or a limit",
  87: "a comment that the user writes on a card reaches its ticket",
  86: "an answer goes only to the card that the user saw, a note reaches the ticket, free text never counts as yes, and no card is without real choices",
  85: "the question page shows a waiting plan first and a short text about the project, and one chip counts both",
  84: "the wait example of the agreement has its tested words again",
  83: "a card has real choices, Yes, No and Not yet change the board, a blocker that is not yet asks nothing, and cards with one blocker are one card",
  82: "no answer in 3 days means no for money, a step with no undo and a limit, an answer goes to the card with its number, and a question with no ticket does not let an agent stop",
  81: "a ticket whose card took its default after 3 days stays held for the user",
  80: "a second round of the question page starts: the review file of the last round moves away first",
  79: "an agent asks only for 7 reasons, all questions are on one page for each project in Interrogator, a question never stops other work, and a card takes its default after 3 days",
  78: "A mock shows live inside a plan: a picture line that points to the HTML file of the mock.",
  77: "A question can carry --undo: after 30 minutes with no answer the agent takes its default for a choice that it can undo, and factory ask --decided lists each decision that was taken without the user.",
  76: "The session review: factory session review reads the transcript of a goal with no model and no network, and the skill session-review writes one page of what was built and what to learn. A review that is stopped at its start keeps its closed event.",
  75: "Lint against slop: the skills install-anti-slop and migrate-oxlint-config ship as they are, and the new skill lint-practices says when to use them.",
  74: "Attention first: a question carries its context, the agent asks only what truly needs the user, memory lines have a type and an age, status shows the attention numbers, and a single question uses the question tool of the host.",
  73: "The plan review page is named Interrogator. One plan holds all that the user reviews: questions, research, diagrams, mocks. The grilling end question has Finalize the plan.",
  72: "A scope answer sets the order, not a stop: the grilling end question has Build and continue, and goal done takes --limit with the user's words.",
  71: "Grilling: 2 rounds as the target, a round count, a clear end and the board names. A wrong call prints the syntax. Status has no hour estimate. One open command for each page.",
  70: "The grilling skill is the harness's own version: each round is a plan file of :::question blocks that the agent opens with ./factory review, not a chat message",
  69: "A grilling round goes in a plan as :::question blocks through ./factory review, review also warns on the chat form of a question, and grill-me is removed: it was a second name for grilling",
  68: "Waits with the same words show as one decision; next puts the tickets of a session that is dead for 3 days back in todo; ask and ticket wait name the free work so a session does not stop for a question",
  67: "factory review says when the Harness app opened the page, so an agent does not open a second tab, and warns when a plan has question headings that are not answer cards; factory ask tells a session to put 3 or more open questions in a plan as :::question blocks",
  66: "Replace custom grill, design-mock, and plan-review with verbatim pinned grilling/grill-me, pm-skills Product Design pack, impeccable, and direct ./factory review (Plannotator)",
  65: "Use forked plannotator binary as primary ./factory review engine (with diagrams, :::question cards, Clean default, auto-close, PLANNOTATOR_NO_DISMISS=1, and built-in fallback)",
  64: "Fix review page narrow-viewport CSS overlap and add check-live-state rule to AGENTS.md",
  63: "Add optional retro skill, intended-vs-implemented in security-check, triage/isolation/serving-build/redundant-test rules in verify, and skill description budget test",
  62: "Review page auto-closes its tab (window.close + macOS browser tab close) and exits its server process cleanly on submit",
  61: "Notifications off by default (notify: on opt-in), spent-budget fault diagnosis, brief verified counts, clean-start and check rules in verify, synced docs",
  60: "Harness-level checks: remote enforcement in cloud-guard, verify run, pre-push, config, and AGENTS.md",
  59: "Brownfield trust: ./factory scout, init --quarantine, next trust banner, upgraded adopt and verify",
  58: "Slim AGENTS.md (<=8KB), 4 core skills, built-in Harness Plannotator (review + diagram)",
  57: "Auto What Changed feed (.factory/changes.json/md + Stop hook) and Lean Tasks (start/done, 3-lane default, conflict-free memory, auto-cleanup)",
  56: "Hook stability: 6KB compaction cap, tunnel/service stop-hook fix, safe heredoc guard, single-pass Codex scan",
  55: "the agreement forbids code in a Bash heredoc",
  54: "The desk is removed, and report lists what was finished so the reply starts with it",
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
  markChecksFrom(dir);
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
  "d3083a2a129ff3a7c51d5f9c7668021e7617e3bd26516dc5003f42a6ff2fcaaf", // .codex/hooks.json
  "e6f2090893f9b4356d468933188c60361aee723c0b810aa64fb33ecd5710c654", // .cursor/hooks.json
  "02032fe47ba069c474a20f1313f454765a040341f99b5a997fdb4b01a731f080", // .factory/hooks/board-commit.mjs
  "0b45029f4a0997b08a4dc8052e6d7327fa73afbb762b616f00b2ec9e32638ce8", // .factory/hooks/board-commit.mjs
  "0bbf160f4e8f26b8a3fb8e3be763646faba023137555782254434811f04f7020", // .factory/hooks/board-commit.mjs
  "1fccae60bd4e558b48f661005b658607e41842f3f27066296977b25005471399", // .factory/hooks/board-commit.mjs
  "83915bbd6a9a251fb9a5dc47e67b398691c3336ea4372d81263b9de381c46a54", // .factory/hooks/board-commit.mjs
  "bb7e814e5d31214c73ebdece06d481157e85d6be61fa96e4b17d9c3ccbd06f33", // .factory/hooks/board-commit.mjs
  "c980ad3c7fab9b71c997d114e6a253f4ffca47fbfdee94d9807af75e0c69e9a8", // .factory/hooks/board-commit.mjs
  "d8939d35f5e7a41c451054736434d61e767d51cf4a34782c6df8b40d86dcd8f8", // .factory/hooks/board-commit.mjs
  "f0bce9958ac997ef66efce68789cad2406986498ea38cfd3c4f68463172e0479", // .factory/hooks/board-commit.mjs
  "fda1ac395f0a4133c06c7d877faf47dc7bffc08d9df79fbb87a4ea33450f29d0", // .factory/hooks/board-commit.mjs
  "0556b3469bf4efd08c0416ad9bf75845fefe0be352528b3716be8762c84efd13", // .factory/hooks/claude.mjs
  "6d5bbe549329e3e4e4312015270e65f16f1d1b4987d3ce1358468dd765361ad0", // .factory/hooks/claude.mjs
  "908d758b9957e34f3cbe6025e6e583891f0874a3de4f6fe75982a7c8fe75f901", // .factory/hooks/claude.mjs
  "93e6388bd5ca9237ec0d7681325a537f315f5ffded6bebb019fab522f0960ce0", // .factory/hooks/claude.mjs
  "94a2d7918fc072a56641910cdc799569676eda6936b48f2ed25247ae67fbc705", // .factory/hooks/claude.mjs
  "962f9431c34a5b268bbbfd7ad448ee1ec41a9f6264180e3f9759e30c9712eff6", // .factory/hooks/claude.mjs
  "9ca4557ba27e5406696c8f7bcbe5af950e89753fafb9707aa6927b7f83a89fc5", // .factory/hooks/claude.mjs
  "a2dab19e616542718cc6b0be2ce91ebb8edf5cd02ca6f86c7fc9d303b11e1967", // .factory/hooks/claude.mjs
  "d2ddca4bbe4ff09b7c13738f58e62f6ec3ffb07cee32b1dcf43af3758a9fa94e", // .factory/hooks/claude.mjs
  "e6e8576390fd7884333c850db6b40ec79ae2a12a641db62e04ec28c7d05b5882", // .factory/hooks/claude.mjs
  "ea113c22cbe7c6f913d0e462b72e3a6bba160c1a0d52cb321e5e158129510946", // .factory/hooks/claude.mjs
  "fa1a0b5b59d14fbb0e50886c96846f2f00500437414797ca91b42a7cec97ea62", // .factory/hooks/claude.mjs
  "0020644919a685a966781d9de338fcd727ab94cf33d1859c3334a756b68ab060", // .factory/hooks/cloud-guard.mjs
  "0319b718a4cb50b6a46cd7faebf9c7f0cd962c52a53b58fc85f21b7910d5bd44", // .factory/hooks/cloud-guard.mjs
  "1d9d6bfc343d7ca925bb3ea83e9a8471e6c21a93befa58728ddca1884d0940f5", // .factory/hooks/cloud-guard.mjs
  "2437aa1b2891003291373c1d00522d947107abbe335c274a2d3cd66fffe2d1b9", // .factory/hooks/cloud-guard.mjs
  "42c6c1267ec6fc6783969a80045613c1f3dd8199f342af266763b1eba79a8d6a", // .factory/hooks/cloud-guard.mjs
  "4f54d89c129a61b762057b89d01115dac5eaaf3ca06ba59559ff979a4f754db3", // .factory/hooks/cloud-guard.mjs
  "570c5343f4221c21e0d4a32f191a3b30edef7dd7429e1e2213b2f0c810539883", // .factory/hooks/cloud-guard.mjs
  "66b716f8a0b2837b47adf14c0d6226599ee9b6d2fa6423df5323565e4c8bf90a", // .factory/hooks/cloud-guard.mjs
  "9d750d4a5ea7a4d9951cdf91caa8152b1efe3286a1556bc55ca5438f55907ad5", // .factory/hooks/cloud-guard.mjs
  "bf89b6d10c6b9b2e2dda406584f5a52e07da9a1eef26df78aec6b16716f34296", // .factory/hooks/cloud-guard.mjs
  "c42ee3adb384893625e51d97017bba7c9e452f569e5f3afeb9bb4813e37220bd", // .factory/hooks/cloud-guard.mjs
  "d9ac8768a17eb0dbf4bbe02f0c5d3db49bb3b427c8136b0c2d89dac54ce82544", // .factory/hooks/cloud-guard.mjs
  "e52f27dc2a97ce141a153589c7a0d2e326a6330e58f83ed3f2e320917f4fd7c3", // .factory/hooks/cloud-guard.mjs
  "f992105e833f57bf7021f4df9533b6994823b7a7e0c6debbec8492a3f77d45bf", // .factory/hooks/cloud-guard.mjs
  "1d369d45984c1af4f0aabc12f2c1e10556a97fa6299827d1087921b4910ee7cd", // .factory/hooks/cloud-question.mjs
  "65bdc9c4d5d9be07315a3b80c57ad5ce7dd941579fdf7e16668cd21488e10ddc", // .factory/hooks/cloud-question.mjs
  "a9374197135f8ec9cc4e55dd2a77557276ee9c1294539e7ba1d7445faa62b091", // .factory/hooks/cloud-question.mjs
  "d37d657382684bd8d54f93a309abf3277778b6de03861235fc62ed5449de554b", // .factory/hooks/cloud-question.mjs
  "f307a4f8a1d544ea3068b585e9e416a6d35d5954fe60ad2f6ddd7e6ba9545fa1", // .factory/hooks/codex-guard.mjs
  "496e1ffa13b52c9e8c3fcfbfc1100877c4f2d732c63f9685e0e24e674f65e695", // .factory/hooks/codex-recovery.mjs
  "3375cc44cd341354ff91b295c57f8e1f021f4d60c11d1ab4f2aa3f48021b1b90", // .factory/hooks/codex.mjs
  "38dea70c13cb7074a5d058767af8b7539a2f8791dfe5bbba94f7a4aa02a31dff", // .factory/hooks/codex.mjs
  "3e836db11279369210aa96e32bd6bbfa0f3d8a1046954da61eccf495a4bd18e5", // .factory/hooks/codex.mjs
  "7ece0b189493d647ba06662693bc4f08099a9d61de482ed6bbe9e9733d75dd49", // .factory/hooks/codex.mjs
  "8704cb98748c7b2b72a000cefdda8bbd825ab61fd29936ce09ef6d830f87c902", // .factory/hooks/codex.mjs
  "b6670050e62f5d6aac56192185bb0f87e4bef587ac7c4cbbb24038c4303da308", // .factory/hooks/codex.mjs
  "bdafce8c1b992a029bde6aa4c852259a21104f60440ce6ca4e005150fc1659ab", // .factory/hooks/codex.mjs
  "d1bb6ac1f11e4e53d0ce0fc1ec77e91305d6a6845b8e541300d4c91c44a3f95d", // .factory/hooks/codex.mjs
  "d332e79db6cc041b69b4c0c4aaed9eec6d870752e9d5110f5eb1cf8ec5393d2d", // .factory/hooks/codex.mjs
  "e1299d133302a4d61ef95bcf48de09496d2638206c2b6d797a4eb294cb527bd6", // .factory/hooks/codex.mjs
  "004f6d98e7d72df8204571d5159b3c1068d7646580a89975a4294c5e198b2c26", // .factory/hooks/context-recovery.mjs
  "08a525c4ef6ac66e73883ed4c747c62e43827110457263cf5f2bd389d36bc760", // .factory/hooks/context-recovery.mjs
  "133a79f3d44f5bcd12d6e64de73aee73b02f874412cd0cf2b36db3c1ac0b64bf", // .factory/hooks/context-recovery.mjs
  "2a3c949ce462b618fd336bf38112faf0baf3a6247becee4e5c6eeeef41b26176", // .factory/hooks/context-recovery.mjs
  "3b6f110023046ecc0228cb76765bc53381a668ebd2a3c1a7631a1f8d74980943", // .factory/hooks/context-recovery.mjs
  "5848d72459f0c628fa926bea8883921a5e77d04e4efa9f0a23354f82e5d708ed", // .factory/hooks/context-recovery.mjs
  "87f2503d1d12a78c61bf69674b582d623af0c76ea22e98ac20d7f3380d8af2ff", // .factory/hooks/context-recovery.mjs
  "ca7b988867db8a87485055d0c6b1dc7aafa25b6c2a8ae5e1c2df2645948be1d3", // .factory/hooks/context-recovery.mjs
  "d487d8f41e0eeabe402a85a72b9d445fcc4084ddb8451dcbd83ec695ac9fbb45", // .factory/hooks/context-recovery.mjs
  "44e6df9b34c8d1c6ba38c4ea9e64f2e2cf9974d3f423394aae966fba8fa0222b", // .factory/hooks/cursor.mjs
  "66cc282b025b1edf96f4401330ed38cb6295f8c0c446b1acbe2757b5221232a4", // .factory/hooks/cursor.mjs
  "99f31749a8ae47643403045869d05a37101268baa1bcc0a0f537c6a720aad222", // .factory/hooks/cursor.mjs
  "f7941d1fd9ed2f30e15726de7dab81cdc191ae49c7780aca5e20b6fd76489637", // .factory/hooks/cursor.mjs
  "04cde213215b05347d221d0e0992e05a8fa43e4992010f25d81953104ad41d8d", // .factory/hooks/engine.mjs
  "1a1a40b6a7a048b55aac202a71aae970290316fef65d6fcaaf58e11f64760f58", // .factory/hooks/engine.mjs
  "1a7a0ea033cc647d47f099a2732065045a1f267ad55ca5f9b59f07f33234cf0a", // .factory/hooks/engine.mjs
  "1e0d8302a6fb8cddf83f2532f2bf23c1a164de32ddacf7ef0690726d8cce91e5", // .factory/hooks/engine.mjs
  "1ee2d0ee96e05e008b40d20f8f8d893acfd951b198f5919277a5b04af6399d09", // .factory/hooks/engine.mjs
  "269d362119373c31ae49cbeaf24859e766736467f8746745ba023f929bdf4430", // .factory/hooks/engine.mjs
  "289bb4097e10ee7631f9864ed819752b3be67bb108a264236502d3bb99218c5c", // .factory/hooks/engine.mjs
  "28d5522508624d19356f2ec095305fd565e286e7018363eb3ef1c9ec174725d3", // .factory/hooks/engine.mjs
  "295b309027ff7be78f6a7753aa009cebbb15d19c6af7415524a3088e95f4616c", // .factory/hooks/engine.mjs
  "2b8b10549379e593cbf7a0b1020c12142d9ec7c797dd0b8eb4bfbaa2db606c5e", // .factory/hooks/engine.mjs
  "4fc18069ebcc736f2f5b3a7767b1e2f632a70fc0da9e36d70aeda5bf2a435a8f", // .factory/hooks/engine.mjs
  "5faa5438bf1acab728da29f81ae5f756b39b2bbc2dc8e0e5660df02508f9c89b", // .factory/hooks/engine.mjs
  "60194e71c7801ce6ef7daba1ef0e3045255140b0b1ae1e8c3d5b30215daa4508", // .factory/hooks/engine.mjs
  "605a114f5b33baa658d502187eb160f45062df6f85195204d7925af4b2397cfd", // .factory/hooks/engine.mjs
  "611827b3c34655fb92463af25e3d9929768bf77db044b311eb153c7017ddbe07", // .factory/hooks/engine.mjs
  "77e24333adc8c16440a153322c31a27cb86eb3648e59241096e23a1ec372979d", // .factory/hooks/engine.mjs
  "831b60c6ffbbd3bdf01c3c2055b974af2f9815c1c0fb2310dd1579f4d00b8f30", // .factory/hooks/engine.mjs
  "84fe943c2969f317aca997cdbed398946e005b4f7dc90a7c84321aafcdecdb27", // .factory/hooks/engine.mjs
  "86f798bc83d6e01745d63f52e74662efe4bf4096115154045d5b85571aa9f760", // .factory/hooks/engine.mjs
  "88ca579bff64d2446f979c8ef38e09c7bd099aaf0e5633f29523eceda8294b20", // .factory/hooks/engine.mjs
  "921d87886a45b41bd342d30e09da02a447dd5461afd3c40408556027258ff40a", // .factory/hooks/engine.mjs
  "996193c770b22b725d1b418d77bd4e3c832e814ec0b35e1249011b2a77ea4433", // .factory/hooks/engine.mjs
  "a48b455a3344cb7ce3553827679a013e9fb1ddfeb46a231d433c946b6e6f9587", // .factory/hooks/engine.mjs
  "abffed9bc9e3c392aebfa6b3e764218983812ab1a1c92b73dd337f29a231f3d0", // .factory/hooks/engine.mjs
  "b1075464116b6ff38f3f0392556df4addd5cc051ac8a79efa5e313ca7dd52109", // .factory/hooks/engine.mjs
  "b14dc033c49b7ee25adcf8515f3cfa620b8b056fa5494026f089be61a64be4a9", // .factory/hooks/engine.mjs
  "b6936ddcfbd4c291f775d19682817f3412c1fe5df85228650b4a8ce154cd2d6b", // .factory/hooks/engine.mjs
  "bb1a3966c766518afcc4c918a72f625e958b5eecac6989616849924cf1cb6d41", // .factory/hooks/engine.mjs
  "bd770acae4b9b644c2fd251e06b0684b8135b4d57627bb5e5d3cfa1186cdb562", // .factory/hooks/engine.mjs
  "c4b1605c8c574fe9ee36110c0d9197345ebce536194c455cee99edb26ab84ad8", // .factory/hooks/engine.mjs
  "cdddae08aded3c71010368b13879bbe40b2c120109e3488b47511fc9ccd5895d", // .factory/hooks/engine.mjs
  "d32395c657e8730f5ff60bad12d3550dce42dfccfc23a334f112d37a2bf5ad48", // .factory/hooks/engine.mjs
  "d48130c094e9849acaa5876fde667a85c57fbb6c9fabcbe2cbbcb3d796fb59a0", // .factory/hooks/engine.mjs
  "dca543fe8c6bca352ff61a990778ab464f0099f917af6923b4c01f0a0478a5dc", // .factory/hooks/engine.mjs
  "dcdce7042317c5e19faf8270ef2ec4b88a9892455242677be58d25326cea1c97", // .factory/hooks/engine.mjs
  "df6c7203d6b7fcf605bc051a30b00e62b1e20d0526e5151f246fbce3c913ba2c", // .factory/hooks/engine.mjs
  "e4a0c7597a6240b4f7c27358fcb8e268ea79fd890a5cc5d9f4a39724e6044ec8", // .factory/hooks/engine.mjs
  "e6928083fae3f55beb1716268921c16b869cb188d8e1b0a12c17ed4be07f23e4", // .factory/hooks/engine.mjs
  "f625d27461919c7260395e6826db59a962407f8b1785fea6758254c4b433a25d", // .factory/hooks/engine.mjs
  "ff85f78514002eeb57726511e2f4567d945a02dd650cffedeed45334b2bb9aa3", // .factory/hooks/engine.mjs
  "800e0dc039726260f03631129e06ffc707b944c005cc7568730bf6ea9ae1deec", // .factory/hooks/guard-engine.mjs
  "e255fae40cb2eed4a5234f14fb9b74473b6f4705f8475c05e9e1c4bb5e27ef94", // .factory/hooks/guard-engine.mjs
  "fc43e852f4fc32e08647952cf46ced5b6e4884990ef96126d392ec9a7f3665ea", // .factory/hooks/guard-engine.mjs
  "a629d51ae01df94a7c4bfd47ccebb0f385fe3193e9fb30cbe8586292b280a879", // .factory/hooks/recovery-engine.mjs
  "8af4e40ae6610cca28be4f36033d371df939588303d000bb0a67f75c86942192", // .factory/hooks/stop-runner.mjs
  "13bafc31fcd601e33e1d233b3048d3c1c1126f9b61a976ccbc80857868eeceb2", // .factory/hooks/verify-reminder.mjs
  "33dfd3c12360e1887c6472de8e621add221720ac78eb57daea64667c87809905", // .factory/hooks/verify-reminder.mjs
  "5cdcae180fde06162c5e02e1d665c2c787b65e92cf893bc9c8e74484192503c4", // .factory/hooks/verify-reminder.mjs
  "65d7712d3bf447c8d9c9969f68f2322f115a2593d69872fcd080ae4aa4ad8165", // .factory/hooks/verify-reminder.mjs
  "8a6f7c1990e05df92188a4103f07e7ab7b25d45442ce6f16c1a3a33ac5a9c86a", // .factory/hooks/verify-reminder.mjs
  "b398b198bbad885135837dc47e31cef143587b6ab5ad6cd0b3a119d00476d390", // .factory/hooks/verify-reminder.mjs
  "bef7f3648e15e253f5134863b60eb781c0b110cec912c334fd3de72c2e5082ba", // .factory/hooks/verify-reminder.mjs
  "b00eff970751c43a958812775bea0e394e90ea726d510b98c5c459743fd86988", // .githooks/commit-msg
  "ea19697ce4fc6831dee7a0f7f1ee2666534a8bb335639ac4a483861c8f724294", // .githooks/commit-msg
  "6330cae927ef5ac8bdbc063f87728cc34970ca3e1638bfc535cd5c57b897dfa8", // .githooks/pre-commit
  "cf90ec67b85843e65fa9a08421fdd95abbb3fbd23de90517b9cfa6b6495e1ada", // .githooks/pre-commit
  "5603060ae64d03083bb9faa0e63bf87547a8b457fbef9d82c406b9512c67c338", // .githooks/pre-push
  "73e93e7829dfc57b16baec0b7cc19bb0d09975dd0e97b3d35421cd34687ca568", // .githooks/pre-push
  "b8cacb533fe871bcd3f87aea760ea677143214c090e08fb92348933084a88931", // .githooks/pre-push
  "2b188d828b7b5fa717e16622ee2d29a14131b8f56f177cb9353c7b8576abd396", // .opencode/plugins/keep-going.js
  "30acb139ef80eb51c6fe1ac3149be3c2a72b8b49249da72542f41dfa22bc0c06", // .opencode/plugins/keep-going.js
  "4728c03cde7a1277a96b364e4dc6d00936efac739df32e6dab04ce707c6528cc", // .opencode/plugins/keep-going.js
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
  "093dfe227248f59494dd0b1d86696d1828d39e5403c71800d306f317b5aefdc8", // basic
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
  "4c87953aa57d65861088edfef81604d95fdb8e6a2ed27652e88f5e25a2f6e028", // basic
  "4e2e2dab24263e1a84ed36d357e79fd7426182e33c203e0d86a5b17f73480f75", // basic
  "4fb4726458920559e537b3a1bee5f8999df8adf48b0ea55683dd4e4ff19628e5", // basic
  "56c9905f1c23f8ef93d6f4dcc4c36b97108995edc82403c0f929092c4e1d6fb2", // basic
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
  "7417251d8f3454921b36dace84d8512dfc43accbd411c7ebe73f065c9cfaed2f", // basic
  "77ddb3276aa76bd558c8c40f172b60ab0749c8cb1a044c389f7e15d65a8c6f49", // basic
  "79751f79fc080bf4a625f27f641b95dcb7dca7045c7bec0cbb438c7be5c89dd4", // basic
  "7e51683c09e11d49ec74d6c0dcaa7d72772c5b421a8434f67a0e37618e6b24d7", // basic
  "7ec079574a0338bf6038fc2fb5b725a3a74bb1b26389bc6529d33c3a80d0f29b", // basic
  "7f40201fb7ae83d72e6af3eaeae60c4f0cff127727933de2cb73c093f108c7de", // basic
  "8092a3c335ea6c91ee22246be19ab730f08db0bca709b6580a6fead5e2763a8c", // basic
  "83d87bcafc5e403aca13028b0c4e77f9df9debd8f3d77d186217e86a9c803e08", // basic
  "864e52b47dd8984e47acf73abefdc850610a06ec3ba53ec9342554dd0ac0258d", // basic
  "869558e094a289565c65a45b418e246fad9fc1166ebe0f21c068a537f8186f81", // basic
  "877bf371c8e89939383bd6e08fd9e8fca4a644d51506d4772448c382aca22b17", // basic
  "87ad4eccc4ab0926322521b1a79947d78a02adf99efa599054bd4ddc2ab8b9e9", // basic
  "8b41bd1162b45bd5ccbfe4e233e8422f8ba9b63ed51d1cdcae2e347496e60fa7", // basic
  "8d4bf93efbc01b8b713672f9bcb401c18853570f2d1142927a2d050e24d79d67", // basic
  "8d8e6bef2b23013680e4830305763eed4915706963a6c448c4d574a8971ca8e4", // basic
  "904e14d1f7006f286f42beeab1f61dcc3b10103a97f10d41fd9ca26f3a9c262b", // basic
  "9083c5c0398d7848cd3c1a12a53e0f9c4b859e9f813f99d99b6a4930de41c8b1", // basic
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
  "b39b451a7787e59eda55446e784787135292afd70ec8c058b42840fff9bccdad", // basic
  "ba1d72b759e3c0cec7a1499739a9c206bce5ac48254890c69f2cf10ec89f5a9a", // basic
  "c3e8bf7966fcbced40eb2745d3481fd741e6b88f36fda344afac52b5ba591309", // basic
  "c599f044fe873ecf9722785350e0bd30950c0f94c0017085d661f442784c6e67", // basic
  "c72ab08a54edbc6428b130bbbe7a219b11fd85e010d922ee6c1be0128d3f9366", // basic
  "c8c2b488fa6d3062f4efdae6fd72aa8e3d8b9780c4aea9743748259e1865a8ea", // basic
  "cc904d0f24f4f03002bba859183838e342ca6ee76158834c104c9e63a11ea3ca", // basic
  "cd1f26c946d7c3c4fe517f75503bcc61e0151f3bd724c0823fe084135ad48187", // basic
  "ce5b2f9fbddda9d5f2dff3e6229d5585ec622f399fe42224c7c81ab7fd1013ab", // basic
  "d786845ed6987b7605ea874b42083c1a6b58f8ca987347413961304f0d96f1f7", // basic
  "e1efba89b05ca18dc40145fd228995698787eeb224ad375124184e90006e84be", // basic
  "e885336145b96eb825c5f95c620d5530cbb16cfe9451821fdd7c316dcabc3c45", // basic
  "e90eef719e8dd34747f384dd8cd837799f823c833d9332e2786a73057f2505b4", // basic
  "eee5e9c20e7efc21bb619cb3dafa0d073732502f0c62e63f17d9a4700ac11676", // basic
  "ef99456f26c4c96b35a399c149236cd8dfa1845fc6328acf003f5d6e1e4f3661", // basic
  "f75815501bf95d34c0aa1fd34a658413ec477397975afdb13d0202fa7115984a", // basic
  "fa6a51ce3e4568fd947be3a8e6d08a5ebaaa3b33d6974883458aed601cfbe1d3", // basic
  "fd64cb39c03da0222df2f7cdaf6d8b78039edae64ba781c95b48a6b25152d8de", // basic
  "10dfceed2fdebaa6725a7c65a7e7177827c9206aaa239e9f5fc1522546e86e50", // marketing
  "1a0af7290dca4f198511b0a05129c89467a59f48859680530ede412159ae2ab5", // marketing
  "2ec5615f56745685b6de59bcfda331c2175af7853b0ed419fdee815ff1a786dd", // marketing
  "383e70f8be9faf02faf8dc1cdda0c0dfc45ce1d60448c5ab621934f0b07f0ae7", // marketing
  "4b3a563d544c7b31992e8ea06ab6fdbf6420934a33f1e0b382e808f630410fac", // marketing
  "4d66f7c85e9f2e6c9074e515d9c3153ad33d0ecc30dbf69645c89adcb7d2070d", // marketing
  "4ea63d4002377ef6fba380bef21aa8b9fc68490295fa92aa191e1e2de606a9b1", // marketing
  "5657f5e823196435f0a0a94d5c1db9c5ceda0720a2f460b8d096a70545235ef9", // marketing
  "5a10b25b50da3e96934af6f0678a98beb0e1c6a698b933da41846bcff5c9258f", // marketing
  "607eb86e6b676197cb5109ae2cf93c7cd8ffc5ebd4a8af78dd2b8d99a7885272", // marketing
  "648152a47f0e42b4a4228099444140421cd039a52491f5f413f9f6846ae62139", // marketing
  "67718a72d146b9873e5af39e7fa39ceae2543748fe61a1c699b85ac78b7cc3b3", // marketing
  "6b7898e74f506ea81282a86c7543c16712e00c3ea1a058c55fd546f5ee9e1734", // marketing
  "730c33505fd24093c391956a886e53f42b21a2347664cb3d3ef8451aa927ebc0", // marketing
  "765d5cd36fdf831f56af68bdc7da1ec3ae2d8fc2667ccd772aa6aa97b9efbe89", // marketing
  "77866e83da43616c43279b4959b27242bc75d554bd6684362b49003f33bb1bda", // marketing
  "7f049d96d993de3c62d8d57d83cd9cd8f3ec5eaa49ed26e3bbb89307524326f9", // marketing
  "8c3f77172a92a74daf7890900e2a51320c01298fcad1f37121c9c010d893af2e", // marketing
  "92e52af7cb72afa90963a44912f34d13a1415c9875124c83b1f925e61eaffa3c", // marketing
  "97c4c7c527487752de80cff2736d79879269fbd3c57bb2bff63585a3b275c121", // marketing
  "9944765aec68f14873870afd32b4c44379ec72883838f44f18d9f34ea84842b9", // marketing
  "99bac07b18df392bc73c6fbe17fe60cb2d8c2b1aaa905d292ee74de17d63c0a0", // marketing
  "a4e971e043e4f76d0ba2af30b91656f55fc9ab77183d8b178afc3f735e32a1e1", // marketing
  "a77817e4a61df79f337801a9e3007abe7f6df2dcb02e42564a10530d82a7d96d", // marketing
  "bc532bbf29a55762145e721c2cfa20416979d0f349f50b0637ad89c785c04eee", // marketing
  "c150d7ffd9efc2aba0330ae01fd3042cb963fa4befde64a38539b117979c1e90", // marketing
  "c24bd4c89c88150923bc048d78f8729861bfd342025dc3cf1bf73cd7e7accd9d", // marketing
  "c5eeae63c292310d0ba6e64814888d2692c3f168d65a67a8b6e1158b0445806f", // marketing
  "c863daf70b9ed36e52234a479a149b68a51004174ee553de4d900789aee777d9", // marketing
  "d65d2587cc0942a2efc0522a4fe47b36b373e08327dda2ff78aa2e9cfebb938b", // marketing
  "d82dfb3a310c06720336acf5690763415dd87cd13a0ad9815d9cfb305a17dcab", // marketing
  "da1c6ed6dd30f44bd82e5620eb09cabc5a00b68954f189859498365784cf7a08", // marketing
  "ea8faa753b77775f72da564ff00b0826f6c6b5cbb429b1b534e140d74e1c378a", // marketing
  "ecca6e9b52e5e938d4f695128f5052338100326ea925e25d493a005fbb060560", // marketing
  "f24e4eba6dd562c3cb5bccb388d2d6a1b2abee5e9e461db39339b7e796660bad", // marketing
  "f4ab1fb1b40bf4caea2afb799e60e715e208616d497955c6bcd8e85a1998d41a", // marketing
  "f964fa3280ba64c266ac6606ec0b08306a6060d3687044a73fcdc315f83de452", // marketing
  "fb5a38d407ece6fe4d9c35144fcb1f0ace36e740e0bb1ca46494095e739e5aa5", // marketing
];
// Each non-blank line of each agreement version, as lineKey writes it.
const SHIPPED_AGREEMENT_LINES = [
  "000937a12ef5", "004b95b451e8", "00c13f1faa9a", "00cb567bb445", "00d35c550e79", "010d4111368d",
  "016398c67852", "017378da834c", "017571b90d67", "017ce1a87459", "018a37cfa0c8", "0219d79fc956",
  "022adb205c7c", "022bb08e10f1", "023380a4dc6a", "0295c1c9b127", "02b1e3edf14b", "02db9a32805a",
  "02eb7058c482", "030ecf4adf2b", "032f53098081", "038d5c85981a", "03af4f002d1f", "04a8989a57ac",
  "0516d1aa6de4", "052f1046f2ea", "053f161722cf", "0595f4fa3721", "05fd1a38b84d", "061dbe15a58c",
  "06604f6958c4", "06623d071797", "066b425963c7", "06774721be52", "069c9e5f7e4d", "069e701d246c",
  "06cd57ae58ea", "06ed8fc3f1bc", "07392001ebf5", "0742a850ec60", "07a5c4d42eac", "07bfd1c4cba8",
  "07f445af7a65", "086909a7c65e", "08717c849c34", "08996a76525d", "08a4e8cd2f47", "08b0bb8daf9b",
  "08b9ee82f5dc", "09127585bdc0", "09dcec3685fb", "0a0635195048", "0a0c9cd73ddb", "0a458c7a222f",
  "0a47075cd469", "0a470b5fb347", "0a70c21580b9", "0add9aeff7e0", "0ae925760f95", "0c47d1096eb6",
  "0cfb94b42c78", "0d3ea2dbdb55", "0d9f56b3eb29", "0da462b2d4df", "0e0809a61ad9", "0e2efafdecbd",
  "0e8ff1a68979", "0ec642509125", "0f4a7af7687c", "0f550a6c19e0", "0f79bec49551", "0f8cad1af12b",
  "0f93d83d86f6", "0fd05b85433e", "100012fc9a45", "102f27a7750b", "10308bf9117e", "103bdfabf175",
  "103be7378994", "104bd0bc1bc2", "104c8b26cd20", "1050fa6d0a3a", "10573df624f8", "10691eb7c34f",
  "10cded5550ab", "111bd265e1f3", "119cc4ae7652", "11cbe17d7f6f", "1252fc1bc4cd", "125ccafc4f5e",
  "129f43ef6508", "12e0eecad06e", "1308d33b1bb0", "1351891d5985", "13723fb3f9f7", "137bfd7183fe",
  "13f16bc0e713", "140b77452c28", "147a01dc8ad9", "1492549c5468", "14dac1e3bf7d", "14db55d5e80b",
  "14e55bfa0eda", "1567745c91fc", "1574b4af6b59", "158a08841571", "1618da78d5ac", "1630915b3857",
  "16372ab24312", "163b8dfd8fcb", "1640d3b6f7f8", "1688396d8b7d", "16d5cf78f49f", "16de9763907d",
  "1704f2d24da2", "171cc2216979", "178e96a4e02a", "17a6856d1e2e", "182154c8449b", "182fe4f3da6d",
  "18fa8493d63d", "1908ab0c1855", "19420a5fc51d", "195d1b0cfaf1", "19c61cfbf7b8", "19eb5627854a",
  "19ff43a3e282", "1a1728c801f5", "1a70283b149a", "1a9b9e904213", "1aec0be76c08", "1b01f2de33cd",
  "1b5240a568df", "1b55c270ad16", "1b8976b77bc7", "1c435645d462", "1c4b4c57d430", "1c70d0d766e2",
  "1c961613d009", "1ca50efaf5a8", "1d322968da5d", "1d381bf6fb69", "1d626b621818", "1ded85e32028",
  "1e00cf5c952b", "1e076119bc4b", "1e38c8f320bd", "1e5d60663879", "1e60a2222318", "1e639c2bac75",
  "1f723ca6fec6", "1f775fffac5a", "1f892836b41d", "1fa50c9e4a78", "1fd47a48f3da", "200170d079b4",
  "201b0d4823af", "203ba213de43", "203bcf43e769", "20b2d6f08ca2", "20c4d9650176", "214f460d7e96",
  "21d9982a4e95", "2212c186ecd8", "2270e122092d", "22c499257757", "22c8a009b6b3", "22d9f4107506",
  "231739e95a46", "2334d0f366b9", "23fcd6264ea3", "250787050e48", "25247689b427", "263ab8494ac0",
  "263c9ec18333", "26412017d54b", "26613def45eb", "266143efb89a", "26ceca0bcfd0", "26ddb16f217a",
  "2705ed21cf20", "27110d95d274", "273592289d94", "274eb8ce6221", "276d7dccb414", "27d2fc081b4b",
  "27f4302b00de", "286ce47e1a71", "286d0b0d9c6a", "28b1d2bd6d05", "28ced4006b33", "290e73eef969",
  "2996964bfd91", "299ce2092012", "29c64c163fa0", "29cefd6d863d", "29f166bdc706", "2ac9ed6ca608",
  "2ad7bf40ae59", "2af3ab290334", "2b1b1570e82f", "2b5142e00d63", "2b5cea34c656", "2b70652b15c3",
  "2be86c95e411", "2c58b70dfd13", "2c75637e23e7", "2d40da3289bf", "2dbcd512e341", "2e957b81483c",
  "2ebdb27a0fb3", "2ed5bb6cdcad", "2f1257147a0a", "2f6cbac7aaf0", "2f791d48fa5e", "2f9f0242491a",
  "2fa950609d6e", "2fb773ec693c", "2fc36904441d", "3006ed5681b7", "309ff1255ea5", "30a4772b1ceb",
  "30bb7ee3da5b", "30bbee4c1fb9", "30c7ee2ea341", "3119490fedce", "3131b69d8631", "314a283090a3",
  "31a54244b090", "31bbb3f77fb8", "32025ce1897a", "320cfb26a66b", "32461c51167d", "3262f71bd3cb",
  "327b573ef100", "32a8e4105a3d", "32e763fa6e00", "3306598d72aa", "3312ae4018b5", "336df39b182a",
  "33a09c6b4d8a", "33c23e68c076", "33f7512d26ed", "33fbd9dd1df9", "343c74e208ae", "349dd8a5ae15",
  "3540a2e1d3af", "354766c345fc", "35afa0867c83", "35bf276abd22", "35e0f81d99ba", "35e3c83bbebd",
  "35eb4a7e17e7", "360108b7c7ea", "36f8d1bf9fa4", "378eae3a10f5", "37aa88f371b5", "37bede49c5ba",
  "37c2efa2fc8b", "37e9ab616bcc", "37f450494a8e", "384db9036503", "3863391941b2", "387615c72f8f",
  "388575c0503a", "38dc870f533c", "396e02937487", "398310461c69", "3a1004523950", "3aee4ee51625",
  "3b6ad996d469", "3bc84f7653bc", "3befbfd56e53", "3befed8c86ba", "3c49e6dd317a", "3cb9773519a3",
  "3d123c10e2bf", "3d9f492eb45e", "3da21d1116cc", "3da3d6cbfce1", "3ddbdfba14de", "3e008c1173fc",
  "3e1d02c8da11", "3e21dcc28b66", "3e30958575ae", "3e7500d7d786", "3e77961de718", "3eb5228977e5",
  "3ec1b262a2be", "3f3e30ed42fd", "3f460fcefe84", "3f76840cffac", "407cbcc92bbd", "408939834968",
  "409bfbde6b2b", "40da60c1f573", "41183f16acc1", "41230308174e", "418e201fafa1", "4205124c97a0",
  "420e9b5a2886", "4267b732ae4f", "42a9ab4bba18", "42ca0eee7d5b", "42eedc3cef11", "42f423c9492b",
  "43798e568e27", "439cd4f704f2", "442a656b44ab", "4448cc5995a1", "444d12259822", "446e67cce0a4",
  "4478959e6f9c", "449c48de3952", "44a1183b8a5c", "44e679bb5a32", "4535553576e1", "45459c0945dd",
  "4597158c6ee6", "45cfde32ede4", "466f5824ca4f", "46a4a8d65e69", "46b4b8950f37", "46e4cca7d70b",
  "46f7b11836aa", "4708affb2a97", "4785c1437edd", "47dd403b295f", "47efa2d3c457", "488f437f115c",
  "489e7053b63c", "48e27e80417c", "48e649901d1b", "49065325ade5", "49107a7de65b", "49351ecbbaf9",
  "49691191b2e0", "496bed1991ab", "4973d7445f56", "49885e09924b", "4a117c3cefba", "4a3af51ea5e9",
  "4a63d1621b1e", "4a79f7031284", "4a9333a07a44", "4ab6b87da575", "4abf8b375804", "4b53adfbd15f",
  "4b886229c3bb", "4bb6cc3dcd21", "4be1247f5e9f", "4c755db8f1fb", "4c7c7083c526", "4c894b9ce413",
  "4cf1d2127e37", "4d3561dc3938", "4d35f2616768", "4d779a6d5b42", "4dae949ccfe8", "4e8774561a7d",
  "4ed88df38b9c", "4f233e714315", "4f9c15ce528d", "4f9df3196791", "4fea7aa3ab24", "502cd03c2759",
  "50a254ff4205", "50c055f19d7b", "514284a5c749", "51b55436c4ce", "51dd1afa2bac", "51ee1f67c813",
  "51f0e4b3954c", "51ff31f8979b", "52273061c023", "5231de6b935c", "524b0896f399", "525754f35afd",
  "52a009225e33", "536691597cd5", "53daed6bc460", "54b24376ee17", "54cb547f7113", "54ef78fdeefc",
  "552537611256", "557a5784825b", "557dde286df5", "55a1d829ffcf", "55a3dd42632c", "562081e90ea8",
  "563eca720163", "569a67f5fb03", "56ba313a9217", "575a9fc439b2", "57b25a6606ef", "57e9680c9b42",
  "580d4ca93b5e", "583652ba2672", "58381c9ac038", "58515f6d9c12", "585ac3dab4ce", "585b13441c47",
  "58aa89f73000", "58eb1abed046", "5904f337a98c", "590eb91ebc9d", "5916e13cb1ca", "593746d533a7",
  "598335250e11", "59dbc4f4bf4f", "5a076e047b78", "5a122b73578b", "5a7ef0280d90", "5a992ca798ee",
  "5ac044154a7f", "5ad2da63b7d2", "5b126ad23bcf", "5bab3679ef27", "5bb33c04075e", "5c12cef16050",
  "5c3e156e908e", "5c5ca17cdda3", "5c733789efb6", "5c841f19cada", "5d23813cc4da", "5d41acbbc89f",
  "5d44e2334ab8", "5d661f13f5c9", "5d73f1558b44", "5d78c691f05f", "5db52ac8e21a", "5ddc5d175bc6",
  "5e170e8405ca", "5e44322cb6fd", "5e52d1556662", "5f49d0143bd1", "5f7b2fc69091", "5f9d931c641e",
  "5fc121a74d6d", "5fdcfe7b04a5", "60269f0674f3", "607c2e689f0c", "60cab58e1776", "60cfde6b5b14",
  "60f730bc46b3", "610a6a74739e", "610d568cc9b6", "61523fab0261", "615db1e9f441", "61e06e3ae86b",
  "61e98a40e291", "626aed294d65", "6314876b71b0", "63a853665623", "63d3e0c126dd", "64276567e3f3",
  "643241e0fa66", "643eac789faf", "645b253cff2b", "645dddc3ad40", "64f327ce1242", "650a45aca300",
  "65223164a5a7", "6556725fd52d", "65800ace6f14", "65826f9de27c", "65cc3f493cd4", "65d6246f850d",
  "65ed225ce48e", "660ff3895291", "662f087d4939", "66415173fd24", "666ae7354c21", "669123005658",
  "66948c3ce71d", "669722191722", "673e0a9cd1db", "67f90749580f", "68892c98d0c3", "68b9d81ec4b1",
  "68ca7f210c20", "68d42ad0e958", "68dd087556fc", "68fe99b89cbb", "6945a1d36c6a", "697bc3db783b",
  "6a2fc7fa400c", "6a84f194d250", "6aad235e44c7", "6b181f4b7df9", "6b4e28e94d91", "6bf9f3f273e6",
  "6bfff02c6d33", "6c2c50c1ed7f", "6c3a6616d7af", "6c54db2ed872", "6c9a2bdf2585", "6cb917d498af",
  "6cf75ec3fb48", "6d2136fefef3", "6d41f94b9ccb", "6d4e36a7d64c", "6d9a07eac2e7", "6d9f48bdab06",
  "6dab0be85ba3", "6df7901b8d77", "6df8d9fd7b72", "6e8a09cbed17", "6e9df200119a", "6ed25b3e55e8",
  "6f25aa29d991", "6f5be16501a0", "6fc4d4042187", "7072bbfb8b72", "709458e81f66", "70b6ec178a6b",
  "70f185174468", "714e5aac2ba8", "720f904dcaf0", "72a0a230cbbf", "72c592569db1", "72e61a32daf3",
  "738607197341", "73c47b90b2b8", "73c8fa918cb7", "73cee641a53b", "73e869f54b48", "740507f1aa02",
  "743be744ac24", "745006c98cc8", "747e2f8e6933", "749a18f22369", "74ab31748f3c", "74d952e7e7b2",
  "755a66b95cef", "755e53e0fa9d", "75b78ea66b91", "75da855fbf31", "75f152dcf93e", "7690d74d87b9",
  "76b4aedfcf98", "77388329f3db", "776107bda060", "777aabc41766", "779bc358e5ca", "77d5336e75f4",
  "780a750ce39b", "783c0a5778fd", "7856b83d2a18", "7880782ba5f1", "79836cfa9c73", "79b6b7dde584",
  "79d502ddb7fb", "79e8747457c8", "7a4585865cd2", "7ab73d272a05", "7ac539fc8371", "7b014ef61a0c",
  "7b1b4ac838c4", "7b3d4830d928", "7b4744da3eda", "7bbb42590b3e", "7bd0019699d0", "7bd175b17a1d",
  "7bf869814254", "7c6042bb2864", "7c632671f262", "7d4088883f4c", "7d56aacebf84", "7da06e2e9618",
  "7dc81e159328", "7de494ccb416", "7e39b93a45a1", "7eb42e003f25", "7ecb492f380b", "7edee847f5bd",
  "7ee2adec9382", "7eeceee94969", "7f4969249643", "7f4c578e8139", "7f6ae5a4d845", "80a99a9596cb",
  "810996e7da8f", "817c8bdfee31", "827e3ccbb662", "828753c3bac9", "82dfcd9c4cd4", "82e1f40b14f7",
  "8319a0d6b85b", "8372b2e1d4aa", "83b8fc031cd3", "83c4a98e671c", "83d3457f4571", "84142f394dbc",
  "84165dddc091", "841cb63d677f", "848887267657", "8509faa003a8", "85137cb42822", "851934486978",
  "8559a90b01b7", "8582fcc3987f", "85ab234405f5", "86b88a198d1d", "86ef094532e5", "86f416e2e063",
  "86ff2d79d8e9", "876e936ea4b9", "87811ee4872b", "882e39ef3b0e", "8841e821e155", "88498cd62256",
  "88bb8d83f03b", "88e826630b9d", "890791d6c77d", "890b7a72484a", "89343cdbb4bb", "89e986bba3c4",
  "89fe15dd5659", "8a29a1a5ebc8", "8a2de7cbf76b", "8a46ad61c9f8", "8a6525f70b45", "8a95e984ff96",
  "8acc2e419d67", "8adf775adc67", "8b27ea9750b1", "8b327b2dc3fc", "8b600b688709", "8b9ddb830ccf",
  "8c80f6c55eb2", "8ca0c6e1dd4c", "8cbfa50ae2a3", "8cc805a89168", "8cc885a440e2", "8cca0cf30c54",
  "8ccd46dfbe0e", "8cf8207d3e2e", "8d33e1425772", "8d98064ce345", "8e1b457ceee2", "8e1ff34de0ca",
  "8e3efd8a3990", "8f09a17be699", "8f3803139a9a", "8f6387233f6c", "8f9b725a217c", "8ff07ec9c798",
  "9062cc2044ae", "908f98a70fbd", "90eab5a4bc22", "9121baefb528", "9177e1b1daeb", "91a454d13a02",
  "923cf0199737", "927a22b3e825", "927ee733aadb", "92bdee6991a4", "92dabe42bbed", "93136a2bb71b",
  "9336b1bcc087", "9354d888f302", "93ea07d45ac2", "9407e0cf1d02", "944220bd1c06", "9495671d464c",
  "94a2d85cdfd0", "94b4eaf0996e", "94bee180ad69", "94bf06addb85", "94ed253db459", "95fb56afa28a",
  "961e41aab1f5", "9629b57aa25c", "969420caf53a", "96ad3fa0f644", "96aefb8a0fe9", "96c2ca59be94",
  "970f530d1f16", "97335d5f60bc", "9749c68e545a", "9761f076aeb5", "9770173be48a", "97aa553c8699",
  "97b8d370be12", "97d26a40de66", "98208000663b", "983816d149b9", "98cd3cb282c1", "9922d927bd9e",
  "9943e3c8204a", "9965c732c054", "99ad135b9480", "99d56b8811d8", "99d8eb3642f8", "9a300cf85dfb",
  "9ac7a8f46085", "9b459ec1ac31", "9b71c982f04b", "9b9ed18c7ee5", "9ba1f528bf24", "9bb4ad3515d7",
  "9bbc06c2a568", "9bf00f9237dc", "9c0b1f78eea1", "9c416566038a", "9c715e0d0fc6", "9d20c3cde6a7",
  "9d2158ebcbbc", "9d479b58fa43", "9d7c03fd9bb4", "9d7c2696a8f8", "9db72824dc01", "9de0af366f4f",
  "9de6007cbece", "9e010b7cdacd", "9e3027b68126", "9e8b560dbe4b", "9e8cee7d717b", "9e8ec56d8f30",
  "9eabc800a93d", "9eefe17fdeea", "9f9d7aa28b0e", "a0d63d057254", "a0e11a72e1b0", "a0f4ed508f38",
  "a125c48c8b2f", "a13f503ad55a", "a142733601e7", "a1caad2293d3", "a1d969f73983", "a2924b0746f6",
  "a29a8e0e7d25", "a2bc6259706f", "a2fd3bc9815d", "a307ad344ef2", "a31ea1ccf24c", "a340f975cf3a",
  "a38fc0b27585", "a3beb0310066", "a49ac94ae9c3", "a4e90c255d09", "a502ccfa98d5", "a510e4a8bc23",
  "a512164311dc", "a5753ff60d29", "a5cc9de4ae25", "a63dbda1d225", "a64307074140", "a6b020d25b73",
  "a6bfb5055262", "a6d57aaf4795", "a7322d578017", "a794f4cb1bf5", "a7c91889cec0", "a85022d0be42",
  "a859d0fc1d90", "a8767ee09bd7", "a8bafe328382", "a902d9801fa6", "a90399ceb4e4", "a968ac271a9b",
  "a9e344540c08", "aa4eecce9824", "ab52bd513b44", "ab7725cff8dd", "abb5980c218c", "abf514c1b607",
  "ac48c934c9f0", "ac55d2372af3", "ac74741a9a1f", "aceb0d27cca5", "ad047d306d80", "adebb9dc93f3",
  "ae3b4225558a", "ae9baf1f331e", "aee32e5f59ce", "aeea394485c4", "af85bafac2fa", "afafd4fa7c63",
  "afc2dc1d82d2", "afc79183e7d4", "afd7925d0709", "afd7a9909a24", "b00b632ad432", "b01cfec8a0d1",
  "b08065bb6bf3", "b0a473ec0bcd", "b163433c5d5e", "b164f6241da2", "b1bf6d35352a", "b1c42450becd",
  "b1ee7abe4436", "b22013ebfd4b", "b22478996e84", "b28a023e8980", "b2b7a1f720d8", "b2d5cbcbbf9f",
  "b30624495787", "b318fc05fab5", "b3366ca7c0cd", "b34fafef9a2a", "b3718c765b9b", "b385f8ebd6da",
  "b39d61849b9a", "b3a49833cdcf", "b3bec8167130", "b40c29ab5f1f", "b433941230d5", "b495c0fb37f0",
  "b497e2ec6f1d", "b4c01dec300a", "b4d366567488", "b514faf6556f", "b53c5731149c", "b54bcf7118dd",
  "b631153981f0", "b6314dd2e573", "b63f790b106a", "b64d7f923ca3", "b69587278b30", "b6d295bae546",
  "b7a002bf169e", "b7a17cc56b1d", "b7df376a07d9", "b85d3381ef94", "b86c7c59565d", "b8b334952464",
  "b8fc0735ca4e", "b8ffb08908dc", "b918bc30bf66", "b93aeb06e911", "b9525537d631", "b958f4794898",
  "b9865198db77", "b9c3862abe2e", "ba28bdbd8ddf", "ba63078d201a", "ba6b1a2502c9", "ba962064daf2",
  "babb8eb9285f", "bac206fcebca", "baf660deaffb", "bb6158067d76", "bb7b8097cf95", "bbe19daedbad",
  "bc5fdeabc158", "bc6c89500fef", "bc77927b3b60", "bca398138474", "bd0e3592dce2", "bd31fde37339",
  "bd4f165509d9", "bd62024d55fd", "bd7ebaefa745", "bd8e15365c45", "bda524d5e4c7", "be1054297998",
  "be1ec56d66a3", "be5fcaf56b75", "beadedd7a38f", "bec3ba489471", "bec4c0f12198", "bece65a96cd5",
  "bed61dc85627", "bf7882d9067b", "bf8605e222c3", "bf9a486a86b2", "bfd8d2451b81", "c00f79298c5a",
  "c00fd3d57143", "c015fc5f96b2", "c03ce4c1aef3", "c05c499f3479", "c15853f50c7d", "c180af21a869",
  "c2466e0ef458", "c2b136d2addb", "c2c70b5299bc", "c30201e3be1e", "c319150f0de8", "c34b4ccf81f7",
  "c38f3dd6d3e2", "c46e6dc04d20", "c473785be330", "c4989f167dd0", "c4bcb8d3f3bc", "c4d649af1776",
  "c4e3d29633e2", "c4eb398042de", "c52bacbb16be", "c55e507b657d", "c5812d25587a", "c593cdba1c80",
  "c59835c4a5a1", "c59f9bea5237", "c6192e5c7c92", "c686c0e09036", "c691906c90e1", "c6e8e98abf10",
  "c7d0697b4d54", "c7d37cd689e6", "c831b00a096d", "c8823d61dee7", "c88f564f63f9", "c898db77dd47",
  "c916828c2ace", "c978603a4f27", "c997fda98d67", "ca095a6988ae", "caadaf3f0e41", "cab3603a2b6c",
  "cab85f6c4084", "cad85ee6d5ec", "cb748d9207b3", "cb82e74c9e00", "cbb8411c71d9", "cc14c907304b",
  "cccb92d8466e", "cd315b70a7ff", "cdbaeb03e35c", "ce1b000b404c", "ce350fdeb1eb", "ce417875a41d",
  "ce5f5b8990ce", "ce92d9b23038", "ceb198ca798f", "cec0b430c8bb", "cef364ecb98a", "cfb90c807ad4",
  "d0829db718e6", "d08635b4ab27", "d0af1aaab6b8", "d0bae659bd08", "d0d254f181d9", "d0dca89057b6",
  "d1ce72a8f1e1", "d20a213ab420", "d277fc9391a7", "d2bd311d8cea", "d2fdec1cafe5", "d324d2f4739c",
  "d3622c87245b", "d3760c6756b5", "d390114aed03", "d3d35ee2c353", "d3e6ad528010", "d4a06f28fdf0",
  "d4a39c81f342", "d4d45e19c469", "d50ba17064e2", "d50f1ae6bae9", "d547de1d13cb", "d586e0da3494",
  "d615e8a0d6b4", "d61f997d24cc", "d63fde3435de", "d64aac66324a", "d6f63fba0d6a", "d73a365afb36",
  "d7c5120634e4", "d7e0b6e6f0d7", "d84affcc334a", "d86bd9b08828", "d879ddfd19db", "d881e8e391fd",
  "d89b1c2ad883", "d8a4fcc9174f", "d9078a4b5db8", "d9ad6c4d2f1f", "d9ba436211a3", "d9f1fde12ebb",
  "d9ff4ab6100d", "dad53f0be250", "db009ccb5af5", "db3d0aee0f1f", "db90f5246442", "db9e266d5479",
  "dbed26a7d51d", "dc079fd2e22f", "dc65cb644333", "dd13dc50f2de", "dd1a8ef86438", "dd1b5d33668f",
  "dd35a7c3e78f", "dd394e1918a1", "dd74b3a093f4", "dd7fbb485e85", "dd89f9fb95e1", "dddfa9e36fa8",
  "ddf227030346", "de0081d9bf08", "de0e6615f4e2", "de6302a4b302", "de88da66e40d", "de9bf817aa12",
  "dec126ebce45", "dee2ae0fe93c", "df07d44249ef", "df40fb988ae2", "df9add53612b", "e02ac0fb329b",
  "e06c96245340", "e09b49a3751d", "e0dbc9f57eba", "e104d343ad84", "e1710434913e", "e18d6a014863",
  "e1cb364e4525", "e1efaddffe24", "e1f4068faffc", "e21a6c3dabe9", "e22570dbb019", "e235e92c52da",
  "e24381763d71", "e272efc162c8", "e29f778eba14", "e2a8d967b8f9", "e2ced98a6d3c", "e2e7b45891e9",
  "e313ec9e3520", "e373368f8084", "e4a5369dee2f", "e4f922a53fcd", "e51a90bfb0dc", "e5ab06f40d0d",
  "e6336a75f9b9", "e63953cb5d7d", "e63dcf365f47", "e66761ac154a", "e751b9233b58", "e75bd1ca7492",
  "e7a2c53182fa", "e7b96460d33d", "e7c57b73f4cc", "e7d0eba934eb", "e7e0c31486d1", "e83a6419f417",
  "e8ffbf4db2d5", "e921ccc6ded4", "e94eec4e3e6b", "e9b69f7d4b44", "e9fe22d6c8ae", "ead96f6b1983",
  "eafc6a0a1c27", "eb24f64904fe", "eb63a7d91d02", "eb6e7c51cb7c", "eb86b537bea4", "eba2794738b1",
  "ebc283bd0451", "ebfd2f445654", "ec1e3ae8b3c0", "ec43c22accd5", "ec71f1f20574", "eca735946d79",
  "ecf48da7fd03", "edc2d9b72546", "ee0546e93ada", "ee1174ec5e3e", "ee1c4b88eba3", "ee2ac4495bbf",
  "ee41d448f5f6", "ee8c68493be8", "ee9138f6aafb", "eeaabbb0dde6", "ef0181b6eaec", "ef3505cad548",
  "ef3d5106db11", "ef47f3b27067", "ef8aa2ba957c", "efbc77e8769c", "efce407da382", "efd125ebfdcb",
  "f02c16ab546a", "f0701cdc9547", "f0af98efcf60", "f170241e5345", "f1b41a51f285", "f1b547600608",
  "f1cddab7c3ae", "f234b1c5ec7d", "f269850d3e0d", "f26ec8288c1f", "f28a54ca5f04", "f2b554f17efc",
  "f2b90654c798", "f2f8ebb5ad91", "f323e48c69e6", "f33f1fa241d7", "f34dc323f4c1", "f37d1e9332b5",
  "f3b3994e3402", "f3b3d6eff427", "f3b7f6e7adfe", "f3cd38ac23b7", "f4254f4dbcec", "f42a49d1e1e6",
  "f4483b853d0f", "f48bb8f0553d", "f4c6107083ee", "f4ca7a7d81b8", "f4dcfdcd6ac9", "f5986bd3a596",
  "f5dbc60023aa", "f633e29fc989", "f6410b268710", "f69735ea7e02", "f6facd0f94d4", "f767e9a566d5",
  "f78bac5e7f3f", "f79eb4ee7c7a", "f7a32a448f3c", "f7bb3c4cc429", "f7e951976ebb", "f8356fccc8d0",
  "f863535e5d75", "f895596dd25b", "f8b4bc330c27", "f91162c05f2c", "f93d8682a62c", "fa4566e13c1c",
  "faf3fc60861e", "fc267ebd2696", "fc3db64d9c9c", "fc700e8e66e0", "fc8dad83444b", "fd3e697324fb",
  "fd48ae99e332", "fd6de70b5d53", "fd8d93bf29e4", "fdb842c32165", "fe05d7d88da3", "fe3d1c77ff5e",
  "fea2779b177d", "fed070e6ff9c", "fedac9a3c9aa", "ff1447285eb6", "ff6b15534dfa", "ffad9e90a63f",
];
const SHIPPED_STYLE_HASHES = [
  "67cccbb2f94703307a50241eba151f3ca893610dec1420f5937d89d883379ae7", // .claude/output-styles/simple-english.md
  "87c998a7415c6e7f6104ac5c306833bea153d98c0ce86fe8eefc50309a479a0e", // .claude/output-styles/simple-english.md
];
// Each file of each skill folder of each version, as the first 12 hex digits of its sha256.
const SHIPPED_SKILL_FILES = new Set([
  "01a31683ac67", "02cb1b64b1ff", "02f08897e4aa", "03b6700cf10e", "03ed3a126f4a", "04224240fae9",
  "046b4bd69a6a", "05d3653065ca", "065625e03d08", "06e3d0a6f3e9", "07a726d3f66d", "07b0534b579c",
  "0805baf6623c", "0810080788be", "0874890cd0f1", "08f18652938e", "09720c455076", "09bfe3619e96",
  "0a267edd483e", "0aa61c7a7936", "0c4d8f2576dc", "0c5e55c0992d", "0d542e0c8804", "0d56d0088c7f",
  "0d6363e62136", "0db92e69da50", "0e0a054840cd", "0f319a2d2cb3", "0fc3b1416907", "107ef2245c8b",
  "10ed33bf340d", "112da3383243", "11ded47c9ce4", "12f7ec21a574", "130a0298371e", "13e26ba98361",
  "1411d7df7d99", "145cccee75b2", "1498815fc390", "14c7d2241281", "14f1e812bff1", "153936d4487f",
  "15c9055c00d7", "1608ea77fbb6", "17b4fc4f78ef", "17d689ab70e8", "18160a0138c7", "1861a1aab062",
  "18975ae41e73", "18fd6b0c9de5", "197992c755dd", "1a21370da52e", "1ab606b3e452", "1ae0aa3ec245",
  "1b21638f0fd2", "1b3116585d80", "1c6cf66f6627", "1cacd144f333", "1d085fd205c5", "1dcf65831760",
  "1dd71471a341", "1ddd7028b19d", "1f27be8b80e9", "1f99fc001f88", "20430879017a", "2056e99dcb22",
  "2091ae71f7ce", "210c730e815b", "210eaecc0536", "2197326faff4", "21a74ee29263", "21dc1125905f",
  "21e4cd4940cf", "21e78c8a77ba", "21ed7c99fb11", "22ebec5ac4e9", "2317c6b61a0b", "24a42d2b770a",
  "24ee4d7f72b2", "250ae03c7b01", "25134019649f", "256f5425b602", "257b85f668db", "261671ea41ed",
  "265eea6c1b35", "26da0169afe1", "2793b68cd67f", "27f7b079b531", "27fb81d27731", "285fec5c1671",
  "29044a3df659", "2aa2836c5c1e", "2ac7dcee52aa", "2b4bdd84dee6", "2b844b74f3f8", "2baad60cdb25",
  "2c5860e24c60", "2cdb900b74f5", "2e47b8a86a68", "2e7ff5e5bf31", "2e84084a30c5", "2eb2259b9530",
  "2efa772709b7", "2f783f62a622", "2fc3597707d8", "3025b10f3f29", "303e1ac457e7", "3138cd268dd7",
  "321944d20912", "3234f201ab18", "339c6c8d94a1", "33adc1f7a3a2", "33da4f9bb104", "33f044030d20",
  "34069b2ed374", "3479ba24987c", "34ce566c5a05", "350fa9c6f4cb", "3556dc8beef5", "357b19acc7ef",
  "35f1799c69a7", "362190c7d3f4", "363003cd9927", "36968cab7259", "37add1b25606", "37defe4f29d1",
  "38347be136da", "3869418a784e", "3887012b41cc", "389b5c2c6a96", "389ecf2dcaf8", "38a5cfcb5033",
  "38e7de4049f3", "39006087d565", "397b81639710", "3a78f13dd4ad", "3b5c586c356d", "3c3cd7ce5e31",
  "3c4e1b15717a", "3d2a723589f9", "3d7eb6f9c1f2", "3db1f710b0d6", "3dc1d38a2d1f", "3dcde0d10ba7",
  "3e571688efa2", "3edbdf9889c9", "3f26a342c4de", "3f3e54cae72b", "401f65d709ce", "40c87038b5f7",
  "41434abb14bd", "428f7e481788", "43780abcf10a", "459206014ffb", "460429f1d0cf", "4610ff358be2",
  "4626652d47fc", "4753dc17755c", "47e6b148b606", "47edbdfaf270", "48b1b024c2c2", "48e0d02a8a01",
  "494426367a30", "498e24fd2c27", "49a0f9d70480", "49c727db10a8", "49f073653ac3", "4a16fff7c261",
  "4a8678058c17", "4abcab5b8ee9", "4abe51a54188", "4b379aff87ce", "4b82bd146e1d", "4d16bbf46b97",
  "4d405a06b9f1", "4db83fa39ae6", "4e5d410349eb", "4e5edcb5ed08", "4e780c380249", "4e8bc700acb2",
  "4ea8e05d0f88", "4eb05b2c8948", "4f50a029521c", "4ff23f8943af", "50010db9e446", "501691487b4a",
  "505616ebf73d", "51319196939e", "51592b206ae9", "5213f799fe30", "52707e218c63", "528bba857b84",
  "52be6f5d9d6c", "530e0dec4408", "54a74498cf5f", "5520e97b177f", "55e690ab981e", "56283668947a",
  "56285b28b0ff", "5636d8347312", "56500b1f9d2f", "56682ea98d78", "567efd379af6", "56adecdc40af",
  "56eeabaa3f6d", "57b92682554b", "57da67f12c93", "58052394dde0", "581571c0e4ad", "58220fe7abc8",
  "587609a76b46", "5878eb11019b", "58f73473ab3a", "592277edb7fd", "59d788213014", "59fd621b7fb6",
  "5a0cf93f13f1", "5a175082e135", "5a35f7d8a2dd", "5a5760e23c48", "5ad8d9a00529", "5bc4c4181f16",
  "5c13360ee8fc", "5c7bf583c2aa", "5d55c96ae985", "5dac6a99cbc4", "5dcdf4e6693e", "607561090d61",
  "60790fbfe2fd", "60ee849849a7", "63c002257ee1", "63f2c07cc42b", "644457c4c4f7", "64802d14087f",
  "649456714a15", "64b40d73626b", "64cbea818db2", "656c0e16318b", "65e5d753ceb4", "6664fe3422ff",
  "667d87198dcd", "668cb10d0d75", "66b426f8b45f", "6736c4cf60a5", "67a39557950a", "67bf16323a5b",
  "67f3ac72d9f9", "68658cb949db", "6926fa9a882e", "695fde57b9b0", "6996198844d6", "69f75264b311",
  "6a729b362d2a", "6ae23a82f8d3", "6b23e44a5ace", "6c382f828375", "6d5feb22da4d", "6dbd73c12d61",
  "6ecc6b40ff82", "6ff0b3aafe00", "710c72eab7a1", "710d78cb5190", "71a592003a99", "71be31e1c44c",
  "7293a994851b", "729b2d477965", "72c1fc7b14ac", "72dfec68faf7", "72e73c57d79e", "72f8e981520f",
  "7322cf8dda42", "73d3d76667f7", "7539325c705c", "75a9acc8a6b9", "761a40b9de8d", "7759deb0302d",
  "77be96ba858b", "781677a0319a", "78288242aae2", "78710487fa9c", "7a52dd7a94ee", "7a8ea193e6c5",
  "7abc28f3d304", "7b04f16b6e4c", "7b55cdd6eda6", "7bc2f90135c7", "7bdf487f45a0", "7d6a76274607",
  "7e6327a75ce8", "7e7469ca1b7e", "7ecc07226fa9", "803be126a508", "80ac9cbcef10", "81b541672293",
  "81df45f83b1b", "83371582d4b5", "833f8ba49193", "835f19a0a381", "843db9b10fea", "843e8ce38ae8",
  "850b018a6b22", "853ab37e23b7", "85aebe12fcb6", "85e8d154751d", "85e947d8461e", "861709bcc4e7",
  "8638974ced71", "8671a9627eb2", "868d96f850ef", "86a826dcbc9f", "872abbfd1450", "87e14749104b",
  "88016418b43b", "88b3308be536", "88cfa5d4d962", "89ed0d9a8802", "89f39a50d0b2", "8a3a2d301bb2",
  "8ab1d4a4d16e", "8adcfcc020a3", "8b22f719f28b", "8b6aa55b3255", "8bb429d14c0e", "8bbf4bb01717",
  "8be7197e4b7c", "8c438acaf113", "8ccbf9209977", "8ce89cd81de5", "8ce8be46653f", "8daab3852907",
  "8db4a13a428c", "8dd024f6a380", "8f2a8870df26", "8f2c1eee6abe", "8f367433afe7", "8f9425969670",
  "9057c207550f", "905e318d3664", "91e65bc7ebba", "9205e222bc65", "9216714f5560", "923062ddfd0e",
  "927c5bb0ba9c", "9288b1ff7258", "93167cd0e38a", "93366c6d6b51", "9360752370da", "937756b4bab7",
  "93d9bf9d9e62", "93f54f13767b", "94309ecd136d", "945d8d523ee7", "94d2373c08f5", "95afe21035cb",
  "95c5aa0f8e23", "962b1e0c01e4", "96aef9d20c46", "96bea201747c", "98244db22d90", "98b556120a80",
  "98be6f543dfd", "98de7e524fa6", "9a3854be402a", "9a506816d87e", "9a5e6d6e6d5a", "9abcc58e651d",
  "9ad0a871f866", "9b09e6c8ed7d", "9b1795fb8bd2", "9b25db8150a8", "9b7f7a47d81c", "9ba4d6f4722b",
  "9c403c75eef7", "9c757a09bc03", "9cb80c3c3068", "9cfaa988c957", "9d4c5c53d8f1", "9d5049c7a7ce",
  "9daafe59171e", "9deed4cb455b", "9e980862b513", "9ed569418edc", "9fa9e5cd55b0", "9fbc1793b63f",
  "a028c1d36163", "a0be737841d8", "a0c4f4739e1a", "a1049663d7ed", "a129c60e4874", "a13e82d8e3eb",
  "a146842ed93c", "a276d8709676", "a3b871663906", "a400b0385c11", "a429d52d537b", "a55f016c046c",
  "a569989e6a3d", "a5702d46b5a1", "a5703f1a6ed0", "a5dd4f0555a7", "a6282b247486", "a6abb64251f7",
  "a74a2a6146c3", "a7b7730ed04d", "a836d0768014", "a93cdb67d287", "a96830620f51", "a9a9f6455d97",
  "a9d2203acd45", "aa1a42ab6dde", "aa1e6dfab074", "aa45ef69db47", "aa4defe80e6d", "aa975f5c9710",
  "ab42e1073860", "abb7e697bc35", "ac9621c65f00", "acbbc222a4f1", "acbeecbcbf65", "accd7fc589ad",
  "ad0470a25f60", "ad80a650ea14", "ae0cb018f48a", "ae3624502620", "ae80df8da7e0", "af8ca9fd3796",
  "b07cc0399582", "b090ad1be7ad", "b0ad24ef9ee2", "b101e851252a", "b1a14945fd70", "b29fb89922f9",
  "b2b3fd7c58c6", "b2b824a1d5aa", "b2f9d3efc041", "b3142cf1b0aa", "b4caad0b50ca", "b52b518968e6",
  "b59910d37cce", "b61ef403cc45", "b6aab09860db", "b6f62a929dbd", "b70d71e24e40", "b74ffc15b537",
  "b7790538c333", "b7c552a884f6", "b7c8b7371f42", "b86e206f8c72", "b86f6d98fc99", "b8a615c3ec53",
  "b946fa87e143", "b96a97c869cb", "b9969c011688", "b9f359aa2ba9", "ba070404e3f6", "ba0b853771cb",
  "ba6dae79b058", "ba8905ab865f", "bac1f91cee19", "baead405a85b", "bb3666588912", "bbcc356c0af3",
  "bbfb8f7c359c", "bc67b2ddba37", "bce84c2c3c31", "bcfc7105f40d", "bcfeac70dae3", "bd217b7bc011",
  "bd5f232b5485", "becdf4bcde17", "bf10c6d4d531", "bf4606970333", "bf8a03ee1541", "bffa706b760c",
  "c05f1e85b890", "c061e39c3e0f", "c0a7b87f47c8", "c0eb0f55399b", "c1868455fab3", "c241cf084a04",
  "c261c03a7ae1", "c27bef59d463", "c2b7c71b8436", "c2c4c8d559af", "c397d1132329", "c3b3e7d3e1b3",
  "c3ff29662f9f", "c4f31e68acdb", "c5b04daf23d1", "c5b4bbe5f58e", "c61e72b00bfb", "c6498edd9d34",
  "c64e83199f03", "c655977dc2ec", "c65c367c776b", "c68bc6f57b0a", "c6dcbeed7f13", "c7507868bf47",
  "c868d9f84181", "c8a60eeaf521", "c8ed9f50f1c6", "c95da2868f39", "c99d940b0ccd", "ca3fb8c09fec",
  "caaf8b8de168", "cc3cd9700d63", "cc5c48888810", "cc66ed229d89", "ccd0c3c3a932", "cd6dba9a9961",
  "cde5678572f2", "ce15fee18ae5", "ce987f6cf797", "ceddbcf4515c", "cf32c660c336", "cf3636761d8a",
  "cfc7749b96f6", "d05c001ea9d7", "d08a2652ac14", "d0a744c71dd5", "d1172df11f68", "d122a064465c",
  "d1b7bd13ca71", "d1fbd55074ab", "d2595ceeb3b9", "d26a8241f999", "d2fc76f40ecc", "d3197faf96bc",
  "d47b12e263ad", "d47edf03d1a5", "d56f58f7aad5", "d5723941f34e", "d5bfbd2ef51f", "d64b9282b956",
  "d69febc4ff02", "d85a316324bc", "d93db82165a1", "d9bbd42c311e", "da7851d2c89a", "daa421558b66",
  "dac5d53f88f2", "db143b969b45", "dbf69e95e79c", "dce4b08ee7ac", "de4ee1bf5152", "de6975316107",
  "df4f820d4c63", "df90dba20b66", "e042339a54d4", "e0cdfeffc41a", "e18522629c6a", "e29ba7d9ba4a",
  "e300129cd44b", "e302d40542bc", "e3115b0fdfb3", "e34000ccdd5c", "e352480236d7", "e360557253c5",
  "e38d41eeada8", "e38f10edfaa6", "e39f980e026f", "e3aa10a437ed", "e3cc50387e95", "e426647b7b4c",
  "e433a8cb6dc5", "e488a113ac28", "e4e3356d4c81", "e514889a77d2", "e581c8501176", "e66ff635a488",
  "e6e6587b03fe", "e748d9f91d5b", "e76ee604d86a", "e7d56048a38d", "e7dda932da4b", "e80334592d38",
  "e821093e54db", "e91bece099b6", "e999335222a3", "ea0bb0d50cbc", "ea9dfb9576f5", "eacec7255276",
  "ecb863ecc449", "ede89555d9b0", "ee5060116dbf", "ef36efee235e", "efc7bdb0a7b3", "f028c53b6b31",
  "f1033e181845", "f1e273f56ce7", "f1e7c36b878f", "f227c1dad78d", "f33fd6db0cbd", "f38d676340dc",
  "f4869ebd81e1", "f59abb54e1cf", "f5a619b368f4", "f67c8827c460", "f71f31b1151d", "f7920a332106",
  "f80245be8e17", "f851af7a5d62", "f8fdd30f09fd", "f96bf8981c3c", "f98541b9fe5f", "faac631f5459",
  "fab12236ec60", "fafa84b8c3a6", "fb2dd2130b5b", "fbb775e4044e", "fbf4d70b0224", "fc264fcbd8b2",
  "fc5db396eb43", "fc7f003b05c6", "fc9fa661fd59", "fcda1b7963ce", "fe5c6a4e1d00", "fe89e2e071d7",
  "fe99260a03ca", "febd0aca9557", "fef9cc5ece0a", "ff3d52f2b1c1", "ff4e1134091a",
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
  `${HOME}/hooks/guard-engine.mjs`,
  `${HOME}/hooks/recovery-engine.mjs`,
  `${HOME}/hooks/stop-runner.mjs`,
  `${HOME}/hooks/claude.mjs`,
  `${HOME}/hooks/codex.mjs`,
  `${HOME}/hooks/codex-guard.mjs`,
  `${HOME}/hooks/codex-recovery.mjs`,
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
  // C044 removed frontend-design because it duplicates the global skill.
  "frontend-design": [
    "f5a619b368f45b47b2174fe279ccaddb2b79fcd83458f38aeb8b4a56ef5ad795",
    "60ee849849a7df5576df0c1bd47815ad3ede7d7eb8d2c710610eb688578dddc8",
    "1608ea77fbb6fc30d13a97d12cfa8ebf31358d40f0dd97beed24829d6b3f45dd",
    "0d542e0c8804e39aa7f37eb00da5a762149dc682d7829451287e11b938e94594",
  ],
  // Version 66 replaced custom grill, design-mock, and plan-review with verbatim upstream
  // skills (grilling, grill-me, impeccable, pm-skills) and direct `./factory review` (Plannotator).
  grill: [],
  "design-mock": [],
  "plan-review": [],
  // Version 69 took out grill-me: it was a second name for grilling.
  "grill-me": [
    "caaf8b8de1684f96e26b28f3c29189db5c89cce4b73e1c93d86164f66ef88637",
    "c061e39c3e0f9d865fb1b97556d485704af2a8a58f4b8221a8917a5c2074a32b",
  ],
  // F147 consolidated the 10 phuryn/pm-skills into product-discovery and spec.
  "create-prd": ["e3aa10a437ed7f748a957bd5d1eb06d8fa3f56dc728dcb93ce484387ecc3fa13"],
  "customer-journey-map": ["656c0e16318b3b24870065a8eabb8a116b72e47c167472836ce76ea97ec5c75e"],
  "identify-assumptions-existing": ["59d788213014552ac64f589c71ce82b135f9ef4b84fec457446ad90795fd439f"],
  "identify-assumptions-new": ["962b1e0c01e45ceb930e4d806c0ffb05e36cf25dcfef5497e7828d89d6ae474b"],
  "job-stories": ["69f75264b311418a1ebaf06c9872ed1271203cfc6316466fcb99cc948ade800b"],
  "opportunity-solution-tree": ["6b23e44a5ace86aa20d64cc130322265ace6a53a29831cc403b974098a379bcc"],
  "prioritize-assumptions": ["18160a0138c788790c9dd22995ffdcfac485c1f0599c170d8668678e59766073"],
  "prioritize-features": ["d05c001ea9d71ccf6aca975e0530a2a85545192b1eec9e06cc6d1339156c0f87"],
  "user-stories": ["8ce89cd81de5a3df7d504380d18c54cec6c59ccdb7fd18cbcb62b6b6183d0a55"],
  "value-proposition": ["b07cc0399582fc178be31b513b313d2420c7941dd568b52a0bf6cfb0ab6c4ec7"],
};
