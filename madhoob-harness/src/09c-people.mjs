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
