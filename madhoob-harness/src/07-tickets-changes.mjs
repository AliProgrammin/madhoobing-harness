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
  // F143: in a project with a brief, each new ticket names its line, or says outside and why.
  if (brief && !serves.length) {
    fail("needs-serves", `${PATHS.brief} exists, so a new ticket names the line that it serves: --serves <R1,R2>, or --serves outside --why "<reason>". The lines: ${brief.map((l) => `${l.id}. ${l.text}`).join("; ") || "none"}`, { command: `${FACTORY} brief` });
  }
  const outsideWhy = serves.includes("OUTSIDE") ? oneLine(String(flags.why || ""), "--why").replace(/\s+/g, " ").trim() : "";
  if (brief && serves.includes("OUTSIDE") && !outsideWhy) fail("needs-serves", `a ticket outside the brief says why: --serves outside --why "<reason>"`, { command: `${FACTORY} brief` });
  const servesLine = !brief && !serves.length ? null : `serves:${serves.length ? " " + servesValue(serves) : ""}`;
  const typeName = (flags.type || "feature").toLowerCase();
  if (flags["breaks-live"] && typeName !== "bug") fail("bad-args", "--breaks-live is for a bug that breaks live use: add --type bug");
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
    const archivedIds = archivedTicketIds(root);
    const id = allocateId(tickets, letter, archivedIds);

    const blockedBy = (flags["blocked-by"] || "")
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

    const known = new Set([...tickets.map((t) => t.id.toUpperCase()), ...archivedIds]);
    const unknown = blockedBy.filter((b) => !known.has(b));
    if (unknown.length) {
      fail("unknown-blocker", `no such ticket: ${unknown.join(", ")}`, {
        command: `${FACTORY} ticket list`,
      });
    }
    refuseDeadBlockers(tickets, blockedBy);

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
    // F133: the proof that the goal of the user asks for.
    const goalProof = PROOF_KINDS.includes(readGoalState(root).proof) ? readGoalState(root).proof : "";

    const front = [
      "---",
      `id: ${id}`,
      `title: ${title}`,
      `milestone: ${milestone}`,
      `blocked-by: [${blockedBy.join(", ")}]`,
      "waiting-on:",
      `owner: ${owner}`,
      ...(servesLine ? [servesLine] : []),
      ...(outsideWhy ? [`outside-why: ${redact(root, outsideWhy)}`] : []),
      ...(flags["breaks-live"] ? ["breaks-live: yes"] : []),
      ...(touches.length ? [`touches: [${touches.join(", ")}]`] : []),
      ...(goalProof ? [`proof: ${goalProof}`] : []),
      // F132: the owner checks apply to a ticket made from this version on.
      `made: ${VERSION}`,
      "---",
    ].join("\n");

    const body = newTicketBody(typeKey);
    const titleNote = titleWarning(title);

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
        ...(hint ? { hint } : {}), ...(warnings.length ? { warnings } : {}), ...(titleNote ? { titleWarning: titleNote } : {}), layout: layout() },
      `created ${id}  ${title}\n  ${rel}` +
        (titleNote ? `\n  warning: ${titleNote}` : "") +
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

function resolveEvidencePath(root, given) {
  const rel = path.relative(root, path.resolve(root, given)).split(path.sep).join("/");
  const outside = (r) => r.startsWith("../") || r === ".." || path.isAbsolute(r);
  if (outside(rel)) fail("outside-project", `${given} is outside the project. Copy the proof into ${PATHS.artifacts} first.`);
  if (!fs.existsSync(path.join(root, rel))) fail("no-such-file", `no file at ${given}`);
  // A link inside the project that points out of it is outside too (B072).
  if (outside(path.relative(fs.realpathSync(root), fs.realpathSync(path.join(root, rel))).split(path.sep).join("/"))) {
    fail("outside-project", `${given} is a link to a file outside the project. Copy the proof into ${PATHS.artifacts} first.`);
  }
  return rel;
}

/** `ticket evidence <id> <path> ["<what it shows>"]`, and the same for a milestone. */
function cmdEvidence(root, kind, positional) {
  const [id, given, note] = positional;
  if (!id || !given) {
    fail("bad-args", `${FACTORY} ${kind} evidence <id> <path> ["<what it shows>"]   # a file that proves it`);
  }
  const rel = resolveEvidencePath(root, given);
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
  if (!id) fail("bad-args", `${FACTORY} ticket wait <id> "<what you need from the user, and the default you take without an answer>" --needs <reason> (--yes "<what occurs on yes>" --context "<what the work is, why it matters>" --recommend "<yes or no> - <why>" | --option "<label> - <what it means and costs>"...) --recommend "<label> - <why you recommend it>" --context "<what the work is, why it matters, and what changes for the user>" [--tried "<what you tried>"] [--blocker "<name>"] [--to requester|admin]   # or --clear`);
  // F142: a ticket that needs a login waits on the login, with no question of its own.
  if (flags.login !== undefined) {
    if (flags.clear || what || flags.needs) fail("bad-args", `--login takes no question, no --needs and no --clear: ${FACTORY} ticket wait ${id} --login "<name of a login in ## Access>"`);
    return waitOnLogin(root, id, flags.login);
  }
  if (flags.clear) {
    const t = findTicket(root, id);
    if (t?.login) withBoardLock(root, () => dropFields(root, findTicket(root, id), (key) => key === "login" || key === "login-since"));
  }
  if (!flags.clear && !what) {
    fail("bad-args", "say what the ticket waits on, in one line, and the default you take if the user does not answer - or pass --clear", {
      command: `${FACTORY} ticket wait ${id} "Can you make an admin token at /settings/api-tokens? - default: I test against the sandbox" --needs access --yes "I test the admin page against the live API with your token" --context "the sign-in test of the admin page" --tried "the CLI and the API have no command that makes a token"`,
    });
  }
  if (flags.to && !QUESTION_TO.includes(flags.to)) fail("bad-flag", `--to must be one of: ${QUESTION_TO.join(", ")}`);
  // F126: --default "<what you do>" is the same as " - default: <what you do>" in the text.
  const given = flags.clear ? "" : String(what).replace(/\s+/g, " ").trim();
  const extra = flags.default !== undefined && !splitDefault(given).default ? oneLine(String(flags.default), "the default").replace(/\s+/g, " ").trim() : "";
  const asked = extra ? `${given} - default: ${extra}` : given;
  // F126: the gate. A wait with no reason from the list is not recorded.
  const gate = flags.clear ? { needs: "", options: [], yes: "", recommend: "", why: "" } : needsGate(flags, splitDefault(asked).default, `${FACTORY} ticket wait ${id} ${JSON.stringify(asked)}`, splitDefault(asked).question);
  // F129: a blocker that the project rules mark "no" refuses; "not yet" parks with no card.
  const blocker = flags.clear ? { name: "", state: "" } : blockerGate(root, flags.blocker);
  withBoardLock(root, () => {
    const ticket = findTicket(root, id);
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    if (ticket.status === "done") fail("already-done", `${ticket.id} is in done/; nothing waits on it`);
    // F128: the user said not yet. A new question on a parked ticket asks the same thing again.
    if (!flags.clear && ticket.parked) {
      fail("parked", `${ticket.id} is parked: the user said not yet on ${ticket.parked.slice(0, 10)}. Do not ask again. ${FACTORY} ticket unpark ${ticket.id} brings the card back when the user asks for it.`, { command: `${FACTORY} status` });
    }
    const value = flags.clear ? "" : redact(root, asked);
    if (blocker.state === "not yet") {
      const stamp = new Date(attentionNow()).toISOString();
      const values = { "waiting-on": value, needs: gate.needs, options: gate.options.join(" | "), yes: gate.yes, recommend: gate.recommend, why: gate.why, blocker: blocker.name,
        context: redact(root, flat(flags.context, "the context")), tried: redact(root, flat(flags.tried, "the tried text")), "waiting-since": stamp, "asked-by": sessionIdentity() || "" };
      parkTicket(root, ticket, stamp, values, "blocker");
      return out({ status: "ok", command: "ticket wait", item: ticket.id, parked: stamp, blocker: blocker.name, path: ticket.path }, blocker.parkLine(ticket.id, `${FACTORY} ticket unpark ${ticket.id}`));
    }
    // F120: --undo says that the agent can reverse the default. The CLI takes it after the time limit.
    if (flags.clear && flags.undo !== undefined) fail("bad-args", "--undo marks a question; --clear ends one. Use one of them.");
    const undo = value
      ? redact(root, undoMark(flags.undo, { question: value, dflt: splitDefault(value).default, hint: `${FACTORY} ticket wait ${ticket.id} "<question> - default: <what you do>" --needs <reason> --yes "<what occurs on yes>" --context "<what the work is, why it matters>" --recommend "<yes or no> - <why>" --undo "<how to reverse it>"` }))
      : "";
    setField(root, ticket, "waiting-on", value);
    if (undo || ticket.undo) setField(root, ticket, "undo", undo);
    // F126: each wait records when it started: the 3 day default and the stop hook read it. The
    // same question asked again keeps its first time.
    // F128: the same question with new choices keeps its time, so an old card gets real choices.
    const sameQuestion = Boolean(value && ticket.waitingOn) && splitDefault(ticket.waitingOn).question.toLowerCase() === splitDefault(value).question.toLowerCase();
    const since = !value ? "" : sameQuestion && ticket.waitingSince ? ticket.waitingSince : new Date(attentionNow()).toISOString();
    if (since || ticket.waitingSince) setField(root, ticket, "waiting-since", since);
    if (gate.needs || ticket.needs) setField(root, ticket, "needs", gate.needs);
    if (gate.options.length || ticket.options.length) setField(root, ticket, "options", gate.options.join(" | "));
    for (const [key, v] of [["yes", gate.yes], ["recommend", gate.recommend], ["why", gate.why], ["blocker", blocker.name]]) if (v || ticket[key]) setField(root, ticket, key, v);
    if (ticket.rechecked && !sameQuestion) setField(root, ticket, "rechecked", "");
    // B084: the same question written again keeps the session that asked it first.
    const askedBy = !value ? "" : sameQuestion && ticket.askedBy ? ticket.askedBy : sessionIdentity() || "";
    if (askedBy || ticket.askedBy) setField(root, ticket, "asked-by", askedBy);
    // F122: the wait and its end go to the attention file. `--clear "<answer>"` says what the user answered.
    if (value) recordAttention(root, { event: "asked", kind: "wait", id: ticket.id, text: value, default: splitDefault(value).default });
    else if (ticket.waitingOn) recordAttention(root, { event: "answered", kind: "wait", id: ticket.id, ...(what ? { answer: redact(root, what.replace(/\s+/g, " ").trim()), usedDefault: tookDefault(what, splitDefault(ticket.waitingOn).default) } : {}) });
    // What the agent tried with its own tools before the step went to the user. It leaves
    // with the wait, so an old attempt never stands beside a new question.
    const tried = value ? redact(root, oneLine(String(flags.tried || ""), "the tried text").replace(/\s+/g, " ").trim()) : "";
    if (tried || ticket.tried) setField(root, ticket, "tried", tried);
    // What the work is. The user reads the question cold: the question first, then this
    // line (C046). It leaves with the wait, as the tried text does.
    const context = value ? redact(root, oneLine(String(flags.context || ""), "the context").replace(/\s+/g, " ").trim()) : "";
    if (context || ticket.context) setField(root, ticket, "context", context);
    const body = { status: "ok", command: "ticket wait", item: ticket.id, waitingOn: value, ...(gate.needs ? { needs: gate.needs } : {}), ...(gate.options.length ? { options: gate.options } : {}), ...(gate.yes ? { yes: gate.yes } : {}), ...(gate.recommend ? { recommend: gate.recommend } : {}), ...(gate.why ? { why: gate.why } : {}), ...(blocker.name ? { blocker: blocker.name } : {}), ...(context ? { context } : {}), ...(tried ? { tried } : {}), ...(undo ? { undo, defaultAfterMinutes: defaultAfterMinutes(root) } : {}), path: ticket.path };
    let human = value
      ? `${ticket.id} waits on the user: ${value}` + (context ? `\n  context: ${context}` : "") + (tried ? `\n  tried: ${tried}` : "") + `\n  needs the user for: ${gate.needs}` +
        `\n  next skips only this ticket. Do all work that needs no answer first. When no such work is left, the question page holds this question: ${FACTORY} questions --open` +
        (undo ? `\n  ${undoLine(root, undo)}` : splitDefault(value).default || gate.yes ? `\n  ${noAnswerLine(root, gate.needs, splitDefault(value).default, gate.yes)}` : "")
      : `${ticket.id} waits on nobody - it is back in the queue`;
    // A wait on one ticket does not stop the session: name the work that is free.
    const free = value ? freeWorkLine(root) : "";
    if (free) {
      body.freeWork = free;
      human += `\n  ${free}`;
    }
    // One question asked on two tickets is asked twice. Said, never refused.
    const same = value.toLowerCase();
    const twins = value
      ? readTickets(root).filter((t) => t.id !== ticket.id && t.status !== "done" && t.waitingOn.replace(/\s+/g, " ").trim().toLowerCase() === same)
      : [];
    const warnings = [];
    // F128: the user said no to a question of this ticket. Said, never refused.
    if (value && ticket.saidNo) {
      warnings.push(`the user said no on ${ticket.saidNo.slice(0, 10)} to: ${ticket.saidNo.replace(/^\d{4}-\d{2}-\d{2} - /, "")}. Do not ask the same thing again. Finish ${ticket.id} without that step, or cancel it.`);
    }
    if (twins.length) {
      warnings.push(`${twins.map((t) => t.id).join(", ")} already ${twins.length === 1 ? "waits" : "wait"} on the same question. Ask it once: clear this wait, or block ${ticket.id} on that ticket.`);
    }
    // A wait names the default the agent takes without an answer. Said, never refused (B044).
    if (value && !/\bdefault:/i.test(value)) {
      warnings.push(`this wait names no default. Add it: ${FACTORY} ticket wait ${ticket.id} ${JSON.stringify(`${value} - default: <what you do>`)} --needs ${gate.needs} ${gate.yes ? `--yes ${JSON.stringify(gate.yes)}` : gate.options.map((o) => `--option ${JSON.stringify(o)}`).join(" ")} --recommend ${JSON.stringify(gate.recommend)} --context ${JSON.stringify(context)}. A reversible choice is no wait: take the default and continue.`);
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
      if (outboxAppend(root, { kind: "question", to, ticket: ticket.id, text: value, ...(context ? { context } : {}), ...(tried ? { tried } : {}) })) {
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
    // M28: a blocked-by is an exit that holds while it is true. A cancelled blocker never reaches
    // done, and a ring never ends: both are refused.
    refuseDeadBlockers(tickets, on);
    const ring = blockRing(tickets, ticket.id.toUpperCase(), on);
    if (ring) fail("block-cycle", `${ticket.id} blocked by ${on.join(", ")} makes a ring: ${ring.join(" -> ")}. Nothing in a ring can reach done. Block on a ticket outside it.`);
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

// ─────────────────────────────────────────── changes: user-facing behavior feed

const CHANGE_STATUSES = ["live", "built", "blocked"];

function inferChangeStatus(where, explicitStatus) {
  if (explicitStatus !== undefined) {
    const s = String(explicitStatus).trim().toLowerCase();
    if (!CHANGE_STATUSES.includes(s)) {
      fail("bad-args", `--status must be one of: ${CHANGE_STATUSES.join(", ")}`);
    }
    return s;
  }
  const w = String(where || "");
  if (!/\bnot\s+live\b/i.test(w) && /\blive\b|https?:\/\//i.test(w)) return "live";
  if (/\bblocked\b/i.test(w)) return "blocked";
  return "built";
}

function readChanges(root) {
  const file = path.join(root, PATHS.changesJson);
  if (!fs.existsSync(file)) return { version: 1, entries: [] };
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    return {
      version: Number(data?.version) || 1,
      entries: Array.isArray(data?.entries) ? data.entries : [],
    };
  } catch {
    return { version: 1, entries: [] };
  }
}

/** One line of the feed. An answer of the user reads "Answer for <item>: <answer>". */
const changeLine = (e) => (["check-off", "warning"].includes(e.kind) ? `- ${e.behavior} (${e.date})` : e.kind === "answer" ? `- ${e.behavior}${e.question ? ` (question: ${e.question})` : ""} (${e.date})` : `- **${e.title}** (${e.status} - ${e.where}): ${e.behavior} (${e.date})`);

function renderChangesMd(entries) {
  const esc = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
  const latest = entries.length
    ? entries.map(changeLine)
    : ["- (no changes recorded yet)"];
  // F126: an answer of the user is news for the agent, not a feature.
  const rows = entries.filter((e) => !["answer", "check-off", "warning"].includes(e.kind)).map((e) => `| ${esc(e.title)} | ${esc(e.status)} | ${esc(e.where)} |`);
  return [
    "# Changes",
    "",
    "## Latest changes",
    "",
    ...latest,
    "",
    "## Current state",
    "",
    "| Feature | Status | Where |",
    "| --- | --- | --- |",
    ...rows,
    "",
  ].join("\n");
}

function writeChanges(root, data) {
  const payload = { version: 1, entries: Array.isArray(data.entries) ? data.entries : [] };
  const jsonFile = path.join(root, PATHS.changesJson);
  const mdFile = path.join(root, PATHS.changesMd);
  fs.mkdirSync(path.dirname(jsonFile), { recursive: true });
  fs.writeFileSync(jsonFile, JSON.stringify(payload, null, 2) + "\n");
  fs.writeFileSync(mdFile, renderChangesMd(payload.entries));
}

/** Append or update one behavior entry (newest first) and regenerate .factory/changes.md.
 *  Caller holds the board lock. */
function recordChange(root, { id, title, behavior, where, status, session }) {
  const data = readChanges(root);
  const cleanWhere = redact(root, String(where || "not live yet").replace(/\s+/g, " ").trim()) || "not live yet";
  const cleanBehavior = redact(root, String(behavior || title || "").replace(/\s+/g, " ").trim()) || String(title || "").trim();
  const entry = {
    id: String(id).toUpperCase(),
    title: String(title || "").trim(),
    behavior: cleanBehavior,
    where: cleanWhere,
    status: inferChangeStatus(cleanWhere, status),
    date: today(),
    reported: false,
    session: session || "",
  };
  const rest = data.entries.filter((e) => String(e?.id || "").toUpperCase() !== entry.id);
  data.entries = [entry, ...rest];
  writeChanges(root, data);
  return entry;
}

/** Mark all unreported entries in .factory/changes.json as reported. Returns the entries marked.
 *  Caller holds the board lock. */
function markChangesReported(root) {
  const file = path.join(root, PATHS.changesJson);
  if (!fs.existsSync(file)) return [];
  const data = readChanges(root);
  const unreported = data.entries.filter((e) => e && e.reported === false);
  if (!unreported.length) return [];
  for (const e of data.entries) if (e) e.reported = true;
  writeChanges(root, data);
  return unreported;
}

function cmdChanges(root, flags = {}) {
  let marked = [];
  let data;
  if (flags["mark-reported"]) {
    withBoardLock(root, () => {
      marked = markChangesReported(root);
      data = readChanges(root);
    });
  } else {
    data = readChanges(root);
  }
  const entries = data.entries;
  const latest = flags.all
    ? entries.slice(0, 10)
    : flags["mark-reported"]
      ? marked
      : entries.filter((e) => e && e.reported === false);
  const features = entries.filter((e) => e && !["answer", "check-off", "warning"].includes(e.kind));
  const currentState = (flags.all ? features : features.slice(0, 10)).map((e) => ({
    id: e.id,
    title: e.title,
    status: e.status,
    where: e.where,
  }));

  const tickets = readTickets(root);
  const doneIds = new Set([...tickets.filter((t) => t.status === "done").map((t) => t.id.toUpperCase()), ...archivedTicketIds(root)]);
  const inProgress = tickets
    .filter((t) => t.status === "in-progress" || t.status === "in-review")
    .map((t) => ({ id: t.id, title: t.title, status: t.status, session: t.session || null }));
  const nextReadyTicket = tickets
    .filter(
      (t) =>
        t.status === "todo" &&
        mine(t, "") &&
        !t.waitingOn &&
        !t.later &&
        t.blockedBy.every((b) => doneIds.has(b.toUpperCase())),
    )
    .sort((a, b) => a.id.localeCompare(b.id))[0] || null;
  const nextReady = nextReadyTicket ? { id: nextReadyTicket.id, title: nextReadyTicket.title } : null;

  const needsDecision = [
    ...tickets
      .filter((t) => OPEN_STATUSES.includes(t.status) && t.waitingOn && !splitDefault(t.waitingOn).default)
      .map((t) => ({ kind: "ticket", item: t.id, question: t.waitingOn, ...(t.context ? { context: t.context } : {}), ...(t.tried ? { tried: t.tried } : {}) })),
    ...readQuestions(root)
      .questions.filter((q) => isOpen(q) && !questionDefault(q))
      .map((q) => ({ kind: "question", item: `Q${q.n}`, question: q.text, ...(q.context ? { context: q.context } : {}), ...(q.tried ? { tried: q.tried } : {}) })),
    ...allTargets(root)
      .filter((t) => t.stop)
      .map((t) => ({ kind: "target", item: t.item, question: t.stop.question })),
  ];

  const esc = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
  const lines = [];
  lines.push("## Latest changes");
  if (latest.length) {
    for (const e of latest) lines.push(changeLine(e));
  } else {
    lines.push("- (no unreported changes)");
  }
  lines.push("");
  lines.push("## Current state");
  if (currentState.length) {
    lines.push("| Feature | Status | Where |");
    lines.push("| --- | --- | --- |");
    for (const e of currentState) lines.push(`| ${esc(e.title)} | ${esc(e.status)} | ${esc(e.where)} |`);
  } else {
    lines.push("(no changes recorded yet)");
  }
  lines.push("");
  lines.push("## In progress / Next");
  if (inProgress.length) {
    for (const t of inProgress) lines.push(`- ${t.id} (${t.status}): ${t.title}`);
  }
  if (nextReady) {
    lines.push(`- Next ready: ${nextReady.id} - ${nextReady.title}`);
  }
  if (!inProgress.length && !nextReady) {
    lines.push("- (none)");
  }
  lines.push("");
  lines.push("## Needs your decision");
  if (needsDecision.length) {
    for (const d of needsDecision) lines.push(`- ${d.item}: ${d.question}${d.context ? ` (context: ${d.context})` : ""}${d.tried ? ` (tried: ${d.tried})` : ""}`);
  } else {
    lines.push("- (none)");
  }
  if (flags["mark-reported"]) {
    lines.push("");
    lines.push(`Marked ${plural(marked.length, "change")} as reported.`);
  }

  out(
    {
      status: "ok",
      command: "changes",
      path: PATHS.changesJson,
      markdownPath: PATHS.changesMd,
      latest,
      currentState,
      inProgress,
      nextReady,
      needsDecision,
      ...(flags["mark-reported"] ? { markedReported: marked.length } : {}),
    },
    lines.join("\n"),
  );
}

function cmdTicketMove(root, positional, flags = {}) {
  const [id, status] = positional;
  if (!id || !status) fail("bad-args", "factory ticket move <id> <" + ALL_STATUSES.join("|") + ">");
  if (!ALL_STATUSES.includes(status)) {
    fail("bad-status", `status must be one of: ${ALL_STATUSES.join(", ")}`);
  }
  const recordFeed = status === "done" && (flags.behavior !== undefined || flags.where !== undefined || flags.status !== undefined);
  if (recordFeed && flags.status !== undefined) inferChangeStatus(flags.where, flags.status);
  const review = status === "in-review" && flags.waits !== undefined ? reviewAtMove(flags) : null;
  if (flags.waits !== undefined && status !== "in-review") fail("bad-args", "--waits goes with the move to in-review");
  const me = callerOf(flags);
  if (flags.as) beat(root, me);

  withBoardLock(root, () => {
    const ticket = findTicket(root, id);
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    if (review) checkReview(ticket, review.kind, review.why);
    const from = guardHeld(root, ticket, flags);
    const { body, human } = moveTicket(root, ticket, status, me, from, review);
    if (recordFeed) {
      body.change = recordChange(root, {
        id: ticket.id,
        title: ticket.title,
        behavior: flags.behavior || ticket.title,
        where: flags.where || "not live yet",
        status: flags.status,
        session: me || "",
      });
    }
    out(body, human);
  });
}

/** factory start <id> [--slot <name>]: move <id> to in-progress, optionally taking a slot. */
function cmdStart(root, positional, flags = {}) {
  const [id] = positional;
  if (!id) fail("bad-args", `${FACTORY} start <id> [--slot <name>] [--take] [--as <name>]`);
  const me = callerOf(flags);
  if (flags.as) beat(root, me);

  let moved;
  withBoardLock(root, () => {
    const ticket = findTicket(root, id);
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    const from = guardHeld(root, ticket, flags);
    moved = moveTicket(root, ticket, "in-progress", me, from);
  });

  let slotInfo = null;
  if (flags.slot) {
    slotInfo = takeSlot(root, flags, flags.slot);
  }
  const slotLine = slotInfo
    ? `\n  slot ${slotInfo.slot} (${slotInfo.name})${slotInfo.again ? " - already yours" : ""}`
    : "";
  // F144: the memory that fits the words of the ticket, from the index and the archive.
  let fit = null;
  try {
    fit = memoryFit(root, findTicket(root, id));
  } catch {}
  out(
    { ...moved.body, command: "start", ...(slotInfo ? { slot: slotInfo } : {}), ...(fit ? { memory: fit } : {}) },
    moved.human + slotLine + memoryFitLines(fit),
  );
}

/** factory done <id> / factory ticket done <id> "<check>"...: record checks/evidence,
 *  move to done, record user-facing change entry, and optionally free a slot. */
function cmdTicketDone(root, positional, flags = {}) {
  const [id, ...commands] = positional;
  if (!id) fail("bad-args", `${FACTORY} done <id> [--behavior "<what changed>"] [--where "<where>"] [--status live|built|blocked] [--check "<cmd>"] [--evidence <path> [note]] [--free-slot <name>]`);
  const allChecks = [...commands, ...(Array.isArray(flags.check) ? flags.check : [])];
  const ran = allChecks.map((c) => oneLine(String(c), "a command").trim()).filter(Boolean);
  if (flags.status !== undefined) inferChangeStatus(flags.where, flags.status);
  const evidenceItems = (Array.isArray(flags.evidence) ? flags.evidence : []).map(({ file, note }) => ({
    rel: resolveEvidencePath(root, file),
    note: String(note || "").replace(/\s+/g, " ").trim(),
  }));
  const me = callerOf(flags);
  if (flags.as) beat(root, me);

  let result;
  withBoardLock(root, () => {
    const ticket = findTicket(root, id);
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    const from = guardHeld(root, ticket, flags);
    if (ran.length) recordChecks(root, ticket, ran);
    const addedEvidence = evidenceItems.length ? addEvidence(root, ticket, evidenceItems) : [];
    const { body, human } = moveTicket(root, ticket, "done", me, from);
    const change = recordChange(root, {
      id: ticket.id,
      title: ticket.title,
      behavior: flags.behavior || ticket.title,
      where: flags.where || "not live yet",
      status: flags.status,
      session: me || "",
    });
    result = { ticket, body, human, addedEvidence, change };
  });

  let freedSlot = null;
  if (flags["free-slot"]) {
    freedSlot = freeSlot(root, flags, flags["free-slot"]);
  }
  const extraLines = [
    ...(ran.length ? [`${result.ticket.id}  checks recorded: ${ran.join(", ")}`] : []),
    ...(result.addedEvidence.length ? [`${result.ticket.id}  evidence recorded: ${result.addedEvidence.join(", ")}`] : []),
  ];
  const slotNote = freedSlot
    ? `\n  ${freedSlot.freed.length ? `slot ${freedSlot.freed.join(", ")} (${freedSlot.name}) is free` : `no slot held as ${freedSlot.name}`}`
    : "";
  out(
    {
      ...result.body,
      command: "ticket done",
      ...(ran.length ? { checks: ran } : {}),
      ...(result.addedEvidence.length ? { evidenceRecorded: result.addedEvidence } : {}),
      change: result.change,
      ...(freedSlot ? { slotFreed: freedSlot } : {}),
    },
    (extraLines.length ? extraLines.join("\n") + "\n" : "") + result.human + slotNote,
  );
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
function moveTicket(root, ticket, status, session, takenFrom, review = null) {
  // F132, F133: a ticket that an owner cannot read cold, or with no proof that the user asked
  // for, does not reach in-review or done. The refusal exits before anything moves.
  const unclear = ownerCheck(root, ticket, status);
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
    if (ticket.waitingOn) recordAttention(root, { event: "answered", kind: "wait", id: ticket.id });
    clearWait(root, moved);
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
    // F137: work that starts is work of now.
    if (ticket.later && ["in-progress", "in-review", "done"].includes(status)) dropFields(root, moved, (key) => key === "later" || key === "later-why");
    // F136: the clock of a scope with a budget starts at its first ticket in progress.
    if (status === "in-progress") startBudgetClock(root, ticket.milestone);
    // F141: a ticket in review says what it waits for. With no word from the agent: a live proof.
    if (status === "in-review") {
      setReviewWaits(root, moved, review?.kind || ticket.reviewWaits || "proof", review ? review.why : ticket.reviewWhy);
      setField(root, moved, "review-since", new Date(attentionNow()).toISOString());
    }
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
    const doneNow = new Set([...readTickets(root).filter((t) => t.status === "done").map((t) => t.id.toUpperCase()), ...archivedTicketIds(root)]);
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
    if (unclear.length) {
      body.unclear = unclear;
      human += unclear.map((u) => `\n  warning: ${u}`).join("");
    }
    if (body.blockersOpen) human += `\n  warning: ${body.blockersOpen}`;
    if (takenFrom) human += `\n  it was held by session ${takenFrom}, which hears of this move at its next command`;
    if (ticket.waitingOn) human += `\n  wait cleared: ${ticket.waitingOn}`;
    if (commits.length) human += `\n  ${commits.length} commit${commits.length === 1 ? "" : "s"} recorded in the ticket`;
    if (linked.length) human += `\n  evidence linked: ${linked.join(", ")}`;
    // F126: the 3 day rule gave this ticket to the user. A person can move it. An agent session
    // hears which question holds it, and how the ticket comes back. The move is not refused.
    const held = status === "in-progress" && session ? heldDecision(root, ticket) : null;
    if (held) {
      body.heldForUser = { item: held.item, question: held.question, outcome: held.outcome, message: held.message };
      body.warning = `${ticket.id} is held for the user: "${held.question}" had ${held.reason}. ${held.outcome === "no" ? "The answer is no" : `The default stands: ${held.default}`}. Do not build it before the user answers. After the user's answer, ${FACTORY} ticket own ${ticket.id} --clear gives the ticket back. When the user changes the decision, record it too: ${FACTORY} ask --reversed ${held.n} "<what the user said>".`;
      human += `\n  warning: ${body.warning}`;
    }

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

    // F136: the known mode replaces the review for each ticket, for this goal.
    if (status === "done" && goalMode(root) === "known") {
      body.knownMode = knownModeLine(ticket.milestone);
      human += `\n  ${body.knownMode}`;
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
          ? ` ${waiting.map((t) => t.id).join(", ")} ${waiting.length === 1 ? "names" : "name"} it in blocked-by: a cancelled blocker holds nothing back, so ${waiting.length === 1 ? "it is" : "they are"} free work now.`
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
          `at the most - append "Proof rounds: N" there as you go. Run the milestone check: ${FACTORY} milestone check ${ticket.milestone}. It runs the tests of the project rules and lists the lines of the brief with no proof` +
          (goalMode(root) === "known" ? ", and it holds the one review of the milestone in the known mode" : "") +
          `. To fold its done tickets into one archive after the check passes: ${FACTORY} milestone fold ${ticket.milestone}. Then ${FACTORY} next.`;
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

