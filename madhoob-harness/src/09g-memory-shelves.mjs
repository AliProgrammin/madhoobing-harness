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
