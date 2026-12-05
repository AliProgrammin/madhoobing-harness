// ─────────────────────────────────────────── people and permissions (F129)

// The people and teams that the work depends on live in the project rules, the file that
// factory update never replaces. The user says one time that a person is not available, and no
// agent asks again: a wait with that blocker parks at once, with no card.
const PROJECT_RULES = `${HOME}/project.md`;
const PEOPLE_STATES = ["available", "not yet", "no"];
// "- <name>: <what they own> - <state>, <date>"
const PERSON_LINE = /^- (.+?): (.*) - (available|not yet|no), (\d{4}-\d{2}-\d{2})\s*$/i;

/** The list lines of one `## ` part of the project rules, or null when the part is missing. */
function rulesSection(text, heading) {
  const range = sectionRange(text, heading);
  if (!range) return null;
  return text.slice(range.start, range.end).split("\n").filter((l) => l.startsWith("- ") && !l.includes("<"));
}

function readRules(root) {
  try {
    return fs.readFileSync(path.join(root, PROJECT_RULES), "utf8").replace(/\r\n?/g, "\n");
  } catch {
    return "";
  }
}

/** Each person of `## People`: { name, owns, state, date }. */
function readPeople(root) {
  return (rulesSection(readRules(root), "People") || []).flatMap((line) => {
    const m = line.match(PERSON_LINE);
    return m ? [{ name: m[1].trim(), owns: m[2].trim(), state: m[3].toLowerCase(), date: m[4] }] : [];
  });
}

/** The lines of `## People` that are not in the form of a person line: people warns about each. */
const badPeopleLines = (root) => (rulesSection(readRules(root), "People") || []).filter((line) => !PERSON_LINE.test(line));

/** One blocker for each name, with no case, space or punctuation: "Beyon IT.", "Beyon-IT", "beyon it". */
const blockerKey = (name) => String(name || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

const findPerson = (root, name) => readPeople(root).find((p) => blockerKey(p.name) === blockerKey(name)) || null;

/** The open cards follow a new state of their blocker. Not yet parks each one. No leaves each one
 *  open: the page marks it, and the agent must cancel it or change the design. The caller holds
 *  the board lock. Returns one line for each card. */
function followBlocker(root, name, state) {
  const key = blockerKey(name);
  const stamp = new Date(attentionNow()).toISOString();
  const found = [];
  // F128: available brings back each card that this blocker parked, as it was.
  if (state === "available") {
    for (const t of readTickets(root)) {
      if (!OPEN_STATUSES.includes(t.status) || !t.parked || t.parkedBy !== "blocker" || blockerKey(t.parkedBlocker) !== key) continue;
      unparkTicket(root, t);
      found.push({ item: t.id, state, line: `${t.id} is back on the question page: ${name} is available.` });
    }
    const data = readQuestions(root);
    const back = data.questions.filter((q) => q.parked && q.parkedBy === "blocker" && !q.answer && !q.cleared && blockerKey(q.blocker) === key);
    for (const q of back) {
      delete q.parked;
      delete q.parkedBy;
      q.at = stamp;
      found.push({ item: `Q${q.n}`, state, line: `Q${q.n} is back on the question page: ${name} is available.` });
    }
    if (back.length) writeQuestions(root, data);
    return found;
  }
  for (const t of readTickets(root)) {
    if (!OPEN_STATUSES.includes(t.status) || !t.waitingOn || blockerKey(t.blocker) !== key) continue;
    if (state === "not yet") parkTicket(root, t, stamp, null, "blocker");
    found.push({ item: t.id, state, line: state === "not yet" ? `${t.id} is parked: ${name} is not yet available. ${FACTORY} ticket unpark ${t.id} brings it back.` : `${t.id} waits on ${name}, who is recorded as no. Cancel it or change the design.` });
  }
  const data = readQuestions(root);
  let changed = false;
  for (const q of data.questions) {
    if (!isOpen(q) || blockerKey(q.blocker) !== key) continue;
    if (state === "not yet") {
      q.parked = stamp;
      q.parkedBy = "blocker";
      changed = true;
    }
    found.push({ item: `Q${q.n}`, state, line: state === "not yet" ? `Q${q.n} is parked: ${name} is not yet available. ${FACTORY} ask --unpark ${q.n} brings it back.` : `Q${q.n} waits on ${name}, who is recorded as no. Clear it or change the design.` });
  }
  if (changed) writeQuestions(root, data);
  return found;
}

/** Write the line of one person with today's date. The part is added when it is missing. owns
 *  keeps the old text when it is empty; ownsIfNew is the text for a person that is not listed. */
function setPerson(root, name, owns, state, ownsIfNew = "") {
  const file = path.join(root, PROJECT_RULES);
  const text = readRules(root);
  const old = findPerson(root, name);
  const what = flat(owns || old?.owns || ownsIfNew || "not said", "what they own").replace(/ - (available|not yet|no),/gi, ",");
  name = old ? old.name : noColon(name);
  const line = `- ${name}: ${what} - ${state}, ${today()}`;
  const range = sectionRange(text, "People");
  let next;
  if (!range) {
    next = (text.trim() ? text.replace(/\n*$/, "\n") + "\n" : "") + `## People\n\n${line}\n`;
  } else {
    const lines = text.slice(range.start, range.end).replace(/\n+$/, "").split("\n");
    // The line of the same person, also a line in a wrong form, is replaced.
    const at = lines.findIndex((l) => {
      const m = l.match(/^- (.+?):/);
      return m && !l.includes("<") && blockerKey(m[1]) === blockerKey(name);
    });
    if (at >= 0) lines[at] = line;
    else {
      // The example line of the template leaves when the first real line comes.
      const example = lines.findIndex((l) => l.startsWith("- <"));
      if (example >= 0) lines[example] = line;
      else lines.push(line);
    }
    next = text.slice(0, range.start) + lines.join("\n") + "\n" + (range.end < text.length ? "\n" + text.slice(range.end) : "");
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, next);
  return { name, owns: what, state, date: today(), line };
}

/** The warning of an unpark while the blocker is still not yet or no, or "". */
function blockerWarning(root, name) {
  const person = name ? findPerson(root, name) : null;
  if (!person || person.state === "available") return "";
  return `the project rules still say "${person.name}: ${person.state}" (${person.date}). The card is back on the page, but ${person.name} cannot answer it now.`;
}

/** The gate of --blocker on ask and ticket wait. A blocker that the project rules mark "no"
 *  refuses. "not yet" tells the caller to park at once. Unknown or available: a normal card. */
function blockerGate(root, given) {
  const name = given === undefined ? "" : flat(given, "the blocker");
  if (!name) return { name: "", state: "" };
  const person = findPerson(root, name);
  if (person?.state === "no") {
    fail(
      "blocker-no",
      `the project rules say "${person.name}: no" (${person.date}). Do not ask. Cancel the ticket (${FACTORY} ticket move <id> cancelled, with the reason), or change the design so that it does not need ${person.name}.`,
      { command: `${FACTORY} people` },
    );
  }
  const state = person ? person.state : "";
  return {
    name: person ? person.name : name,
    state,
    parkLine: (item, back) => `${item} is parked with no card: the project rules say "${person?.name || name}: not yet" (${person?.date || ""}). ${back} brings it back.`,
  };
}

/** factory people [set "<name>" "<what they own>" --state available|not-yet|no] */
function cmdPeople(root, positional, flags) {
  const sub = positional.shift();
  if (sub === "set") {
    const [name, owns] = positional;
    const state = String(flags.state || "").trim().toLowerCase().replace(/-/g, " ");
    if (!name || !flat(name, "the name") || !PEOPLE_STATES.includes(state)) {
      fail("bad-args", `${FACTORY} people set "<name>" "<what they own>" --state available|not-yet|no`, { command: "factory help people" });
    }
    if (!owns && !findPerson(root, name)) fail("bad-args", `say what ${name} owns: ${FACTORY} people set "${name}" "<what they own>" --state ${state.replace(/ /g, "-")}`);
    const { p, followed } = withBoardLock(root, () => {
      const p = setPerson(root, name, owns ? flat(owns, "what they own") : "", state);
      return { p, followed: followBlocker(root, p.name, state) };
    });
    if (followed.length) writeQuestionPage(root);
    return out(
      { status: "ok", command: "people set", person: p, path: PROJECT_RULES, followed },
      `${p.line}\n  written to ${PROJECT_RULES}` + (state === "not yet" ? `\n  a wait with --blocker "${p.name}" now parks at once, with no card` : state === "no" ? `\n  a wait with --blocker "${p.name}" is now refused` : "") +
        followed.map((f) => `\n  ${f.line}`).join(""),
    );
  }
  if (sub && sub !== "list") fail("bad-args", "people takes: list, set", { command: "factory help people" });
  const people = readPeople(root);
  const permissions = rulesSection(readRules(root), "Permissions") || [];
  const bad = badPeopleLines(root);
  const warnings = bad.map((l) => `the line "${l}" in ## People is not in the form "- <name>: <what they own> - available|not yet|no, <YYYY-MM-DD>". No wait reads it. Write it again: ${FACTORY} people set "<name>" "<what they own>" --state <state>`);
  out(
    { status: "ok", command: "people", people, permissions: permissions.map((l) => l.slice(2)), path: PROJECT_RULES, ...(warnings.length ? { warnings } : {}) },
    `people (${PROJECT_RULES}):` + (people.length ? people.map((p) => `\n  ${p.name.padEnd(16)} ${p.state.padEnd(9)} ${p.date}  ${p.owns}`).join("") : "\n  none yet") +
      `\npermissions:` + (permissions.length ? permissions.map((l) => `\n  ${l.slice(2)}`).join("") : "\n  none yet: read-only steps are free, each change is a question") +
      warnings.map((w) => `\nwarning: ${w}`).join(""),
  );
}

// ─────────────────────────────────────────── a ticket that an owner can read cold (F132)

// The guide text that `ticket new` writes. A ticket that still holds one of these lines at the
// move to in-review or done was never written for a person: the move refuses it.
const GOAL_GUIDE = "One sentence on what has to become true.";
const FOR_WHOM_GUIDE = "One or two sentences: who uses the result, and why it matters to them.";
const HOW_TO_TRY_GUIDE = "A link or a screen name, then numbered steps that a person can follow in 2 minutes.";
const DONE_WHEN_GUIDE = ["Something you can observe being true or false", "Another one"];
// What to write in place of each guide line.
const GUIDE_FIX = new Map([
  [GOAL_GUIDE, 'under "## Goal": what has to become true, in one sentence'],
  [FOR_WHOM_GUIDE, 'under "## For whom and why": who uses the result, and why it matters to them'],
  [HOW_TO_TRY_GUIDE, 'under "## How to try it": a link or a screen name, then numbered steps'],
  ...DONE_WHEN_GUIDE.map((line) => [line, 'under "## Done when": a line that a person can check as true or false']),
]);

// F133: the proof that the user can ask for, and the line of a ticket with no screen.
const PROOF_KINDS = ["screenshot", "video"];
const PROOF_IMAGE = /\.(png|jpe?g|gif|webp|svg|avif)$/i;
const PROOF_VIDEO = /\.(mp4|webm|mov|m4v|mkv)$/i;

/** The body that `ticket new` writes, with the guide text in each part. */
function newTicketBody(typeKey) {
  return `

## Goal

${GOAL_GUIDE}

## For whom and why

${FOR_WHOM_GUIDE}

## How to try it

${HOW_TO_TRY_GUIDE}

## Done when

- [ ] ${DONE_WHEN_GUIDE[0]}
- [ ] ${DONE_WHEN_GUIDE[1]}

## Steps

${STEPS[typeKey].map((s) => `- [ ] ${s}`).join("\n")}
`;
}

/** The text of a ticket, with LF line ends. */
function ticketText(root, ticket) {
  return fs.readFileSync(path.join(root, ticket.path), "utf8").replace(/\r\n?/g, "\n");
}

/** The text of one `## ` part with no heading and no guide line, or null when the part is missing. */
function partText(text, heading) {
  const at = sectionRange(text, heading);
  if (!at) return null;
  return text
    .slice(at.start, at.end)
    .split("\n")
    .slice(1)
    .filter((l) => !GUIDE_FIX.has(l.trim()))
    .join("\n")
    .trim();
}

/** Why an owner cannot read this ticket cold: guide text, an empty "How to try it", and proof
 *  files that are not on the disk. Each item says what to write. */
function unclearParts(root, ticket) {
  const text = ticketText(root, ticket);
  const body = parseFrontmatter(text).body;
  const found = [];
  const seen = new Set();
  for (const raw of body.split("\n")) {
    const line = raw.trim().replace(/^- \[[ xX]\]\s*/, "");
    if (GUIDE_FIX.has(line) && !seen.has(line)) {
      seen.add(line);
      const part = GUIDE_FIX.get(line).match(/"## ([^"]+)"/)[1];
      found.push({ what: `guide text in ${part}`, message: `the guide text "${line}" is still in the ticket. Write ${GUIDE_FIX.get(line)}.` });
    }
  }
  if (!seen.has(HOW_TO_TRY_GUIDE) && !partText(body, "How to try it")) {
    found.push({ what: "an empty How to try it", message: `"How to try it" is empty. Write a part "## How to try it": a link or a screen name, then numbered steps.` });
  }
  for (const e of readEvidence(root, ticket)) {
    if (!insideRoot(e.path)) found.push({ what: `the proof file ${e.path} outside the project`, message: `the proof file ${e.path} is outside the project. Copy it into ${PATHS.artifacts} and list that path in "## Evidence".` });
    else if (!locateFile(root, e.path)) found.push({ what: `the lost proof file ${e.path}`, message: `the proof file ${e.path} is not on the disk, in this checkout or in another checkout of the repository. Put the file there, or remove its line from "## Evidence".` });
  }
  return found;
}

// ─────────────────────────────────────────── which items the checks hold (fix round 1)

// `made:` is information, not the gate: an agent can delete the line. factory create, init and
// update write one mark in .factory/config, one time: the highest id of each letter at that moment.
// A ticket or a milestone with a higher id is new, with or without `made:`. A project with no mark
// (updated by an older path) trusts `made:` alone.
const CHECKS_FROM = "checks-from";

function markChecksFrom(dir) {
  if (DRY_RUN || readConfig(dir)[CHECKS_FROM]) return;
  const top = { F: 0, B: 0, C: 0, M: 0 };
  const ids = [...readTickets(dir).map((t) => t.id), ...archivedTicketIds(dir), ...readMilestones(dir).map((m) => m.id)];
  for (const id of ids) {
    const m = String(id).match(/^([FBCM])(\d+)$/i);
    if (m) top[m[1].toUpperCase()] = Math.max(top[m[1].toUpperCase()], Number(m[2]));
  }
  setConfig(dir, CHECKS_FROM, `F${String(top.F).padStart(3, "0")} B${String(top.B).padStart(3, "0")} C${String(top.C).padStart(3, "0")} M${top.M}`);
}

/** True when the checks hold this ticket or milestone: it has `made:`, or its id is above the mark. */
function isNewItem(root, item) {
  if (item.made) return true;
  const raw = readConfig(root)[CHECKS_FROM];
  const m = String(item.id || "").match(/^([A-Z])(\d+)$/i);
  if (!raw || !m) return false;
  const mark = new RegExp(`\\b${m[1].toUpperCase()}(\\d+)\\b`, "i").exec(raw);
  return Number(m[2]) > (mark ? Number(mark[1]) : 0);
}

// ─────────────────────────────────────────── where a proof file is (fix round 1)

/** A path relative to the project root that stays inside it. */
const insideRoot = (rel) => {
  const r = path.posix.normalize(String(rel || "").replace(/\\/g, "/"));
  return Boolean(r) && !path.isAbsolute(r) && r !== ".." && !r.startsWith("../");
};

// Git ignores the images and videos under .factory/, so a proof file lives in the checkout that
// made it. Each other checkout of the repository counts: the main one and every worktree.
const CHECKOUTS = new Map();
function checkouts(root) {
  if (CHECKOUTS.has(root)) return CHECKOUTS.get(root);
  const list = [root];
  const git = (...args) => spawnSync("git", args, { cwd: root, encoding: "utf8", timeout: 5_000 });
  const prefix = git("rev-parse", "--show-prefix");
  const trees = git("worktree", "list", "--porcelain");
  if (prefix.status === 0 && trees.status === 0) {
    for (const line of trees.stdout.split("\n")) {
      const m = line.match(/^worktree (.+)$/);
      if (m) list.push(path.join(m[1], prefix.stdout.trim()));
    }
  }
  const seen = new Set();
  const out = list.filter((dir) => {
    let key = dir;
    try {
      key = fs.realpathSync(dir);
    } catch {
      return false;
    }
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  CHECKOUTS.set(root, out);
  return out;
}

/** The checkout that holds a proof file, or null. */
function locateFile(root, rel) {
  if (!insideRoot(rel)) return null;
  return checkouts(root).find((dir) => {
    try {
      return fs.statSync(path.join(dir, rel)).isFile();
    } catch {
      return false;
    }
  }) || null;
}

/** image, video, empty or other, from the first bytes of a file. */
function contentKind(file) {
  let head;
  try {
    const fd = fs.openSync(file, "r");
    head = Buffer.alloc(16);
    const n = fs.readSync(fd, head, 0, 16, 0);
    fs.closeSync(fd);
    head = head.subarray(0, n);
  } catch {
    return "other";
  }
  if (!head.length) return "empty";
  const at = (i, s) => head.subarray(i, i + s.length).toString("latin1") === s;
  if (at(0, "\x89PNG") || (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) || at(0, "GIF8") || (at(0, "RIFF") && at(8, "WEBP"))) return "image";
  if ((head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) || ["ftyp", "moov", "mdat", "wide", "free"].some((box) => at(4, box))) return "video";
  return "other";
}

/** What is missing, said once for each kind: "guide text in Goal, Done when; an empty How to try it". */
function missingWords(unclear) {
  const guide = [...new Set(unclear.filter((u) => u.what.startsWith("guide text in ")).map((u) => u.what.slice("guide text in ".length)))];
  return [...(guide.length ? [`guide text in ${guide.join(", ")}`] : []), ...unclear.filter((u) => !u.what.startsWith("guide text in ")).map((u) => u.what)].join("; ");
}

/** A move that the ticket check would refuse, while the check is off: one line in the changes
 *  log, so the user reads it in the report. The caller holds the board lock. */
function recordCheckOff(root, ticket, missing) {
  const data = readChanges(root);
  const behavior = redact(root, `the ticket check was off: ${ticket.title || ticket.id} moved with ${missing}`);
  data.entries = [{ id: `${ticket.id}-check-off`, kind: "check-off", title: ticket.title, behavior, where: "not live yet", status: "built", date: today(), at: new Date().toISOString(), reported: false, session: "" }, ...data.entries];
  writeChanges(root, data);
  return behavior;
}

/** A warning for the user in the changes log, which the report shows: a goal that ended on the
 *  user's words while a milestone check was red or missing. The caller holds no lock. */
function recordWarning(root, id, behavior) {
  withBoardLock(root, () => {
    const data = readChanges(root);
    data.entries = [{ id, kind: "warning", title: "", behavior: redact(root, behavior), where: "not live yet", status: "built", date: today(), at: new Date().toISOString(), reported: false, session: "" }, ...data.entries.filter((e) => e?.id !== id)];
    writeChanges(root, data);
  });
}

/** The moves with the ticket check off since the last report. */
const checksOffCount = (root) => readChanges(root).entries.filter((e) => e && e.kind === "check-off" && e.reported === false).length;

/** The image and video files that prove a ticket: its evidence, and the artifacts that carry its id. */
function proofFiles(root, ticket) {
  const listed = readEvidence(root, ticket).filter((e) => insideRoot(e.path));
  const named = artifactsNaming(root, ticket.id).filter((rel) => !listed.some((e) => e.path === rel)).map((rel) => ({ path: rel, note: "" }));
  return [...listed, ...named].map((e) => {
    const where = locateFile(root, e.path);
    const content = where ? contentKind(path.join(where, e.path)) : "";
    return {
      path: e.path,
      // The first bytes decide; a file that is not on the disk keeps the kind of its name.
      kind: where ? (["image", "video"].includes(content) ? content : "other") : PROOF_IMAGE.test(e.path) ? "image" : PROOF_VIDEO.test(e.path) ? "video" : "other",
      exists: Boolean(where),
      shows: e.note || "",
      ...(where && where !== root ? { checkout: where } : {}),
    };
  });
}

/** "No screen: <why>" counts with a reason of one word or more, outside an HTML comment. */
const saysNoScreen = (text) => /^No screen:[ \t]*[^\n]*[A-Za-z]{3}/m.test(text.replace(/<!--[\s\S]*?-->/g, ""));

/** F133: why a ticket with a proof request cannot move to done yet, or "". */
function proofMissing(root, ticket) {
  if (!ticket.proof || saysNoScreen(ticketText(root, ticket))) return "";
  const kind = ticket.proof === "video" ? "video" : "image";
  if (proofFiles(root, ticket).some((f) => f.exists && f.kind === kind)) return "";
  return `the user asked for a ${ticket.proof} of this ticket, and no ${kind} file of it is on the disk: the first bytes of the file must be those of ${kind === "video" ? "an mp4, mov or webm video" : "a png, jpg, gif or webp image"}, inside the project, in this checkout or another checkout of the repository. ` +
    `Record one with the steps of "How to try it" (the browser-qa skill), then ${FACTORY} ticket evidence ${ticket.id} <path> "<what it shows, and on which environment>". ` +
    `A ticket with no screen says so in one line of the ticket: "No screen: <why>".`;
}

/** The check at the move to in-review or done. A ticket made from this version is refused; an
 *  older ticket gets warnings only. Returns the warnings, or exits with the refusal.
 *  FACTORY_TICKET_CHECK=off is for the fixtures of the test suite, which move tickets that still
 *  hold the guide text. It is no quiet way past the check: a move that the check would refuse
 *  prints a warning, and the changes log records it for the report. */
function ownerCheck(root, ticket, status) {
  if (!["in-review", "done"].includes(status) || ticket.status === status) return [];
  const off = process.env.FACTORY_TICKET_CHECK === "off";
  const unclear = unclearParts(root, ticket);
  const proof = status === "done" ? proofMissing(root, ticket) : "";
  const fresh = isNewItem(root, ticket);
  // A proof file that git ignores can be in another checkout of the repository: say where.
  const elsewhere = proofFiles(root, ticket).filter((f) => f.checkout).map((f) => `the proof file ${f.path} is in the checkout ${f.checkout}, not in this one.`);
  if (off && fresh && unclear.length) {
    if (proof) fail("ticket-unclear", `${ticket.id} cannot move to ${status}: ${proof} Then run the move again.`, { command: `${FACTORY} show ${ticket.id} --short` });
    return [`${recordCheckOff(root, ticket, missingWords(unclear))}. The user reads this line in the report.`, ...elsewhere];
  }
  const refused = [...(fresh ? unclear.map((u) => u.message) : []), ...(proof ? [proof] : [])];
  if (refused.length) {
    fail("ticket-unclear", `${ticket.id} cannot move to ${status}: ${refused.join(" ")} Then run the move again.`, { command: `${FACTORY} show ${ticket.id} --short` });
  }
  return [...(fresh || off ? [] : unclear.map((u) => `${ticket.id} is an old ticket, so it moves. ${u.message}`)), ...elsewhere];
}

// A title in product words says what a person can do. A file name, a code or an id says nothing
// to the owner. Warned at ticket new, never refused.
const TITLE_SHAPES = [
  ["an id", /^\s*[A-Z]{1,6}-?\d+\b/],
  ["a file name", /(^|[\s(])[\w.-]*\/[\w./-]*|(^|[\s(])[\w-]+\.(md|mjs|cjs|js|jsx|ts|tsx|json|py|go|rs|rb|java|css|scss|html|ya?ml|sh|toml|txt|sql)\b/i],
  ["code", /`|\b[a-z]+_[a-z0-9_]+\b|\b[a-z]+[A-Z][A-Za-z0-9]*\b|\w\(\)|(^|\s)--?[a-z]/],
];

function titleWarning(title) {
  const hit = TITLE_SHAPES.find(([, re]) => re.test(title));
  return hit
    ? `the title reads like ${hit[0]}: "${title}". The owner reads it cold. Write what a person can do, in product words, for example "A user can reset the password".`
    : "";
}

/** The short form of a ticket: what an owner reads. `show <id> --short` and the app use it. */
function shortTicket(root, ticket) {
  const body = parseFrontmatter(ticketText(root, ticket)).body;
  const at = sectionRange(body, "Done when");
  const doneWhen = at
    ? body.slice(at.start, at.end).split("\n").flatMap((l) => {
        const m = l.trim().match(/^- \[([ xX])\]\s*(.*)$/);
        return m && !GUIDE_FIX.has(m[2].trim()) ? [{ text: m[2].trim(), checked: m[1] !== " " }] : [];
      })
    : [];
  return {
    id: ticket.id,
    title: ticket.title,
    status: ticket.status,
    forWhom: partText(body, "For whom and why") || "",
    howToTry: partText(body, "How to try it") || "",
    doneWhen,
    proof: { want: ticket.proof || "", files: proofFiles(root, ticket) },
    waitingOn: ticket.waitingOn || "",
    parked: ticket.parked || null,
  };
}

function shortTicketText(s) {
  const indent = (t) => t.split("\n").map((l) => (l ? `  ${l}` : "")).join("\n");
  const files = s.proof.files.map((f) => `  ${f.path} (${f.kind}, ${f.exists ? "on the disk" : "not on the disk"})${f.shows ? ` - ${f.shows}` : ""}`);
  return [
    `${s.id}  ${s.title}  (${s.status})`,
    `For whom and why: ${s.forWhom || "not written"}`,
    "How to try it:",
    s.howToTry ? indent(s.howToTry) : "  not written",
    "Done when:",
    ...(s.doneWhen.length ? s.doneWhen.map((d) => `  [${d.checked ? "x" : " "}] ${d.text}`) : ["  not written"]),
    `Proof: ${s.proof.want ? `the user wants a ${s.proof.want}` : "no request"}${files.length ? "" : ", no file"}`,
    ...files,
    ...(s.waitingOn ? [`Waits on the user: ${s.waitingOn}`] : []),
    ...(s.parked ? [`Parked since ${s.parked.slice(0, 10)}`] : []),
  ].join("\n");
}

// ─────────────────────────────────────────── proof on request (F133)

function proofKind(given, usage) {
  const kind = String(given || "").toLowerCase();
  if (![...PROOF_KINDS, "none"].includes(kind)) fail("bad-args", usage, { command: "factory help ticket" });
  return kind;
}

/** factory ticket proof <id> screenshot|video|none */
function cmdTicketProof(root, positional) {
  const [id, given] = positional;
  const usage = `${FACTORY} ticket proof <id> screenshot|video|none`;
  if (!id) fail("bad-args", usage, { command: "factory help ticket" });
  const kind = proofKind(given, usage);
  withBoardLock(root, () => {
    const ticket = findTicket(root, id);
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    if (kind !== "none" || ticket.proof) setField(root, ticket, "proof", kind === "none" ? "" : kind);
    out(
      { status: "ok", command: "ticket proof", item: ticket.id, proof: kind === "none" ? "" : kind, path: ticket.path },
      kind === "none"
        ? `${ticket.id} needs no picture`
        : `${ticket.id} wants a ${kind}. The move to done needs ${kind === "video" ? "a video" : "an image"} file of it in "## Evidence", or a line "No screen: <why>" in the ticket.`,
    );
  });
}

// The goal of the user: its proof request and its mode (F136). Local state, like the goal start.
const GOAL_STATE = ["state", "goal.json"];

function readGoalState(root) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, HOME, ...GOAL_STATE), "utf8")) || {};
  } catch {
    return {};
  }
}

function writeGoalState(root, patch) {
  const next = { ...readGoalState(root), ...patch };
  for (const [k, v] of Object.entries(next)) if (!v) delete next[k];
  const file = path.join(root, HOME, ...GOAL_STATE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(next, null, 2) + "\n");
}

/** steps or known. A project with no recorded mode works in steps. */
const goalMode = (root) => (readGoalState(root).mode === "known" ? "known" : "steps");

/** The one line that next and done say in the known mode. The agreement names a review for each
 *  normal-risk ticket, and it cannot change: this line replaces that review for this goal. */
const knownModeLine = (milestone) =>
  `Known mode: a normal-risk ticket needs its green checks only. For this goal, this replaces the review for each ticket that the agreement names. The one review comes at ${FACTORY} milestone check ${milestone || "<milestone>"}. High risk keeps its blind verification.`;

/** factory goal proof screenshot|video|none: each open ticket of the goal with a screen, and each
 *  ticket that ticket new writes in this goal. */
function cmdGoalProof(root, positional) {
  const kind = proofKind(positional[0], `${FACTORY} goal proof screenshot|video|none`);
  withBoardLock(root, () => {
    writeGoalState(root, { proof: kind === "none" ? "" : kind });
    const tickets = readTickets(root);
    const { milestones } = goalScope(root, sessionIdentity(), tickets);
    const open = tickets.filter((t) => OPEN_STATUSES.includes(t.status) && t.owner === AGENT_OWNER && (!milestones.size || milestones.has(t.milestone)));
    const set = [];
    const noScreen = [];
    for (const t of open) {
      if (saysNoScreen(ticketText(root, t))) {
        noScreen.push(t.id);
        continue;
      }
      if (kind === "none" && !t.proof) continue;
      setField(root, t, "proof", kind === "none" ? "" : kind);
      set.push(t.id);
    }
    out(
      { status: "ok", command: "goal proof", proof: kind === "none" ? "" : kind, tickets: set, noScreen },
      (kind === "none" ? `no picture for the goal${set.length ? `: cleared on ${set.join(", ")}` : ""}` : `the goal wants a ${kind} for each ticket with a screen: ${set.length ? set.join(", ") : "no open ticket yet"}`) +
        (noScreen.length ? `\n  no screen: ${noScreen.join(", ")}` : "") +
        (kind === "none" ? "" : `\n  each new ticket of this goal gets it too. A ticket with no screen says so in one line: "No screen: <why>".`),
    );
  });
}

/** factory goal mode known|steps */
function cmdGoalMode(root, positional) {
  const mode = String(positional[0] || "").toLowerCase();
  if (!["known", "steps"].includes(mode)) fail("bad-args", `${FACTORY} goal mode known|steps`, { command: "factory help goal" });
  writeGoalState(root, { mode: mode === "known" ? "known" : "" });
  out(
    { status: "ok", command: "goal mode", mode },
    mode === "known"
      ? `known mode: one plan, no stop between scopes. A normal-risk ticket needs its green checks only. The one review of each milestone comes at ${FACTORY} milestone check <id>. Give each scope a time budget: ${FACTORY} milestone budget <id> <hours>h. A question for the user and a step on a live system work as before.`
      : "steps mode: a stop for approval between scopes, and one review for each normal-risk ticket.",
  );
}

// ─────────────────────────────────────────── where are we (F134)

/** The lines `- <environment>: <url>` of "## Where to open it" in the project rules. */
function whereToOpen(root) {
  return (rulesSection(readRules(root), "Where to open it") || []).flatMap((line) => {
    const m = line.match(/^- ([^:]+?):\s*(\S.*?)\s*$/);
    return m ? [{ env: m[1].trim(), url: m[2] }] : [];
  });
}

// Each login of "## Access" can carry `check: <command>`. access check runs it and keeps the state
// here: a name and a state, never a value or an output.
const ACCESS_STATE = ["state", "access.json"];
const ACCESS_LIMIT_MS = 20_000;

function accessLogins(root) {
  return (rulesSection(readRules(root), "Access") || []).flatMap((line) => {
    const m = line.match(/^- ([^:]+?):/);
    if (!m) return [];
    const check = line.match(/\bcheck:\s*`([^`]+)`/) || line.match(/\bcheck:\s*(.+?)\s*$/);
    return [{ name: m[1].trim(), check: check ? check[1].trim() : "" }];
  });
}

function readAccessState(root) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, HOME, ...ACCESS_STATE), "utf8")) || {};
  } catch {
    return {};
  }
}

/** Each login of the access list with its last state: ok, expired or unknown. */
function accessList(root) {
  const state = readAccessState(root);
  return accessLogins(root).map((l) => ({ name: l.name, state: state[l.name]?.state || "unknown", checked: state[l.name]?.checked || null }));
}

/** factory access [list] | access check */
function cmdAccess(root, positional) {
  const sub = positional[0] || "list";
  if (!["list", "check"].includes(sub)) fail("bad-args", "access takes: check, list", { command: "factory help access" });
  // The checks run side by side, in one limit for all. No output is kept or printed: a check
  // command can print a token. A login that works frees the tickets that wait on it.
  if (sub === "check") checkLogins(root, accessLogins(root).map((l) => l.name), ACCESS_LIMIT_MS);
  const freed = sub === "check" ? freeLoginTickets(root) : [];
  const list = accessList(root);
  const expired = list.filter((l) => l.state === "expired").map((l) => l.name);
  out(
    { status: "ok", command: `access ${sub}`, access: list, expired, ...(freed.length ? { loginsFreed: freed } : {}) },
    (list.length ? list.map((l) => `  ${l.name.padEnd(20)} ${l.state}${l.checked ? `  (checked ${l.checked.slice(0, 16).replace("T", " ")})` : ""}`).join("\n") : `no login in "## Access" of ${PROJECT_RULES}`) +
      (freed.length ? `\n  ${freedLine(freed)}` : "") +
      (expired.length ? `\n  expired: ${expired.join(", ")}. Tell the user now, before the user leaves: the work that needs it waits.` : "") +
      (sub === "list" && list.length ? `\n  ${FACTORY} access check runs the "check:" command of each login.` : ""),
  );
}

/** The 3 first lines of status and report: finished or not, where to open it, what is left. */
function whereStanding(root, tickets) {
  // Work in progress is never "not for now": a Later or parked mark does not hide it.
  const running = (t) => t.status === "in-progress" || t.status === "in-review";
  const open = tickets.filter((t) => OPEN_STATUSES.includes(t.status) && t.owner === AGENT_OWNER && (running(t) || (!t.later && !t.parked)));
  // A ticket that a person owns is work left too: it waits for the user or the team.
  const theirs = tickets.filter((t) => OPEN_STATUSES.includes(t.status) && t.owner !== AGENT_OWNER);
  const waits = open.filter((t) => t.waitingOn);
  const brief = readBrief(root);
  const lines = brief ? briefCoverage(brief, tickets, root) : null;
  const linesTotal = lines ? lines.length : null;
  const linesWork = lines ? lines.filter((l) => l.done > 0 && l.done === l.tickets).length : null;
  const finished = !open.length && !theirs.length && (linesTotal === null || linesWork === linesTotal);
  const forYou = `${plural(theirs.length, "ticket")} ${theirs.length === 1 ? "waits" : "wait"} for you: ${theirs.slice(0, 3).map((t) => `${t.title || t.id} (${t.owner})`).join("; ")}${theirs.length > 3 ? `; and ${theirs.length - 3} more` : ""}.`;
  const milestones = readMilestones(root);
  const active = milestones.filter((m) => open.some((t) => (t.milestone || "").toUpperCase() === m.id.toUpperCase()));
  const last = [...milestones].sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1))).pop();
  const goal = (active.length ? active : last ? [last] : []).map((m) => `${m.id} ${m.title}`.trim()).join("; ");
  const briefNoTicket = lines ? lines.filter((l) => !l.tickets).map((l) => l.id) : [];
  const noTicket = briefNoTicket.length;
  const proofWaits = proofWaitsStanding(root, tickets);
  const yourTry = tryStanding(root, tickets);
  const names = open.slice(0, 3).map((t) => t.title || t.id).join("; ");
  const left = finished
    ? "Nothing is left."
    : [
        open.length ? `${plural(open.length, "open ticket")}${waits.length ? `, ${waits.length} ${waits.length === 1 ? "waits" : "wait"} on the user` : ""}: ${names}${open.length > 3 ? `; and ${open.length - 3} more` : ""}.` : "",
        theirs.length ? forYou : "",
        yourTry.count ? `${plural(yourTry.count, "ticket")} ${yourTry.count === 1 ? "waits" : "wait"} for your try.` : "",
        proofWaits.count ? `${plural(proofWaits.count, "ticket")} ${proofWaits.count === 1 ? "waits" : "wait"} for a live proof by an agent, the oldest for ${plural(proofWaits.oldestDays, "day")}.` : "",
        noTicket ? `${briefNoTicket.join(", ")} of the brief ${noTicket === 1 ? "has" : "have"} no ticket.` : "",
      ].filter(Boolean).join(" ") || `${linesTotal - linesWork} of ${linesTotal} lines of the brief do not work yet.`;
  const expired = accessList(root).filter((l) => l.state === "expired").map((l) => l.name);
  return { finished, goal, linesWork, linesTotal, open: whereToOpen(root), left, expired, forYou: theirs.length, agentOpen: open.length, proofWaits, yourTry, briefNoTicket };
}

function whereLines(where) {
  const state = where.finished ? "yes" : !where.agentOpen && where.forYou ? `no - ${plural(where.forYou, "ticket")} ${where.forYou === 1 ? "waits" : "wait"} for you` : "no";
  return [
    `Finished: ${state}${where.linesTotal !== null ? ` - ${where.linesWork} of ${where.linesTotal} lines of the brief work` : ""}${where.goal ? `. Goal: ${where.goal}` : ""}`,
    `Open it: ${where.open.length ? where.open.map((o) => `${o.env} ${o.url}`).join(", ") : `no address yet - write it under "## Where to open it" in ${PROJECT_RULES}`}`,
    `Left: ${where.left}${where.expired.length ? ` Expired login: ${where.expired.join(", ")} - renew it before you leave.` : ""}`,
  ];
}

// ─────────────────────────────────────────── Later: work that is not for now (F137)

/** factory ticket later <id> "<why>" */
function cmdTicketLater(root, positional, flags = {}) {
  const [id, ...rest] = positional;
  const why = oneLine(rest.join(" "), "the reason").replace(/\s+/g, " ").trim();
  if (!id || !why) fail("bad-args", `${FACTORY} ticket later <id> "<why it is not for now>"`, { command: "factory help ticket" });
  withBoardLock(root, () => {
    const ticket = findTicket(root, id);
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    if (!OPEN_STATUSES.includes(ticket.status)) fail("not-open", `${ticket.id} is in ${ticket.status}: only open work can wait for later`);
    // The hold of a live session counts as for a move: --take takes it on purpose.
    const from = guardHeld(root, ticket, flags);
    if (from) noteTaken(root, from, ticket.id, `${callerOf(flags) || "a person"} (put in Later)`);
    const since = ticket.later || new Date(attentionNow()).toISOString();
    setField(root, ticket, "later", since);
    setField(root, ticket, "later-why", redact(root, why));
    out(
      { status: "ok", command: "ticket later", item: ticket.id, why: redact(root, why), since, path: ticket.path },
      `${ticket.id} is in Later: ${why}\n  next does not give it. ${FACTORY} ticket now ${ticket.id} brings it back.`,
    );
  });
}

/** factory ticket now <id> */
function cmdTicketNow(root, positional, flags = {}) {
  const [id] = positional;
  if (!id) fail("bad-args", `${FACTORY} ticket now <id>`, { command: "factory help ticket" });
  withBoardLock(root, () => {
    const ticket = findTicket(root, id);
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    if (!ticket.later) fail("not-later", `${ticket.id} is not in Later`, { command: `${FACTORY} status` });
    guardHeld(root, ticket, flags);
    dropFields(root, ticket, (key) => key === "later" || key === "later-why");
    out({ status: "ok", command: "ticket now", item: ticket.id, path: ticket.path }, `${ticket.id} is work of now again: next can give it`);
  });
}

/** The Later list of status: the Later tickets, then the parked tickets and questions. */
function laterList(root, tickets) {
  // A ticket shows one time: a parked ticket with a Later mark is parked, with its Later reason.
  const later = tickets
    .filter((t) => OPEN_STATUSES.includes(t.status) && t.later && !t.parked)
    .map((t) => ({ item: t.id, title: t.title, why: t.laterWhy, since: t.later, kind: "later", question: null, blocker: null }));
  const laterWhy = new Map(tickets.filter((t) => t.later).map((t) => [t.id, t.laterWhy]));
  const parked = parkedList(root).map((p) => ({
    item: p.item,
    title: p.title,
    why: laterWhy.get(p.item) || (p.blocker ? `${p.blocker} is not available yet` : "the user said not yet"),
    since: p.since,
    kind: "parked",
    question: p.question,
    blocker: p.blocker,
  }));
  // M28: a ticket blocked by a ticket in Later or parked waits as long as that one: it shows too.
  const asleep = new Map(tickets.filter((t) => OPEN_STATUSES.includes(t.status) && (t.later || t.parked)).map((t) => [t.id.toUpperCase(), t]));
  const behind = tickets
    .filter((t) => OPEN_STATUSES.includes(t.status) && !t.later && !t.parked && t.blockedBy.some((b) => asleep.has(b.toUpperCase())))
    .map((t) => {
      const b = asleep.get(t.blockedBy.find((x) => asleep.has(x.toUpperCase())).toUpperCase());
      return { item: t.id, title: t.title, why: `waits for ${b.title || b.id}, which is ${b.later ? "in Later" : "parked"}`, since: b.later || b.parked, kind: "later", question: null, blocker: null };
    });
  // A ticket in the blocked/ folder waits for a change outside the board: it shows, with what it
  // waits for.
  const title = (id) => tickets.find((x) => x.id.toUpperCase() === id.toUpperCase())?.title || id;
  const stalled = tickets
    .filter((t) => t.status === "blocked" && !t.later && !t.parked)
    .map((t) => ({
      item: t.id,
      title: t.title,
      why: t.blockedBy.length ? `waits for ${t.blockedBy.map(title).join(", ")}` : t.waitingOn || "it needs a change outside this board",
      since: null,
      kind: "blocked",
      question: null,
      blocker: null,
    }));
  return [...later, ...behind, ...stalled, ...parked];
}

// ─────────────────────────────────────────── the parts of status for the owner

/** The M27 data of status, and its first lines: where we are, a stalled session, moves with
 *  the ticket check off, and the mode. */
function ownerStatus(root, tickets) {
  const where = whereStanding(root, tickets);
  const stalled = stalledSessions(root, tickets);
  const checksOff = checksOffCount(root);
  const mode = goalMode(root);
  const head = [
    ...whereLines(where).map((l) => `  ${l}`),
    ...(stalled.length ? ["  stopped by an error, with work left:", ...stalled.map((s) => `    session ${s.session} (${s.host}): no sign of life for ${s.minutes} min, holds ${s.tickets.join(", ")}`)] : []),
    ...(checksOff ? [`  moves with the ticket check off since the last report: ${checksOff} - ${FACTORY} changes lists them`] : []),
    ...(mode === "known" ? ["  mode: known - one review for each milestone, at the milestone check"] : []),
  ];
  return { where, access: accessList(root), mode, later: laterList(root, tickets), stalled, checksOff, head };
}

/** The Later work and the logins, as lines of status. */
function ownerStatusTail(later, access) {
  const own = later.filter((l) => l.kind === "later");
  return [
    ...(own.length ? [`  later, not for now: ${own.length}`, ...own.map((l) => `    ${l.item.padEnd(6)} ${l.title} - ${l.why}, since ${l.since.slice(0, 10)}`)] : []),
    ...(access.length ? ["  logins:", ...access.map((a) => `    ${a.name}: ${a.state}${a.checked ? ` (checked ${a.checked.slice(0, 10)})` : ""}`)] : []),
  ];
}

// ─────────────────────────────────────────── a session that stopped by an error (F138)

// A session with work in progress and no sign of life for this long, whose last turn did not end
// through the stop check, stopped by an error: a sleep of the Mac, a network error, a crash.
const STALLED_MS = 10 * 60_000;

/** The time of the last allowed stop of a session. The stop check writes it at each allowed stop. */
function lastAllowedStop(root, session) {
  try {
    const t = Date.parse(fs.readFileSync(path.join(root, HOME, "state", `keep-going-turn-${session}`), "utf8").trim());
    return Number.isFinite(t) ? t : null;
  } catch {
    return null;
  }
}

function stalledSessions(root, tickets) {
  const held = new Map();
  for (const t of tickets) {
    if (t.status === "in-progress" && t.session) held.set(t.session, [...(held.get(t.session) || []), t.id]);
  }
  const found = [];
  for (const [session, ids] of held) {
    const age = heartbeatAge(root, session);
    if (age === null || age < STALLED_MS) continue;
    const lastLife = Date.now() - age;
    const stop = lastAllowedStop(root, session);
    // The stop check runs after the last command of the turn, so a normal stop is at or after it. A
    // parallel stop hook can write a heartbeat a few seconds after the mark: 30 seconds of slack.
    if (stop !== null && stop >= lastLife - 30_000) continue;
    const host = ids.map((id) => readClaim(root, id)?.host).find((h) => h && h !== "unknown") || "unknown";
    found.push({ session, host, since: new Date(lastLife).toISOString(), minutes: Math.floor(age / 60_000), tickets: ids });
  }
  return found;
}

// ─────────────────────────────────────────── the milestone check (F135, F136)

// One command at the end of a milestone: the tests of the project rules, and each line of the
// brief that the milestone serves with no done ticket or no proof. The user chose this smaller
// form: no audit, no journey test, no restart check. A milestone does not fold while it fails.
const CHECK_PART = "Milestone check";
const DELETE_PART = "Code to delete";
const NO_TESTS_PART = "No tests";
const REVIEW_PART = "Review";
const CHECK_LIMIT_MINUTES = 30;

/** The command after "- Tests:" under "## Checks" of the project rules, or "". */
function testCommand(root) {
  const text = readRules(root);
  const at = sectionRange(text, "Checks");
  if (!at) return "";
  const m = text.slice(at.start, at.end).match(/^- Tests:[ \t]*(.*)$/m);
  const command = m ? m[1].trim().replace(/^`(.*)`$/, "$1").trim() : "";
  return /^<.*>$/.test(command) ? "" : command;
}

/** The last recorded check of a milestone: { at, state, covered, head }, or null. */
function lastMilestoneCheck(root, milestone) {
  const lines = readSection(root, milestone, CHECK_PART);
  const line = lines[lines.length - 1] || "";
  const m = line.match(/^- (\S+) (passed|failed|timed out):/);
  const cover = line.match(/; covered: (.*?); head (\S+)$/);
  return m ? { at: m[1], state: m[2], covered: cover ? cover[1] : null, head: cover ? cover[2] : null } : null;
}

/** What a check covers: each ticket of the milestone with its status, and the commit of HEAD. */
function checkCoverage(root, milestone) {
  const covered = readTickets(root)
    .filter((t) => (t.milestone || "").toUpperCase() === milestone.id.toUpperCase())
    .map((t) => `${t.id} ${t.status}`)
    .sort()
    .join(", ") || "no ticket";
  const head = spawnSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8", timeout: 5_000 });
  return { covered, head: head.status === 0 ? head.stdout.trim() : "none" };
}

/** Why a passed check no longer covers the milestone, or "". A board commit does not count: only
 *  a commit that changes the product outside .factory/. */
function staleCheck(root, milestone, check) {
  if (!check.covered) return "it was recorded by an older version, with no record of what it covered";
  const now = checkCoverage(root, milestone);
  const before = new Map(check.covered.split(", ").map((x) => x.split(" ")));
  const changed = now.covered.split(", ").filter((x) => x !== "no ticket").flatMap((x) => {
    const [id, status] = x.split(" ");
    if (!before.has(id)) return [`${id} joined the milestone`];
    return before.get(id) !== status ? [`${id} moved from ${before.get(id)} to ${status}`] : [];
  });
  if (check.head !== "none" && now.head !== check.head) {
    const r = spawnSync("git", ["rev-list", "--count", `${check.head}..HEAD`, "--", ".", `:(exclude)${HOME}`], { cwd: root, encoding: "utf8", timeout: 10_000 });
    const n = r.status === 0 ? Number(r.stdout.trim()) : NaN;
    if (!Number.isFinite(n)) changed.push(`the commit ${check.head.slice(0, 7)} of the check is not in the history`);
    else if (n > 0) changed.push(`${plural(n, "commit")} changed the product after the check`);
  }
  return changed.join(", ");
}

/** What the milestone check says to fold and goal done: null when the last check passed and still
 *  covers the milestone. A milestone that the checks hold is refused; an older milestone gets one
 *  warning line, so the projects with milestones in flight keep working. */
function checkGate(root, milestone, what) {
  const check = lastMilestoneCheck(root, milestone);
  const stale = check?.state === "passed" ? staleCheck(root, milestone, check) : "";
  if (check?.state === "passed" && !stale) return null;
  const state = stale
    ? `its last milestone check passed (${check.at}), but ${stale}: run it again`
    : check ? `its last milestone check ${check.state} (${check.at})` : "its milestone check has not run";
  return isNewItem(root, milestone)
    ? { refuse: true, message: `${milestone.id} cannot ${what === "fold" ? "fold" : "close the goal"}: ${state}. Run ${FACTORY} milestone check ${milestone.id}, and fix what it lists.` }
    : { refuse: false, message: `${milestone.id} is an old milestone, so ${what} goes on, but ${state}. Run it: ${FACTORY} milestone check ${milestone.id}.` };
}

/** Run a shell command in its own process group, so a time limit stops all of it. */
function runLimited(root, command, limitMs) {
  return new Promise((resolve) => {
    const began = Date.now();
    const [bin, args] = process.platform === "darwin" ? ["caffeinate", ["-i", "/bin/sh", "-c", command]] : ["/bin/sh", ["-c", command]];
    const child = spawn(bin, args, { cwd: root, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    let tail = "";
    const keep = (d) => {
      tail = (tail + d.toString("utf8")).slice(-1500);
    };
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    let timedOut = false;
    const stop = (signal) => {
      try {
        process.kill(-child.pid, signal);
      } catch {}
    };
    const timer = setTimeout(() => {
      timedOut = true;
      stop("SIGTERM");
      setTimeout(() => stop("SIGKILL"), 5_000).unref();
    }, limitMs);
    child.on("error", () => {});
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ exitCode: code === null ? -1 : code, timedOut, durationMs: Date.now() - began, tail: tail.trimEnd() });
    });
  });
}

/** The lines of the brief that the milestone serves, each with no done ticket or no proof. */
function briefGaps(root, milestone, tickets) {
  const brief = readBrief(root);
  if (!brief) return [];
  const own = tickets.filter((t) => t.status !== "cancelled" && (t.milestone || "").toUpperCase() === milestone.id.toUpperCase());
  const served = new Set(own.flatMap((t) => t.serves));
  return brief.filter((l) => served.has(l.id)).flatMap((l) => {
    const done = own.filter((t) => t.status === "done" && t.serves.includes(l.id));
    if (!done.length) return [{ line: l.id, text: l.text, why: "no done ticket" }];
    return done.some((t) => ticketHasProof(root, t)) ? [] : [{ line: l.id, text: l.text, why: "no proof" }];
  });
}

/** factory milestone check <id> [--limit <minutes>] | --answer "<what code we deleted>" */
async function cmdMilestoneCheck(root, positional, flags) {
  const id = positional[0];
  if (!id) fail("bad-args", `${FACTORY} milestone check <id> [--limit <minutes>]   # or --answer "<what code you deleted, or nothing and why>"`, { command: "factory help milestone" });
  const milestone = readMilestones(root).find((m) => m.id.toUpperCase() === String(id).toUpperCase());
  if (!milestone) fail("no-such-milestone", `no milestone with id ${id}`, { command: `${FACTORY} milestone list` });
  const deleted = readSection(root, milestone, DELETE_PART);
  if (flags.answer !== undefined) {
    const answer = redact(root, oneLine(String(flags.answer), "the answer").replace(/\s+/g, " ").trim());
    if (!answer) fail("bad-args", `say what code you deleted, or nothing and why: ${FACTORY} milestone check ${milestone.id} --answer "<text>"`);
    withBoardLock(root, () => setSection(root, milestone, DELETE_PART, [...deleted, `- ${today()} ${answer}`]));
    return out({ status: "ok", command: "milestone check", item: milestone.id, deleted: answer, path: milestone.path }, `${milestone.id}  recorded what code can go: ${answer}`);
  }
  const limit = flags.limit === undefined ? CHECK_LIMIT_MINUTES : Number(flags.limit);
  if (!Number.isFinite(limit) || limit <= 0) fail("bad-args", "--limit takes the minutes of the time limit, for example --limit 45");

  const command = testCommand(root);
  // A project with no test command writes one, or records why it has none. An older milestone
  // is not held for it: the brief lines decide.
  if (flags["no-tests"] !== undefined) {
    const why = redact(root, oneLine(String(flags["no-tests"]), "the reason").replace(/\s+/g, " ").trim());
    if (command) fail("bad-args", `the project rules have a test command (${command}). The check runs it: drop --no-tests`);
    if (!why) fail("bad-args", `say why the project has no tests: ${FACTORY} milestone check ${milestone.id} --no-tests "<why>"`);
    withBoardLock(root, () => setSection(root, milestone, NO_TESTS_PART, [`- ${today()} ${why}`]));
  }
  // F136: in the known mode the check holds the one review of the milestone. The agent records it.
  if (flags.reviewed !== undefined) {
    const said = redact(root, oneLine(String(flags.reviewed), "the review").replace(/\s+/g, " ").trim());
    if (said.split(" ").filter(Boolean).length < 5) fail("bad-args", `say what you reviewed and what you found, in 5 words or more: ${FACTORY} milestone check ${milestone.id} --reviewed "<what you reviewed and what you found>"`);
    withBoardLock(root, () => setSection(root, milestone, REVIEW_PART, [...readSection(root, milestone, REVIEW_PART), `- ${today()} ${said}`]));
  }
  const reviews = readSection(root, milestone, REVIEW_PART).map((l) => l.replace(/^- /, ""));
  const fresh = isNewItem(root, milestone);
  const noTests = (readSection(root, milestone, NO_TESTS_PART).pop() || "").replace(/^- (\d{4}-\d{2}-\d{2} )?/, "");
  let tests = { command, state: noTests ? "skipped" : "none", exitCode: null, durationMs: 0, tail: "", ...(noTests ? { reason: noTests } : {}) };
  if (command) {
    // The full suite is a heavy check: it waits its turn with the heavy checks of this machine.
    takeHeavyLock(root, command);
    if (!JSON_MODE) process.stderr.write(`running the tests: ${command} (limit ${limit} min)\n`);
    const r = await runLimited(root, command, limit * 60_000);
    tests = { command, state: r.timedOut ? "timed out" : r.exitCode === 0 ? "passed" : "failed", exitCode: r.exitCode, durationMs: r.durationMs, tail: r.exitCode === 0 ? "" : r.tail };
  }
  const gaps = briefGaps(root, milestone, readTickets(root));
  // The suite part holds the check when it failed, or when a milestone of this version has no
  // test command and no recorded reason.
  const suiteHolds = tests.state === "failed" || (tests.state === "none" && fresh);
  const mode = goalMode(root);
  const reviewMissing = mode === "known" && !reviews.length;
  const result = tests.state === "timed out" ? "timed out" : suiteHolds || gaps.length || reviewMissing ? "failed" : "passed";
  const coverage = checkCoverage(root, milestone);

  const stamp = new Date().toISOString();
  const testWords = command
    ? `tests ${tests.state} (${command}, exit ${tests.exitCode}, ${Math.round(tests.durationMs / 1000)} s)`
    : noTests ? `no tests: ${noTests}` : "no test command";
  const gapWords = gaps.length ? `${plural(gaps.length, "brief line")} open: ${gaps.map((g) => `${g.line} ${g.why}`).join(", ")}` : "brief lines ok";
  withBoardLock(root, () => {
    const kept = readSection(root, milestone, CHECK_PART).slice(-4);
    setSection(root, milestone, CHECK_PART, [...kept, `- ${stamp} ${result}: ${testWords}; ${gapWords}${reviewMissing ? "; the review is not recorded" : ""}; covered: ${coverage.covered}; head ${coverage.head}`]);
  });

  const lines = [`${milestone.id}  milestone check ${result}`];
  if (noTests) lines.push(`  no tests, and the reason is recorded: ${noTests}`);
  else if (!command) lines.push(`  No test command in the project rules. Write it under Checks, or run: ${FACTORY} milestone check ${milestone.id} --no-tests "<why>"`);
  else lines.push(`  ${testWords}`);
  if (tests.state === "timed out") lines.push(`  the tests passed the time limit of ${limit} min: they did not fail. Run again with a longer limit: ${FACTORY} milestone check ${milestone.id} --limit ${limit * 2}`);
  if (tests.state === "failed") {
    lines.push(`  the tests are red. Fix them. A red test can stay only when the test command of the project skips it and "## Known red checks" of ${PROJECT_RULES} names it. This command does not read that list.`);
    if (tests.tail) lines.push(...tests.tail.split("\n").slice(-15).map((l) => `    ${l}`));
  }
  for (const g of gaps) lines.push(`  ${g.line} ${g.text} - ${g.why}`);
  if (gaps.length) lines.push(`  each line of the brief needs a done ticket with proof: ${FACTORY} ticket checks <id> "<command>" or ${FACTORY} ticket evidence <id> <path>`);
  const review = mode !== "known"
    ? ""
    : reviewMissing
      ? `Known mode: this is the one review of ${milestone.id}, and the check does not pass until you record it. Review its work now against the "Done when" lists of its tickets: your own structured review or one second agent. High risk keeps its blind verification. Then: ${FACTORY} milestone check ${milestone.id} --reviewed "<what you reviewed and what you found>"`
      : `Known mode: the review of ${milestone.id} is recorded: ${reviews[reviews.length - 1]}`;
  if (review) lines.push(`  ${review}`);
  const ask = deleted.length
    ? ""
    : `What code can we delete? Look at what ${milestone.id} made old: ${FACTORY} size --waste, and code that no ticket needs. Delete it, then record the answer: ${FACTORY} milestone check ${milestone.id} --answer "<what you deleted, or nothing and why>"`;
  if (ask) lines.push(`  ${ask}`);
  lines.push(result === "passed"
    ? `  ${milestone.id} can fold: ${FACTORY} milestone fold ${milestone.id}`
    : fresh ? `  ${milestone.id} cannot fold while the check fails.` : `  ${milestone.id} is an old milestone: fold goes on with a warning, but fix what the check lists.`);

  out(
    {
      status: result === "passed" ? "ok" : "fail",
      command: "milestone check",
      item: milestone.id,
      result,
      tests,
      brief: gaps,
      mode,
      covered: coverage.covered,
      head: coverage.head,
      ...(review ? { review, reviewed: reviews } : {}),
      ...(ask ? { deleteQuestion: ask } : { deleted: deleted.map((l) => l.replace(/^- /, "")) }),
      path: milestone.path,
    },
    lines.join("\n"),
  );
  if (result !== "passed") process.exit(1);
}

// ─────────────────────────────────────────── the budget of a scope (F136)

/** Minutes of a budget such as 4h, 90m or 1.5d, or null. */
function budgetMinutes(text) {
  const m = String(text || "").trim().toLowerCase().match(/^(\d+(?:\.\d+)?)\s*(m|h|d)?$/);
  return m ? Math.round(Number(m[1]) * { m: 1, h: 60, d: 1440 }[m[2] || "h"]) : null;
}

/** The first ticket in progress of a milestone with a budget starts its clock. */
function startBudgetClock(root, milestoneId) {
  if (!milestoneId) return;
  const m = readMilestones(root).find((x) => x.id.toUpperCase() === String(milestoneId).toUpperCase());
  if (m && budgetMinutes(m.budget) && !m.started) setField(root, m, "started", new Date(attentionNow()).toISOString());
}

/** A milestone that passed its budget: { milestone, budget, minutes }, or null. */
function overBudget(milestone) {
  const limit = budgetMinutes(milestone?.budget);
  const since = Date.parse(milestone?.started || "");
  if (!limit || !Number.isFinite(since)) return null;
  const minutes = Math.floor((attentionNow() - since) / 60_000);
  return minutes > limit ? { milestone: milestone.id, budget: milestone.budget, minutes } : null;
}

/** factory milestone budget <id> <time>|none */
function cmdMilestoneBudget(root, positional) {
  const [id, given] = positional;
  const usage = `${FACTORY} milestone budget <id> <time, for example 4h or 90m>|none`;
  if (!id || !given) fail("bad-args", usage, { command: "factory help milestone" });
  const none = String(given).toLowerCase() === "none";
  if (!none && !budgetMinutes(given)) fail("bad-args", usage, { command: "factory help milestone" });
  withBoardLock(root, () => {
    const m = readMilestones(root).find((x) => x.id.toUpperCase() === String(id).toUpperCase());
    if (!m) fail("no-such-milestone", `no milestone with id ${id}`, { command: `${FACTORY} milestone list` });
    setField(root, m, "budget", none ? "" : String(given).trim());
    // A budget set after work started: its clock starts now, not at a start it never saw.
    const begun = readTickets(root).some((t) => (t.milestone || "").toUpperCase() === m.id.toUpperCase() && ["in-progress", "in-review", "done"].includes(t.status));
    if (!none && !m.started && begun) {
      m.started = new Date(attentionNow()).toISOString();
      setField(root, m, "started", m.started);
    }
    out(
      { status: "ok", command: "milestone budget", item: m.id, budget: none ? "" : String(given).trim(), started: m.started || null, path: m.path },
      none ? `${m.id} has no budget` : `${m.id} has a budget of ${String(given).trim()}. The clock starts at its first ticket in progress${m.started ? ` (it started ${m.started})` : ""}. When the work passes it, next says to record the rest and move to the next scope.`,
    );
  });
}
