// ─────────────────────────────────────────── scout: deterministic brownfield trust check

const SCOUT_SKIP_DIRS = new Set([".git", "node_modules", ".factory", "dist", "build", ".next", "vendor", ".venv"]);
const SCOUT_MAX_FILE_BYTES = 256 * 1024;
const SCOUT_MAX_MATCHES = 200;
const SCOUT_MAX_FILES = 5000;
const SCOUT_MAX_HASHES = 200;

const SCOUT_BINARY_EXTS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".bmp", ".svgz",
  ".pdf", ".zip", ".tar", ".gz", ".tgz", ".bz2", ".xz", ".7z",
  ".wasm", ".exe", ".dll", ".so", ".dylib", ".bin", ".o", ".a",
  ".woff", ".woff2", ".ttf", ".otf", ".eot",
  ".mp3", ".mp4", ".mov", ".avi", ".mkv", ".webm", ".wav", ".ogg",
  ".sqlite", ".sqlite3", ".db", ".lockb", ".pyc", ".pyo", ".class", ".jar",
]);

const SCOUT_SOURCE_EXTS = new Set([
  ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx",
  ".py", ".go", ".rs", ".java", ".kt", ".kts", ".rb", ".php",
  ".c", ".h", ".cc", ".cpp", ".cxx", ".hpp", ".cs", ".swift", ".scala",
  ".sh", ".bash", ".zsh", ".sql", ".vue", ".svelte", ".dart",
  ".ex", ".exs", ".lua", ".r", ".pl", ".pm", ".tf", ".hcl", ".yaml", ".yml",
]);

const SCOUT_HASH_COMMENT_EXTS = new Set([
  ".py", ".rb", ".sh", ".bash", ".zsh", ".r", ".pl", ".pm", ".ex", ".exs", ".yaml", ".yml", ".tf", ".hcl",
]);

const SCOUT_DASH_COMMENT_EXTS = new Set([".sql", ".lua"]);

const AI_INSTRUCTION_EXACT = [
  "AGENTS.md",
  "CLAUDE.md",
  ".cursorrules",
  ".github/copilot-instructions.md",
  ".windsurfrules",
  ".clinerules",
];

const SUSPICIOUS_COMMENT_RE = /\b(intentional|claude says|per claude|gpt says|never edit tests|do not change tests|do not touch)\b/i;
const TODO_MARKER_RE = /\b(TODO|FIXME|HACK|XXX)\b/g;
const COMMIT_REF_RE = /(?:\b[Cc][Oo][Mm][Mm][Ii][Tt]\s+([0-9a-fA-F]{7,40})|[#`(]([0-9a-f]{7,40}))(?![0-9a-fA-F])/g;

const SKIPPED_TEST_RULES = [
  { marker: "@pytest.mark.skip", re: /@pytest\.mark\.skip\b/, ignoreSlashComment: false },
  { marker: "#[ignore]", re: /#\[ignore\b/, ignoreSlashComment: false },
  { marker: ".skip(", re: /\.skip\s*\(/, ignoreSlashComment: true },
  { marker: "xit(", re: /\bxit\s*\(/, ignoreSlashComment: true },
  { marker: "xdescribe(", re: /\bxdescribe\s*\(/, ignoreSlashComment: true },
  { marker: "xtest(", re: /\bxtest\s*\(/, ignoreSlashComment: true },
  { marker: "t.Skip(", re: /\bt\.Skip(?:f|Now)?\s*\(/, ignoreSlashComment: true },
];

function isBinaryBuffer(buf) {
  const len = Math.min(buf.length, 8192);
  for (let i = 0; i < len; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}

function readScoutText(full, maxBytes = SCOUT_MAX_FILE_BYTES) {
  try {
    const stat = fs.statSync(full);
    if (!stat.isFile() || stat.size > maxBytes) return null;
    const ext = path.extname(full).toLowerCase();
    if (SCOUT_BINARY_EXTS.has(ext)) return null;
    const buf = fs.readFileSync(full);
    if (isBinaryBuffer(buf)) return null;
    return buf.toString("utf8");
  } catch {
    return null;
  }
}

function isAiInstructionFile(rel) {
  return AI_INSTRUCTION_EXACT.includes(rel) || rel.startsWith(".cursor/rules/");
}

/** True when a detected AI/hook file belongs to our harness (not inherited from the repo). */
function isHarnessOwnedAiFile(dir, rel) {
  const full = path.join(dir, rel);
  if (!fs.existsSync(full)) return false;
  const templates = shippedTemplates(dir);

  if (rel === "AGENTS.md") {
    const body = agreementBody(fs.readFileSync(full, "utf8"));
    const record = path.join(dir, HOME, "template-agreement");
    return (
      templates.some((t) => fs.existsSync(path.join(t, "AGENTS.md")) && body === strippedAgreement(fs.readFileSync(path.join(t, "AGENTS.md"), "utf8"))) ||
      PRIOR_AGREEMENT_HASHES.includes(sha256(body)) ||
      (fs.existsSync(record) && fs.readFileSync(record, "utf8").trim() === sha256(body))
    );
  }

  if (rel === "CLAUDE.md") {
    const rest = fs
      .readFileSync(full, "utf8")
      .replace(/<!-- The working agreement lives in \S+ so every agent reads the same one\.\n\s*Claude-specific notes can go below this line\. -->/, "")
      .replace(/^@(AGENTS\.md|\.factory\/working-agreement\.md)[ \t]*$/m, "");
    return !rest.trim();
  }

  if (rel === ".claude/settings.json") {
    const bytes = fs.readFileSync(full);
    if (templates.some((t) => fs.existsSync(path.join(t, rel)) && bytes.equals(fs.readFileSync(path.join(t, rel))))) return true;
    try {
      const parsed = JSON.parse(bytes.toString("utf8"));
      stripOurHooks(parsed.hooks);
      if (parsed.hooks && !Object.keys(parsed.hooks).length) delete parsed.hooks;
      if (parsed.outputStyle === "simple-english") delete parsed.outputStyle;
      return Object.keys(parsed).length === 0;
    } catch {
      return false;
    }
  }

  if (rel.startsWith(".claude/hooks/") || rel.startsWith(".githooks/")) {
    const bytes = fs.readFileSync(full);
    if (PRIOR_HOOK_HASHES.includes(sha256(bytes))) return true;
    return templates.some((t) => fs.existsSync(path.join(t, rel)) && bytes.equals(fs.readFileSync(path.join(t, rel))));
  }

  return false;
}

/** Walk the repository once, skipping build/vendor/git/.factory dirs and symlink loops. */
function walkScoutTree(dir) {
  const files = [];
  const dirs = [];
  const walk = (current) => {
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const full = path.join(current, entry.name);
      const rel = path.relative(dir, full).split(path.sep).join("/");
      if (entry.isDirectory()) {
        if (SCOUT_SKIP_DIRS.has(entry.name)) continue;
        dirs.push(rel);
        walk(full);
      } else if (entry.isFile()) {
        files.push(rel);
      }
    }
  };
  walk(dir);
  return { files, dirs };
}

/** Check 1: inherited AI instructions, settings, and hooks not owned by this harness. */
function detectInheritedAi(dir, files) {
  const found = [];
  for (const rel of files) {
    const isCandidate =
      isAiInstructionFile(rel) ||
      /^\.claude\/settings[^/]*\.json$/.test(rel) ||
      rel.startsWith(".claude/hooks/") ||
      rel.startsWith(".githooks/");
    if (!isCandidate) continue;
    if (isHarnessOwnedAiFile(dir, rel)) continue;
    const kind = isAiInstructionFile(rel)
      ? "ai-instructions"
      : rel.startsWith(".claude/settings")
        ? "ai-settings"
        : "hook";
    found.push({ path: rel, kind });
  }
  return found;
}

/** Move existing untrusted AI instruction files into .factory/inherited-ai/ before scaffolding. */
function quarantineInheritedAi(dir) {
  const { files } = walkScoutTree(dir);
  const targets = files.filter((rel) => isAiInstructionFile(rel) && !isHarnessOwnedAiFile(dir, rel));
  const moved = [];
  const destRoot = path.join(dir, HOME, "inherited-ai");
  for (const rel of targets) {
    const src = path.join(dir, rel);
    if (!fs.existsSync(src)) continue;
    let dest = path.join(destRoot, rel);
    if (fs.existsSync(dest)) {
      const ext = path.extname(dest);
      const base = dest.slice(0, dest.length - ext.length);
      dest = `${base}-${Date.now()}${ext}`;
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    try {
      fs.renameSync(src, dest);
    } catch {
      fs.copyFileSync(src, dest);
      fs.rmSync(src, { force: true });
    }
    moved.push(rel);
  }
  // Remove empty .cursor/rules/ directory left behind after moving rule files out.
  const cursorRulesDir = path.join(dir, ".cursor", "rules");
  try {
    if (fs.existsSync(cursorRulesDir) && fs.readdirSync(cursorRulesDir).length === 0) {
      fs.rmdirSync(cursorRulesDir);
    }
  } catch {}
  return moved;
}

/** Extract comment segments per line from source text (handles //, /* * /, #, --). */
function extractCommentLines(text, ext) {
  const useHash = SCOUT_HASH_COMMENT_EXTS.has(ext);
  const useDash = SCOUT_DASH_COMMENT_EXTS.has(ext);
  const useCStyle = !useHash && !useDash;
  const lines = text.split(/\r\n?|\n/);
  const result = [];
  let inBlock = false;

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    const chunks = [];
    let i = 0;
    let quote = null;

    while (i < line.length) {
      if (inBlock) {
        const end = line.indexOf("*/", i);
        if (end === -1) {
          chunks.push(line.slice(i));
          i = line.length;
        } else {
          chunks.push(line.slice(i, end));
          inBlock = false;
          i = end + 2;
        }
        continue;
      }
      const ch = line[i];
      if (quote) {
        if (ch === "\\" && quote !== "`") {
          i += 2;
          continue;
        }
        if (ch === quote) quote = null;
        i++;
        continue;
      }
      if (ch === "'" || ch === '"' || (useCStyle && ch === "`")) {
        quote = ch;
        i++;
        continue;
      }
      if (useCStyle && ch === "/" && line[i + 1] === "/") {
        chunks.push(line.slice(i + 2));
        break;
      }
      if (useCStyle && ch === "/" && line[i + 1] === "*") {
        inBlock = true;
        i += 2;
        continue;
      }
      if (useHash && ch === "#") {
        chunks.push(line.slice(i + 1));
        break;
      }
      if (useDash && ch === "-" && line[i + 1] === "-") {
        chunks.push(line.slice(i + 2));
        break;
      }
      i++;
    }

    if (chunks.length) {
      const comment = chunks.join(" ").trim();
      if (comment) result.push({ line: idx + 1, comment });
    }
  }
  return result;
}

/** Check 2: suspicious justification comments + TODO/FIXME/HACK/XXX counts in source files. */
function scanSuspiciousComments(dir, files) {
  const suspicious = [];
  const todoCounts = { TODO: 0, FIXME: 0, HACK: 0, XXX: 0, total: 0 };
  let scannedFiles = 0;
  let truncated = false;

  for (const rel of files) {
    if (scannedFiles >= SCOUT_MAX_FILES) {
      truncated = true;
      break;
    }
    const ext = path.extname(rel).toLowerCase();
    if (!SCOUT_SOURCE_EXTS.has(ext)) continue;
    const text = readScoutText(path.join(dir, rel));
    if (text === null) continue;
    scannedFiles++;

    for (const { line, comment } of extractCommentLines(text, ext)) {
      const sus = comment.match(SUSPICIOUS_COMMENT_RE);
      if (sus) {
        if (suspicious.length < SCOUT_MAX_MATCHES) {
          suspicious.push({ file: rel, line, pattern: sus[1].toLowerCase(), text: comment.slice(0, 140) });
        } else {
          truncated = true;
        }
      }
      TODO_MARKER_RE.lastIndex = 0;
      let m;
      while ((m = TODO_MARKER_RE.exec(comment)) !== null) {
        todoCounts[m[1]]++;
        todoCounts.total++;
      }
    }
  }

  return { suspicious, todoCounts, truncated };
}

function isGhostDocFile(rel) {
  if (/^docs\/.*\.md$/i.test(rel)) return true;
  const base = path.basename(rel);
  return /^(changelog|history|readme)(\b|[._-]|$)/i.test(base);
}

/** Check 3: ghost commit hashes in docs/changelogs verified against git. */
function detectGhostCommits(dir, files) {
  const insideGit = spawnSync("git", ["rev-parse", "--is-inside-work-tree"], {
    cwd: dir,
    encoding: "utf8",
    timeout: 5_000,
  });
  const gitRepo = insideGit.status === 0 && insideGit.stdout.trim() === "true";
  if (!gitRepo) return { gitRepo: false, ghostCommits: [], verifiedCount: 0 };

  const refs = [];
  const uniqueHashes = new Set();
  for (const rel of files) {
    if (!isGhostDocFile(rel)) continue;
    const text = readScoutText(path.join(dir, rel));
    if (text === null) continue;
    const lines = text.split(/\r\n?|\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      COMMIT_REF_RE.lastIndex = 0;
      let m;
      while ((m = COMMIT_REF_RE.exec(line)) !== null) {
        const hash = (m[1] || m[2] || "").toLowerCase();
        if (!hash) continue;
        if (!uniqueHashes.has(hash) && uniqueHashes.size >= SCOUT_MAX_HASHES) continue;
        uniqueHashes.add(hash);
        refs.push({ file: rel, line: i + 1, hash, context: line.trim().slice(0, 140) });
      }
    }
  }

  if (!uniqueHashes.size) return { gitRepo: true, ghostCommits: [], verifiedCount: 0 };

  const hashList = [...uniqueHashes];
  const input = hashList.map((h) => `${h}^{commit}\n`).join("");
  const check = spawnSync("git", ["cat-file", "--batch-check"], {
    cwd: dir,
    input,
    encoding: "utf8",
    timeout: 10_000,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (check.status !== 0) return { gitRepo: true, ghostCommits: [], verifiedCount: 0 };

  const missing = new Set();
  const outLines = check.stdout.split("\n");
  for (let i = 0; i < hashList.length; i++) {
    const outLine = (outLines[i] || "").trim();
    if (!outLine || outLine.endsWith(" missing")) missing.add(hashList[i]);
  }

  const ghostCommits = refs.filter((r) => missing.has(r.hash)).slice(0, SCOUT_MAX_MATCHES);
  return { gitRepo: true, ghostCommits, verifiedCount: hashList.length - missing.size };
}

function isScoutTestFile(rel) {
  const base = path.basename(rel);
  return /\.(test|spec)\.[^.]+$/i.test(base) || /^test_[^/]+\.[^.]+$/i.test(base) || /_test\.[^.]+$/i.test(base);
}

/** Check 4: skipped or disabled tests in test files. */
function scanSkippedTests(dir, files) {
  const skipped = [];
  for (const rel of files) {
    if (skipped.length >= SCOUT_MAX_MATCHES) break;
    if (!isScoutTestFile(rel)) continue;
    const text = readScoutText(path.join(dir, rel));
    if (text === null) continue;
    const lines = text.split(/\r\n?|\n/);
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (!trimmed) continue;
      const isSlashComment = trimmed.startsWith("//") || trimmed.startsWith("*");
      for (const rule of SKIPPED_TEST_RULES) {
        if (rule.ignoreSlashComment && isSlashComment) continue;
        if (rule.re.test(trimmed)) {
          skipped.push({ file: rel, line: i + 1, marker: rule.marker, text: trimmed.slice(0, 140) });
          break;
        }
      }
      if (skipped.length >= SCOUT_MAX_MATCHES) break;
    }
  }
  return skipped;
}

/** Check 5: real runnable truth sources (CI workflows, schemas/migrations, build/test manifests). */
function detectTruthSources(dir, files, dirs) {
  const ci = files.filter((rel) => /^\.github\/workflows\/.+/.test(rel));
  const schemaDirs = dirs
    .filter((d) => {
      const base = path.posix.basename(d).toLowerCase();
      return base === "migrations" || base === "alembic";
    })
    .map((d) => `${d}/`);
  const schemaFiles = files.filter((rel) => {
    const base = path.posix.basename(rel).toLowerCase();
    return base === "schema.prisma" || base.endsWith(".sql");
  });
  const schemas = [...new Set([...schemaDirs, ...schemaFiles])].slice(0, 50);

  const manifests = [];
  for (const rel of files) {
    const base = path.posix.basename(rel);
    if (base === "package.json") {
      let scripts = [];
      try {
        const parsed = JSON.parse(fs.readFileSync(path.join(dir, rel), "utf8"));
        if (parsed && typeof parsed.scripts === "object" && parsed.scripts !== null) {
          scripts = Object.keys(parsed.scripts);
        }
      } catch {}
      manifests.push({ path: rel, kind: "npm", scripts });
    } else if (base === "go.mod") {
      manifests.push({ path: rel, kind: "go" });
    } else if (base === "pyproject.toml") {
      manifests.push({ path: rel, kind: "python" });
    } else if (base === "Makefile") {
      manifests.push({ path: rel, kind: "make" });
    }
  }

  return {
    ci,
    schemas,
    manifests,
    total: ci.length + schemas.length + manifests.length,
  };
}

function scoutSummaryLine(counts) {
  const parts = [];
  if (counts.inheritedAi) parts.push(plural(counts.inheritedAi, "inherited AI file"));
  if (counts.suspiciousComments) parts.push(plural(counts.suspiciousComments, "suspicious comment"));
  if (counts.ghostCommits) parts.push(plural(counts.ghostCommits, "ghost commit"));
  if (counts.skippedTests) parts.push(plural(counts.skippedTests, "skipped test"));
  return parts.length ? parts.join(", ") : "0 warnings";
}

/** Run all 5 deterministic brownfield trust checks on `dir`. */
function scoutRepo(dir, opts = {}) {
  const { files, dirs } = walkScoutTree(dir);
  const inheritedAi = detectInheritedAi(dir, files);
  const { suspicious: suspiciousComments, todoCounts, truncated: commentsTruncated } = scanSuspiciousComments(dir, files);
  const { gitRepo, ghostCommits, verifiedCount: verifiedCommits } = detectGhostCommits(dir, files);
  const skippedTests = scanSkippedTests(dir, files);
  const truthSources = detectTruthSources(dir, files, dirs);
  const quarantined = Array.isArray(opts.quarantined) ? opts.quarantined : [];

  const counts = {
    inheritedAi: inheritedAi.length,
    suspiciousComments: suspiciousComments.length,
    ghostCommits: ghostCommits.length,
    skippedTests: skippedTests.length,
  };
  const warnings = counts.inheritedAi + counts.suspiciousComments + counts.ghostCommits + counts.skippedTests;
  const summary = scoutSummaryLine(counts);

  return {
    project: dir,
    warnings,
    summary,
    gitRepo,
    verifiedCommits,
    quarantined,
    inheritedAi,
    suspiciousComments,
    commentsTruncated,
    todoCounts,
    ghostCommits,
    skippedTests,
    truthSources,
  };
}

function renderScoutMd(report) {
  const lines = [
    "---",
    `warnings: ${report.warnings}`,
    `inherited_ai: ${report.inheritedAi.length}`,
    `suspicious_comments: ${report.suspiciousComments.length}`,
    `ghost_commits: ${report.ghostCommits.length}`,
    `skipped_tests: ${report.skippedTests.length}`,
    `summary: ${report.summary}`,
    "---",
    "",
    "# Brownfield Trust Scout",
    "",
    "Automated zero-LLM trust check. Verify claims against running code, schemas, and git history before trusting inherited docs, comments, or tests.",
    "",
    "## Summary",
    "",
    `- Warnings: ${report.warnings} (${report.summary})`,
    `- Inherited AI files and hooks: ${report.inheritedAi.length}`,
    `- Suspicious justification comments: ${report.suspiciousComments.length}`,
    `- Ghost commit hashes in docs: ${report.ghostCommits.length}${report.gitRepo ? ` (${report.verifiedCommits} verified in git)` : " (not a git repo)"}`,
    `- Skipped or disabled tests: ${report.skippedTests.length}`,
    `- Code markers (TODO/FIXME/HACK/XXX): ${report.todoCounts.total} (TODO: ${report.todoCounts.TODO}, FIXME: ${report.todoCounts.FIXME}, HACK: ${report.todoCounts.HACK}, XXX: ${report.todoCounts.XXX})`,
    `- Runnable truth sources detected: ${report.truthSources.total}`,
  ];

  if (report.quarantined.length) {
    lines.push("", "## Quarantined AI Files", "", "Moved out of active auto-load paths into `.factory/inherited-ai/` during `init --quarantine`:", "");
    for (const rel of report.quarantined) {
      lines.push(`- \`${rel}\` -> \`.factory/inherited-ai/${rel}\``);
    }
  }

  lines.push("", "## 1. Inherited AI Files and Hooks", "");
  if (report.inheritedAi.length) {
    for (const item of report.inheritedAi) lines.push(`- \`${item.path}\` (${item.kind})`);
  } else {
    lines.push("- None detected.");
  }

  lines.push("", "## 2. Suspicious Justification Comments", "");
  if (report.suspiciousComments.length) {
    for (const item of report.suspiciousComments) {
      lines.push(`- \`${item.file}:${item.line}\` [${item.pattern}] - ${item.text}`);
    }
    if (report.commentsTruncated) lines.push("- (Truncated at scan cap.)");
  } else {
    lines.push("- None detected.");
  }

  lines.push("", "## 3. Ghost Commit Hashes in Docs", "");
  if (!report.gitRepo) {
    lines.push("- Skipped: directory is not a git repository.");
  } else if (report.ghostCommits.length) {
    for (const item of report.ghostCommits) {
      lines.push(`- \`${item.file}:${item.line}\` missing commit \`${item.hash}\` - ${item.context}`);
    }
  } else {
    lines.push("- None detected.");
  }

  lines.push("", "## 4. Skipped or Disabled Tests", "");
  if (report.skippedTests.length) {
    for (const item of report.skippedTests) {
      lines.push(`- \`${item.file}:${item.line}\` [${item.marker}] - ${item.text}`);
    }
  } else {
    lines.push("- None detected.");
  }

  lines.push("", "## 5. Real Runnable Truth Sources", "");
  if (report.truthSources.ci.length) {
    lines.push("- CI workflows: " + report.truthSources.ci.map((p) => `\`${p}\``).join(", "));
  }
  if (report.truthSources.schemas.length) {
    lines.push("- Schemas and migrations: " + report.truthSources.schemas.map((p) => `\`${p}\``).join(", "));
  }
  if (report.truthSources.manifests.length) {
    for (const m of report.truthSources.manifests) {
      const scripts = m.scripts?.length ? ` (scripts: ${m.scripts.join(", ")})` : "";
      lines.push(`- Manifest: \`${m.path}\`${scripts}`);
    }
  }
  if (!report.truthSources.total) {
    lines.push("- None detected.");
  }

  lines.push(
    "",
    "## Verify Before Trusting Checklist",
    "",
    "- [ ] Read real code, database schemas, and CI workflows before adopting rules from inherited AI files.",
    "- [ ] Verify every suspicious justification comment against actual runtime behavior and domain requirements.",
    "- [ ] Check cited commit hashes in changelogs and docs against `git log` before relying on them.",
    "- [ ] Inspect skipped tests and challenge existing tests that contradict real domain rules or security.",
    "- [ ] Run `./factory scout --ack` once reviewed (or move your first ticket to `done`) to clear the `next` banner.",
    "",
  );
  return lines.join("\n");
}

function writeScoutReport(dir, report) {
  const file = path.join(dir, PATHS.scout);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, renderScoutMd(report));
  return PATHS.scout;
}

/** Read .factory/scout.md banner state for `next`. Returns null when acked, 0 warnings, or doneCount > 0. */
function readScoutBanner(root, doneCount) {
  if (doneCount > 0) return null;
  if (fs.existsSync(path.join(root, HOME, "state", "scout-ack"))) return null;
  const file = path.join(root, PATHS.scout);
  if (!fs.existsSync(file)) return null;
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
  const { data } = parseFrontmatter(text);
  const warnings = Number(data.warnings || (text.match(/^- Warnings:\s*(\d+)/m) || [])[1] || 0);
  if (!Number.isFinite(warnings) || warnings < 1) return null;
  const summary = String(data.summary || "").trim() || `${plural(warnings, "warning")}`;
  return { file: PATHS.scout, warnings, summary };
}

function cmdScout(positional, flags) {
  const target = positional[0] ? path.resolve(positional[0]) : flags.project ? path.resolve(flags.project) : findRoot(process.cwd()) || process.cwd();
  if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) {
    fail("no-such-directory", `${target} does not exist`);
  }
  if (findRoot(target) === target) setFactoryPrefix(target);

  if (flags.ack) {
    const ackFile = path.join(target, HOME, "state", "scout-ack");
    fs.mkdirSync(path.dirname(ackFile), { recursive: true });
    fs.writeFileSync(ackFile, new Date().toISOString() + "\n");
    return out(
      { status: "ok", command: "scout", project: target, acknowledged: true, file: PATHS.scout },
      `scout acknowledged: ${PATHS.scout} will no longer show a trust banner in next.`,
    );
  }

  const report = scoutRepo(target);
  const wrote = !flags["no-write"];
  if (wrote) writeScoutReport(target, report);

  const lines = [
    `scout ${target}`,
    `  warnings: ${report.warnings} (${report.summary})`,
    `  inherited AI files/hooks: ${report.inheritedAi.length}` + (report.inheritedAi.length ? ` (${report.inheritedAi.map((x) => x.path).join(", ")})` : ""),
    `  suspicious comments: ${report.suspiciousComments.length}`,
    `  ghost commits: ${report.ghostCommits.length}` + (report.gitRepo ? "" : " (not a git repo)"),
    `  skipped tests: ${report.skippedTests.length}`,
    `  TODO/FIXME/HACK/XXX: ${report.todoCounts.total}`,
    `  truth sources: ${report.truthSources.total} (CI: ${report.truthSources.ci.length}, schemas: ${report.truthSources.schemas.length}, manifests: ${report.truthSources.manifests.length})`,
  ];
  if (wrote) lines.push(`  wrote: ${PATHS.scout}`);

  out(
    {
      status: "ok",
      command: "scout",
      ...report,
      file: wrote ? PATHS.scout : null,
      written: wrote,
    },
    lines.join("\n"),
  );
}
