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
  const includeMetrics = Boolean(flags?.metrics);
  const size = includeMetrics ? productSize(root) : null;
  const ids = includeMetrics ? productTextIds(root).found : [];
  const waste = includeMetrics ? projectWaste(root) : null;
  const facts = [
    ...(size ? [`Size: ${sizeLine(size, sizeNumbers(root))}`] : []),
    ...(brief?.outside ? [`${plural(brief.outside, "open ticket")} ${brief.outside === 1 ? "is" : "are"} outside the brief and ${brief.outside === 1 ? "waits" : "wait"} for your yes: ${brief.tickets.join(", ")}`] : []),
    ...(brief?.noTicket ? [`${plural(brief.noTicket, "line")} of the brief ${brief.noTicket === 1 ? "has" : "have"} no ticket: ${brief.lines.join(", ")}`] : []),
    ...(ids.length ? [`${plural(ids.length, "board id")} in product text: ${FACTORY} verify ids`] : []),
    ...(waste?.count ? [wasteLine(waste)] : []),
    ...syncReady(root).map(readyLine),
    // F132: each move that the ticket check let through because it was off, since the last report.
    ...readChanges(root).entries.filter((e) => e && ["check-off", "warning"].includes(e.kind) && e.reported === false).map((e) => `Warning: ${e.behavior}`),
  ];
  // Mark any unreported entries in .factory/changes.json as reported so the stop hook
  // knows the summary went out, and surface their behavior bullets under Done:.
  const reportedChanges = withBoardLock(root, () => markChangesReported(root));
  // What was finished since the last report: each ticket that reached done/ after it (the move
  // is a rename, and a rename sets the change time of the file). The user
  // reads this first, so the reply must say it first (C041).
  // The exact time of the last report is in the state folder. A project with older reports
  // has only the minute in progress.md.
  const lastReport = path.join(root, PATHS.state, "last-report");
  let since = 0;
  try {
    since = Number(fs.readFileSync(lastReport, "utf8")) || 0;
  } catch {}
  if (!since) try {
    const last = fs.readFileSync(path.join(root, PATHS.progress), "utf8").match(/^## (\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)/m);
    if (last) since = new Date(+last[1], +last[2] - 1, +last[3], +last[4], +last[5]).getTime();
  } catch {}
  const finished = !since ? [] : tickets.filter((t) => {
    try {
      return t.status === "done" && fs.statSync(path.join(root, t.path)).ctimeMs >= since;
    } catch {
      return false;
    }
  }).map((t) => ({ item: t.id, title: t.title }));
  fs.mkdirSync(path.dirname(lastReport), { recursive: true });
  fs.writeFileSync(lastReport, String(Date.now()));
  // F134: the 3 first lines answer where we are: finished or not, where to open it, what is left.
  const where = whereStanding(root, tickets);
  const block = progressPrepend(root, [
    `## ${localStamp()}${ticket ? ` - ${ticket}` : ""}`,
    ...whereLines(where),
    `You asked for: ${asked}`,
    ...[...bullets, ...facts].map((line) => `- ${line}`),
  ]);
  // What needs the user, with what the agent tried first: each open wait of the board.
  const needsUser = tickets
    .filter((t) => OPEN_STATUSES.includes(t.status) && t.waitingOn)
    .map((t) => ({ item: t.id, on: t.waitingOn, ...(t.context ? { context: t.context } : {}), tried: t.tried }));
  const body = { status: "ok", command: "report", path: PATHS.progress, ticket, asked, bullets, where, ...(finished.length ? { finished } : {}), ...(reportedChanges.length ? { changesReported: reportedChanges } : {}), ...(needsUser.length ? { needsUser } : {}), ...(size ? { size } : {}), ...(brief ? { brief } : {}), ...(ids.length ? { productTextIds: ids.length } : {}), ...(waste?.count ? { waste: { count: waste.count, bytes: waste.bytes } } : {}), text: block, hint: REPORT_HINT };
  let human = block.trimEnd() + `\n\n  kept in ${PATHS.progress}`;
  // F126: an answer of the user is in the feed for the agent. It is not work that is done.
  const doneChanges = reportedChanges.filter((c) => !["answer", "check-off", "warning"].includes(c.kind));
  if (doneChanges.length) {
    human +=
      "\n\nDone:\n" +
      doneChanges.map((c) => `- **${c.title}** (${c.status} - ${c.where}): ${c.behavior}`).join("\n");
  }
  if (finished.length) {
    human += "\n  finished since the last report:" + finished.map((f) => `\n    ${f.item} ${f.title}`).join("") +
      "\n  Start your reply with Done: and one line for each of these: what a person can do now, and where to try it. Use no ticket id and no internal name.";
  }
  if (needsUser.length) {
    human += "\n  needs the user:" + needsUser.map((w) => `\n    ${w.on}` + (w.context ? `\n      context: ${w.context}` : "") + `\n      tried: ${w.tried || "nothing recorded - try your own tools, then ticket wait --tried"}`).join("") +
      "\n  Say each of these in your reply. Put the question first. Then say what the work is, what you tried, and what occurs with no answer.";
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

function cmdTicketShow(root, positional, flags = {}) {
  const id = positional[0];
  if (!id) fail("bad-args", "factory ticket show <id> [--short]");
  const ticket = findTicket(root, id);
  if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
  // F132: the short form that an owner reads.
  if (flags.short) {
    const s = shortTicket(root, ticket);
    return out({ command: "show", ...s }, shortTicketText(s));
  }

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
      `---\nid: ${id}\ntitle: ${title}\nrequires: []\nmade: ${VERSION}\n---\n\n${RUNS_LINE}\n\n## Goal\n\n${MILESTONE_GOAL_PLACEHOLDER}\n\n## Ships when\n\n- [ ] \n`,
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

function cmdMilestoneFold(root, positional) {
  const id = positional[0];
  if (!id) fail("bad-args", `${FACTORY} milestone fold <id>`);
  const wanted = String(id).toUpperCase();
  const milestone = readMilestones(root).find((m) => m.id.toUpperCase() === wanted);
  if (!milestone) {
    fail("no-such-milestone", `no milestone with id ${id}`, { command: `${FACTORY} milestone list` });
  }
  withBoardLock(root, () => {
    const all = readTickets(root);
    const standing = milestoneStanding(milestone, all);
    if (!standing.complete) {
      fail(
        "milestone-open",
        `${milestone.id} is not complete yet (${standing.outstanding.length} still outstanding)`,
        { command: `${FACTORY} milestone show ${milestone.id}` },
      );
    }
    // F135: a milestone of this version does not fold while its check fails or has not run. An
    // older milestone folds, with one warning line.
    const gate = checkGate(root, milestone, "fold");
    if (gate?.refuse) fail("milestone-check", gate.message, { command: `${FACTORY} milestone check ${milestone.id}` });
    const doneTickets = all
      .filter((t) => t.status === "done" && (t.milestone || "").toUpperCase() === milestone.id.toUpperCase())
      .sort((a, b) => a.id.localeCompare(b.id));
    const archiveRel = path.join(HOME, "milestones", `${milestone.id}-archive.md`);
    const archivePath = path.join(root, archiveRel);
    if (!doneTickets.length) {
      return out(
        { status: "ok", command: "milestone fold", id: milestone.id, folded: 0, tickets: [], path: archiveRel, alreadyFolded: fs.existsSync(archivePath) },
        `${milestone.id} has no done tickets to fold${fs.existsSync(archivePath) ? ` (archive at ${archiveRel})` : ""}`,
      );
    }
    const entries = doneTickets.map((t) => {
      const raw = fs.readFileSync(path.join(root, t.path), "utf8").replace(/\r\n?/g, "\n");
      const { body } = parseFrontmatter(raw);
      const goalAt = sectionRange(body, "Goal");
      const goal = goalAt
        ? body
            .slice(goalAt.start, goalAt.end)
            .replace(/^## Goal[ \t]*\n/, "")
            .trim()
            .split("\n")
            .find((l) => l.trim()) || ""
        : "";
      const checks = readSection(root, t, "Checks");
      const commits = readSection(root, t, "Commits");
      const evidence = readSection(root, t, "Evidence");
      const lines = [`- **${t.id}** - ${t.title}`];
      if (goal) lines.push(`  - Goal: ${goal.trim()}`);
      if (checks.length) lines.push(`  - Checks: ${checks.map((l) => l.replace(/^- /, "")).join("; ")}`);
      if (commits.length) lines.push(`  - Commits: ${commits.map((l) => l.replace(/^- /, "")).join("; ")}`);
      if (evidence.length) lines.push(`  - Evidence: ${evidence.map((l) => l.replace(/^- /, "")).join("; ")}`);
      return lines.join("\n");
    });
    const prior = fs.existsSync(archivePath) ? fs.readFileSync(archivePath, "utf8").trimEnd() + "\n\n" : "";
    const head = prior
      ? ""
      : `# ${milestone.id} Archive - ${milestone.title}\n\nFolded on ${today()}.\n\n`;
    fs.mkdirSync(path.dirname(archivePath), { recursive: true });
    fs.writeFileSync(archivePath, prior + head + entries.join("\n") + "\n");
    for (const t of doneTickets) {
      fs.rmSync(path.join(root, t.path), { force: true });
    }
    const ids = doneTickets.map((t) => t.id);
    out(
      { status: "ok", command: "milestone fold", id: milestone.id, folded: ids.length, tickets: ids, path: archiveRel, ...(gate ? { warning: gate.message } : {}) },
      `${milestone.id} folded ${plural(ids.length, "done ticket")} into ${archiveRel}: ${ids.join(", ")}` + (gate ? `\n  warning: ${gate.message}` : ""),
    );
  });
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

// Unfinished agent records older than 24 hours are expired/stale and no longer treated as in flight.
const AGENT_STALE_MS = 24 * 60 * 60_000;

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
    const started = String(data.started || "").trim();
    const finished = String(data.finished || "").trim();
    const startedMs = Date.parse(started);
    const stale = !finished && Number.isFinite(startedMs) && Date.now() - startedMs > AGENT_STALE_MS;
    agents.push({
      name: data.agent || file.replace(/\.md$/, ""),
      ticket: data.ticket || null,
      kind: data.kind || null,
      started,
      finished,
      inFlight: !finished && !stale,
      ...(stale ? { stale: true } : {}),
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
        .map((a) => `  ${a.name.padEnd(22)} ${a.ticket || "-"}  started ${a.started || "?"}${a.inFlight ? "" : a.finished ? "  finished" : "  stale"}\n    ${a.brief.split("\n")[0]}`)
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
    // F126: the same file holds the state of the question page (page, ready, readyAt, cards).
    return { ...data, last: Number(data.last) || 0, questions: Array.isArray(data.questions) ? data.questions : [] };
  } catch {
    return { last: 0, questions: [] };
  }
}

function writeQuestions(root, data) {
  const file = path.join(root, HOME, ...QUESTIONS_FILE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
}

// F128: a parked question ("Not yet") is not open: no card, no stop, no 3 day rule.
const isOpen = (q) => !q.answer && !q.cleared && !q.parked;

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

const questionLine = (q) => `Q${q.n} ${q.text}` + (q.default ? ` - default: ${q.default}` : "") + (q.blocksGoal ? " (the goal waits on it)" : "") + (q.undo ? ` (can undo: ${q.undo})` : "") + (q.session ? `  [session ${q.session}]` : "") + (q.context ? `\n  context: ${q.context}` : "");

// A check-in says what the work is, what is asked, and what occurs with no answer (C046).
// The test for "has context" is the --context flag: the user reads the question cold.
const NO_DEFAULT_WARNING = `this question names no default. Say what occurs with no answer: add --default "<what you do>", or --blocks-goal when the goal waits. A choice that you can undo is no question: take the default and continue.`;

// ─────────────────────────────────────────── decided without you (F120)

// A question with --undo has a default that the agent can reverse. When it is older than the
// time limit (`default-after:` in .factory/config) and has no answer, the CLI takes the default
// as the answer. No daemon runs: next, status, ask --list and ask --decided each run the check,
// and the stop hook runs it through next --peek. A ticket wait that ends this way leaves a
// record in questions.json too, so that one list and one number hold each decision.
const DECIDED_NOTE = "decided without you";

/** The words that tell the agent what the mark does. */
function undoLine(root, undo) {
  const minutes = defaultAfterMinutes(root);
  return minutes
    ? `with no answer after ${plural(minutes, "minute")}, the CLI takes the default and records it as "${DECIDED_NOTE}". To reverse: ${undo}`
    : `the time limit is off (default-after: off in ${PATHS.config}): it waits for the user with no limit. To reverse: ${undo}`;
}

/** Take the default of each marked question and ticket wait that is older than the time limit.
 *  Returns the decisions it made. It takes the board lock only when one is due, so the caller
 *  must not hold the lock. */
function applyDefaultAfter(root) {
  const minutes = defaultAfterMinutes(root);
  // F126: a question with a reason (--needs) and a default takes it after `question-default-after:`.
  const longMinutes = questionDefaultAfterMinutes(root);
  if (!minutes && !longMinutes) return [];
  const now = attentionNow();
  const dueAt = (since, limit) => {
    const t = Date.parse(since);
    return Number.isFinite(t) && t + limit * 60_000 <= now ? t + limit * 60_000 : null;
  };
  // The rule of one wait: --undo takes the short limit; a reason takes the long one.
  const rule = (undo, needs, since, yes = "") => {
    if (undo && minutes) {
      const at = dueAt(since, minutes);
      return at === null ? null : { at, minutes };
    }
    // F152: a card whose no-answer result is no (a yes-no card, money, no-undo, limit) never
    // closes by itself. Nothing occurs on it with no answer, so it stays on the page for the user.
    if (needs && longMinutes && outcomeOf(needs, yes) === "default") {
      const at = dueAt(since, longMinutes);
      return at === null ? null : { at, minutes: longMinutes, reason: noAnswerReason(longMinutes) };
    }
    return null;
  };
  // F128: a yes-no card always has its No: with no default, the No is "it does not occur".
  const qDefault = (q) => questionDefault(q) || (q.yes ? NO_FALLBACK : "");
  const tDefault = (t) => splitDefault(t.waitingOn).default || (t.yes ? NO_FALLBACK : "");
  const due = () => ({
    questions: readQuestions(root).questions.filter((q) => isOpen(q) && qDefault(q) && rule(q.undo, q.needs, q.at, q.yes)),
    tickets: readTickets(root).filter((t) => OPEN_STATUSES.includes(t.status) && t.waitingOn && tDefault(t) && rule(t.undo, t.needs, t.waitingSince, t.yes)),
  });
  const first = due();
  if (!first.questions.length && !first.tickets.length) return [];
  return withBoardLock(root, () => {
    const { tickets } = due();
    const data = readQuestions(root);
    const made = [];
    const recordedAt = new Date(now).toISOString();
    for (const q of data.questions) {
      const r = isOpen(q) && qDefault(q) ? rule(q.undo, q.needs, q.at, q.yes) : null;
      if (!r) continue;
      const at = new Date(r.at).toISOString();
      q.answer = qDefault(q);
      q.answeredAt = at;
      q.note = DECIDED_NOTE;
      q.decided = { minutes: r.minutes, recordedAt, ...(r.reason ? { reason: r.reason, outcome: outcomeOf(q.needs, q.yes) } : {}) };
      delete q.blocksGoal;
      made.push(q);
      recordAttention(root, { at, event: "answered", kind: "ask", id: `Q${q.n}`, asked: q.at, text: q.text, default: q.answer, answer: q.answer, usedDefault: true, byTimeLimit: true, minutes: r.minutes });
    }
    for (const t of tickets) {
      const r = rule(t.undo, t.needs, t.waitingSince, t.yes);
      const at = new Date(r.at).toISOString();
      const { question } = splitDefault(t.waitingOn);
      const dflt = tDefault(t);
      const q = {
        n: data.last + 1,
        // The session that asked hears the decision. A wait from a shell with no session id goes
        // one time to the first session that reads it.
        session: t.askedBy || t.session || "",
        ticket: t.id,
        text: question,
        ...(t.needs ? { needs: t.needs } : {}),
        ...(t.yes ? { yes: t.yes } : {}),
        ...(t.context ? { context: t.context } : {}),
        ...(t.tried ? { tried: t.tried } : {}),
        default: dflt,
        ...(t.undo ? { undo: t.undo } : {}),
        at: t.waitingSince,
        answer: dflt,
        answeredAt: at,
        note: DECIDED_NOTE,
        decided: { minutes: r.minutes, recordedAt, ...(r.reason ? { reason: r.reason, outcome: outcomeOf(t.needs, t.yes) } : {}) },
      };
      data.last = q.n;
      data.questions.push(q);
      made.push(q);
      clearWait(root, t);
      // A card that got no answer: its default is the safe path, and the work of the ticket still
      // needs the user. The ticket goes to the user, so next gives it to no agent. The user's
      // answer, or `ticket own <id> --clear`, gives it back.
      if (r.reason && (t.owner || AGENT_OWNER) === AGENT_OWNER) setField(root, t, "owner", "user");
      recordAttention(root, { at, event: "answered", kind: "wait", id: t.id, answer: dflt, usedDefault: true, byTimeLimit: true, minutes: r.minutes });
    }
    writeQuestions(root, data);
    return made;
  });
}

/** One decision as the CLI shows it: status --json, ask --decided --json and the app read it. */
function decidedEntry(q) {
  return {
    item: `Q${q.n}`,
    n: q.n,
    ticket: q.ticket || null,
    session: q.session || null,
    question: q.text,
    context: q.context || null,
    default: q.answer,
    undo: q.undo || null,
    asked: q.at,
    decidedAt: q.answeredAt,
    minutes: q.decided.minutes,
    // F126: "no answer in 3 days" for a question with a reason. null for the --undo limit.
    reason: q.decided.reason || null,
    // F126: "no" for money, no-undo and limit (the agent does not do it), "default" for the other
    // reasons (the default stands). null for the --undo limit. message is what the agent reads.
    outcome: q.decided.outcome || null,
    message: q.decided.reason ? decidedMessage({ reason: q.decided.reason, outcome: q.decided.outcome, default: q.answer, ticket: q.ticket || null }) : null,
    seen: Boolean(q.seenAt),
    seenAt: q.seenAt || null,
    reversed: q.reversed || null,
  };
}

/** Each decision taken without the user, the newest first. */
function decidedList(root) {
  return readQuestions(root).questions
    .filter((q) => q.decided)
    .sort((a, b) => String(b.answeredAt).localeCompare(String(a.answeredAt)) || b.n - a.n)
    .map(decidedEntry);
}

/** What the agent reads when its question was decided without the user. */
function decidedNote(d) {
  // F126: the long limit tells the agent not to act: no, or the default stands, and the ticket is held.
  if (d.message) {
    return `${d.item}${d.ticket ? ` (${d.ticket})` : ""} ${d.question}\n    ${d.message}\n` +
      `    When the user answers: ${FACTORY} ask --reversed ${d.n} "<what the user said>"${d.ticket ? `, then ${FACTORY} ticket own ${d.ticket} --clear` : ""}`;
  }
  return `${d.item}${d.ticket ? ` (${d.ticket})` : ""} ${d.question}\n` +
    `    the default was taken ${decidedWhy(d)}: ${d.default}. ${d.undo ? `To reverse: ${d.undo}.` : "It has no undo text."}\n` +
    `    Continue with the default. When the user reverses it: ${FACTORY} ask --reversed ${d.n} "<what the user said>"`;
}

/** The decisions that the asking session has not read yet. A ticket wait with no session goes
 *  to the first session that asks. mark records that the session read them. */
function untoldDecisions(root, session, { shared = false, mark = false } = {}) {
  const mine = (q) => q.decided && !q.toldAt && (q.session === (session || "") || (shared && !q.session) || (q.ticket && !q.session));
  const found = readQuestions(root).questions.filter(mine);
  if (!found.length) return [];
  if (mark) {
    withBoardLock(root, () => {
      const data = readQuestions(root);
      const stamp = new Date(attentionNow()).toISOString();
      for (const q of data.questions) if (mine(q)) q.toldAt = stamp;
      writeQuestions(root, data);
    });
  }
  return found.map(decidedEntry);
}

function decidedHuman(d) {
  const state = d.reversed ? `reversed by the user: ${d.reversed.said}` : d.seen ? "seen by the user" : "not seen by the user";
  return `${d.item}${d.ticket ? ` (${d.ticket})` : ""}  ${d.question}` +
    (d.context ? `\n  context: ${d.context}` : "") +
    (d.message
      ? `\n  ${d.message}\n  the default text: ${d.default}\n  when: ${d.decidedAt}`
      : `\n  default taken: ${d.default}\n  when: ${d.decidedAt}, after ${plural(d.minutes, "minute")} with no answer\n  to reverse: ${d.undo || "no undo text"}`) +
    `\n  ${state}`;
}

/** Why the CLI took a default: the --undo limit, or no answer to a question with a reason. */
const decidedWhy = (d) => (d.reason ? `because there was ${d.reason}` : `after ${plural(d.minutes, "minute")}`);

/** ask --decided, --seen and --reversed. */
function cmdAskDecided(root, positional, flags) {
  applyDefaultAfter(root);
  if (flags.decided) {
    const list = decidedList(root);
    return out(
      { status: "ok", command: "ask", decided: list, notSeen: list.filter((d) => !d.seen).length },
      list.length ? list.map(decidedHuman).join("\n\n") : `no decision was taken without the user`,
    );
  }
  const which = flags.reversed !== undefined ? flags.reversed : flags.seen;
  const all = flags.seen !== undefined && String(flags.seen).toLowerCase() === "all";
  const n = Number(String(which).replace(/^q/i, ""));
  if (!all && !Number.isInteger(n)) fail("bad-args", `name a decision by its number: ${FACTORY} ask --decided lists them`);
  const said = positional.join(" ").replace(/\s+/g, " ").trim();
  if (flags.reversed !== undefined && !said) fail("bad-args", `say what the user said: ${FACTORY} ask --reversed ${which} "<what the user said>"`);
  return withBoardLock(root, () => {
    const data = readQuestions(root);
    const stamp = new Date(attentionNow()).toISOString();
    if (all) {
      const marked = data.questions.filter((q) => q.decided && !q.seenAt);
      for (const q of marked) q.seenAt = stamp;
      writeQuestions(root, data);
      return out({ status: "ok", command: "ask", seen: marked.map((q) => q.n) }, marked.length ? `seen by the user: ${marked.map((q) => `Q${q.n}`).join(", ")}` : "each decision is seen already");
    }
    const q = data.questions.find((x) => x.n === n);
    if (!q) fail("no-such-question", `no question Q${n}`, { command: `${FACTORY} ask --decided` });
    if (!q.decided) fail("not-decided", `Q${n} was not decided without the user`, { command: `${FACTORY} ask --decided` });
    if (flags.reversed !== undefined) {
      if (q.reversed) fail("already-reversed", `Q${n} is reversed already: ${q.reversed.said}`);
      q.reversed = { at: stamp, said: redact(root, oneLine(said, "the text")) };
    }
    q.seenAt = q.seenAt || stamp;
    writeQuestions(root, data);
    const d = decidedEntry(q);
    if (flags.reversed === undefined) return out({ status: "ok", command: "ask", seen: [n], decision: d }, `Q${n} is seen by the user`);
    out(
      { status: "ok", command: "ask", reversed: d, undo: d.undo },
      `Q${n} is reversed by the user: ${d.reversed.said}\n  undo the default now: ${d.undo || "the question has no undo text. Find how to reverse the default"}\n  then do what the user said. Nothing else re-opens: record a new question if one is left`,
    );
  });
}

function cmdAsk(root, positional, flags) {
  const session = sessionIdentity();
  if (flags.decided || flags.seen !== undefined || flags.reversed !== undefined) return cmdAskDecided(root, positional, flags);
  if (flags.unpark !== undefined || flags.recheck !== undefined) return cmdAskPark(root, positional, flags);
  // F126: the stop hook told a session these decisions. Each one is told one time for the board,
  // not one time for each session. `next` marks them the same way.
  if (flags.told !== undefined) {
    const items = String(flags.told).split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
    return withBoardLock(root, () => {
      const data = readQuestions(root);
      const stamp = new Date(attentionNow()).toISOString();
      const marked = data.questions.filter((q) => q.decided && !q.toldAt && items.includes(`Q${q.n}`));
      for (const q of marked) q.toldAt = stamp;
      writeQuestions(root, data);
      out({ status: "ok", command: "ask", told: marked.map((q) => `Q${q.n}`) }, marked.length ? `told: ${marked.map((q) => `Q${q.n}`).join(", ")}` : "nothing to mark");
    });
  }
  if (flags.list) {
    applyDefaultAfter(root);
    const open = readQuestions(root).questions.filter(isOpen);
    const decided = decidedList(root);
    const notSeen = decided.filter((d) => !d.seen).length;
    // F128: an answer in the user's own words, with its rule, for 7 days.
    const since = attentionNow() - 7 * 1440 * 60_000;
    const words = readQuestions(root).questions.filter((q) => q.userWords && Date.parse(q.answeredAt || "") >= since).map((q) => ({ item: `Q${q.n}`, message: q.userWords }));
    return out(
      { status: "ok", command: "ask", questions: open, decided: decided.length, notSeen, ...(words.length ? { words } : {}) },
      (open.length ? open.map(questionLine).join("\n") : "no open question") +
        (words.length ? `\nanswered in the user's own words:${words.map((w) => `\n  ${w.item} ${w.message}`).join("")}` : "") +
        (decided.length ? `\n${plural(decided.length, "decision")} taken without the user, ${notSeen} not seen: ${FACTORY} ask --decided` : ""),
    );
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
      recordAttention(root, { event: "answered", kind: "ask", id: `Q${n}`, asked: q.at, text: q.text, default: questionDefault(q), answer, usedDefault: tookDefault(answer, questionDefault(q)) });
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
      for (const q of cleared) recordAttention(root, { event: "closed", kind: "ask", id: `Q${q.n}` });
      out({ status: "ok", command: "ask", cleared: cleared.map((q) => q.n) }, cleared.length ? `cleared ${cleared.map((q) => `Q${q.n}`).join(", ")}` : "no open question to clear");
    });
  }
  const text = oneLine(positional.join(" "), "the question").replace(/\s+/g, " ").trim();
  if (!text) {
    fail("bad-args", `${FACTORY} ask "<question>" --needs <reason> (--yes "<what occurs on yes>" --context "<what the work is, why it matters>" --recommend "<yes or no> - <why>" | --option "<label> - <what it means and costs>"...) --recommend "<label> - <why you recommend it>" --context "<what the work is>" --tried "<what you tried>" [--default "<what you do>"] [--blocker "<name>"] [--blocks-goal]   # or --list, --answer <n> "<text>", --clear [<n>], --unpark <n>, --recheck <n> "<what you checked>"`);
  }
  const tried = oneLine(String(flags.tried || ""), "the tried text").replace(/\s+/g, " ").trim();
  const dflt = oneLine(String(flags.default || ""), "the default").replace(/\s+/g, " ").trim();
  // F126: the gate. A question with no reason from the list is not recorded.
  const gate = needsGate(flags, dflt || splitDefault(text).default, `${FACTORY} ask ${JSON.stringify(text)}`, splitDefault(text).question);
  const context = redact(root, oneLine(String(flags.context || ""), "the context").replace(/\s+/g, " ").trim());
  // F120: --undo says that the agent can reverse the default. The CLI takes it after the time limit.
  const undo = redact(root, undoMark(flags.undo, { question: text, dflt: dflt || splitDefault(text).default, hint: `${FACTORY} ask "<question>" --needs <reason> --yes "<what occurs on yes>" --context "<what the work is, why it matters>" --recommend "<yes or no> - <why>" --default "<what you do>" --undo "<how to reverse it>"` }));
  // F129: the person or team that the question needs. A known "no" refuses; a known "not yet" parks.
  const blocker = blockerGate(root, flags.blocker);
  withBoardLock(root, () => {
    const data = readQuestions(root);
    // The same question two times is one question (B076). F128: its choices are replaced, so an
    // old card gets real choices and keeps its number and its time.
    const twin = data.questions.find((x) => isOpen(x) && String(x.text).toLowerCase() === text.toLowerCase());
    if (twin) {
      const choices = { needs: gate.needs, options: gate.options, yes: gate.yes, recommend: gate.recommend, why: gate.why };
      for (const [k, v] of Object.entries(choices)) {
        if (Array.isArray(v) ? v.length : v) twin[k] = v;
        else delete twin[k];
      }
      if (dflt) twin.default = dflt;
      // B084: the words around the question are replaced too, when the agent gives new ones.
      if (context) twin.context = context;
      if (tried) twin.tried = tried;
      if (blocker.name) twin.blocker = blocker.name;
      writeQuestions(root, data);
      return out({ status: "ok", command: "ask", question: twin, duplicate: true }, `Q${twin.n} already asks this, and it is open. No new question. Its choices are now: ${cardOptions({ ...twin, options: twin.options || [], ticket: null, default: questionDefault(twin) }).options.join("; ")}`);
    }
    const hasDefault = Boolean(dflt || splitDefault(text).default);
    const q = {
      n: data.last + 1,
      session: session || "",
      text,
      needs: gate.needs,
      ...(gate.options.length ? { options: gate.options } : {}),
      ...(gate.yes ? { yes: gate.yes } : {}),
      ...(gate.recommend ? { recommend: gate.recommend } : {}),
      ...(gate.why ? { why: gate.why } : {}),
      ...(blocker.name ? { blocker: blocker.name } : {}),
      ...(blocker.state === "not yet" ? { parked: new Date(attentionNow()).toISOString(), parkedBy: "blocker" } : {}),
      ...(context ? { context } : {}),
      ...(tried ? { tried } : {}),
      ...(dflt ? { default: dflt } : {}),
      ...(undo ? { undo } : {}),
      ...(flags["blocks-goal"] && !hasDefault ? { blocksGoal: true } : {}),
      at: new Date(attentionNow()).toISOString(),
    };
    data.last = q.n;
    data.questions.push(q);
    writeQuestions(root, data);
    if (q.parked) {
      return out({ status: "ok", command: "ask", question: q, parked: true, blocker: blocker.name }, blocker.parkLine(`Q${q.n}`, `${FACTORY} ask --unpark ${q.n}`));
    }
    recordAttention(root, { event: "asked", kind: "ask", id: `Q${q.n}`, text, default: questionDefault(q) });
    const body = { status: "ok", command: "ask", question: q, path: path.join(HOME, ...QUESTIONS_FILE) };
    let human =
      `Q${q.n} waits on the user: ${text}` + (context ? `\n  context: ${context}` : "") + (tried ? `\n  tried: ${tried}` : "") + `\n  needs the user for: ${q.needs}` +
      (q.blocksGoal
        ? "\n  the goal waits on it: the stop hook lets this session stop and tells the user"
        : hasDefault && undo
        ? "\n  it has a default, so it holds no work: take the default and continue. The user can change it at any time"
        : hasDefault
        ? `\n  ${noAnswerLine(root, q.needs, questionDefault(q), q.yes)}`
        : `\n  continue the work that needs no answer. When no work is left that needs no answer, the question page shows all open questions in one batch: ${FACTORY} questions --open`) +
      (undo ? `\n  ${undoLine(root, undo)}` : "");
    if (undo) body.defaultAfterMinutes = defaultAfterMinutes(root);
    // The question does not stop the session while work is free: name that work.
    const free = q.blocksGoal ? "" : freeWorkLine(root);
    if (free) {
      body.freeWork = free;
      human += `\n  ${free}`;
    }
    // Said, never refused: no default, nothing tried (C046). F152: the gate refuses no context.
    const warnings = [];
    if (!hasDefault && !q.blocksGoal) warnings.push(NO_DEFAULT_WARNING);
    if (!tried) warnings.push(`this question names nothing you tried. Try your own tools first: search, the CLI, the API, a headless browser. Then ask again with --tried "<what you tried>".`);
    if (warnings.length) {
      body.warning = warnings.join(" ");
      human += warnings.map((w) => `\n  warning: ${w}`).join("");
    }
    // Three or more decisions are a plan. A list in the chat is hard to answer: the review
    // page has a card for each decision.
    const openHere = data.questions.filter((x) => isOpen(x) && x.session === q.session).length;
    if (openHere >= 3) {
      body.plan = `${openHere} questions are open in this session. Do not ask them as a list in the chat. Do all work that needs no answer first. Then show them all on one page, each as a card the user can answer with a click: ${FACTORY} questions --open.`;
      human += `\n  plan: ${body.plan}`;
    }
    const to = flags.to && QUESTION_TO.includes(flags.to) ? flags.to : ADMIN_WORDS.test(text) ? "admin" : "requester";
    if (outboxAppend(root, { kind: "question", to, question: q.n, text, ...(context ? { context } : {}), ...(tried ? { tried } : {}) })) {
      body.outbox = PATHS.outbox;
      human += `\n  sent to the ${to} through ${PATHS.outbox}`;
    }
    out(body, human);
  });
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

function cmdGoalDone(root, positional, flags = {}) {
  const summary = positional.join(" ").trim();
  if (!summary) {
    fail("bad-args", `goal done needs what was finished: ${FACTORY} goal done "<what you finished>"`, { command: "factory help goal" });
  }
  const session = sessionIdentity();
  // A goal is not done while its milestones hold work this session can build. Its milestones
  // are the ones it worked in, or every active one after `goal continue`. Work that waits on
  // a person, is blocked, belongs to a person or is held by another session does not count.
  const tickets = readTickets(root);
  const doneIds = settledIds(root, tickets);
  const { all, milestones: scope } = goalScope(root, session, tickets);
  const open = tickets.filter((t) =>
    // A ticket this session builds counts, with or without a milestone (audit CLI-H5).
    (scope.has(t.milestone) || (session && t.session === session && t.status === "in-progress")) &&
    ["todo", "in-progress", "in-review"].includes(t.status) && mine(t, "") && !t.waitingOn && !t.parked && !t.later &&
    !(session && t.session && t.session !== session && t.status !== "todo") &&
    t.blockedBy.every((b) => doneIds.has(b.toUpperCase())),
  );
  // A target in the goal that is not met and does not wait on the user is still work.
  const inScope = (id) => [...scope].some((m) => m.toUpperCase() === id.toUpperCase());
  const climbing = allTargets(root).filter((t) => (all || inScope(t.item)) && !t.met && !t.stop);
  // The user's own words can end a goal before the open work of its milestones: "build step 1,
  // then stop and report". The words go into the progress file, where the user reads them.
  const limit = typeof flags.limit === "string" ? flags.limit.trim() : "";
  const left = limit ? open.map((t) => t.id) : [];
  if (!limit && (open.length || climbing.length)) {
    const parts = [];
    if (open.length) parts.push(`${open.map((t) => `${t.id} (${t.status})`).join(", ")}${open.some((t) => t.milestone) ? ` in ${[...new Set(open.map((t) => t.milestone).filter(Boolean))].join(", ")}` : ""} can still be built.`);
    for (const t of climbing) parts.push(`The target of ${t.item} is ${targetLine(t)}: ${FACTORY} target run ${t.item} after each change.`);
    fail(
      "goal-open",
      `goal done is refused: ${parts.join(" ")} ` +
        `Finish it, or record what only the user can give with ${FACTORY} ticket wait <id> "<what you need>" --needs <reason> --yes "<what occurs on yes>" --context "<what the work is, why it matters>" --recommend "<yes or no> - <why>". ` +
        `An answer that names what to build first sets the order, not a stop. Only when the user's own words end the goal here: ${FACTORY} goal done "<what you finished>" --limit "<the user's words>".`,
      { command: `${FACTORY} next` },
    );
  }
  // F135: a complete milestone of this version in the goal holds the goal open while its check
  // fails or has not run. An older milestone gives one warning line.
  const gates = readMilestones(root).filter((m) => (all || inScope(m.id)) && milestoneStanding(m, tickets).complete).map((m) => ({ m, gate: checkGate(root, m, "goal done") })).filter((g) => g.gate);
  const red = gates.filter((g) => g.gate.refuse);
  if (red.length && !limit) fail("goal-open", `goal done is refused: ${red.map((g) => g.gate.message).join(" ")}`, { command: `${FACTORY} milestone check ${red[0].m.id}` });
  // The user's words end the goal, and the report says what the check did not see.
  for (const g of red) recordWarning(root, `${g.m.id}-check-limit`, `the goal ended on the user's words, and the milestone check of ${g.m.id} did not pass: ${g.gate.message}`);
  const checkWarnings = gates.map((g) => (g.gate.refuse ? `the user's words end the goal, but ${g.gate.message}` : g.gate.message));
  fs.rmSync(goalAllFile(root, session), { force: true });
  fs.rmSync(path.join(root, HOME, ...GOAL_START), { force: true });
  // The proof request and the mode belong to the goal that ends here.
  fs.rmSync(path.join(root, HOME, ...GOAL_STATE), { force: true });
  const marker = goalDoneFile(root, session);
  fs.mkdirSync(path.dirname(marker), { recursive: true });
  fs.writeFileSync(marker, new Date().toISOString() + "\n" + summary + "\n");
  const block = progressPrepend(root, [
    `## ${localStamp()} - goal done`,
    `${session ? `Session ${session}` : "A session"} finished its goal: ${summary}`,
    ...(limit ? [`The user set the limit: "${limit}".${left.length ? ` Left open: ${left.join(", ")}.` : ""}`] : []),
  ]);
  const pruned = pruneOldArtifacts(root);
  // A hint, not a refusal: the review of the goal is one page for the user (F123).
  const review = sessionReviewPlan(root)
    ? null
    : `Run the session review first: ${FACTORY} session review, then write ${PATHS.plans}session-review-${localStamp().slice(0, 10)}.md as the session-review skill says, before your last report.`;
  out(
    {
      status: "ok",
      command: "goal done",
      session: session || null,
      summary,
      ...(limit ? { limit, left } : {}),
      path: PATHS.progress,
      text: block,
      ...(pruned.count ? { pruned } : {}),
      ...(review ? { review } : {}),
      ...(checkWarnings.length ? { warnings: checkWarnings } : {}),
    },
    block.trimEnd() + checkWarnings.map((w) => `\n  warning: ${w}`).join("") +
      `\n\n  kept in ${PATHS.progress}\n  the stop hook lets this session end its turn now; ${FACTORY} next starts the next goal and clears this` +
      (pruned.count ? `\n  pruned ${plural(pruned.count, "old untracked artifact")} (${megabytes(pruned.bytes)}) from ${PATHS.artifacts}` : "") +
      (review ? `\n  ${review}` : ""),
  );
}


// ─────────────────────────────────────────── verify: run the checks, write the receipt

// The one receipt the reminder trusts as a repository anchor is one this command wrote by
// running the checks itself. A caller-reported receipt says what somebody remembers; this
// says what exited 0, on which commit, in which tree. The user chose this on 2026-09-12
// (D105) after the M10 reminder found no trusted anchor at all.
function cmdVerifyRun(root, positional, flags) {
  const cfg = readConfig(root);
  const checksMode = String(cfg.checks || "local").trim().toLowerCase();
  const remoteCheck = String(cfg["remote-check"] || "").trim();
  let commands = positional.map((c) => String(c).trim()).filter(Boolean);
  let remote = Boolean(flags.remote);

  if (checksMode === "remote") {
    if (!commands.length && remoteCheck) {
      commands = [remoteCheck];
      remote = true;
    } else if (commands.length && !remote) {
      const isRemoteCommand = (cmd) => {
        if (remoteCheck && (cmd === remoteCheck || cmd.startsWith(remoteCheck + " "))) return true;
        return /^(?:aws|gh|ssh|kubectl)\s/.test(cmd);
      };
      if (commands.every(isRemoteCommand)) {
        remote = true;
      } else {
        const hintCmd = remoteCheck ? `${FACTORY} verify run` : `${FACTORY} verify run --remote "<cmd>"`;
        const msg = remoteCheck
          ? `This project sets checks: remote. Run your remote test command with ${FACTORY} verify run --remote "<cmd>", or run ${FACTORY} verify run (${remoteCheck}).`
          : `This project sets checks: remote. Run your remote test command with ${FACTORY} verify run --remote "<cmd>".`;
        fail("remote-checks-only", msg, { command: hintCmd });
      }
    }
  }

  if (!commands.length) {
    if (checksMode === "remote") {
      fail("bad-args", `This project sets checks: remote. Set remote-check: <cmd> in .factory/config or run: ${FACTORY} verify run --remote "<cmd>"`, { command: "factory help verify" });
    }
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
  // the checks really ran on. Remote checks run off-machine, so they skip the local heavy lock.
  const heavy = Boolean(flags.heavy);
  const lockWaitMs = heavy && !remote ? takeHeavyLock(root, commands.join(" && ")) : 0;
  const revision = git("rev-parse", "HEAD").stdout.trim();
  // The tree is measured before the checks run, so a build output cannot change the answer.
  const status = git("status", "--porcelain", "--untracked-files=all").stdout || "";
  const worktree = status.trim()
    ? crypto.createHash("sha256").update(status).update(git("diff", "HEAD").stdout || "").digest("hex")
    : "clean";
  const environment = remote
    ? `remote (triggered from ${os.platform()} ${os.release()} ${os.arch()} node ${process.version})`
    : `${os.platform()} ${os.release()} ${os.arch()} node ${process.version}`;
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
    ...(remote ? { remote: true } : {}),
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


