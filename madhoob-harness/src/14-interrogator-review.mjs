// ─────────────────────────────────────────── review & diagram (built-in Harness Plannotator)

const REVIEW_PORTS = Array.from({ length: 10 }, (_, i) => 4390 + i);
const REVIEW_ASSET_MIME = {
  ".svg": "image/svg+xml; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};
const MERMAID_HEADER_RE =
  /^(?:flowchart(?:\s+(?:TB|TD|BT|RL|LR))?|graph(?:\s+(?:TB|TD|BT|RL|LR))?|sequenceDiagram|architecture-beta|C4Context|C4Container|C4Component|C4Dynamic|C4Deployment|erDiagram|stateDiagram(?:-v2)?|classDiagram|gantt|pie(?:\s+showData)?|gitGraph|mindmap|timeline|journey|quadrantChart|requirementDiagram|sankey-beta|xychart-beta|block-beta|packet-beta|kanban|zenuml)\b/;

function reviewPortRecord() {
  return (
    process.env.FACTORY_REVIEW_PORT_FILE ||
    (process.platform === "win32" ? path.join(os.tmpdir(), "factory-review-port") : `/tmp/factory-review-port-${process.getuid()}`)
  );
}

function isPortFree(port) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once("error", () => resolve(false));
    probe.listen(port, "127.0.0.1", () => probe.close(() => resolve(true)));
  });
}

async function pickReviewPort(explicit) {
  if (explicit !== undefined) {
    const n = Number(explicit);
    if (!Number.isInteger(n) || n < 1 || n > 65535) {
      fail("bad-flag", `--port must be an integer between 1 and 65535`);
    }
    if (!(await isPortFree(n))) {
      process.stderr.write(`error: port ${n} is busy.\n`);
      process.exit(4);
    }
    return n;
  }
  const record = reviewPortRecord();
  let last = -1;
  try {
    last = REVIEW_PORTS.indexOf(Number(fs.readFileSync(record, "utf8")));
  } catch {}
  for (let i = 1; i <= REVIEW_PORTS.length; i++) {
    const candidate = REVIEW_PORTS[(last + i) % REVIEW_PORTS.length];
    if (await isPortFree(candidate)) {
      try {
        fs.writeFileSync(record, candidate + "\n");
      } catch {}
      return candidate;
    }
  }
  process.stderr.write(`error: each port from ${REVIEW_PORTS[0]} to ${REVIEW_PORTS.at(-1)} is busy. Close a finished review and try again.\n`);
  process.exit(4);
}

function reviewFileFor(absPlanPath) {
  const stripped = absPlanPath.replace(/\.(?:md|markdown|html|htm)$/i, "");
  return `${stripped}.review.json`;
}

function extractPlanDecisions(markdown) {
  const lines = String(markdown || "").replace(/\r\n?/g, "\n").split("\n");
  const decisions = [];
  let current = null;
  let inCode = false;
  let seq = 0;

  const flush = () => {
    if (current && current.options.length > 0) decisions.push(current);
    current = null;
  };

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;

    const hMatch = line.match(/^(#{2,4})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      const heading = hMatch[2].trim();
      const decMatch = heading.match(/^(?:(Q\d+)\s*[:\-–—]\s*(.+)|(?:Decision|Question)\s*(\d*)\s*[:\-–—]\s*(.+))$/i);
      if (decMatch) {
        flush();
        seq++;
        const id = decMatch[1] ? decMatch[1].toUpperCase() : decMatch[3] ? `Q${decMatch[3]}` : `Q${seq}`;
        const label = (decMatch[2] || decMatch[4] || heading).trim();
        current = { id, level, heading, prompt: label, notes: [], options: [] };
      } else if (current && level <= current.level) {
        flush();
      }
      continue;
    }

    if (!current) continue;

    const optMatch =
      line.match(/^\s*[-*]\s+\[[ xX]\]\s+(?:\*\*([^*]+)\*\*|([^:\-–—]+?))(?:\s*[:\-–—]\s*(.*))?$/) ||
      line.match(/^\s*(?:[-*]|\d+\.)\s+\*\*([^*]+)\*\*(?:\s*[:.\-–—]\s*(.*))?$/);
    if (optMatch) {
      const rawLabel = (optMatch[1] || optMatch[2] || "").replace(/[.:]+$/, "").trim();
      const desc = (optMatch[3] || "").trim();
      const full = `${rawLabel} ${desc}`;
      const recommended = /\brecommended\b/i.test(full);
      const cleanLabel = rawLabel.replace(/\s*\(recommended\)/i, "").trim();
      if (cleanLabel) {
        current.options.push({
          key: cleanLabel,
          label: cleanLabel,
          description: desc.replace(/\s*\(recommended\)/i, "").trim(),
          recommended,
        });
      }
      continue;
    }

    if (line.trim() && current.options.length === 0) {
      current.notes.push(line.trim());
    }
  }
  flush();
  return decisions;
}

function safeAssetPath(baseDirs, rawRel, preferredIndex = 0) {
  let decoded;
  try {
    decoded = decodeURIComponent(rawRel);
  } catch {
    return null;
  }
  if (!decoded || decoded.includes("\0") || decoded.startsWith("/") || decoded.startsWith("\\") || /^[a-zA-Z]:/.test(decoded)) {
    return null;
  }
  const parts = decoded.split(/[\\/]+/);
  if (parts.some((p) => !p || p === "." || p === "..")) return null;
  const ext = path.extname(decoded).toLowerCase();
  const mime = REVIEW_ASSET_MIME[ext];
  if (!mime) return null;

  const ordered = [];
  if (baseDirs[preferredIndex]) ordered.push(baseDirs[preferredIndex]);
  for (const d of baseDirs) if (!ordered.includes(d)) ordered.push(d);

  for (const base of ordered) {
    const resolved = path.resolve(base, decoded);
    if (resolved !== base && resolved.startsWith(base + path.sep) && fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      return { file: resolved, mime };
    }
  }
  return { missing: true, mime };
}

function formatReviewFeedback(review) {
  const parts = [];
  const choiceEntries = Object.entries(review.choices || {}).filter(([, v]) => String(v || "").trim());
  if (choiceEntries.length) {
    parts.push("### Choices\n" + choiceEntries.map(([k, v]) => `- **${k}**: ${v}`).join("\n"));
  }
  if (Array.isArray(review.comments) && review.comments.length) {
    parts.push(
      "### Inline comments\n" +
        review.comments
          .map((c) => `- **${c.section || "General"}**${c.quote ? ` ("${c.quote.slice(0, 80)}")` : ""}: ${c.text}`)
          .join("\n"),
    );
  }
  return parts.join("\n\n");
}

function renderReviewHtml(title) {
  const safeTitle = String(title || "Plan review").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${safeTitle} - Harness Plan Review</title>
<style>
  :root {
    --bg: #0f1117; --surface: #171a22; --surface-2: #1f2430; --border: #2a3040;
    --text: #e8ecf4; --muted: #939db2; --accent: #6aa6ff; --accent-soft: rgba(106,166,255,0.14);
    --ok: #34c77b; --warn: #f2a93b; --danger: #f06565; --shadow: 0 12px 32px rgba(0,0,0,0.35);
    --font: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  }
  [data-theme="light"] {
    --bg: #f6f7fa; --surface: #ffffff; --surface-2: #eef1f6; --border: #d8dee9;
    --text: #161b26; --muted: #5a6578; --accent: #1d63dc; --accent-soft: rgba(29,99,220,0.10);
    --ok: #1b8a52; --warn: #b86e00; --danger: #c63636; --shadow: 0 10px 26px rgba(15,23,42,0.08);
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font-family: var(--font); line-height: 1.6; }
  header { position: sticky; top: 0; z-index: 20; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px 24px; background: var(--surface); border-bottom: 1px solid var(--border); }
  .brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .badge { font-size: 11px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; padding: 3px 8px; border-radius: 999px; background: var(--accent-soft); color: var(--accent); }
  .title { font-size: 17px; font-weight: 650; margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .header-actions { display: flex; align-items: center; gap: 8px; }
  .btn { border: 1px solid var(--border); background: var(--surface-2); color: var(--text); padding: 7px 14px; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer; transition: 0.14s ease; }
  .btn:hover { border-color: var(--accent); }
  .btn-primary { background: var(--ok); border-color: var(--ok); color: #071b10; }
  .btn-primary:hover { filter: brightness(1.08); }
  .btn-warn { background: transparent; border-color: var(--warn); color: var(--warn); }
  .btn-warn:hover { background: rgba(242,169,59,0.12); }
  .layout { display: grid; grid-template-columns: 230px minmax(0, 1fr) 300px; gap: 20px; max-width: 1440px; margin: 0 auto; padding: 20px 24px 128px; }
  .toc, .comments-rail { position: sticky; top: 72px; align-self: start; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 14px; max-height: calc(100vh - 190px); overflow: auto; }
  @media (max-width: 1100px) { .layout { grid-template-columns: 1fr; } .toc, .comments-rail { position: static; top: auto; max-height: none; overflow: visible; } }
  .doc h1, .doc h2, .doc h3, .decision-card { scroll-margin-top: 84px; }
  .rail-title { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.07em; color: var(--muted); margin: 0 0 10px; }
  .toc a { display: block; padding: 4px 8px; border-radius: 6px; color: var(--muted); text-decoration: none; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .toc a:hover { color: var(--text); background: var(--surface-2); }
  .toc a.lvl-3 { padding-left: 18px; font-size: 12px; }
  .tabs { display: flex; gap: 6px; margin-bottom: 14px; flex-wrap: wrap; }
  .tab { padding: 6px 12px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); color: var(--muted); cursor: pointer; font-size: 13px; font-weight: 600; }
  .tab.active { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); }
  .card { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 26px 30px; box-shadow: var(--shadow); }
  .block { position: relative; border-radius: 8px; padding: 4px 8px; margin: 4px -8px; transition: background 0.12s ease; }
  .block:hover { background: var(--accent-soft); }
  .block-comment-btn { position: absolute; right: 8px; top: 4px; opacity: 0; font-size: 11px; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--accent); background: var(--surface); color: var(--accent); cursor: pointer; }
  .block:hover .block-comment-btn { opacity: 1; }
  .doc h1 { font-size: 26px; margin: 4px 0 14px; line-height: 1.25; }
  .doc h2 { font-size: 20px; margin: 22px 0 10px; padding-bottom: 6px; border-bottom: 1px solid var(--border); }
  .doc h3 { font-size: 16px; margin: 18px 0 8px; }
  .doc p { margin: 8px 0; }
  .doc ul, .doc ol { margin: 8px 0; padding-left: 22px; }
  .doc li { margin: 4px 0; }
  .doc code { font-family: var(--mono); font-size: 0.88em; background: var(--surface-2); padding: 2px 6px; border-radius: 5px; }
  .doc pre { background: var(--surface-2); border: 1px solid var(--border); border-radius: 10px; padding: 14px; overflow: auto; font-family: var(--mono); font-size: 13px; }
  .doc pre code { background: none; padding: 0; }
  .doc blockquote { margin: 10px 0; padding: 8px 14px; border-left: 3px solid var(--accent); background: var(--surface-2); border-radius: 0 8px 8px 0; color: var(--muted); }
  .doc table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 14px; }
  .doc th, .doc td { border: 1px solid var(--border); padding: 8px 10px; text-align: left; }
  .doc th { background: var(--surface-2); font-weight: 650; }
  .diagram-card { border: 1px solid var(--border); background: var(--surface-2); border-radius: 12px; padding: 12px; margin: 14px 0; }
  .diagram-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; font-size: 12px; color: var(--muted); }
  .diagram-stage { overflow: auto; background: var(--bg); border-radius: 8px; padding: 12px; text-align: center; cursor: zoom-in; }
  .diagram-stage img, .diagram-stage svg { max-width: 100%; height: auto; transition: transform 0.15s ease; transform-origin: top center; }
  .decisions { margin-top: 20px; display: grid; gap: 14px; }
  .decision-card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 16px 18px; }
  .decision-card h3 { margin: 0 0 10px; font-size: 15px; display: flex; align-items: center; gap: 8px; }
  .opt-grid { display: grid; gap: 8px; }
  .opt { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 9px; cursor: pointer; background: var(--surface-2); }
  .opt.selected { border-color: var(--accent); background: var(--accent-soft); }
  .opt input[type="radio"] { margin-top: 3px; }
  .opt-label { font-weight: 650; font-size: 14px; }
  .opt-rec { font-size: 11px; color: var(--ok); margin-left: 6px; font-weight: 700; }
  .opt-desc { font-size: 13px; color: var(--muted); margin-top: 2px; }
  .other-input { width: 100%; margin-top: 6px; padding: 7px 10px; border-radius: 7px; border: 1px solid var(--border); background: var(--bg); color: var(--text); font-size: 13px; }
  .comment-item { border: 1px solid var(--border); background: var(--surface-2); border-radius: 9px; padding: 10px; margin-bottom: 8px; font-size: 13px; }
  .comment-sec { font-size: 11px; font-weight: 700; color: var(--accent); display: flex; justify-content: space-between; align-items: center; }
  .comment-quote { font-size: 12px; color: var(--muted); border-left: 2px solid var(--border); padding-left: 8px; margin: 5px 0; }
  .comment-del { background: none; border: none; color: var(--muted); cursor: pointer; font-size: 12px; }
  .comment-del:hover { color: var(--danger); }
  .inline-composer { margin-top: 8px; padding: 10px; border-radius: 9px; border: 1px solid var(--accent); background: var(--surface); }
  .inline-composer textarea, footer textarea { width: 100%; border: 1px solid var(--border); border-radius: 8px; background: var(--bg); color: var(--text); padding: 8px 10px; font-family: var(--font); font-size: 13px; resize: vertical; }
  footer { position: fixed; bottom: 0; left: 0; right: 0; z-index: 30; background: var(--surface); border-top: 1px solid var(--border); padding: 12px 24px; }
  .footer-inner { max-width: 1440px; margin: 0 auto; display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
  .footer-inner textarea { flex: 1; min-width: 240px; min-height: 40px; max-height: 90px; }
  .footer-meta { font-size: 12px; color: var(--muted); white-space: nowrap; }
  .modal { position: fixed; inset: 0; z-index: 50; background: rgba(0,0,0,0.82); display: none; align-items: center; justify-content: center; padding: 24px; }
  .modal.open { display: flex; }
  .modal-body { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; max-width: 94vw; max-height: 90vh; overflow: auto; padding: 18px; position: relative; }
  .done-banner { display: none; position: fixed; inset: 0; z-index: 60; background: rgba(10,12,18,0.88); align-items: center; justify-content: center; }
  .done-banner.open { display: flex; }
  .done-card { background: var(--surface); border: 1px solid var(--ok); border-radius: 14px; padding: 28px 34px; text-align: center; max-width: 440px; }
  iframe.html-page { width: 100%; min-height: 70vh; border: 1px solid var(--border); border-radius: 10px; background: #fff; }
</style>
</head>
<body>
<header>
  <div class="brand">
    <span class="badge">Harness Review</span>
    <h1 class="title" id="pageTitle">${safeTitle}</h1>
  </div>
  <div class="header-actions">
    <button class="btn" id="themeToggle" type="button">Light / Dark</button>
  </div>
</header>

<div class="layout">
  <aside class="toc">
    <div class="rail-title">Contents</div>
    <nav id="tocList"></nav>
  </aside>

  <main>
    <div class="tabs" id="pageTabs"></div>
    <article class="card doc" id="docRoot">Loading plan...</article>
    <section class="decisions" id="decisionsRoot"></section>
  </main>

  <aside class="comments-rail">
    <div class="rail-title">Comments (<span id="commentCount">0</span>)</div>
    <div id="commentsList"><div style="font-size:13px;color:var(--muted)">Click any section, paragraph, or diagram to add an inline comment.</div></div>
  </aside>
</div>

<footer>
  <div class="footer-inner">
    <textarea id="generalFeedback" placeholder="Optional overall feedback or notes..."></textarea>
    <span class="footer-meta" id="footerMeta">0 comments</span>
    <button class="btn btn-warn" id="btnChanges" type="button">Request changes</button>
    <button class="btn btn-primary" id="btnApprove" type="button">Approve</button>
  </div>
</footer>

<div class="modal" id="zoomModal"><div class="modal-body" id="zoomBody"></div></div>
<div class="done-banner" id="doneBanner">
  <div class="done-card">
    <h2 id="doneHeading" style="margin:0 0 8px">Submitted</h2>
    <p id="doneSub" style="color:var(--muted);margin:0">Your review was saved and returned to the agent. You can close this tab.</p>
  </div>
</div>

<script>
const state = { plan: null, pageIndex: 0, choices: {}, otherText: {}, comments: [], mermaidMod: null };

const savedTheme = localStorage.getItem("harness-review-theme") || "dark";
document.documentElement.dataset.theme = savedTheme;
document.getElementById("themeToggle").onclick = () => {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("harness-review-theme", next);
};

const esc = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function inlineMd(text) {
  let out = esc(text);
  out = out.replace(/\`([^\`]+)\`/g, "<code>$1</code>");
  out = out.replace(/\\*\\*([^*]+)\\*\\*/g, "<strong>$1</strong>");
  out = out.replace(/\\*([^*]+)\\*/g, "<em>$1</em>");
  out = out.replace(/\\[([^\\]]+)\\]\\((https?:\\/\\/[^)]+)\\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" style="color:var(--accent)">$1</a>');
  return out;
}

function renderMarkdown(md, pageIdx) {
  const lines = String(md || "").replace(/\\r\\n?/g, "\\n").split("\\n");
  const blocks = [];
  const toc = [];
  let currentSection = "Overview";
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }

    // Fenced code / mermaid
    const fence = line.match(/^\\s*\`\`\`(\\S*)\\s*$/);
    if (fence) {
      const lang = (fence[1] || "").toLowerCase();
      const buf = [];
      i++;
      while (i < lines.length && !/^\\s*\`\`\`\\s*$/.test(lines[i])) { buf.push(lines[i]); i++; }
      i++;
      const code = buf.join("\\n");
      if (lang === "mermaid") {
        blocks.push({ type: "mermaid", section: currentSection, quote: code.split("\\n")[0] || "Mermaid diagram", code });
      } else {
        blocks.push({ type: "code", section: currentSection, quote: code.slice(0, 80), lang, code });
      }
      continue;
    }

    // Heading
    const hm = line.match(/^(#{1,4})\\s+(.+)$/);
    if (hm) {
      const lvl = hm[1].length;
      const text = hm[2].trim();
      const id = "sec-" + toc.length;
      currentSection = text;
      toc.push({ id, lvl, text });
      blocks.push({ type: "heading", lvl, id, section: text, quote: text, html: "<h" + lvl + ' id="' + id + '">' + inlineMd(text) + "</h" + lvl + ">" });
      i++;
      continue;
    }

    // Image line
    const im = line.match(/^\\s*!\\[([^\\]]*)\\]\\(([^)]+)\\)\\s*$/);
    if (im) {
      const alt = im[1] || "Diagram";
      const src = im[2].trim();
      const resolved = /^(?:https?:|data:)/.test(src) ? src : "/assets/" + encodeURI(src.replace(/^\\.\\//, "")) + "?page=" + pageIdx;
      blocks.push({ type: "image", section: currentSection, quote: alt, alt, src: resolved });
      i++;
      continue;
    }

    // Table
    if (line.includes("|") && i + 1 < lines.length && /^\\s*\\|?[\\s:-]+\\|[\\s|:-]+$/.test(lines[i + 1])) {
      const rows = [];
      const parseRow = (r) => r.trim().replace(/^\\|/, "").replace(/\\|$/, "").split("|").map((c) => c.trim());
      const head = parseRow(line);
      i += 2;
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) { rows.push(parseRow(lines[i])); i++; }
      const th = "<tr>" + head.map((c) => "<th>" + inlineMd(c) + "</th>").join("") + "</tr>";
      const tb = rows.map((r) => "<tr>" + r.map((c) => "<td>" + inlineMd(c) + "</td>").join("") + "</tr>").join("");
      blocks.push({ type: "html", section: currentSection, quote: head.join(" | "), html: "<table><thead>" + th + "</thead><tbody>" + tb + "</tbody></table>" });
      continue;
    }

    // Blockquote
    if (/^\\s*>/.test(line)) {
      const q = [];
      while (i < lines.length && /^\\s*>/.test(lines[i])) { q.push(lines[i].replace(/^\\s*>\\s?/, "")); i++; }
      const text = q.join(" ");
      blocks.push({ type: "html", section: currentSection, quote: text.slice(0, 80), html: "<blockquote>" + inlineMd(text) + "</blockquote>" });
      continue;
    }

    // List
    if (/^\\s*(?:[-*]|\\d+\\.)\\s+/.test(line)) {
      const ordered = /^\\s*\\d+\\./.test(line);
      const items = [];
      while (i < lines.length && /^\\s*(?:[-*]|\\d+\\.)\\s+/.test(lines[i])) {
        const body = lines[i].replace(/^\\s*(?:[-*]|\\d+\\.)\\s+/, "");
        const chk = body.match(/^\\[([ xX])\\]\\s+(.*)$/);
        items.push(chk ? "<li>" + (chk[1].toLowerCase() === "x" ? "[x] " : "[ ] ") + inlineMd(chk[2]) + "</li>" : "<li>" + inlineMd(body) + "</li>");
        i++;
      }
      const tag = ordered ? "ol" : "ul";
      blocks.push({ type: "html", section: currentSection, quote: items[0].replace(/<[^>]+>/g, "").slice(0, 80), html: "<" + tag + ">" + items.join("") + "</" + tag + ">" });
      continue;
    }

    // Paragraph
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(?:#{1,4}\\s|\\s*\`\`\`|\\s*>|\\s*(?:[-*]|\\d+\\.)\\s|\\s*!\\[)/.test(lines[i])) {
      para.push(lines[i].trim());
      i++;
    }
    const text = para.join(" ");
    blocks.push({ type: "html", section: currentSection, quote: text.slice(0, 100), html: "<p>" + inlineMd(text) + "</p>" });
  }
  return { blocks, toc };
}

function openCommentComposer(hostEl, section, quote) {
  const existing = hostEl.querySelector(".inline-composer");
  if (existing) { existing.remove(); return; }
  const box = document.createElement("div");
  box.className = "inline-composer";
  box.innerHTML = '<div style="font-size:12px;color:var(--muted);margin-bottom:6px">Comment on <strong>' + esc(section) + '</strong></div>' +
    '<textarea rows="2" placeholder="Write your comment..."></textarea>' +
    '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:6px"><button class="btn" type="button" data-act="cancel">Cancel</button><button class="btn btn-primary" type="button" data-act="save">Add comment</button></div>';
  hostEl.appendChild(box);
  const ta = box.querySelector("textarea");
  ta.focus();
  box.querySelector('[data-act="cancel"]').onclick = (e) => { e.stopPropagation(); box.remove(); };
  box.querySelector('[data-act="save"]').onclick = (e) => {
    e.stopPropagation();
    const text = ta.value.trim();
    if (!text) return;
    state.comments.push({ section, quote, text });
    box.remove();
    renderComments();
  };
}

function renderComments() {
  const list = document.getElementById("commentsList");
  document.getElementById("commentCount").textContent = String(state.comments.length);
  const chosenCount = Object.values(state.choices).filter((v) => String(v || "").trim()).length;
  document.getElementById("footerMeta").textContent = state.comments.length + " comment" + (state.comments.length === 1 ? "" : "s") + (chosenCount ? " · " + chosenCount + " choice" + (chosenCount === 1 ? "" : "s") : "");
  if (!state.comments.length) {
    list.innerHTML = '<div style="font-size:13px;color:var(--muted)">Click any section, paragraph, or diagram to add an inline comment.</div>';
    return;
  }
  list.innerHTML = "";
  state.comments.forEach((c, idx) => {
    const el = document.createElement("div");
    el.className = "comment-item";
    el.innerHTML = '<div class="comment-sec"><span>' + esc(c.section || "General") + '</span><button class="comment-del" type="button">Remove</button></div>' +
      (c.quote ? '<div class="comment-quote">' + esc(c.quote.slice(0, 90)) + "</div>" : "") +
      "<div>" + esc(c.text) + "</div>";
    el.querySelector(".comment-del").onclick = () => { state.comments.splice(idx, 1); renderComments(); };
    list.appendChild(el);
  });
}

function openZoom(htmlNode) {
  const modal = document.getElementById("zoomModal");
  const body = document.getElementById("zoomBody");
  body.innerHTML = "";
  body.appendChild(htmlNode);
  modal.classList.add("open");
}
document.getElementById("zoomModal").onclick = (e) => { if (e.target.id === "zoomModal") e.target.classList.remove("open"); };

async function renderMermaidBlocks() {
  const nodes = [...document.querySelectorAll(".mermaid-stage[data-code]")];
  if (!nodes.length) return;
  try {
    if (!state.mermaidMod) {
      const m = await import("https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs");
      state.mermaidMod = m.default || m;
      state.mermaidMod.initialize({ startOnLoad: false, theme: document.documentElement.dataset.theme === "light" ? "default" : "dark" });
    }
    for (let idx = 0; idx < nodes.length; idx++) {
      const n = nodes[idx];
      const { svg } = await state.mermaidMod.render("mmd-" + Date.now() + "-" + idx, n.dataset.code);
      n.innerHTML = svg;
    }
  } catch {
    // Offline fallback stays rendered cleanly as a code card.
  }
}

function renderDecisions() {
  const root = document.getElementById("decisionsRoot");
  root.innerHTML = "";
  const all = (state.plan?.pages || []).flatMap((p) => p.decisions || []);
  for (const d of all) {
    const card = document.createElement("div");
    card.className = "decision-card";
    const h = document.createElement("h3");
    h.innerHTML = '<span class="badge">' + esc(d.id) + "</span> " + esc(d.prompt);
    card.appendChild(h);
    const grid = document.createElement("div");
    grid.className = "opt-grid";

    const current = state.choices[d.id] || "";
    const isPreset = d.options.some((o) => o.key === current);
    const isOther = Boolean(current) && !isPreset;

    const rebuild = () => renderDecisions();

    for (const o of d.options) {
      const row = document.createElement("label");
      row.className = "opt" + (current === o.key ? " selected" : "");
      row.innerHTML = '<input type="radio" name="dec-' + esc(d.id) + '"' + (current === o.key ? " checked" : "") + '>' +
        '<div><div class="opt-label">' + esc(o.label) + (o.recommended ? '<span class="opt-rec">Recommended</span>' : "") + "</div>" +
        (o.description ? '<div class="opt-desc">' + esc(o.description) + "</div>" : "") + "</div>";
      row.querySelector("input").onchange = () => { state.choices[d.id] = o.key; renderComments(); rebuild(); };
      grid.appendChild(row);
    }

    const otherRow = document.createElement("label");
    otherRow.className = "opt" + (isOther ? " selected" : "");
    otherRow.innerHTML = '<input type="radio" name="dec-' + esc(d.id) + '"' + (isOther ? " checked" : "") + '>' +
      '<div style="flex:1"><div class="opt-label">Something else</div>' +
      '<input class="other-input" type="text" placeholder="Type your choice..." value="' + esc(isOther ? current : state.otherText[d.id] || "") + '"></div>';
    const inp = otherRow.querySelector(".other-input");
    const rad = otherRow.querySelector('input[type="radio"]');
    inp.onfocus = () => { rad.checked = true; state.choices[d.id] = inp.value || state.otherText[d.id] || "Other"; renderComments(); };
    inp.oninput = () => { state.otherText[d.id] = inp.value; state.choices[d.id] = inp.value; renderComments(); };
    rad.onchange = () => { state.choices[d.id] = inp.value || "Other"; inp.focus(); renderComments(); };
    grid.appendChild(otherRow);

    card.appendChild(grid);
    root.appendChild(card);
  }
}

function renderPage() {
  const page = state.plan.pages[state.pageIndex];
  const tabs = document.getElementById("pageTabs");
  tabs.innerHTML = "";
  if (state.plan.pages.length > 1) {
    state.plan.pages.forEach((p, idx) => {
      const b = document.createElement("button");
      b.className = "tab" + (idx === state.pageIndex ? " active" : "");
      b.textContent = p.name;
      b.onclick = () => { state.pageIndex = idx; renderPage(); };
      tabs.appendChild(b);
    });
  }

  const docRoot = document.getElementById("docRoot");
  const tocList = document.getElementById("tocList");
  docRoot.innerHTML = "";
  tocList.innerHTML = "";

  if (page.kind === "html") {
    const frame = document.createElement("iframe");
    frame.className = "html-page";
    frame.sandbox = "allow-scripts";
    frame.srcdoc = page.content;
    docRoot.appendChild(frame);
    const btn = document.createElement("button");
    btn.className = "btn";
    btn.style.marginTop = "10px";
    btn.textContent = "+ Add comment on this page";
    btn.onclick = () => openCommentComposer(docRoot, page.name, page.name);
    docRoot.appendChild(btn);
    return;
  }

  const { blocks, toc } = renderMarkdown(page.content, state.pageIndex);
  for (const t of toc) {
    const a = document.createElement("a");
    a.href = "#" + t.id;
    a.className = "lvl-" + t.lvl;
    a.textContent = t.text;
    tocList.appendChild(a);
  }

  for (const b of blocks) {
    const wrap = document.createElement("div");
    wrap.className = "block";
    if (b.type === "mermaid") {
      let scale = 1;
      wrap.innerHTML = '<div class="diagram-card"><div class="diagram-toolbar"><span>Mermaid diagram</span><div>' +
        '<button class="btn" type="button" data-z="-">-</button> ' +
        '<button class="btn" type="button" data-z="+">+</button> ' +
        '<button class="btn" type="button" data-z="full">Fullscreen</button> ' +
        '<button class="btn" type="button" data-z="comment">Comment</button></div></div>' +
        '<div class="diagram-stage mermaid-stage"><pre style="text-align:left;margin:0"><code>' + esc(b.code) + "</code></pre></div></div>";
      const stage = wrap.querySelector(".mermaid-stage");
      stage.dataset.code = b.code;
      const applyZoom = () => { const svg = stage.querySelector("svg"); if (svg) svg.style.transform = "scale(" + scale + ")"; };
      wrap.querySelector('[data-z="-"]').onclick = () => { scale = Math.max(0.5, scale - 0.2); applyZoom(); };
      wrap.querySelector('[data-z="+"]').onclick = () => { scale = Math.min(2.5, scale + 0.2); applyZoom(); };
      wrap.querySelector('[data-z="full"]').onclick = () => openZoom(stage.cloneNode(true));
      wrap.querySelector('[data-z="comment"]').onclick = () => openCommentComposer(wrap, b.section, b.quote);
    } else if (b.type === "image") {
      wrap.innerHTML = '<div class="diagram-card"><div class="diagram-toolbar"><span>' + esc(b.alt) + '</span><div>' +
        '<button class="btn" type="button" data-z="full">Zoom</button> ' +
        '<button class="btn" type="button" data-z="comment">Comment</button></div></div>' +
        '<div class="diagram-stage"><img src="' + esc(b.src) + '" alt="' + esc(b.alt) + '"></div></div>';
      const openImg = () => { const img = document.createElement("img"); img.src = b.src; img.alt = b.alt; img.style.maxWidth = "88vw"; openZoom(img); };
      wrap.querySelector(".diagram-stage").onclick = openImg;
      wrap.querySelector('[data-z="full"]').onclick = openImg;
      wrap.querySelector('[data-z="comment"]').onclick = () => openCommentComposer(wrap, b.section, b.quote);
    } else if (b.type === "code") {
      wrap.innerHTML = "<pre><code>" + esc(b.code) + '</code></pre><button class="block-comment-btn" type="button">+ Comment</button>';
      wrap.querySelector(".block-comment-btn").onclick = (e) => { e.stopPropagation(); openCommentComposer(wrap, b.section, b.quote); };
    } else {
      wrap.innerHTML = b.html + '<button class="block-comment-btn" type="button">+ Comment</button>';
      wrap.querySelector(".block-comment-btn").onclick = (e) => { e.stopPropagation(); openCommentComposer(wrap, b.section, b.quote); };
    }
    docRoot.appendChild(wrap);
  }
  renderMermaidBlocks();
}

async function submitReview(decision) {
  const btnA = document.getElementById("btnApprove");
  const btnC = document.getElementById("btnChanges");
  btnA.disabled = true;
  btnC.disabled = true;
  const feedback = document.getElementById("generalFeedback").value.trim();
  let res, data;
  try {
    res = await fetch("/api/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, choices: state.choices, comments: state.comments, feedback }),
    });
    data = await res.json();
  } catch {
    btnA.disabled = false;
    btnC.disabled = false;
    alert("Could not reach the review server.");
    return;
  }
  if (!res.ok || !data.ok) {
    btnA.disabled = false;
    btnC.disabled = false;
    alert(data.error || "Could not submit review.");
    return;
  }
  document.getElementById("doneHeading").textContent = decision === "approved" ? "Plan approved" : "Changes requested";
  document.getElementById("doneSub").textContent = "Your review was saved and returned to the agent. Closing this tab...";
  document.getElementById("doneBanner").classList.add("open");
  setTimeout(() => {
    try { window.open("", "_self"); } catch {}
    try { window.close(); } catch {}
  }, 300);
  setTimeout(() => {
    const sub = document.getElementById("doneSub");
    if (sub) sub.textContent = "Your review was saved and the server stopped. You can close this tab.";
  }, 1200);
}

document.getElementById("btnApprove").onclick = () => submitReview("approved");
document.getElementById("btnChanges").onclick = () => submitReview("annotated");
document.addEventListener("keydown", (e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") submitReview(state.comments.length ? "annotated" : "approved"); });

fetch("/api/plan").then((r) => r.json()).then((data) => {
  state.plan = data;
  document.getElementById("pageTitle").textContent = data.title || "Plan review";
  if (data.existingReview) {
    if (data.existingReview.choices) state.choices = { ...data.existingReview.choices };
    if (Array.isArray(data.existingReview.comments)) state.comments = [...data.existingReview.comments];
    if (data.existingReview.feedback) document.getElementById("generalFeedback").value = data.existingReview.feedback;
  }
  renderPage();
  renderDecisions();
  renderComments();
});
</script>
</body>
</html>`;
}

// On macOS, external browsers ignore window.close() for tabs not opened by JS. Close only tabs
// matching this review's exact localhost origin in already-running browsers, detached so the
// review server exits immediately. Never runs when --no-open or FACTORY_REVIEW_NO_CLOSE_TAB=1.
function closeReviewTab(port) {
  if (process.platform !== "darwin" || process.env.FACTORY_REVIEW_NO_CLOSE_TAB === "1") return;
  const script = [
    "function run(argv) {",
    "  delay(0.4);",
    "  var p1 = argv[0], p2 = argv[1], p3 = argv[2], p4 = argv[3];",
    "  var match = function(u) { return u === p1 || u.indexOf(p2) === 0 || u === p3 || u.indexOf(p4) === 0; };",
    '  var se = Application("System Events");',
    "  var procs = se.processes.name();",
    '  var apps = ["Brave Browser", "Google Chrome", "Arc", "Microsoft Edge", "Safari"];',
    "  for (var i = 0; i < apps.length; i++) {",
    "    if (procs.indexOf(apps[i]) === -1) continue;",
    "    try {",
    "      var app = Application(apps[i]);",
    "      var wins = app.windows();",
    "      for (var w = 0; w < wins.length; w++) {",
    "        var tabs = wins[w].tabs();",
    "        for (var t = tabs.length - 1; t >= 0; t--) {",
    '          try { var u = String(tabs[t].url() || ""); if (match(u)) tabs[t].close(); } catch (e) {}',
    "        }",
    "      }",
    "    } catch (e) {}",
    "  }",
    "}",
  ].join("\n");
  try {
    const closer = spawn(
      "osascript",
      ["-l", "JavaScript", "-e", script, `http://127.0.0.1:${port}`, `http://127.0.0.1:${port}/`, `http://localhost:${port}`, `http://localhost:${port}/`],
      { detached: true, stdio: "ignore" },
    );
    closer.unref();
  } catch {}
}

// A viewer (the Harness app) reads browser.url, opens the page and deletes the file. An agent
// that reads `Review: <url>` then opens the same page again: two tabs. So when the file is
// gone, say that the page is open. With no viewer the file stays and nothing is said.
function handOffReview(stateDir, url) {
  const file = path.join(stateDir, "browser.url");
  fs.writeFileSync(file, url + "\n");
  let checks = 0;
  const timer = setInterval(() => {
    let taken = false;
    try {
      taken = !fs.existsSync(file) || fs.readFileSync(file, "utf8").trim() !== url;
    } catch {
      taken = true;
    }
    if (taken) process.stderr.write("Opened: the Harness app shows this page. Do not open it again.\n");
    if (taken || ++checks >= 50) clearInterval(timer);
  }, 100);
  timer.unref();
}

// Plannotator shows a question as an answer card only when it is a `:::question` block. A
// "### Q1:" heading is plain text there, and the user cannot select an answer.
const QUESTION_FORMAT =
  'a line ":::question", then the question, then one "- [ ] <option> - <why>" line for each option, then "Recommended: <option>", then a line ":::"';

function plainQuestions(files) {
  let headings = 0;
  let blocks = 0;
  for (const file of files) {
    if (/\.html?$/i.test(file)) continue;
    let text = "";
    try {
      text = fs.readFileSync(file, "utf8");
    } catch {
      continue;
    }
    // A heading "### Q1:" and the chat form of the grilling skill, "**Q1** - ".
    headings += (text.match(/^(?:#{1,6}[ \t]+Q\d+\b|[^\w\n]{0,6}Q\d+\**[ \t]*[-:.)])/gm) || []).length;
    blocks += (text.match(/^:::question/gm) || []).length;
  }
  return headings > blocks ? headings - blocks : 0;
}

function findPlannotatorBin(flags) {
  if (flags.builtin || process.env.FACTORY_REVIEW_BUILTIN === "1") return null;
  const explicit = process.env.FACTORY_PLANNOTATOR_BIN;
  if (explicit) return fs.existsSync(explicit) ? explicit : null;
  const dirs = [
    ...(process.env.PATH || "").split(path.delimiter).filter(Boolean),
    path.join(os.homedir(), ".local", "bin"),
  ];
  const exe = process.platform === "win32" ? "plannotator.exe" : "plannotator";
  for (const d of dirs) {
    const candidate = path.join(d, exe);
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
    } catch {}
  }
  return null;
}

async function runPlannotatorReview({ root, bin, files, title, relPlan, reviewFile, port, url, stateDir, reviewStateFile, flags, startedAt, startedAtMs, initialReviewRaw, after, sent }) {
  fs.mkdirSync(path.dirname(reviewFile), { recursive: true });
  const plain = plainQuestions(files);
  if (plain) {
    process.stderr.write(
      `Warning: ${plain} question heading(s) such as "### Q1:" are not answer cards. The user cannot select an answer. Stop this review, write each question as a block (${QUESTION_FORMAT}), and run the review again.\n`,
    );
  }
  const args = ["annotate", ...files, "--title", title, "--gate", "--json", "--result-file", reviewFile];
  const child = spawn(bin, args, {
    cwd: path.dirname(files[0]),
    env: {
      ...process.env,
      PLANNOTATOR_PORT: String(port),
      PLANNOTATOR_SHARE: "disabled",
      PLANNOTATOR_BROWSER: "none",
      PLANNOTATOR_NO_DISMISS: "1",
    },
    stdio: ["ignore", "pipe", "pipe"],
    // F128: its own process group, so that a stop of this process stops the whole review tool
    // (a wrapper script and its server) and frees the port.
    detached: true,
  });
  const stopChild = () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      try { child.kill("SIGTERM"); } catch {}
    }
  };

  let stdout = "";
  let stderr = "";
  let announced = false;
  let done = false;
  let poller = null;
  let readyTimer = null;

  const announce = () => {
    if (announced || done) return;
    announced = true;
    if (stateDir && reviewStateFile) {
      fs.mkdirSync(stateDir, { recursive: true });
      fs.writeFileSync(
        reviewStateFile,
        JSON.stringify({ url, title, pages: files, reviewFile, pid: process.pid, engine: "plannotator", startedAt }) + "\n",
      );
    }
    // The file first: a viewer can take it the moment the address is printed.
    if (stateDir && !flags["no-open"]) handOffReview(stateDir, url);
    process.stderr.write(`Review: ${url}\n`);
  };

  const cleanupState = () => {
    try {
      if (reviewStateFile && fs.existsSync(reviewStateFile)) {
        const cur = JSON.parse(fs.readFileSync(reviewStateFile, "utf8"));
        if (cur.pid === process.pid) fs.rmSync(reviewStateFile, { force: true });
      }
    } catch {}
  };

  const normalizeReview = (rawRec) => {
    const rec = rawRec && typeof rawRec === "object" ? rawRec : {};
    const decision = rec.decision === "approved" || rec.decision === "annotated" || rec.decision === "dismissed" ? rec.decision : "annotated";
    return {
      version: 1,
      plan: relPlan,
      title,
      ...rec,
      decision,
      feedback: typeof rec.feedback === "string" ? rec.feedback : "",
      at: typeof rec.at === "string" ? rec.at : new Date().toISOString(),
    };
  };

  const finish = (review, code = 0) => {
    if (done) return;
    done = true;
    if (poller) clearInterval(poller);
    if (readyTimer) clearInterval(readyTimer);
    cleanupState();
    const normalized = review ? normalizeReview(review) : null;
    reviewAttention(root, relPlan, normalized);
    // The review tool never outlives this process: a stop, a send and an answer file all end it.
    stopChild();
    if (review) {
      try { fs.writeFileSync(reviewFile, JSON.stringify(normalized, null, 2) + "\n"); } catch {}
      // F126: a caller that handles the answers (factory questions --open) prints its own result.
      if (!after) process.stdout.write(JSON.stringify(normalized) + "\n");
      if (!flags["no-open"] && normalized.decision !== "dismissed") closeReviewTab(port);
      if (after) after(normalized);
      sent(normalized);
    }
    process.exit(code);
  };

  child.stdout.on("data", (d) => { stdout += d.toString("utf8"); });
  child.stderr.on("data", (d) => {
    stderr += d.toString("utf8");
    if (!announced && /(?:https?:\/\/(?:127\.0\.0\.1|localhost):\d+)/.test(stderr)) announce();
  });

  // Poll HTTP readiness so `Review: <url>` prints as soon as Plannotator binds its port.
  readyTimer = setInterval(() => {
    if (announced || done) {
      clearInterval(readyTimer);
      return;
    }
    const req = http.get(`${url}/api/plan`, (res) => {
      res.resume();
      if (res.statusCode && res.statusCode < 500) {
        clearInterval(readyTimer);
        announce();
      }
    });
    req.on("error", () => {});
    req.setTimeout(300, () => req.destroy());
  }, 80);

  // Also watch .review.json so an answer written directly by the Harness App Review tab resolves immediately.
  poller = setInterval(() => {
    if (done || !fs.existsSync(reviewFile)) return;
    try {
      const raw = fs.readFileSync(reviewFile, "utf8");
      if (raw === initialReviewRaw) return;
      const rec = JSON.parse(raw);
      if ((rec.decision === "approved" || rec.decision === "annotated") && typeof rec.at === "string" && Date.parse(rec.at) >= startedAtMs) {
        finish(rec, 0, true);
      }
    } catch {}
  }, 400);

  for (const sig of ["SIGTERM", "SIGINT", "SIGHUP"]) {
    process.on(sig, () => finish(null, 0, true));
  }

  await new Promise((resolve) => {
    child.on("close", (code) => {
      if (done) return resolve();
      let parsed = null;
      try {
        if (fs.existsSync(reviewFile)) {
          const raw = fs.readFileSync(reviewFile, "utf8");
          if (raw !== initialReviewRaw) parsed = JSON.parse(raw);
        }
      } catch {}
      if (!parsed) {
        const lines = stdout.trim().split("\n").filter(Boolean);
        for (let i = lines.length - 1; i >= 0; i--) {
          try {
            const obj = JSON.parse(lines[i]);
            if (obj && typeof obj === "object" && obj.decision) { parsed = obj; break; }
          } catch {}
        }
      }
      if (parsed) {
        finish(parsed, code ?? 0, false);
      } else {
        if (stderr.trim()) process.stderr.write(stderr);
        finish(null, code ?? 1, false);
      }
      resolve();
    });
    child.on("error", (err) => {
      process.stderr.write(`error: could not start plannotator: ${err.message}\n`);
      finish(null, 4, false);
      resolve();
    });
  });
}

/** factory review. after handles the answers in place of printing them. state: false keeps
 *  .factory/state/review.json for the plan review that waits (F130: the question page shows that
 *  plan, so its own review must not replace the record). */
// F140: the last line of a review that the user sent. The host wakes the session at the end of
// the command, and the agent reads the answers and continues.
const SENT_LINE = "The user sent the page. Read the answers above and continue.";

/** Record a sent page in .factory/state/answered.json, which the app watches, and print the last
 *  line. A page that the user closed with no answer is not sent. */
function reviewSent(root, review, { kind, title, file, session }) {
  if (!review || review.decision === "dismissed") return;
  if (root) {
    try {
      const target = path.join(root, HOME, "state", "answered.json");
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, JSON.stringify({ at: new Date().toISOString(), kind, title, file, session: session || null }, null, 2) + "\n");
    } catch {}
  }
  if (!JSON_MODE) process.stdout.write(SENT_LINE + "\n");
}

async function cmdReview(positional, flags, after = null, { state = true, reviewFile: reviewFileOverride = "", kind = "plan", file: fileOverride = "" } = {}) {
  const files = positional.map((f) => path.resolve(f));
  if (!files.length) {
    fail("bad-args", 'review needs at least one plan page: factory review <plan> [<more-plans>...] [--title "<title>"] [--port <n>] [--no-open]', {
      command: "factory help review",
    });
  }
  const missing = files.filter((f) => !fs.existsSync(f) || !fs.statSync(f).isFile());
  if (missing.length) {
    fail("no-such-file", `no such page: ${missing.join(", ")}`);
  }

  const root = findRoot(flags.project || process.cwd());
  const firstContent = fs.readFileSync(files[0], "utf8");
  const inferredTitle = firstContent.match(/^#\s+(.+)$/m)?.[1]?.trim() || path.basename(files[0], path.extname(files[0]));
  const title = flags.title !== undefined ? String(flags.title).trim() : inferredTitle;
  if (!title) fail("bad-flag", "--title cannot be empty");

  const relPlan = root && files[0].startsWith(root + path.sep) ? path.relative(root, files[0]).split(path.sep).join("/") : files[0];
  // F128: the question page of an open session keeps its answers in .factory/plans/questions.review.json.
  const reviewFile = reviewFileOverride || reviewFileFor(files[0]);
  const baseDirs = [...new Set(files.map((f) => path.dirname(f)))];
  const startedAt = new Date().toISOString();
  const startedAtMs = Date.parse(startedAt);
  let initialReviewRaw = null;
  try {
    if (fs.existsSync(reviewFile)) initialReviewRaw = fs.readFileSync(reviewFile, "utf8");
  } catch {}

  const port = await pickReviewPort(flags.port);
  const url = `http://127.0.0.1:${port}`;
  const stateDir = root ? path.join(root, HOME, "state") : null;
  const reviewStateFile = stateDir && state ? path.join(stateDir, "review.json") : null;

  // F122: the review waits on the user from here to its answer.
  recordAttention(root, { at: startedAt, event: "asked", kind: "review", id: relPlan, text: title });
  const asker = sessionIdentity();
  const sent = (review) => reviewSent(root, review, { kind, title, file: fileOverride || relPlan, session: asker });
  const plannotatorBin = findPlannotatorBin(flags);
  if (plannotatorBin) {
    return runPlannotatorReview({
      root,
      bin: plannotatorBin,
      files,
      title,
      relPlan,
      reviewFile,
      port,
      url,
      stateDir,
      reviewStateFile,
      flags,
      startedAt,
      startedAtMs,
      initialReviewRaw,
      after,
      sent,
    });
  }

  let done = false;
  let poller = null;
  let server = null;

  const cleanupState = () => {
    try {
      if (reviewStateFile && fs.existsSync(reviewStateFile)) {
        const cur = JSON.parse(fs.readFileSync(reviewStateFile, "utf8"));
        if (cur.pid === process.pid) fs.rmSync(reviewStateFile, { force: true });
      }
    } catch {}
  };

  const finish = (review, code = 0) => {
    if (done) return;
    done = true;
    if (poller) clearInterval(poller);
    cleanupState();
    reviewAttention(root, relPlan, review);
    if (review) {
      if (!after) process.stdout.write(JSON.stringify(review) + "\n");
      if (!flags["no-open"]) closeReviewTab(port);
      if (after) after(review);
      sent(review);
    }
    const closeTimer = setTimeout(() => process.exit(code), 300);
    closeTimer.unref();
    if (server) {
      try {
        server.closeAllConnections?.();
        server.close(() => process.exit(code));
      } catch {
        process.exit(code);
      }
    } else {
      process.exit(code);
    }
  };

  // B081: catch a stop before the address is printed. A caller can stop the review the moment
  // it reads the address, and with no handler the default action kills the process before the
  // "closed" attention event is written.
  for (const sig of ["SIGTERM", "SIGINT", "SIGHUP"]) {
    process.on(sig, () => finish(null, 0));
  }

  server = http.createServer((req, res) => {
    const parsedUrl = new URL(req.url || "/", url);
    const pathname = parsedUrl.pathname;

    if (req.method === "GET" && pathname === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      res.end(renderReviewHtml(title));
      return;
    }

    if (req.method === "GET" && pathname === "/api/plan") {
      let existingReview = null;
      try {
        if (fs.existsSync(reviewFile)) existingReview = JSON.parse(fs.readFileSync(reviewFile, "utf8"));
      } catch {}
      const pages = files.map((abs, index) => {
        const content = fs.readFileSync(abs, "utf8");
        const ext = path.extname(abs).toLowerCase();
        const kind = ext === ".html" || ext === ".htm" ? "html" : "markdown";
        const rel = root && abs.startsWith(root + path.sep) ? path.relative(root, abs).split(path.sep).join("/") : abs;
        return {
          index,
          name: path.basename(abs),
          path: rel,
          kind,
          content,
          decisions: kind === "markdown" ? extractPlanDecisions(content) : [],
        };
      });
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      res.end(JSON.stringify({ title, startedAt, reviewFile, pages, existingReview }));
      return;
    }

    if (req.method === "GET" && pathname.startsWith("/assets/")) {
      const rawRel = pathname.slice("/assets/".length);
      const pageIdx = Math.max(0, Number(parsedUrl.searchParams.get("page") || 0) || 0);
      const hit = safeAssetPath(baseDirs, rawRel, pageIdx);
      if (!hit) {
        res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Forbidden");
        return;
      }
      if (hit.missing) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Not found");
        return;
      }
      res.writeHead(200, { "Content-Type": hit.mime, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" });
      res.end(fs.readFileSync(hit.file));
      return;
    }

    if (req.method === "POST" && pathname === "/api/submit") {
      const chunks = [];
      let bytes = 0;
      req.on("data", (chunk) => {
        bytes += chunk.length;
        if (bytes <= 2 * 1024 * 1024) chunks.push(chunk);
      });
      req.on("end", () => {
        if (bytes > 2 * 1024 * 1024) {
          res.writeHead(413, { "Content-Type": "application/json; charset=utf-8" });
          res.end(JSON.stringify({ ok: false, error: "Payload too large" }));
          return;
        }
        let body;
        try {
          body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
        } catch {
          res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
          res.end(JSON.stringify({ ok: false, error: "Invalid JSON body" }));
          return;
        }
        if (body.decision !== "approved" && body.decision !== "annotated") {
          res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
          res.end(JSON.stringify({ ok: false, error: 'decision must be "approved" or "annotated"' }));
          return;
        }
        const choices = body.choices && typeof body.choices === "object" && !Array.isArray(body.choices) ? body.choices : {};
        const comments = Array.isArray(body.comments)
          ? body.comments
              .filter((c) => c && typeof c.text === "string" && c.text.trim())
              .map((c) => ({
                section: String(c.section || ""),
                quote: String(c.quote || ""),
                text: String(c.text).trim(),
              }))
          : [];
        const review = {
          version: 1,
          plan: relPlan,
          title,
          decision: body.decision,
          choices,
          comments,
          feedback: typeof body.feedback === "string" ? body.feedback.trim() : "",
          at: new Date().toISOString(),
        };
        if (!review.feedback) review.feedback = formatReviewFeedback(review);
        fs.mkdirSync(path.dirname(reviewFile), { recursive: true });
        fs.writeFileSync(reviewFile, JSON.stringify(review, null, 2) + "\n");
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", Connection: "close" });
        res.on("finish", () => {
          if (flags["no-open"]) finish(review, 0);
          else setTimeout(() => finish(review, 0), 60);
        });
        res.end(JSON.stringify({ ok: true, review }));
      });
      return;
    }

    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });

  if (stateDir && reviewStateFile) {
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(reviewStateFile, JSON.stringify({ url, title, pages: files, reviewFile, pid: process.pid, startedAt }) + "\n");
  }
  if (stateDir && !flags["no-open"]) handOffReview(stateDir, url);
  process.stderr.write(`Review: ${url}\n`);

  // Watch .review.json every 400ms so approvals written directly by the Harness App Review tab resolve immediately.
  poller = setInterval(() => {
    if (done || !fs.existsSync(reviewFile)) return;
    try {
      const raw = fs.readFileSync(reviewFile, "utf8");
      if (raw === initialReviewRaw) return;
      const rec = JSON.parse(raw);
      if ((rec.decision === "approved" || rec.decision === "annotated") && typeof rec.at === "string" && Date.parse(rec.at) >= startedAtMs) {
        finish(rec, 0);
      }
    } catch {}
  }, 400);

  await new Promise(() => {});
}

function validateMermaid(text) {
  const raw = String(text || "").replace(/\r\n?/g, "\n").trim();
  if (!raw) return { ok: false, reason: "Mermaid file is empty" };
  let lines = raw.split("\n");
  // Skip optional YAML frontmatter
  if (lines[0].trim() === "---") {
    const end = lines.indexOf("---", 1);
    if (end !== -1) lines = lines.slice(end + 1);
  }
  const meaningful = lines.map((l) => l.trim()).filter((l) => l && !l.startsWith("%%"));
  if (!meaningful.length) return { ok: false, reason: "Mermaid file has no diagram statements" };
  const header = meaningful[0];
  if (!MERMAID_HEADER_RE.test(header)) {
    return {
      ok: false,
      reason: `unrecognized Mermaid diagram header "${header.slice(0, 40)}" (expected flowchart, graph, sequenceDiagram, architecture-beta, C4Context, erDiagram, stateDiagram, classDiagram, etc.)`,
    };
  }
  if (meaningful.length < 2) {
    return { ok: false, reason: `Mermaid diagram "${header}" has no body statements` };
  }
  return { ok: true, diagramType: header.split(/\s+/)[0], content: raw };
}

function cmdDiagram(positional, flags) {
  const srcArg = positional[0];
  if (!srcArg) {
    fail("bad-args", "diagram needs a source file (.py, .mmd, or .mermaid)", { command: "factory help diagram" });
  }
  const sourcePath = path.resolve(srcArg);
  if (!fs.existsSync(sourcePath) || !fs.statSync(sourcePath).isFile()) {
    fail("no-such-file", `diagram source not found: ${srcArg}`);
  }
  const root = findRoot(flags.project || process.cwd());
  const relSource = root && sourcePath.startsWith(root + path.sep) ? path.relative(root, sourcePath).split(path.sep).join("/") : sourcePath;
  const ext = path.extname(sourcePath).toLowerCase();

  if (flags.format && !["svg", "png"].includes(String(flags.format).toLowerCase())) {
    fail("bad-flag", "--format must be svg or png");
  }

  if (ext === ".mmd" || ext === ".mermaid") {
    const raw = fs.readFileSync(sourcePath, "utf8");
    const check = validateMermaid(raw);
    if (!check.ok) fail("invalid-mermaid", check.reason);
    let outRel = null;
    if (flags.out) {
      const outPath = path.resolve(flags.out);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      const body = path.extname(outPath).toLowerCase() === ".md" ? "```mermaid\n" + check.content + "\n```\n" : check.content + "\n";
      fs.writeFileSync(outPath, body);
      outRel = root && outPath.startsWith(root + path.sep) ? path.relative(root, outPath).split(path.sep).join("/") : outPath;
    }
    const fence = "```mermaid\n" + check.content + "\n```";
    return out(
      {
        status: "ok",
        command: "diagram",
        kind: "mermaid",
        diagramType: check.diagramType,
        source: relSource,
        ...(outRel ? { output: outRel } : {}),
        fence,
      },
      (outRel ? `Wrote ${outRel}\n\n` : "") + fence,
    );
  }

  if (ext === ".py") {
    const candidates = [
      ...(root ? [path.join(root, HOME, "tools", "architecture-diagrams", "scripts", "generate.py")] : []),
      ...(root ? [path.join(root, ".claude", "skills", "plan-review", "architecture-diagrams", "scripts", "generate.py")] : []),
      path.join(TEMPLATES, "basic", HOME, "tools", "architecture-diagrams", "scripts", "generate.py"),
    ];
    const gen = candidates.find((p) => fs.existsSync(p));
    if (!gen) {
      fail("missing-generator", "architecture-diagrams/scripts/generate.py not found in this project");
    }
    const inferredFmt = flags.out ? path.extname(flags.out).slice(1).toLowerCase() : "";
    const format = String(flags.format || (["svg", "png"].includes(inferredFmt) ? inferredFmt : "svg")).toLowerCase();
    const outDir = flags.out ? path.dirname(path.resolve(flags.out)) : root ? path.join(root, PATHS.plans) : path.dirname(sourcePath);
    const name = flags.out ? path.basename(flags.out, path.extname(flags.out)) : path.basename(sourcePath, ".py");
    fs.mkdirSync(outDir, { recursive: true });

    const r = spawnSync("python3", [gen, sourcePath, "--outformat", format, "--output-dir", outDir, "--name", name], {
      cwd: root || process.cwd(),
      encoding: "utf8",
    });
    if (r.status === 3) {
      const msg = (r.stdout || r.stderr || "Graphviz (dot) is missing. Install with: brew install graphviz").trim();
      if (JSON_MODE) process.stdout.write(JSON.stringify({ status: "error", error: { code: "graphviz-missing", message: msg } }, null, 2) + "\n");
      else process.stderr.write(`error: ${msg}\n`);
      process.exit(3);
    }
    if (r.status !== 0) {
      fail("diagram-failed", (r.stderr || r.stdout || "diagram generation failed").trim());
    }
    const outFile = path.join(outDir, `${name}.${format}`);
    const relOut = root && outFile.startsWith(root + path.sep) ? path.relative(root, outFile).split(path.sep).join("/") : outFile;
    const plansDir = root ? path.join(root, PATHS.plans) : null;
    const embedTarget = plansDir && outFile.startsWith(plansDir) ? path.relative(plansDir, outFile).split(path.sep).join("/") : relOut;
    const embed = `![${name}](${embedTarget})`;
    return out(
      { status: "ok", command: "diagram", kind: "python", source: relSource, output: relOut, format, embed },
      `Generated ${relOut}\nEmbed: ${embed}`,
    );
  }

  fail("unsupported-diagram", `unsupported diagram file '${path.basename(sourcePath)}'; use .py, .mmd, or .mermaid`, {
    command: "factory help diagram",
  });
}

