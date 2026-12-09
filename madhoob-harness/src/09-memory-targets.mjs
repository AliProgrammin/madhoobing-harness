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

function slotOwner(flags, nameOverride, allowImplicit = false) {
  let session = flags.session ? safeSession(flags.session) : sessionIdentity();
  if (!session && allowImplicit) session = "session";
  if (!session) fail("no-session", "no session id: pass --session <id> or set FACTORY_SESSION", { command: "factory help slot" });
  const rawName = nameOverride !== undefined ? nameOverride : flags.as;
  const name = rawName === undefined ? "main" : oneLine(String(rawName), nameOverride !== undefined ? "--slot" : "--as").trim();
  if (!name) fail("bad-args", `${nameOverride !== undefined ? "--slot" : "--as"} needs a name`, { command: "factory help slot" });
  return { session, name };
}

function takeSlot(root, flags, nameOverride) {
  const { session, name } = slotOwner(flags, nameOverride, nameOverride !== undefined);
  beat(root, session);
  // One taker at a time on the machine: a dead slot handed back while two agents ask went to
  // both of them without it.
  return withDirLock(path.join(slotDir(), ".lock"), () => {
    const records = slotRecords();
    const held = records.find((r) => r.live && r.rec.root === root && r.rec.session === session && r.rec.name === name);
    if (held) return { slot: held.slot, name, again: true };
    const busy = new Set(records.filter((r) => r.live).map((r) => r.slot));
    let n = 1;
    while (busy.has(n)) n++;
    fs.writeFileSync(path.join(slotDir(), `${n}.json`), JSON.stringify({ root, session, name, since: new Date().toISOString() }));
    return { slot: n, name, again: false };
  });
}

function freeSlot(root, flags, nameOverride) {
  const { session, name } = slotOwner(flags, nameOverride, nameOverride !== undefined);
  const held = withDirLock(path.join(slotDir(), ".lock"), () => {
    const mine = slotRecords().filter((r) => r.rec && r.rec.root === root && r.rec.session === session && r.rec.name === name);
    for (const r of mine) fs.rmSync(r.file, { force: true });
    return mine;
  });
  return { freed: held.map((r) => r.slot), name };
}

const PARALLEL_RULES =
  "Rules: use slot ports, touch own files only, check worktree base, kill by PID only, never edit memory.md directly (use ./factory memory add).";

function cmdSlotTake(root, flags) {
  const { slot, name, again } = takeSlot(root, flags);
  if (again) return out({ status: "ok", command: "slot take", slot, name, again: true, rules: PARALLEL_RULES }, `slot ${slot} (${name}) - already yours\n  ${PARALLEL_RULES}`);
  out(
    { status: "ok", command: "slot take", slot, name, again: false, rules: PARALLEL_RULES },
    `slot ${slot} (${name})\n  Turn it into your ports and names with the rule in ${PATHS.home}project.md. Free it when the work ends: ${FACTORY} slot free${name === "main" ? "" : ` --as ${name}`}\n  ${PARALLEL_RULES}`,
  );
}

function cmdSlotFree(root, flags) {
  const { freed, name } = freeSlot(root, flags);
  out({ status: "ok", command: "slot free", freed, name }, freed.length ? `slot ${freed.join(", ")} (${name}) is free` : `no slot held as ${name}`);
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
// The kind of fact a line holds. An entry with no `Type:` line is a decision, so a file from
// before version 74 stays valid and its index does not change.
// F144: a record of a finished ticket and the result of a run live in the archive, not in the index.
const MEMORY_TYPES = ["correction", "preference", "decision", "rule", "pointer", "record", "run-result"];
// A line that no session opened for this many days is a candidate to leave.
const MEMORY_STALE_DAYS = 30;
// The limit warning names at most this many candidates.
const MEMORY_CANDIDATES = 5;
// Two titles are similar when they share at least this part of the main words of the shorter
// title, and at least 2 words (or all words, when a title has 1 main word).
const MEMORY_SIMILAR_SHARE = 0.6;
// The date each decision was last opened with `memory show`. It is in state/, which git does
// not track, so a read does not change a tracked file.
const memoryUseFile = (root) => path.join(root, PATHS.state, "memory-use.json");

/** The `Type:` and `Check again on:` lines that start the text of an entry. */
function memoryMeta(text) {
  const meta = { type: "decision", checkOn: null };
  for (const line of String(text).split("\n")) {
    const type = line.match(/^Type: ([a-z-]+)\s*$/);
    const check = line.match(/^Check again on: (\d{4}-\d{2}-\d{2})\s*$/);
    const archived = line.match(/^Archived: (\d{4}-\d{2}-\d{2})(?: - (.*))?$/);
    if (type && MEMORY_TYPES.includes(type[1])) meta.type = type[1];
    else if (check) meta.checkOn = check[1];
    else if (archived) Object.assign(meta, { archived: archived[1], archivedWhy: (archived[2] || "").trim() });
    else break;
  }
  return meta;
}

function memoryUseRead(root) {
  try {
    const data = JSON.parse(fs.readFileSync(memoryUseFile(root), "utf8"));
    return data && typeof data === "object" && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

/** Each live decision with its date of last use, and the two marks of `memory list`.
 *  A decision that no session opened counts from its own date. */
function memoryAges(root, entries) {
  const used = memoryUseRead(root);
  const now = today();
  const limit = new Date(Date.now() - MEMORY_STALE_DAYS * 86400000).toISOString().slice(0, 10);
  return entries.filter((e) => !memoryDead(e) && !e.archived).map((e) => {
    const opened = /^\d{4}-\d{2}-\d{2}$/.test(used[e.id] || "") ? used[e.id] : null;
    const lastUsed = opened && opened > e.date ? opened : e.date;
    return { id: e.id, date: e.date, title: e.title, type: e.type || "decision", checkOn: e.checkOn || null, lastUsed, stale: lastUsed <= limit, checkDue: Boolean(e.checkOn && e.checkOn <= now) };
  });
}

const memoryAgeMarks = (a) => [a.checkDue ? `check again: due ${a.checkOn}` : "", a.stale ? `not opened for ${MEMORY_STALE_DAYS} days, last use ${a.lastUsed}` : ""].filter(Boolean);

/** The lines that are candidates to leave: past the check date first, then not opened for 30
 *  days, the oldest first. The CLI only names them. A person or `memory retire` removes one. */
function memoryCandidates(root, entries) {
  const ages = memoryAges(root, entries);
  const due = ages.filter((a) => a.checkDue).sort((a, b) => a.checkOn.localeCompare(b.checkOn) || a.id.localeCompare(b.id));
  const stale = ages.filter((a) => a.stale && !a.checkDue).sort((a, b) => a.lastUsed.localeCompare(b.lastUsed) || a.id.localeCompare(b.id));
  return [...due, ...stale].slice(0, MEMORY_CANDIDATES).map((a) => ({ id: a.id, title: a.title, reason: a.checkDue ? `check date ${a.checkOn} passed` : `not opened since ${a.lastUsed}` }));
}

/** Live decisions with a title similar to `title`. No model: shared main words only. */
function memorySimilar(entries, title, skipId) {
  const words = decisionWords(title);
  if (!words.length) return [];
  return entries.filter((e) => !memoryDead(e) && e.id !== skipId).filter((e) => {
    const other = decisionWords(e.title);
    const have = new Set(other);
    const shared = words.filter((w) => wordForms(w).some((f) => have.has(f))).length;
    const smaller = Math.min(words.length, other.length);
    return smaller > 0 && shared >= Math.min(2, smaller) && shared / smaller >= MEMORY_SIMILAR_SHARE;
  });
}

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

/** Read per-decision files under .factory/memory/D###[-slug].md. Supports both
 *  `### D### - YYYY-MM-DD - Title` and YAML frontmatter `id/date/title`. */
function memoryReadDir(root) {
  const dir = path.join(root, PATHS.memoryDir);
  if (!fs.existsSync(dir)) return [];
  const found = [];
  for (const file of fs.readdirSync(dir).sort()) {
    if (!/^D\d{3,}(?:-.+)?\.md$/i.test(file)) continue;
    let text;
    try {
      text = fs.readFileSync(path.join(dir, file), "utf8").replace(/\r\n?/g, "\n");
    } catch (e) {
      if (e.code === "ENOENT") continue;
      throw e;
    }
    const parsed = memoryParseEntries(text);
    if (parsed.length) {
      found.push(...parsed.map((e) => Object.assign(e, { file })));
      continue;
    }
    const { data, body } = parseFrontmatter(text);
    const id = String(data.id || (file.match(/^(D\d{3,})/i) || [])[1] || "").toUpperCase();
    if (!/^D\d{3,}$/.test(id)) continue;
    const bodyText = body.trim();
    const mark = memoryMark(bodyText);
    found.push({
      id,
      date: String(data.date || today()).trim(),
      title: String(data.title || file.replace(/^D\d{3,}-?/i, "").replace(/\.md$/i, "").replace(/-/g, " ") || id).trim(),
      text: bodyText,
      ...memoryMeta(bodyText),
      supersededBy: mark.supersededBy,
      retired: mark.retired,
      file,
    });
  }
  return found;
}

/** Path of the per-decision file for `entry` under .factory/memory/. Reuses an existing file
 *  for the same id so supersede/retire update it in place without creating duplicates. */
function memoryEntryFile(root, entry) {
  const dir = path.join(root, PATHS.memoryDir);
  if (fs.existsSync(dir)) {
    const prefix = `${entry.id}-`.toUpperCase();
    const exact = `${entry.id}.md`.toUpperCase();
    const existing = fs.readdirSync(dir).find((f) => f.toUpperCase() === exact || f.toUpperCase().startsWith(prefix));
    if (existing) return path.join(dir, existing);
  }
  const s = slugify(entry.title) || "decision";
  return path.join(dir, `${entry.id}-${s}.md`);
}

function memoryWriteEntryFile(root, entry) {
  const file = memoryEntryFile(root, entry);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const content = memoryEntryLines(entry).join("\n").replace(/\n{3,}/g, "\n\n").replace(/\n*$/, "\n");
  fs.writeFileSync(file, content);
  return file;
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
  const dirEntries = memoryReadDir(root);
  const archive = path.join(root, PATHS.memoryArchive);
  const archived = fs.existsSync(archive) ? memoryParseEntries(fs.readFileSync(archive, "utf8").replace(/\r\n?/g, "\n")) : [];
  const entries = [];
  if (/^## Entries\s*$/m.test(head) || dirEntries.length) {
    const hasEntries = /^## Entries\s*$/m.test(head);
    const at = hasEntries ? head.search(/^## Entries\s*$/m) : head.length;
    const body = hasEntries ? head.slice(at).replace(/^## Entries[^\n]*\n?/, "") : "";
    // Text the file holds outside the parts this command writes is a person's, and stays
    // where it was: around the index, and above the first entry (audit C2).
    const first = body.search(/^### D\d{3,} - /m);
    const keep = { ...aroundIndex(head.slice(0, at)), lead: first === -1 ? body : body.slice(0, first) };
    const fromMd = memoryParseEntries(body);
    // Merge legacy memory.md entries and per-decision .factory/memory/D###-*.md files.
    // A per-decision file wins for its id unless the memory.md copy carries a dead marker.
    // F144 fix: 2 entries with one id are a duplicate. Nothing of either is lost: memory.md keeps
    // its own entries, a file is not read over them, and each write command refuses that id.
    const { here, duplicates } = memoryMerge(fromMd, dirEntries);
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
    return { shape: "new", entries, tail, keep, moved: here.filter(memoryDead).length, duplicates };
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
      current = { id: m[1], date: m[2], title: m[3].trim(), lines: [], rawTitle: m[3] };
      entries.push(current);
    } else if (current) current.lines.push(line);
  }
  for (const e of entries) {
    // The text letter for letter: only the blank lines that separate it from the headers go.
    // A write keeps it, and memory archive --auto moves an entry only when its title and this
    // text are identical to an older entry's. Neither is printed.
    const verbatim = e.lines.join("\n").replace(/^\n+|\n+$/g, "");
    Object.defineProperty(e, "verbatim", { value: verbatim, enumerable: false });
    Object.defineProperty(e, "exact", { value: `${e.rawTitle}\n${verbatim}`, enumerable: false });
    delete e.rawTitle;
    e.text = e.lines.join("\n").trim();
    Object.assign(e, memoryMeta(e.text));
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
  // The type is a suffix, and a decision has none: the id, the date and the title stay where
  // each reader of the index expects them, and an old file gives the same index.
  return entries.filter((e) => !memoryDead(e) && !e.archived).map((e) => `- ${e.id} ${e.date} - ${e.title}${e.type && e.type !== "decision" ? ` [${e.type}]` : ""}`);
}

function memoryWrite(root, entries, tail, keep = {}) {
  // F144: an id that 2 entries share is written by no command: its index lines and its entries
  // stay as they are in memory.md, or absent.
  const dup = memoryDupVerbatim(root);
  const byId = (a, b) => (a.match(/D\d+/) || [""])[0].localeCompare((b.match(/D\d+/) || [""])[0]);
  const own = entries.filter((e) => !dup.ids.has(e.id));
  const index = [...memoryIndexLines(own), ...dup.index].sort(byId);
  const blocks = [...own.filter((e) => !memoryDead(e) && !e.archived).map((e) => memoryEntryLines(e).join("\n")), ...dup.blocks].sort(byId);
  const kept = (text) => (text?.trim() ? [text.replace(/^\n+|\n+$/g, ""), ""] : []);
  const out = [
    keep.pre?.trim() ? keep.pre.replace(/\n*$/, "\n") : MEMORY_HEAD,
    "## Index",
    "",
    MEMORY_INDEX_NOTE,
    "",
    ...(index.length ? index : ["- (no decisions yet)"]),
    ...archiveIndexLine(own),
    "",
    ...kept(keep.post),
    "## Entries",
    "",
    ...kept(keep.lead),
    ...blocks.flatMap((b) => [b, ""]),
  ].join("\n");
  const file = path.join(root, PATHS.memory);
  const eol = ((fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "").match(/\r\n?|\n/) || ["\n"])[0];
  const text = out.replace(/\n{3,}/g, "\n\n").replace(/\n*$/, "\n") + (tail ? "\n" + tail.replace(/\n*$/, "\n") : "");
  // The archive first: a crash between the two writes leaves an entry in both files, never in
  // neither, and memoryRead keeps one copy.
  const dead = own.filter(memoryDead);
  const archive = path.join(root, PATHS.memoryArchive);
  if (dead.length || fs.existsSync(archive)) {
    const body = [MEMORY_ARCHIVE_HEAD, ...dead.flatMap(memoryEntryLines)].join("\n");
    fs.writeFileSync(archive, body.replace(/\n{3,}/g, "\n\n").replace(/\n*$/, "\n").replace(/\n/g, eol));
  }
  fs.writeFileSync(file, text.replace(/\n/g, eol));
  return index.length;
}

function memoryEntryLines(e) {
  // An entry as it was read, while no command changed its text: a space at a line end stays.
  const text = typeof e.verbatim === "string" && e.verbatim.trim() === e.text ? e.verbatim : e.text;
  return [`### ${e.id} - ${e.date} - ${e.title}`, "", text, ""];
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
  const typeFlag = flags.type === undefined ? null : String(flags.type).toLowerCase();
  if (typeFlag !== null && !MEMORY_TYPES.includes(typeFlag)) {
    fail("bad-args", `--type must be one of: ${MEMORY_TYPES.join(", ")}. It was ${JSON.stringify(flags.type)}.`, { command: "factory help memory" });
  }
  const checkOn = flags["check-on"] === undefined ? null : String(flags["check-on"]);
  const checkDate = checkOn !== null && /^\d{4}-\d{2}-\d{2}$/.test(checkOn) ? new Date(`${checkOn}T00:00:00Z`) : null;
  // 2026-02-30 parses as a date in March: the round trip refuses it.
  if (checkOn !== null && !(checkDate && !Number.isNaN(checkDate.getTime()) && checkDate.toISOString().slice(0, 10) === checkOn)) {
    fail("bad-args", `--check-on needs a date as YYYY-MM-DD. It was ${JSON.stringify(checkOn)}.`, { command: "factory help memory" });
  }
  // Read, change and write under the board lock: 8 parallel adds kept 5 without it (audit C1).
  withBoardLock(root, () => {
    const mem = memoryRequireNew(root);
    let old = null;
    if (supersedes) {
      refuseDuplicate(mem, supersedes);
      old = mem.entries.find((e) => e.id === supersedes);
      if (!old) fail("no-such-entry", `no memory entry ${supersedes}`, { command: "factory memory list" });
      if (old.supersededBy) fail("already-superseded", `${supersedes} was already superseded by ${old.supersededBy}`, { command: "factory memory list" });
      if (old.retired) fail("already-retired", `${supersedes} is retired`, { command: `factory memory show ${supersedes}` });
      // F144: an archived entry can be a record. Its new line names its own type: no type is carried over.
      if (old.archived && !typeFlag) fail("needs-type", `${supersedes} is in the archive. A new line for it names its type: --type rule|decision|preference|correction|pointer|record|run-result. A rule, a limit or a decision needs --type rule or --type decision.`);
    }
    const id = memoryNextId(mem.entries);
    // A new decision on the same topic keeps the type of the one it replaces.
    const type = typeFlag || (old ? old.type : null) || "decision";
    // F144: a record of a ticket or the result of a run goes to the archive at once.
    const shelved = ARCHIVE_TYPES.includes(type);
    const meta = [shelved ? `Archived: ${today()} - a ${type}, not a rule` : "", type !== "decision" ? `Type: ${type}` : "", checkOn ? `Check again on: ${checkOn}` : ""].filter(Boolean).join("\n");
    const said = rest.join(" ").trim();
    // Text of the user that starts as a meta line would change the type or the check date.
    if (/^(Type|Check again on|Archived): /.test(said)) {
      fail("bad-args", "the text starts with a `Type:` or `Check again on:` line. Use --type and --check-on, or reword that line.", { command: "factory help memory" });
    }
    const text = [meta, said, supersedes ? `Supersedes: ${supersedes}` : ""].filter(Boolean).join("\n\n");
    const mark = memoryMark(text);
    const similar = memorySimilar(mem.entries, title, supersedes);
    // A line that reads as a heading of this file would forge an entry or cut the file (CLI-M3).
    const heading = text.split("\n").find((l) => ENTRY_RE.test(l) || /^## (Index|Entries)\s*$/.test(l) || l.trim() === MEMORY_TRY);
    if (heading) {
      fail("bad-args", `the text has a line that reads as a heading of ${PATHS.memory}: ${JSON.stringify(heading)}. Reword or indent that line.`, { command: "factory help memory" });
    }
    if (mark.supersededBy || mark.retired) {
      fail("bad-args", "the text ends with a line that marks a decision as superseded or retired. Put that line elsewhere in the text.", { command: "factory help memory" });
    }
    const entry = { id, date: today(), title: title.trim(), text, type, checkOn, supersededBy: null, retired: false, ...(shelved ? { archived: today() } : {}) };
    mem.entries.push(entry);
    if (old) {
      old.supersededBy = id;
      old.text = `${old.text}\n\nSuperseded by: ${id}`.trim();
      if (fs.existsSync(path.join(root, PATHS.memoryDir))) {
        const oldFile = memoryEntryFile(root, old);
        if (fs.existsSync(oldFile)) memoryWriteEntryFile(root, old);
      }
    }
    const entryFileAbs = memoryWriteEntryFile(root, entry);
    const entryFileRel = path.relative(root, entryFileAbs).split(path.sep).join("/");
    const count = memoryWrite(root, mem.entries, mem.tail, mem.keep);
    const candidates = count >= MEMORY_INDEX_WARN ? memoryCandidates(root, mem.entries) : [];
    const warn = count >= MEMORY_INDEX_WARN ? memoryWarn(count, candidates) : null;
    const similarWarn = similar.length
      ? `a line with a similar title exists: ${similar.slice(0, 3).map((e) => `${e.id} "${e.title}"`).join(", ")}${similar.length > 3 ? `, and ${similar.length - 3} more` : ""}. ${id} is written. If it is the same fact, keep one: ${FACTORY} memory retire ${id} "same as ${similar[0].id}", or replace the old line with ${FACTORY} memory supersede ${similar[0].id}.`
      : null;
    // A decision such as "no GitHub Actions" leaves a CI ticket open unless somebody looks.
    const naming = ticketsNaming(root, decisionWords(title));
    const hint = `These open tickets name the same thing. Check each one against the decision before other work. Cancel or change the ones that the decision removes: ${FACTORY} ticket move <id> cancelled, with the reason in the ticket.`;
    const named = supersedes ? namingDecision(root, supersedes) : null;
    out(
      { status: "ok", command: supersedes ? "memory supersede" : "memory add", id, title: title.trim(), type, checkOn, archived: shelved, supersedes: supersedes || null, index: count, path: PATHS.memory, entryFile: entryFileRel, ...(warn ? { warning: warn, candidates } : {}),
        ...(named ? { naming: named.items, namingHint: named.hint } : {}),
        ...(similarWarn ? { similar: similar.map((e) => ({ id: e.id, title: e.title })), similarWarning: similarWarn } : {}),
        ...(naming.length ? { tickets: naming.map((t) => ({ item: t.id, status: t.status, title: t.title })), hint } : {}) },
      `${id}  ${title.trim()}${type !== "decision" ? ` [${type}]` : ""}${checkOn ? `\n  check again on ${checkOn}` : ""}${shelved ? `\n  This entry is in the archive, not in the index. A rule, a limit or a decision needs --type rule or --type decision.` : ""}${supersedes ? `\n  supersedes ${supersedes}, which leaves the index` : ""}\n  index: ${plural(count, "line")}` + (warn ? `\n  warning: ${warn}` : "") + (similarWarn ? `\n  warning: ${similarWarn}` : "") +
        (naming.length ? naming.map((t) => `\n  ${t.id.padEnd(6)} ${t.status.padEnd(12)} ${t.title}`).join("") + `\n  ${hint}` : "") + (named ? named.lines : ""),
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

/** F129: the open tickets and open questions whose text names a decision id, for supersede and
 *  retire. The CLI changes nothing: the agent cancels or updates each one. */
function namingDecision(root, id) {
  const re = new RegExp(`\\b${id}\\b`, "i");
  const tickets = readTickets(root).filter((t) => OPEN_STATUSES.includes(t.status) && re.test(fs.readFileSync(path.join(root, t.path), "utf8")));
  const questions = readQuestions(root).questions.filter((q) => (isOpen(q) || (q.parked && !q.answer && !q.cleared)) && re.test([q.text, q.context, q.default, ...(q.options || []), q.yes].join("\n")));
  const items = [...tickets.map((t) => ({ item: t.id, status: t.status, title: t.title })), ...questions.map((q) => ({ item: `Q${q.n}`, status: q.parked ? "parked" : "question", title: q.text }))];
  if (!items.length) return null;
  const hint = `These open tickets and questions name ${id}. Check each one against the change: cancel it or update it. Nothing changed by itself.`;
  return { items, hint, lines: items.map((x) => `\n  ${x.item.padEnd(6)} ${x.status.padEnd(12)} ${x.title}`).join("") + `\n  ${hint}` };
}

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

function memoryWarn(count, candidates = []) {
  const where = count >= MEMORY_INDEX_TARGET ? `the index has ${count} lines, at or above the target of ${MEMORY_INDEX_TARGET}` : `the index has ${count} lines; the target is ${MEMORY_INDEX_TARGET}`;
  // The CLI names candidates and removes nothing: a person or `memory retire` removes a line.
  const named = candidates.length ? ` Candidates to leave: ${candidates.map((c) => `${c.id} (${c.reason})`).join(", ")}. Open each one first. No command removes a line by itself.` : "";
  return `${where}. Remove decisions that are no longer true: ${FACTORY} memory retire <id> "<why>"${named}`;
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
    refuseDuplicate(mem, id);
    const e = mem.entries.find((x) => x.id === id);
    if (!e) fail("no-such-entry", `no memory entry ${id}`, { command: "factory memory list" });
    if (e.supersededBy) fail("already-superseded", `${id} was already superseded by ${e.supersededBy}`, { command: "factory memory list" });
    if (e.retired) fail("already-retired", `${id} is already retired`, { command: `factory memory show ${id}` });
    e.retired = true;
    e.text = `${e.text}\n\nRetired: ${today()} - ${why}`.trim();
    if (fs.existsSync(path.join(root, PATHS.memoryDir))) {
      const f = memoryEntryFile(root, e);
      if (fs.existsSync(f)) memoryWriteEntryFile(root, e);
    }
    const count = memoryWrite(root, mem.entries, mem.tail, mem.keep);
    const named = namingDecision(root, id);
    out(
      { status: "ok", command: "memory retire", id, why, index: count, path: PATHS.memoryArchive, ...(named ? { naming: named.items, namingHint: named.hint } : {}) },
      `${id} retired: it leaves the index and its text moves to ${PATHS.memoryArchive}\n  index: ${plural(count, "line")}` + (named ? named.lines : ""),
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
  // Record the date of use. A project that cannot be written still shows the entry.
  if (!memoryDead(e)) {
    try {
      const used = memoryUseRead(root);
      if (used[e.id] !== today()) {
        used[e.id] = today();
        fs.mkdirSync(path.dirname(memoryUseFile(root)), { recursive: true });
        fs.writeFileSync(memoryUseFile(root), JSON.stringify(used, null, 1) + "\n");
      }
    } catch {}
  }
  out({ status: "ok", command: "memory show", ...e, type: e.type || "decision", checkOn: e.checkOn || null, lastUsed: memoryDead(e) ? null : today() }, `${e.id} - ${e.date} - ${e.title}\n\n${e.text}`);
}

function cmdMemoryList(root) {
  const mem = memoryRequireNew(root);
  const ages = memoryAges(root, mem.entries);
  const lines = memoryIndexLines(mem.entries).map((line, i) => {
    const marks = memoryAgeMarks(ages[i]);
    return marks.length ? `${line}  (${marks.join("; ")})` : line;
  });
  const due = ages.filter((a) => a.checkDue).length;
  const stale = ages.filter((a) => a.stale).length;
  out(
    { status: "ok", command: "memory list", index: ages, duplicates: (mem.duplicates || []).map((d) => d.id), count: ages.length, target: MEMORY_INDEX_TARGET, entries: mem.entries.length, checkDue: due, stale },
    (mem.duplicates?.length ? `warning: duplicate ids, each the id of more than one entry: ${mem.duplicates.map((d) => d.id).join(", ")}. memory archive, restore, retire and supersede refuse them until one has a new id.\n` : "") +
    (ages.length ? lines.join("\n") : "(no decisions yet)") + `\n\n  ${ages.length} of a target of ${MEMORY_INDEX_TARGET} index lines, ${mem.entries.length} entries in all` +
      (due || stale ? `\n  ${due} past the check date, ${stale} not opened for ${MEMORY_STALE_DAYS} days. Open each one: ${FACTORY} memory show <id>. Retire the ones that are no longer true.` : ""),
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
/** A word that names a secret: the words after it in the same clause are values. */
const SECRET_WORD = /^(?:pass\w*|\w*password|passwd|pswd|pw|pwd|pin|token|tokens|\w*key|keys|secret|secrets|seed|code|codes|bearer|auth|authorization|cred|creds|credentials?|login|phrase|mnemonic|recovery|pat|otp|mfa|2fa|totp)$/i;

/** A plain word: letters only, shorter than 12. A plain word is hidden only near a secret word (B083). */
function plainWord(v) {
  return /^[A-Za-z][a-z]*$/.test(v) && v.length < 12;
}

function credentialValuesOf(text) {
  const values = [];
  const clean = (v) => v.replace(/^["'`(*]+|["'`.,;:)*]+$/g, "");
  const secret = (w) => w.split(/[-_]+/).some((part) => SECRET_WORD.test(part)) || SECRET_WORD.test(w.replace(/^-+/, ""));
  const words = (t) => t.split(/[\s/,|=:@"'`*]+/).map(clean).filter(Boolean);
  // A table row: its cells. The header is the row above |---|, and its secret words name
  // the columns that hold values. A table with no header holds values in each column.
  const cells = (l) => (/^\s*\|/.test(l || "") ? l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()) : null);
  const ruler = (r) => !!r && r.every((c) => /^:?-+:?$/.test(c));
  const lines = String(text).split(/\r?\n/);
  let fenced = false;
  let columns = null;
  for (const [i, line] of lines.entries()) {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced;
      continue;
    }
    const row = fenced ? null : cells(line);
    if (!row) columns = null;
    if (ruler(row)) continue;
    const isHeader = !!row && ruler(cells(lines[i + 1]));
    if (isHeader) columns = row.map((c) => words(c).some(secret));
    // Code, fenced or inline, is split at = : and @ too: a password sits inside a url there.
    const code = fenced ? [line.replace(/^[^=:]*[=:]/, "")] : [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    const parts = fenced ? [] : /^\s*\|/.test(line) ? line.split("|").slice(2) : [...line.matchAll(/[=:]\s*(.+)$/g)].map((m) => m[1]);
    const tokens = [...parts.flatMap((p) => p.split(/[\s/,|]+/)), ...code.flatMap((c) => c.split(/[\s/,|=:@]+/))];
    // Prose is not a secret (B083): a plain word counts only after a secret word in its clause,
    // as in "Password: swordfish (rotate monthly)". A word with a digit, a capital inside, a
    // symbol, or 12 letters or more always counts.
    // A line of parts with " / " between them, a value column of a table, and the password
    // of a url count whole.
    const near = new Set();
    const list = !row && /\s\/\s/.test(line);
    for (const clause of line.split(/\.\s|;|\s[-–—]\s/)) {
      const ws = words(clause);
      const at = ws.findIndex(secret);
      if (at >= 0) for (const w of ws.slice(at + 1)) near.add(w);
    }
    if (row && !isHeader) row.forEach((c, k) => { if (k > 0 && (!columns || columns[k])) words(c).forEach((w) => near.add(w)); });
    for (const m of line.matchAll(/:\/\/[^:\s/@]+:([^@\s]+)@/g)) near.add(clean(m[1]));
    // A short value counts whole, whatever its label: at most 3 words after the first or the
    // last : or =, in a table cell or a fenced line, and an inline code span of one word.
    const short = (v) => v.split(/[\s/]+/).filter(Boolean).length <= 3;
    const values3 = fenced
      ? [line.replace(/^[^=:]*[=:]/, "")]
      : row
        ? (isHeader ? [] : row.slice(1))
        : [line.match(/^[^=:]*[=:]\s*(.*)$/)?.[1], line.match(/[=:]\s*([^=:]*)$/)?.[1], ...[...line.matchAll(/`([^`\s]+)`/g)].map((m) => m[1])];
    for (const v of values3) if (v && short(v)) words(v).forEach((w) => near.add(w));
    values.push(...tokens.map(clean).filter((v) => v.length >= 6 && /[A-Za-z0-9]/.test(v) && (list || !plainWord(v) || near.has(v))));
    // A value of more words, as a passphrase, is hidden whole too.
    values.push(...[...parts, ...code].map((v) => clean(v.trim())).filter((v) => /\s/.test(v) && v.length >= 6));
  }
  return [...new Set(values)].sort((a, b) => b.length - a.length);
}

function credentialValues(root) {
  const file = path.join(root, PATHS.credentials);
  if (!fs.existsSync(file)) return [];
  return credentialValuesOf(fs.readFileSync(file, "utf8"));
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


// ─────────────────────────────────────────── a memory with 2 shelves (F144)

// The index holds what an agent must know in each session: rules, preferences and live decisions.
// The archive holds the record of what was done: an entry keeps its file in .factory/memory/,
// carries the line `Archived: <date>`, and leaves the index and the entries of memory.md. Nothing
// is deleted. `memory find` and `start` read both shelves.
const ARCHIVE_TYPES = ["record", "run-result"];
// memory archive <id> asks for --force "<why>" for these: they are what each session must read.
const INDEX_TYPES = ["rule", "preference", "correction"];
// The candidates that `memory archive --auto` lists for an agent to read, and never moves: a title
// that starts with a ticket or milestone id, and a run id with a result word.
const RECORD_TITLE = /^(?:[FBC]\d{3,}|M\d+)\b/;
const RUN_ID = /\b(?:run[\s#-]*\d+|(?:bench(?:mark)?|eval|test)\s+run)\b/i;
const RESULT_WORD = /\b(?:scored?|scores|passed|failed|minutes?|usd)\b/i;

/** Duplicate ids of the memory: the same id twice in memory.md, in 2 files, or in a file and in
 *  memory.md with another title. Each has its sources. Nothing of either is read over the other. */
function memoryMerge(fromMd, dirEntries) {
  const duplicates = new Map();
  const add = (id, source) => duplicates.set(id, [...new Set([...(duplicates.get(id) || []), source])]);
  const here = [...fromMd];
  const mdCount = new Map();
  for (const e of fromMd) mdCount.set(e.id, (mdCount.get(e.id) || 0) + 1);
  for (const [id, n] of mdCount) if (n > 1) add(id, `${PATHS.memory} (${n} entries)`);
  const byId = new Map();
  for (const e of dirEntries) byId.set(e.id, [...(byId.get(e.id) || []), e]);
  for (const [id, files] of byId) {
    const md = fromMd.filter((e) => e.id === id);
    const sameTitle = files.length === 1 && md.length === 1 && files[0].title === md[0].title;
    if (files.length === 1 && (md.length === 0 || sameTitle)) {
      const e = files[0];
      const at = here.findIndex((x) => x.id === id);
      // A per-decision file wins for its id unless the memory.md copy carries a dead marker.
      if (at < 0) here.push(e);
      else if (!memoryDead(here[at]) || memoryDead(e)) here[at] = e;
      continue;
    }
    for (const f of files) add(id, `${PATHS.memoryDir}${f.file}`);
    if (md.length) add(id, PATHS.memory);
    if (!md.length) here.push(files[0]);
  }
  return { here, duplicates: [...duplicates].map(([id, sources]) => ({ id, sources })) };
}

/** The ids that 2 entries share, with their index lines and entry blocks as memory.md holds them
 *  now, word for word. memoryWrite writes them back as they are, and writes no other version. */
function memoryDupVerbatim(root) {
  let mem;
  try {
    mem = memoryRead(root);
  } catch {
    return { ids: new Set(), index: [], blocks: [] };
  }
  const ids = new Set((mem.duplicates || []).map((d) => d.id));
  if (!ids.size) return { ids, index: [], blocks: [] };
  const file = path.join(root, PATHS.memory);
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/\r\n?/g, "\n") : "";
  const [head, ...rest] = text.split(/^## Entries[^\n]*\n/m);
  const index = (head.match(/^- D\d{3,} .*$/gm) || []).filter((l) => ids.has(l.match(/D\d{3,}/)[0]));
  const body = rest.join("").split(new RegExp(`^${MEMORY_TRY}\\s*$`, "m"))[0];
  const blocks = body.split(/^(?=### D\d{3,} - )/m).filter((b) => ids.has((b.match(/^### (D\d{3,}) - /) || [])[1])).map((b) => b.replace(/\n+$/, ""));
  return { ids, index, blocks };
}

/** A write command refuses an id that 2 entries share, and names both places. */
function refuseDuplicate(mem, id) {
  const d = (mem.duplicates || []).find((x) => x.id === String(id || "").toUpperCase());
  if (d) fail("duplicate-id", `${d.id} is the id of more than one entry: ${d.sources.join(" and ")}. Nothing changed. Give one of them a new id by hand first: a free id is ${memoryNextId(mem.entries)}.`);
}

/** The line at the end of the index that names the archive, or nothing. */
function archiveIndexLine(entries) {
  const n = entries.filter((e) => !memoryDead(e) && e.archived).length;
  return n ? ["", `Archive: ${plural(n, "entry", "entries")}. Find one with ${FACTORY} memory find <words>`] : [];
}

/** The text of an entry with or without the Archived line at its top. */
function shelve(e, why) {
  e.text = [`Archived: ${today()}${why ? ` - ${why}` : ""}`, e.text].filter(Boolean).join("\n");
  e.archived = today();
}
function unshelve(e) {
  e.text = e.text.split("\n").filter((l, i, all) => !(/^Archived: \d{4}-\d{2}-\d{2}/.test(l) && all.slice(0, i).every((x) => /^(Type|Check again on|Archived): /.test(x)))).join("\n").replace(/^\n+/, "");
  delete e.archived;
}

/** What `memory archive --auto` does with each live entry of the index. It moves only an exact
 *  copy: an entry whose title and text are byte-equal to an older entry's (the newer id moves, the
 *  older stays). It guesses nothing else: an entry that looks like a record or a run result goes
 *  to the list "An agent must read each of these". An id of 2 entries is listed and not touched. */
function autoPlan(mem) {
  const dupIds = new Set((mem.duplicates || []).map((d) => d.id));
  // The id number decides which entry is older: D998 comes before D1000.
  const num = (e) => Number(e.id.slice(1));
  const live = mem.entries.filter((e) => !memoryDead(e) && !e.archived).sort((a, b) => num(a) - num(b));
  // Identical letter for letter, with no trim: a space or a blank line more is another entry.
  const full = (e) => e.exact ?? `${e.title}\n${e.text}`;
  const plan = { move: [], read: [], duplicate: [], keep: [] };
  for (const e of live) {
    const older = live.find((o) => num(o) < num(e) && !dupIds.has(o.id) && full(o) === full(e));
    if (dupIds.has(e.id)) plan.duplicate.push(e);
    else if (older) plan.move.push({ e, why: `an exact copy of ${older.id}` });
    else if (ARCHIVE_TYPES.includes(e.type) || RECORD_TITLE.test(e.title) || (RUN_ID.test(e.title) && RESULT_WORD.test(full(e)))) plan.read.push(e);
    else plan.keep.push(e);
  }
  return plan;
}

/** The entries that `memory archive --auto` moves. */
const autoMoves = (mem) => autoPlan(mem).move.map((m) => m.e);

function readMemoryEntry(root, id) {
  const mem = memoryRequireNew(root);
  refuseDuplicate(mem, id);
  const e = mem.entries.find((x) => x.id === String(id || "").toUpperCase());
  if (!e) fail("no-such-entry", `no memory entry ${id || "(none given)"}`, { command: "factory memory list" });
  return { mem, e };
}

/** factory memory archive <id> ["<why>"] | --auto [--dry-run] */
function cmdMemoryArchive(root, positional, flags) {
  if (flags.auto) return memoryArchiveAuto(root, Boolean(flags["dry-run"]));
  const [id, ...rest] = positional;
  if (!id) fail("bad-args", `${FACTORY} memory archive <id> ["<why>"]   # or --auto [--dry-run]`, { command: "factory help memory" });
  const why = oneLine(rest.join(" "), "the reason").replace(/\s+/g, " ").trim();
  withBoardLock(root, () => {
    const { mem, e } = readMemoryEntry(root, id);
    if (memoryDead(e)) fail("not-live", `${e.id} is ${e.retired ? "retired" : "superseded"}: it is not in the index`);
    if (e.archived) fail("already-archived", `${e.id} is in the archive since ${e.archived}`, { command: `${FACTORY} memory restore ${e.id}` });
    // A rule, a preference or a correction is what each session must read: it leaves the index
    // only with a reason, which the entry keeps.
    const force = typeof flags.force === "string" ? oneLine(flags.force, "--force").replace(/\s+/g, " ").trim() : "";
    if (INDEX_TYPES.includes(e.type) && !force) {
      fail("index-type", `${e.id} is a ${e.type}: each session reads it in the index. To move it anyway, say why: ${FACTORY} memory archive ${e.id} --force "<why it no longer needs the index>"`);
    }
    shelve(e, [why, force ? `a ${e.type}, moved with the reason: ${force}` : ""].filter(Boolean).join("; "));
    // The file first: the entry leaves memory.md only when its file holds it.
    memoryWriteEntryFile(root, e);
    const count = memoryWrite(root, mem.entries, mem.tail, mem.keep);
    out({ status: "ok", command: "memory archive", id: e.id, why: why || null, index: count }, `${e.id} is in the archive: it left the index, and its file stays. ${FACTORY} memory restore ${e.id} brings it back.\n  index: ${plural(count, "line")}`);
  });
}

/** factory memory restore <id> */
function cmdMemoryRestore(root, positional) {
  const [id] = positional;
  if (!id) fail("bad-args", `${FACTORY} memory restore <id>`, { command: "factory help memory" });
  withBoardLock(root, () => {
    const { mem, e } = readMemoryEntry(root, id);
    if (!e.archived) fail("not-archived", `${e.id} is not in the archive`);
    unshelve(e);
    memoryWriteEntryFile(root, e);
    const count = memoryWrite(root, mem.entries, mem.tail, mem.keep);
    out({ status: "ok", command: "memory restore", id: e.id, index: count }, `${e.id} is back in the index.\n  index: ${plural(count, "line")}`);
  });
}

function memoryArchiveAuto(root, dry) {
  withBoardLock(root, () => {
    const mem = memoryRequireNew(root);
    const plan = autoPlan(mem);
    let list = null;
    if (!dry) {
      for (const { e, why } of plan.move) {
        shelve(e, `${why}, moved by memory archive --auto`);
        memoryWriteEntryFile(root, e);
      }
      if (plan.move.length) memoryWrite(root, mem.entries, mem.tail, mem.keep);
      if (plan.move.length || plan.read.length || plan.duplicate.length) {
        list = `${PATHS.artifacts}memory-archive-${today()}.md`;
        const file = path.join(root, list);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        const lines = [
          `## memory archive --auto, ${new Date().toISOString()}`,
          "",
          "Moved to the archive. Each line names the command that undoes the move.",
          "",
          ...(plan.move.length ? plan.move.map(({ e, why }) => `- ${e.id} ${e.title} (${why}) - undo: ./factory memory restore ${e.id}`) : ["- none"]),
          "",
          "An agent must read each of these: each looks like a record of a ticket or the result of a run, and can hold a live decision. Move it, or keep it.",
          "",
          ...(plan.read.length ? plan.read.map((e) => `- ${e.id} ${e.title} - move: ./factory memory archive ${e.id} "<why>", or keep it`) : ["- none"]),
          "",
          "Duplicate ids: two entries have one id. Give one of them a new id by hand. No command changes them before that.",
          "",
          ...(plan.duplicate.length ? [...new Set(plan.duplicate.map((e) => e.id))].map((id) => `- ${id}: ${mem.duplicates.find((d) => d.id === id).sources.join(" and ")}`) : ["- none"]),
          "",
        ];
        fs.appendFileSync(file, (fs.existsSync(file) ? "\n" : `# Memory sorted on ${today()}\n\n`) + lines.join("\n"));
      }
    }
    const index = memoryIndexLines(mem.entries).length;
    const dupIds = [...new Set(plan.duplicate.map((e) => e.id))];
    out(
      { status: "ok", command: "memory archive --auto", dryRun: dry, moved: plan.move.map(({ e, why }) => ({ id: e.id, title: e.title, why })), toRead: plan.read.map((e) => ({ id: e.id, title: e.title })), duplicates: dupIds, kept: plan.keep.length, index, ...(list ? { list } : {}) },
      `${dry ? "memory archive --auto would move" : "memory archive --auto moved"} ${plural(plan.move.length, "entry", "entries")} to the archive: ${plan.move.length ? plan.move.map(({ e }) => e.id).join(", ") : "none"}` +
        `\n  ${plural(plan.read.length, "entry", "entries")} that look like records or run results: an agent must read each one, and move it with ${FACTORY} memory archive <id> "<why>", or keep it` +
        (dupIds.length ? `\n  duplicate ids, not changed: ${dupIds.join(", ")}` : "") +
        `\n  ${plural(plan.keep.length, "entry", "entries")} ${plan.keep.length === 1 ? "stays" : "stay"} in the index. --auto moves exact copies only and lists candidates` +
        (list ? `\n  the list, with the undo command for each move and the entries to read: ${list}` : "") +
        `\n  index: ${plural(index, "line")}` + (dry && plan.move.length ? `\n  Nothing moved. ${FACTORY} memory archive --auto moves them.` : ""),
    );
  });
}

/** The live entries with the count of shared main words, the best first. */
function memoryMatches(entries, words) {
  return entries
    .filter((e) => !memoryDead(e))
    .map((e) => {
      const have = new Set(`${e.title}\n${e.text}`.toLowerCase().match(/[a-z0-9]+/g) || []);
      return { e, shared: words.filter((w) => wordForms(w).some((f) => have.has(f))).length };
    })
    .filter((m) => m.shared > 0)
    .sort((a, b) => b.shared - a.shared || a.e.id.localeCompare(b.e.id));
}

const shelfLine = (e) => `- ${e.id} ${e.date} - ${e.title}${e.type && e.type !== "decision" ? ` [${e.type}]` : ""}${e.archived ? " (archive)" : ""}`;

/** factory memory find <words>: the index and the archive, at most 10, by shared words. */
function cmdMemoryFind(root, positional) {
  const words = decisionWords(positional.join(" "));
  if (!words.length) fail("bad-args", `${FACTORY} memory find <words>`, { command: "factory help memory" });
  const found = memoryMatches(memoryRequireNew(root).entries, words).slice(0, 10);
  out(
    { status: "ok", command: "memory find", words, found: found.map(({ e, shared }) => ({ id: e.id, date: e.date, title: e.title, type: e.type || "decision", archived: Boolean(e.archived), shared })) },
    found.length ? found.map(({ e }) => shelfLine(e)).join("\n") + `\n  open one: ${FACTORY} memory show <id>` : `no entry has the words ${words.join(", ")}`,
  );
}

/** memory list --archive, or memory list --type <type>. */
function cmdMemoryListShelf(root, flags) {
  const mem = memoryRequireNew(root);
  const type = flags.type ? String(flags.type).toLowerCase() : "";
  const list = mem.entries.filter((e) => !memoryDead(e) && (flags.archive ? e.archived : !e.archived) && (!type || (e.type || "decision") === type));
  out(
    { status: "ok", command: "memory list", shelf: flags.archive ? "archive" : "index", type: type || null, entries: list.map((e) => ({ id: e.id, date: e.date, title: e.title, type: e.type || "decision", archived: e.archived || null })) },
    list.length ? list.map(shelfLine).join("\n") : `no entry${type ? ` of the type ${type}` : ""} ${flags.archive ? "in the archive" : "in the index"}`,
  );
}

/** What `start` shows: at most 5 entries of both shelves that fit the title and the goal of the
 *  ticket (2 shared main words, or a shared ticket id), and the count of rules in the index. */
function memoryFit(root, ticket) {
  const mem = memoryRead(root);
  if (mem.shape !== "new") return null;
  const body = parseFrontmatter(fs.readFileSync(path.join(root, ticket.path), "utf8")).body;
  const goal = (body.match(/^## Goal\s*\n([\s\S]*?)(?=\n## |$)/m) || [])[1] || "";
  const text = `${ticket.title}\n${goal.replace(GOAL_GUIDE, "")}`;
  const ids = new Set([ticket.id.toUpperCase(), ...(text.match(/\b[FBCM]\d{2,}\b/g) || []).map((x) => x.toUpperCase())]);
  const words = decisionWords(text).filter((w) => !/^[fbcm]\d+$/.test(w));
  const fits = memoryMatches(mem.entries, words)
    .concat(mem.entries.filter((e) => !memoryDead(e)).map((e) => ({ e, shared: 0 })))
    .filter(({ e, shared }, i, all) => all.findIndex((x) => x.e.id === e.id) === i && (shared >= 2 || [...ids].some((id) => new RegExp(`\\b${id}\\b`, "i").test(`${e.title}\n${e.text}`))))
    .slice(0, 5)
    .map(({ e }) => e);
  const rules = mem.entries.filter((e) => !memoryDead(e) && !e.archived && e.type === "rule").length;
  return { entries: fits.map((e) => ({ id: e.id, title: e.title, archived: Boolean(e.archived), line: shelfLine(e) })), rules };
}

/** The lines that `start` prints, or "". */
function memoryFitLines(fit) {
  if (!fit) return "";
  return (fit.entries.length ? `\n  memory that fits this ticket:${fit.entries.map((e) => `\n  ${e.line}`).join("")}` : "") +
    `\n  ${plural(fit.rules, "rule")} ${fit.rules === 1 ? "is" : "are"} in the index: ${FACTORY} memory list --type rule`;
}

/** factory update says one time how many entries `memory archive --auto` can move. */
function memorySortNote(root) {
  const marker = path.join(root, HOME, "state", "memory-sort-said");
  if (DRY_RUN || fs.existsSync(marker)) return "";
  let n = 0;
  try {
    const mem = memoryRead(root);
    if (mem.shape === "new") n = autoMoves(mem).length;
  } catch {
    return "";
  }
  if (!n) return "";
  fs.mkdirSync(path.dirname(marker), { recursive: true });
  fs.writeFileSync(marker, new Date().toISOString() + "\n");
  return `the memory index holds ${plural(n, "exact copy", "exact copies")} of other entries. ./factory memory archive --auto --dry-run shows them, and ./factory memory archive --auto moves them to the archive with an undo list.`;
}
