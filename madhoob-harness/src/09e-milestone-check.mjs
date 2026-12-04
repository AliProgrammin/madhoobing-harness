// ─────────────────────────────────────────── the milestone check (F135, F136)

// One command at the end of a milestone: the tests of the project rules, and each line of the
// brief that the milestone serves with no done ticket or no proof. The user chose this smaller
// form: no audit, no journey test, no restart check. A milestone does not fold while it fails.
const CHECK_PART = "Milestone check";
const DELETE_PART = "Code to delete";
const NO_TESTS_PART = "No tests";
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

/** The last recorded check of a milestone: { at, state }, or null. */
function lastMilestoneCheck(root, milestone) {
  const lines = readSection(root, milestone, CHECK_PART);
  const m = (lines[lines.length - 1] || "").match(/^- (\S+) (passed|failed|timed out):/);
  return m ? { at: m[1], state: m[2] } : null;
}

/** What the milestone check says to fold and goal done: null when the last check passed. A
 *  milestone that this version made is refused; an older milestone gets one warning line, so the
 *  projects with milestones in flight keep working. */
function checkGate(root, milestone, what) {
  const check = lastMilestoneCheck(root, milestone);
  if (check?.state === "passed") return null;
  const state = check ? `its last milestone check ${check.state} (${check.at})` : "its milestone check has not run";
  return milestone.made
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
  const suiteHolds = tests.state === "failed" || (tests.state === "none" && Boolean(milestone.made));
  const result = tests.state === "timed out" ? "timed out" : suiteHolds || gaps.length ? "failed" : "passed";
  const mode = goalMode(root);

  const stamp = new Date().toISOString();
  const testWords = command
    ? `tests ${tests.state} (${command}, exit ${tests.exitCode}, ${Math.round(tests.durationMs / 1000)} s)`
    : noTests ? `no tests: ${noTests}` : "no test command";
  const gapWords = gaps.length ? `${plural(gaps.length, "brief line")} open: ${gaps.map((g) => `${g.line} ${g.why}`).join(", ")}` : "brief lines ok";
  withBoardLock(root, () => {
    const kept = readSection(root, milestone, CHECK_PART).slice(-4);
    setSection(root, milestone, CHECK_PART, [...kept, `- ${stamp} ${result}: ${testWords}; ${gapWords}`]);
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
  const review = mode === "known"
    ? `Known mode: this is the one review of ${milestone.id}. Review its work now against the "Done when" lists of its tickets: your own structured review or one second agent. High risk keeps its blind verification.`
    : "";
  if (review) lines.push(`  ${review}`);
  const ask = deleted.length
    ? ""
    : `What code can we delete? Look at what ${milestone.id} made old: ${FACTORY} size --waste, and code that no ticket needs. Delete it, then record the answer: ${FACTORY} milestone check ${milestone.id} --answer "<what you deleted, or nothing and why>"`;
  if (ask) lines.push(`  ${ask}`);
  lines.push(result === "passed"
    ? `  ${milestone.id} can fold: ${FACTORY} milestone fold ${milestone.id}`
    : milestone.made ? `  ${milestone.id} cannot fold while the check fails.` : `  ${milestone.id} is an old milestone: fold goes on with a warning, but fix what the check lists.`);

  out(
    {
      status: result === "passed" ? "ok" : "fail",
      command: "milestone check",
      item: milestone.id,
      result,
      tests,
      brief: gaps,
      mode,
      ...(review ? { review } : {}),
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
    out(
      { status: "ok", command: "milestone budget", item: m.id, budget: none ? "" : String(given).trim(), started: m.started || null, path: m.path },
      none ? `${m.id} has no budget` : `${m.id} has a budget of ${String(given).trim()}. The clock starts at its first ticket in progress${m.started ? ` (it started ${m.started})` : ""}. When the work passes it, next says to record the rest and move to the next scope.`,
    );
  });
}
