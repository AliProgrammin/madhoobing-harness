// ─────────────────────────────────────────── a memory with 2 shelves (F144)

// The index holds what an agent must know in each session: rules, preferences and live decisions.
// The archive holds the record of what was done: an entry keeps its file in .factory/memory/,
// carries the line `Archived: <date>`, and leaves the index and the entries of memory.md. Nothing
// is deleted. `memory find` and `start` read both shelves.
const ARCHIVE_TYPES = ["record", "run-result"];
const NEVER_AUTO_TYPES = ["rule", "preference", "correction", "pointer"];
// Words that keep an entry in the index: a line about money, security or credentials, or the
// user's own words, goes to the user, never to the archive by a command.
const KEEP_WORDS = /\b(?:money|spend\w*|budgets?|usd|cost limits?|security|secrets?|credentials?|keys?|tokens?|passwords?|production|delet\w*)\b|\bthe user\b/i;
// A title that starts with a ticket or milestone id is the record of that work.
const RECORD_TITLE = /^(?:[FBC]\d{3,}|M\d+)\b/;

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

/** Why `memory archive --auto` keeps an entry in the index, or "" when it moves. */
function autoKeep(e) {
  if (memoryDead(e) || e.archived) return "not in the index";
  if (NEVER_AUTO_TYPES.includes(e.type)) return `a ${e.type}`;
  if (KEEP_WORDS.test(`${e.title}\n${e.text}`)) return "it names money, security, credentials, production, a deletion or the user";
  if (!ARCHIVE_TYPES.includes(e.type) && !RECORD_TITLE.test(e.title)) return "not a record of a ticket or of a run";
  return "";
}

/** The entries that `memory archive --auto` moves. */
const autoMoves = (entries) => entries.filter((e) => !autoKeep(e));

function readMemoryEntry(root, id) {
  const mem = memoryRequireNew(root);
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
    shelve(e, why);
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
    const moves = autoMoves(mem.entries);
    const kept = mem.entries.filter((e) => !memoryDead(e) && !e.archived && autoKeep(e));
    let list = null;
    if (!dry && moves.length) {
      for (const e of moves) {
        shelve(e, "a record, moved by memory archive --auto");
        memoryWriteEntryFile(root, e);
      }
      memoryWrite(root, mem.entries, mem.tail, mem.keep);
      list = `${PATHS.artifacts}memory-archive-${today()}.md`;
      const file = path.join(root, list);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const head = fs.existsSync(file) ? "" : `# Memory moved to the archive on ${today()}\n\nEach line names the command that undoes the move.\n\n`;
      fs.appendFileSync(file, head + moves.map((e) => `- ${e.id} ${e.title} - undo: ${FACTORY} memory restore ${e.id}`).join("\n") + "\n");
    }
    const index = memoryIndexLines(mem.entries).length;
    out(
      { status: "ok", command: "memory archive --auto", dryRun: dry, moved: moves.map((e) => ({ id: e.id, title: e.title })), kept: kept.length, index, ...(list ? { list } : {}) },
      `${dry ? "memory archive --auto would move" : "memory archive --auto moved"} ${plural(moves.length, "entry", "entries")} to the archive: ${moves.length ? moves.map((e) => e.id).join(", ") : "none"}` +
        `\n  ${plural(kept.length, "entry", "entries")} ${kept.length === 1 ? "stays" : "stay"} in the index: rules, preferences, corrections, pointers, live decisions, and each line about money, security, credentials or the user` +
        (list ? `\n  the list with the undo command for each move: ${list}` : "") +
        `\n  index: ${plural(index, "line")}` + (dry && moves.length ? `\n  Nothing moved. ${FACTORY} memory archive --auto moves them.` : ""),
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
    if (mem.shape === "new") n = autoMoves(mem.entries).length;
  } catch {
    return "";
  }
  if (!n) return "";
  fs.mkdirSync(path.dirname(marker), { recursive: true });
  fs.writeFileSync(marker, new Date().toISOString() + "\n");
  return `the memory index holds ${plural(n, "record")} of tickets or runs. ./factory memory archive --auto --dry-run shows them, and ./factory memory archive --auto moves them to the archive with an undo list. Rules and lines about money, security or credentials stay.`;
}
