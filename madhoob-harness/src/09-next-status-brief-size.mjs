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

/** Waits with the same words are one decision for the user: one answer frees each ticket in
 *  the group. `textOf` reads the wait text and `idOf` the ticket id of one entry. */
function groupWaits(list, textOf, idOf) {
  const groups = new Map();
  for (const w of list) {
    const key = String(textOf(w) || "").replace(/\s+/g, " ").trim().toLowerCase();
    if (!groups.has(key)) groups.set(key, { on: textOf(w), items: [], first: w });
    groups.get(key).items.push(idOf(w));
  }
  return [...groups.values()];
}

// A session with no sign of life for this long does not come back. Its tickets in
// in-progress go back to todo, so the board shows the work that is free.
const DEAD_SESSION_MS = 3 * 24 * 60 * 60_000;

/** Put the in-progress tickets of a dead session back in todo. The ticket keeps its text and
 *  its wait: only the place and the session change. A session with no heartbeat file is
 *  unknown, not dead, and keeps its tickets. Returns what moved. */
function freeDeadTickets(root) {
  const freed = [];
  const ours = envSessions();
  for (const ticket of readTickets(root)) {
    if (ticket.status !== "in-progress" || !ticket.session || ours.has(ticket.session)) continue;
    const age = heartbeatAge(root, ticket.session);
    if (age === null || age < DEAD_SESSION_MS) continue;
    try {
      const from = path.join(root, ticket.path);
      const rel = path.join(HOME, "tickets", "todo", ticket.file);
      fs.mkdirSync(path.join(root, HOME, "tickets", "todo"), { recursive: true });
      setField(root, { ...ticket }, "session", "");
      // F126: the wait stays, but the dead session no longer hears its answer: any session does.
      if (ticket.askedBy === ticket.session) setField(root, { ...ticket }, "asked-by", "");
      fs.renameSync(from, path.join(root, rel));
      dropClaim(root, ticket.id);
      const days = Math.floor(age / (24 * 60 * 60_000));
      noteTaken(root, ticket.session, ticket.id, `the board (no sign of life for ${days} days: back in todo)`);
      freed.push({ item: ticket.id, session: ticket.session, days });
    } catch {}
  }
  return freed;
}

/** The work that is free now, as one line for a session that just recorded a question. It
 *  reads `next --peek` in a child process, so it changes nothing. "" when nothing is free. */
function freeWorkLine(root) {
  try {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), "next", "--peek", "--json"], { cwd: root, encoding: "utf8", timeout: 15_000 });
    const next = JSON.parse(r.stdout);
    if (!next.item || next.action === "stop") return "";
    const more = (next.alsoReady || []).filter((t) => t.mark === "free").length;
    return `free work now: ${next.item} ${next.title || ""}`.trim() + `. Do not stop for this question: run ${next.hint || `${FACTORY} start ${next.item}`}` + (more ? ` (${more} more free)` : "");
  } catch {
    return "";
  }
}

function cmdNext(root, flags) {
  // A plain next of a session claims what it hands out. The board lock makes two such calls
  // one after the other, so the second one sees the first claim and gets other work.
  const asker = flags?.session ? safeSession(flags.session) : sessionIdentity();
  // F120: a marked question past the time limit takes its default, before the board is read. It
  // runs on --peek too, so the stop hook runs it: the clock decides, not the caller. Only a
  // plain next records that the session read the decision.
  applyDefaultAfter(root);
  const decided = untoldDecisions(root, asker, { shared: Boolean(flags?.shared), mark: !flags?.peek });
  // F128: the user said no to a question of a ticket with work. Said one time for the board.
  const saidNo = saidNoNotices(root, { mark: !flags?.peek });
  if (!flags?.peek && asker) return withBoardLock(root, () => nextAnswer(root, flags, decided, saidNo));
  return nextAnswer(root, flags, decided, saidNo);
}

function nextAnswer(root, flags, decided = [], saidNo = []) {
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

  // Said on stderr, so the answer of next keeps its form.
  const freed = peek ? [] : freeDeadTickets(root);
  if (freed.length) {
    process.stderr.write(
      `freed: ${freed.map((f) => f.item).join(", ")} went back to todo. ` +
        `${[...new Set(freed.map((f) => f.session))].map((s) => `Session ${s}`).join(", ")} had no sign of life for ${Math.min(...freed.map((f) => f.days))} days or more.\n`,
    );
  }

  const tickets = readTickets(root);
  // Handing out work from a contradictory board is worse than stopping.
  refuseIfAmbiguous(tickets);
  const doneIds = new Set([...tickets.filter((t) => t.status === "done").map((t) => t.id.toUpperCase()), ...archivedTicketIds(root)]);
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
  const scoutNotice = readScoutBanner(root, doneIds.size);
  const scoutLine = scoutNotice
    ? `Brownfield trust check: ${scoutNotice.file} found ${scoutNotice.summary}. Verify claims against code, schema, and git before trusting inherited docs, comments, or tests.`
    : "";
  const say = (obj, human) => {
    const withScoutHint = scoutLine ? { ...obj, hint: obj.hint ? `${obj.hint} ${scoutLine}` : scoutLine } : obj;
    const body = { command: "next", ...withScoutHint, ...counts, ...(scoutNotice ? { scout: scoutNotice } : {}), ...(install.length ? { install } : {}), ...(readme ? { readme } : {}), ...(waste ? { waste } : {}), ...(newUserPass ? { newUserPass } : {}), ...(outsideBrief ? { outsideBrief } : {}), ...(resumed ? { resumed: true, ...(pausedBy ? { pausedBy } : {}) } : {}), ...(stale ? { stale } : {}), ...(behind ? { behind } : {}), ...(decided.length ? { decided } : {}), ...(saidNo.length ? { saidNo } : {}) };
    out(body, human + (decided.length ? `\n\ndecided without you:\n  ${decided.map(decidedNote).join("\n  ")}` : "") +
      (saidNo.length ? `\n\nanswers of the user:\n  ${saidNo.map((s) => s.message).join("\n  ")}` : "") + (scoutLine ? `\n\n${scoutLine}` : "") + (readme ? `\n\nreadme: ${readme}` : "") +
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
  const parkedByUser = []; // F128: the user said not yet. next gives it to nobody.
  const laterWork = []; // F137: in Later, not for now. next gives it to nobody.
  let holder;
  for (const t of open) {
    const missing = t.blockedBy.filter((b) => !doneIds.has(b.toUpperCase()));
    if (t.parked) parkedByUser.push(t);
    else if (t.later) laterWork.push(t);
    else if (t.status === "blocked") stalledOutside.push(t);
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
  // A question with a default holds no work and stops nothing: status shows it (B076).
  const asked = openQuestions(root, session, Boolean(flags?.shared)).filter((q) => !questionDefault(q));
  const scope = goalScope(root, session, tickets);
  const inGoal = (t) => scope.all || !scope.milestones.size || (session && t.session === session) || scope.milestones.has(t.milestone);
  // F126: a question blocks no work, as a ticket wait does: next hands out each free ticket. Only
  // a question that the goal itself waits on (--blocks-goal) leaves nothing to hand out.
  let handout = unblocked;
  if (asked.some((q) => q.blocksGoal)) handout = [];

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
    for (const q of asked) waiting.push({ id: `Q${q.n}`, waitingOn: q.text, ...(q.context ? { context: q.context } : {}), ...(q.tried ? { tried: q.tried } : {}), question: true });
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
    for (const g of groupWaits(waiting, (t) => t.waitingOn, (t) => t.id)) {
      const t = g.first;
      parts.push(
        g.items.length === 1
          ? `${t.id} waits on you: ${t.waitingOn}` + (t.context ? ` (context: ${t.context})` : "") + (t.tried ? ` (tried: ${t.tried})` : "")
          : `1 answer frees ${g.items.length} tickets (${g.items.join(", ")}): ${g.on}`,
      );
    }
    if (parkedByUser.length) {
      parts.push(`${parkedByUser.map((t) => t.id).join(", ")} ${parkedByUser.length === 1 ? "is" : "are"} parked: the user said not yet. ${FACTORY} ticket unpark <id> brings one back when the user asks.`);
    }
    if (laterWork.length) {
      parts.push(`${laterWork.map((t) => t.id).join(", ")} ${laterWork.length === 1 ? "is" : "are"} in Later: not for now. ${FACTORY} ticket now <id> brings one back.`);
    }
    if (unblocked.length) {
      parts.push(`${unblocked.map((t) => t.id).join(", ")} ${unblocked.length === 1 ? "is" : "are"} free, but not in the goal while ${asked.map((q) => `Q${q.n}`).join(", ")} ${asked.length === 1 ? "waits" : "wait"}.`);
    }
    const reason = `Nothing unblocked. ${parts.join(" ")}`;
    return say(
      {
        action: "stop",
        item: null,
        reason,
        ...(waiting.length ? { waiting: waiting.map((t) => ({ item: t.id, on: t.waitingOn, ...(t.context ? { context: t.context } : {}), ...(t.tried ? { tried: t.tried } : {}), ...(t.target ? { kind: "target" } : {}), ...(t.question ? { kind: "question" } : {}), ...(!t.target && !t.question && splitDefault(t.waitingOn).default ? { default: true } : {}) })) } : {}),
        ...(stalledOutside.length ? { blockedExternally: stalledOutside.map((t) => t.id) } : {}),
        ...(theirs.length ? { ownedElsewhere: theirs.map((t) => ({ item: t.id, owner: t.owner })) } : {}),
        ...(held.length ? { heldElsewhere: held.map((t) => ({ item: t.id, session: t.session })) } : {}),
        ...(dead.length ? { cancelledBlockers: dead } : {}),
        ...(rings.length ? { cycles: rings } : {}),
        ...(parkedByUser.length ? { parked: parkedByUser.map((t) => t.id) } : {}),
        ...(laterWork.length ? { later: laterWork.map((t) => t.id) } : {}),
        hint: waiting.length
          ? `Nothing here is yours until the user answers. Do all work with no ticket that needs no answer first. The question page holds each question with a reason: ${FACTORY} questions --open. ${FACTORY} ticket move <id> <status> clears the wait when it arrives.` +
            (asking.length ? ` A target question clears on the user's answer: a raised plateau or cap in the block, or ${FACTORY} target reset <milestone>.` : "") +
            (asked.length ? ` Ask all open questions in one batch on the question page, and stop. ${FACTORY} ask --answer <n> "<answer>" records an answer that the user gives in the session.` : "")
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
    const ask = `${FACTORY} ticket wait ${pick.id} "<question> - default: <what you do>" --needs direction --yes "<what you build>" --tried "<what you tried>"`;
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

  // in-progress waits on a build; with review-gates off (default 3-lane flow), tickets go
  // straight from in-progress to done via `./factory done`. in-review still works when used.
  const reviewGates = hasReviewGates(root);
  // F136: in the known mode a normal-risk ticket needs its green checks only. The one review of
  // the milestone comes at the milestone check.
  const known = goalMode(root) === "known";
  const knownLine = ` Known mode: a normal-risk ticket needs its green checks only, with no review for the ticket. The one review comes at ${FACTORY} milestone check ${pick.milestone || "<milestone>"}. High risk keeps its blind verification.`;
  const parked = waiting.length
    ? ` ${waiting.map((t) => t.id).join(" and ")} ${waiting.length === 1 ? "waits" : "wait"} on the user; ${pick.id} does not.`
    : " Nothing on this board waits on the user.";
  let hint =
    pick.status === "todo"
      ? (reviewGates ? `${FACTORY} ticket move ${pick.id} in-progress` : `${FACTORY} start ${pick.id}`) + (known ? `.${knownLine}` : "")
      : pick.status === "in-progress"
        ? (reviewGates
            ? `Finish what ${pick.id} is waiting on, then ${FACTORY} ticket move ${pick.id} in-review.`
            : `Finish what ${pick.id} is waiting on, then ${FACTORY} done ${pick.id} --behavior "<what changed>" --where "<where>".`) + (known ? knownLine : "")
        : (known
          ? `Check ${pick.id} against its Done when list with its green checks.${knownLine} Then ${FACTORY} ticket move ${pick.id} done.`
          : `Review ${pick.id} against its Done when list. Low risk: check it yourself. Normal risk: green checks and one review (your own structured review or a second agent). Use blind verification only at a milestone end, before a push, or for high risk. Use browser-qa for a UI journey. Then ${FACTORY} ticket move ${pick.id} done.`) +
          (reviewGates
            ? " Only at a review gate before the handoff does it wait: ask, then stop. After the handoff, record it with ticket wait and continue."
            : parked);

  const entry = record(pick.id, pick.status);
  const pendingMove = reviewGates
    ? `${FACTORY} ticket move ${pick.id} ${{ todo: "in-progress", "in-progress": "in-review", "in-review": "done" }[pick.status]}`
    : pick.status === "todo"
      ? `${FACTORY} start ${pick.id}`
      : `${FACTORY} done ${pick.id}`;
  const stalled =
    entry.count >= 3 ? { item: pick.id, times: entry.count, since: entry.since } : null;
  if (stalled) {
    hint += ` Handed out ${entry.count} times without moving - the pending move is ${pendingMove}.`;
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
  // F136: a scope past its time budget. The agent records the rest and moves to the next scope.
  const over = overBudget(home);
  if (over) {
    over.hint = `${over.milestone} passed its budget of ${over.budget}: ${over.minutes} min since its first ticket started. Record the rest that can wait: ${FACTORY} ticket later <id> "<why>" for each open ticket of ${over.milestone}, then ${FACTORY} next gives the next scope. Finish only what the scope cannot ship without.`;
    hint += ` ${over.hint}`;
  }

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
  const parallel = `Start an agent for each one that touches other files than ${pick.id}, and take a slot for each: ${FACTORY} slot take --as <name>. ${PARALLEL_RULES}`;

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
      ...(asked.length ? { questions: asked.map((q) => ({ n: q.n, text: q.text, ...(q.context ? { context: q.context } : {}), ...(q.default ? { default: q.default } : {}) })) } : {}),
      ...(held.length ? { heldElsewhere: held.map((t) => ({ item: t.id, session: t.session })) } : {}),
      ...(freedFrom ? { freedFrom } : {}),
      ...(handoff ? { handoff } : {}),
      // Whether review-gates are enabled (via `review-gates: on` in config or the legacy skill).
      // The stop engine reads it from this payload so it never has to know host layout.
      reviewGates,
      ...(stalled ? { stalled } : {}),
      ...(firstSlice ? { firstSlice: { milestone: home.id, path: home.path } } : {}),
      ...(over ? { overBudget: over } : {}),
      ...(known ? { mode: "known" } : {}),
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
      (over && !stalled ? `\n  ${over.hint}` : "") +
      (known && !stalled ? `\n ${knownLine}` : "") +
      (ordering ? `\n\n  ${ordering.message}` : "") +
      warningLines(warnings),
  );
}

// ─────────────────────────────────────────── status: what runs, what is left, what needs the user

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

// ─────────────────────────────────────────── attention: what the questions cost the user (F122)

// Each question to the user leaves 2 lines in one append-only file: one when it is asked, one
// when it is answered. The file is local state, like questions.json: it holds question text,
// and an append-only file that each worktree writes does not merge. Each line is JSON:
//   { at, event: "asked", kind: "ask"|"wait"|"review", id, text, default? }
//   { at, event: "answered", kind, id, answer?, usedDefault?, asked?, questions?: [{ text, usedDefault }] }
//   { at, event: "closed", kind, id }      - the question left with no answer
//   { at, event: "answered", ..., usedDefault: true, byTimeLimit: true, minutes } - F120: the
//     time limit took the default; at is the end of the limit, not the time of the check
const ATTENTION_FILE = ["state", "attention.jsonl"];
const ATTENTION_DAYS = 7;

/** The time now. FACTORY_NOW sets it, so that a test gets exact numbers. */
function attentionNow() {
  const set = Date.parse(process.env.FACTORY_NOW || "");
  return Number.isFinite(set) ? set : Date.now();
}

/** One line in the attention file. A failed write never stops the command. */
function recordAttention(root, entry) {
  if (!root) return;
  try {
    const file = path.join(root, HOME, ...ATTENTION_FILE);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify({ at: new Date(attentionNow()).toISOString(), ...entry }) + "\n");
  } catch {}
}

/** True when the answer is the recorded default: the same words, or the word "default". */
function tookDefault(answer, dflt) {
  const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").replace(/[.!]+$/, "").trim();
  if (!norm(dflt) || !norm(answer)) return false;
  return norm(answer) === norm(dflt) || ["default", "the default", "take the default"].includes(norm(answer));
}

/** The answered questions in the feedback of a plan review. An answer line that ends with
 *  "(your recommendation)" is the default. */
function reviewAnswers(feedback) {
  const found = [];
  let title = null;
  for (const line of String(feedback || "").split(/\r?\n/)) {
    const head = line.match(/^#{1,6}\s+Q\d+[.:]\s*(.+?)(?:\s*\(lines? [^)]*\))?\s*$/);
    const answer = line.match(/^Answer:\s*(.*)$/);
    if (head) title = head[1];
    else if (answer && title !== null) {
      found.push({ text: title, usedDefault: /\(your recommendation\)\s*$/.test(answer[1]) });
      title = null;
    } else if (/^#{1,6}\s/.test(line)) title = null;
  }
  return found;
}

/** The end of a plan review: an answer, or a page that closed with no answer. */
function reviewAttention(root, id, review) {
  if (!review || review.decision === "dismissed") return recordAttention(root, { event: "closed", kind: "review", id });
  recordAttention(root, { event: "answered", kind: "review", id, ...(typeof review.at === "string" ? { at: review.at } : {}), questions: reviewAnswers(review.feedback) });
}

/** The topic of a question: for a plan question, the title before the first colon. For each
 *  other question, and for a plan title with no colon, the first 3 words. */
function questionTopic(kind, text) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  const colon = t.indexOf(":");
  const head = kind === "review" && colon > 0 ? t.slice(0, colon) : t.split(" ").slice(0, 3).join(" ");
  return head.replace(/[?.!,;:]+$/, "").trim();
}

/** The cost of the questions in the last 7 days, read from the attention file. Work facts
 *  only: it counts minutes that passed, and it estimates nothing. */
function attentionNumbers(root) {
  const now = attentionNow();
  const from = now - ATTENTION_DAYS * 86_400_000;
  let raw = "";
  try {
    raw = fs.readFileSync(path.join(root, HOME, ...ATTENTION_FILE), "utf8");
  } catch {}
  const events = raw.split("\n").flatMap((line) => {
    try {
      const e = JSON.parse(line);
      const t = Date.parse(e.at);
      return e && e.kind && e.id && Number.isFinite(t) && t <= now ? [{ ...e, t }] : [];
    } catch {
      return [];
    }
  }).map((e, i) => ({ ...e, i })).sort((a, b) => a.t - b.t || a.i - b.i);

  // Pair each asked line with the next answered or closed line of the same question.
  const open = new Map();
  const waits = [];
  for (const e of events) {
    const key = `${e.kind}:${e.id}`;
    let w = open.get(key);
    if (e.event === "asked") {
      // A question asked again while it is open is the same wait.
      if (w) Object.assign(w, { text: e.text || w.text, default: e.default || "" });
      else {
        w = { kind: e.kind, text: e.text || "", default: e.default || "", asked: e.t, end: null, answers: null };
        open.set(key, w);
        waits.push(w);
      }
      continue;
    }
    if (e.event !== "answered" && e.event !== "closed") continue;
    if (!w) {
      // A question from before this file: its answer line carries the asked time.
      const asked = Date.parse(e.asked);
      if (e.event !== "answered" || !Number.isFinite(asked) || asked > e.t) continue;
      w = { kind: e.kind, text: e.text || "", default: e.default || "", asked, end: null, answers: null };
      waits.push(w);
    }
    open.delete(key);
    w.end = e.t;
    // F120: the time limit took the default. The wait ends, but the user gave no answer: it
    // counts for the blocked time, not for the answers, the median or the default share.
    if (e.event === "answered" && e.byTimeLimit) continue;
    if (e.event === "answered") {
      const mark = (v) => (typeof v === "boolean" ? v : null);
      w.answers = e.kind === "review" && Array.isArray(e.questions) && e.questions.length
        ? e.questions.map((q) => ({ text: String(q.text || ""), usedDefault: mark(q.usedDefault) }))
        : [{ text: w.text, usedDefault: mark(e.usedDefault) }];
    }
  }

  const recent = waits.filter((w) => (w.end ?? now) >= from);
  const answered = recent.filter((w) => w.answers);
  // Blocked time: the minutes with 1 or more open waits. An ask with a default holds no work.
  const spans = recent
    .filter((w) => w.kind !== "ask" || !w.default)
    .map((w) => [Math.max(w.asked, from), w.end ?? now])
    .sort((a, b) => a[0] - b[0]);
  let blockedMs = 0;
  let reach = -Infinity;
  for (const [start, end] of spans) {
    if (end > reach) blockedMs += end - Math.max(start, reach);
    reach = Math.max(reach, end);
  }
  const times = answered.map((w) => w.end - w.asked).sort((a, b) => a - b);
  const mid = times.length >> 1;
  const medianMs = !times.length ? null : times.length % 2 ? times[mid] : (times[mid - 1] + times[mid]) / 2;
  const marks = answered.flatMap((w) => w.answers).filter((a) => a.usedDefault !== null);
  const defaults = marks.filter((a) => a.usedDefault).length;

  // A topic where the last 3 answers were the default, with the last one in the 7 days.
  const topics = new Map();
  for (const w of waits.filter((x) => x.answers).sort((a, b) => a.end - b.end)) {
    for (const a of w.answers) {
      const topic = questionTopic(w.kind, a.text);
      if (a.usedDefault === null || !topic) continue;
      const seen = topics.get(topic.toLowerCase()) || { topic, run: 0, last: 0 };
      topics.set(topic.toLowerCase(), { topic, run: a.usedDefault ? seen.run + 1 : 0, last: w.end });
    }
  }
  return {
    days: ATTENTION_DAYS,
    questions: recent.reduce((n, w) => n + (w.answers ? w.answers.length : 1), 0),
    answered: answered.reduce((n, w) => n + w.answers.length, 0),
    blockedMinutes: Math.round(blockedMs / 60_000),
    medianAnswerMinutes: medianMs === null ? null : Math.round(medianMs / 60_000),
    defaultAnswers: defaults,
    comparedAnswers: marks.length,
    defaultShare: marks.length ? Math.round((defaults / marks.length) * 100) / 100 : null,
    defaultTopics: [...topics.values()].filter((t) => t.run >= 3 && t.last >= from).map((t) => ({ topic: t.topic, times: t.run })).sort((a, b) => b.times - a.times || a.topic.localeCompare(b.topic)),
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

/** What runs and what is left, for status. */
function boardStanding(root, tickets) {
  const open = tickets.filter((t) => OPEN_STATUSES.includes(t.status));
  const inProgress = tickets
    .filter((t) => t.status === "in-progress")
    .map((t) => {
      const age = t.session ? heartbeatAge(root, t.session) : null;
      return { item: t.id, title: t.title, session: t.session || null, lastSeenMinutes: age === null ? null : Math.floor(age / 60_000) };
    });
  const milestones = readMilestones(root)
    .map((m) => ({ id: m.id, title: m.title, open: open.filter((t) => (t.milestone || "").toUpperCase() === m.id.toUpperCase()).length }))
    .filter((m) => m.open > 0);
  return { open, inProgress, milestones };
}

function cmdStatus(root) {
  applyDefaultAfter(root);
  const decided = decidedList(root);
  const tickets = readTickets(root);
  const { open, inProgress, milestones } = boardStanding(root, tickets);
  // A target that stopped is a question for the user, like a ticket wait (B057).
  // F126: a wait with a reason carries it and its options. A wait from before the gate has no
  // reason: it stays readable, marked legacy.
  const why = (needs, options) => (needs ? { needs, ...(options?.length ? { options } : {}) } : { legacy: true });
  const waiting = [
    ...open.filter((t) => t.waitingOn).map((t) => ({ item: t.id, on: t.waitingOn, ...(t.context ? { context: t.context } : {}), ...(t.tried ? { tried: t.tried } : {}), ...why(t.needs, t.options) })),
    ...allTargets(root).filter((t) => t.stop).map((t) => ({ item: t.item, on: t.stop.question, kind: "target" })),
    ...readQuestions(root).questions.filter(isOpen).map((q) => ({ item: `Q${q.n}`, on: q.text, ...(q.context ? { context: q.context } : {}), ...(q.tried ? { tried: q.tried } : {}), kind: "question", session: q.session || null, ...why(q.needs, q.options) })),
  ];
  const questions = questionStanding(root);
  const parked = parkedList(root);
  const limitedDir = path.join(root, HOME, "state", "limited");
  const limited = (fs.existsSync(limitedDir) ? fs.readdirSync(limitedDir) : []).flatMap((f) => {
    try {
      const m = JSON.parse(fs.readFileSync(path.join(limitedDir, f), "utf8"));
      return [{ session: m.session, until: m.until || null }];
    } catch {
      return [];
    }
  });

  // F134, F136, F137, F138: where we are first, then the logins, the mode, Later and the stops.
  const where = whereStanding(root, tickets);
  const access = accessList(root);
  const mode = goalMode(root);
  const later = laterList(root, tickets);
  const stalled = stalledSessions(root, tickets);
  const lines = ["status", ...whereLines(where).map((l) => `  ${l}`)];
  if (stalled.length) {
    lines.push("  stopped by an error, with work left:", ...stalled.map((s) => `    session ${s.session} (${s.host}): no sign of life for ${s.minutes} min, holds ${s.tickets.join(", ")}`));
  }
  if (mode === "known") lines.push("  mode: known - one review for each milestone, at the milestone check");
  lines.push("  in progress:", ...(inProgress.length
    ? inProgress.map((t) => `    ${t.item.padEnd(6)} ${t.title}  - ` +
        (t.session ? `session ${t.session}, ` + (t.lastSeenMinutes === null ? "no heartbeat" : `last seen ${t.lastSeenMinutes} min ago`) : "no session"))
    : ["    nothing"]));
  lines.push("  open by milestone:", ...(milestones.length ? milestones.map((m) => `    ${m.id.padEnd(6)} ${m.title}  ${m.open} open`) : ["    no milestone has open tickets"]));
  const waitGroups = groupWaits(waiting, (w) => w.on, (w) => w.item);
  const shared = waitGroups.filter((g) => g.items.length > 1);
  const current = waiting.filter((w) => !w.legacy);
  const old = waiting.filter((w) => w.legacy);
  const currentGroups = groupWaits(current, (w) => w.on, (w) => w.item);
  lines.push(
    `  waiting on the user:${shared.length ? ` ${waitGroups.length} decision${waitGroups.length === 1 ? "" : "s"} for ${waiting.length} waits` : ""}`,
    ...(questions.plan ? [`    the plan "${questions.plan.title}" waits for review. It is first on the question page: ${FACTORY} questions --open`] : []),
    ...(questions.open ? [`    ${plural(questions.open, "question")} on the question page: ${FACTORY} questions --open${questions.ready ? " (ready for the user)" : ""}`] : []),
    ...(current.length
      ? currentGroups.map((g) =>
          g.items.length === 1
            ? `    ${g.first.item.padEnd(6)} ${g.on}` + (g.first.context ? `\n           context: ${g.first.context}` : "") + (g.first.tried ? `\n           tried: ${g.first.tried}` : "") + (g.first.needs ? `\n           needs: ${g.first.needs}` : "")
            : `    1 answer frees ${g.items.length} tickets: ${g.on}\n           tickets: ${g.items.join(", ")}`)
      : old.length ? [] : ["    nothing"]),
    ...(old.length ? ["  old questions, no reason:", ...old.map((w) => `    ${w.item.padEnd(6)} ${w.on}` + (w.context ? `\n           context: ${w.context}` : ""))] : []),
    ...(questions.other ? [`    ${plural(questions.other, "card")} outside the 7 reasons`] : []),
    ...(parked.length ? [`  parked, the user said not yet: ${parked.length}`, ...parked.map((p) => `    ${p.item.padEnd(6)} ${p.title}${p.blocker ? ` (blocker: ${p.blocker})` : ""}, since ${p.since.slice(0, 10)}`)] : []),
  );
  // F120: the defaults that the time limit took. The newest 3 here, each one in --json.
  if (decided.length) {
    const notSeen = decided.filter((d) => !d.seen).length;
    lines.push(
      `  decided without you: ${decided.length}, ${notSeen} not seen - ${FACTORY} ask --decided`,
      ...decided.slice(0, 3).map((d) => (d.message ? `    ${d.item.padEnd(6)} ${d.question}\n           ${d.message}` : `    ${d.item.padEnd(6)} ${d.question} -> ${d.default}` + `\n           to reverse: ${d.undo || "no undo text"}`) + (d.reversed ? "  (reversed)" : d.seen ? "" : "  (not seen)")),
    );
  }
  const laterOnly = later.filter((l) => l.kind === "later");
  if (laterOnly.length) lines.push(`  later, not for now: ${laterOnly.length}`, ...laterOnly.map((l) => `    ${l.item.padEnd(6)} ${l.title} - ${l.why}, since ${l.since.slice(0, 10)}`));
  if (access.length) lines.push("  logins:", ...access.map((a) => `    ${a.name}: ${a.state}${a.checked ? ` (checked ${a.checked.slice(0, 10)})` : ""}`));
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
  const attention = attentionNumbers(root);
  if (!attention.questions) lines.push(`  attention, last ${attention.days} days: no question records`);
  else {
    lines.push(
      `  attention, last ${attention.days} days:`,
      `    blocked on the user: ${attention.blockedMinutes} min`,
      `    median time to an answer: ${attention.medianAnswerMinutes === null ? "no answer yet" : `${attention.medianAnswerMinutes} min`}`,
      `    questions: ${attention.questions}, ${attention.answered} answered`,
      `    answered with the default: ${attention.comparedAnswers ? `${attention.defaultAnswers} of ${attention.comparedAnswers} answers (${Math.round(attention.defaultShare * 100)}%)` : "no answer to compare"}`,
      `    default taken 3 times in sequence:${attention.defaultTopics.length ? "" : " no topic"}`,
      ...attention.defaultTopics.map((t) => `      ${t.topic} - ${t.times} times`),
    );
  }
  const install = installNotes(root);
  if (install.length) lines.push("  install:", ...install.map((n) => `    ${n}`));
  out({ status: "ok", command: "status", where, access, mode, later, stalled, inProgress, milestones, waiting, decided, questions, parked, ...(shared.length ? { waitGroups: waitGroups.map((g) => ({ on: g.on, items: g.items })) } : {}), limited,...(ready.length ? { ready } : {}), ...(brief ? { brief } : {}), blockers, attention, ...(install.length ? { install } : {}) }, lines.join("\n"));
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

/** True when a ticket carries recorded proof: a green line in `## Checks` or an entry in `## Evidence`. */
function ticketHasProof(root, ticket) {
  if (!root) return false;
  try {
    if (readSection(root, ticket, "Checks").some((l) => /^-\s*\d{4}-\d{2}-\d{2}\s+green:/.test(l))) return true;
    return readEvidence(root, ticket).length > 0;
  } catch {
    return false;
  }
}

/** Each brief line with the count of tickets that serve it, how many are done, and how many carry proof. */
function briefCoverage(brief, tickets, root) {
  return brief.map((l) => {
    const serving = tickets.filter((t) => t.status !== "cancelled" && t.serves.includes(l.id));
    const doneTickets = serving.filter((t) => t.status === "done");
    const verified = root ? doneTickets.filter((t) => ticketHasProof(root, t)).length : 0;
    return { ...l, tickets: serving.length, done: doneTickets.length, verified };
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
  const lines = briefCoverage(brief, tickets, root);
  const noTicket = lines.filter((l) => !l.tickets).length;
  const unverifiedDone = lines.reduce((sum, l) => sum + Math.max(0, l.done - l.verified), 0);
  const twice = [...new Set(lines.map((l) => l.id).filter((id, i, all) => all.indexOf(id) !== i))];
  const warning = twice.length ? `${twice.join(", ")} ${twice.length === 1 ? "is" : "are"} in the brief more than once. Give each line its own id.` : "";
  const formatLine = (l) => {
    if (!l.tickets) return "no ticket";
    if (!l.done) return `${plural(l.tickets, "ticket")}, 0 done`;
    return `${plural(l.tickets, "ticket")}, ${l.done} done, ${l.verified} verified`;
  };
  out(
    { status: "ok", command: sub === "set" ? "brief set" : "brief", path: PATHS.brief, lines, noTicket, unverifiedDone, outside: outside.length, ...(warning ? { warning } : {}) },
    `brief  ${PATHS.brief}\n` +
      lines.map((l) => `  ${l.id}  ${l.text}\n      ${formatLine(l)}`).join("\n") +
      `\n  ${plural(lines.length, "line")}, ${noTicket} with no ticket` +
      (unverifiedDone ? `, ${unverifiedDone} done with no recorded proof` : "") +
      `; ${plural(outside.length, "open ticket")} outside the brief` +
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
const AUTO_PRUNE_AGE_MS = 14 * 24 * 60 * 60_000;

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
function oldProofs(root, ageMs = PROOF_AGE_MS) {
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
  read(path.join(root, PATHS.memoryDir), false);
  read(path.join(root, PATHS.plans), true);
  for (const file of [PATHS.memory, PATHS.memoryArchive]) if (fs.existsSync(path.join(root, file))) links.push(fs.readFileSync(path.join(root, file), "utf8"));
  const text = links.join("\n");
  const names = (p) => new RegExp(`${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w.-])`).test(text);
  const inGit = gitIn(root, "rev-parse", "--is-inside-work-tree").status === 0;
  const lsRes = inGit ? gitIn(root, "ls-files", "-z", "--", PATHS.artifacts) : { status: 0, stdout: "" };
  if (inGit && lsRes.status !== 0) return [];
  const tracked = new Set(lsRes.stdout.split("\0").filter(Boolean));
  const found = [];
  const walk = (rel, linked) => {
    for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const r = `${rel}${e.name}`;
      if (e.isDirectory()) walk(`${r}/`, linked || names(r));
      else if (e.isFile() && e.name !== ".gitkeep" && !/^verify-[^/]+\.json$/.test(e.name) && !linked && !text.includes(e.name) &&
        Date.now() - fs.lstatSync(path.join(root, r)).mtimeMs >= ageMs) found.push({ path: r, tracked: tracked.has(r) });
    }
  };
  if (fs.existsSync(path.join(root, PATHS.artifacts))) walk(PATHS.artifacts, false);
  return found;
}

/** Auto-prune untracked, unlinked artifacts older than 14 days (never deletes tracked or linked files). */
function pruneOldArtifacts(root, ageMs = AUTO_PRUNE_AGE_MS) {
  const candidates = oldProofs(root, ageMs).filter((p) => !p.tracked);
  const removed = [];
  let bytes = 0;
  for (const p of candidates) {
    const size = bytesOf(path.join(root, p.path));
    const rel = path.relative(path.join(root, PATHS.artifacts), path.join(root, p.path));
    if (removeInside(root, PATHS.artifacts, rel)) {
      removed.push(p.path);
      bytes += size;
    }
  }
  return { count: removed.length, bytes, removed };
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

