// A fake Orbit: the action route shape, an in-memory project, and a record of every call.
import http from "node:http";

export const TOKEN = "test-token";
export const ME = { id: "u-bridge", name: "Factory Bot", email: "bot@example.test" };

// Every project's workflow, named as Orbit names it. A status is given by name or by category.
export const STATUSES = [
  { name: "Backlog", category: "BACKLOG" },
  { name: "To Do", category: "TODO" },
  { name: "In Progress", category: "IN_PROGRESS" },
  { name: "In Review", category: "IN_PROGRESS" },
  { name: "Done", category: "DONE" },
];
function resolveStatus(value) {
  const found = STATUSES.find((s) => s.name.toLowerCase() === String(value).toLowerCase()) || STATUSES.find((s) => s.category === value);
  if (!found) fail(422, `No status called "${value}" in this project. Available: ${STATUSES.map((s) => s.name).join(", ")}.`);
  return { status: found.name, statusCategory: found.category };
}

export async function startFakeOrbit() {
  const calls = [];
  const issues = new Map();
  const attachments = new Map(); // id -> { id, filename, contentType, size, status, issueKey, bytes }
  let nextAttachment = 1;
  const url = () => `http://127.0.0.1:${server.address().port}`;
  const comments = new Map(); // key -> [{ id, body, authorName, createdAt }]
  let nextIssue = 1;
  let nextComment = 1;
  let tick = 0;
  const base = Date.now();
  const stamp = () => new Date(base + ++tick).toISOString();
  const refuse = {}; // action name -> HTTP status to answer with, for one call

  const api = {
    "app.whoami": () => ({ user: ME, surface: "http", currentWorkspace: null, workspaces: [] }),
    "issue.list": ({ projectKey, updatedSince, limit = 50 }) => {
      let rows = [...issues.values()].filter((i) => i.projectKey === projectKey);
      if (updatedSince) rows = rows.filter((i) => i.updatedAt > updatedSince);
      rows.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
      const truncated = rows.length > limit;
      const page = rows.slice(0, limit);
      return { issues: page, count: page.length, limit, truncated };
    },
    "issue.get": ({ key }) => issues.get(key) || fail(404, "not found"),
    "project.get": ({ key }) => ({ key, statuses: STATUSES.map((s, i) => ({ id: `sts_${i}`, ...s, position: i })) }),
    "issue.comment": ({ key, body }) => {
      const issue = issues.get(key) || fail(404, "not found");
      const row = { id: `c${nextComment++}`, body, authorName: ME.name, createdAt: stamp() };
      list(comments, key).push(row);
      issue.updatedAt = row.createdAt;
      return { id: row.id, body, issueId: issue.id, authorId: ME.id, createdAt: row.createdAt };
    },
    "issue.comments": ({ key, cursor }) => {
      const rows = list(comments, key);
      if (!cursor) return rows;
      const at = rows.findIndex((c) => c.id === cursor);
      if (at < 0) fail(500, `Cursor "${cursor}" is not a comment on ${key}.`);
      return rows.slice(at + 1);
    },
    "issue.update": ({ key, ...patch }) => {
      const issue = issues.get(key) || fail(404, "not found");
      if ("status" in patch) Object.assign(patch, resolveStatus(patch.status));
      Object.assign(issue, patch, { updatedAt: stamp() });
      return issue;
    },
    "attachment.list": ({ issueKey }) => {
      issues.get(issueKey) || fail(404, "not found");
      // The real action returns a summary alone: the bytes are never in the list.
      return {
        attachments: [...attachments.values()]
          .filter((a) => a.issueKey === issueKey)
          .map(({ bytes, rawStatus, ...summary }) => summary),
      };
    },
    "attachment.url": ({ attachmentId }) => {
      const row = attachments.get(attachmentId) || fail(404, "Attachment not found.");
      if (row.status !== "READY") fail(409, "Attachment is not ready.");
      // Presigned: the bytes route takes no token, exactly as S3 does.
      return { id: row.id, filename: row.filename, url: `${url()}/raw/${row.id}?sig=${row.id}-signed` };
    },
    "issue.create": (input) => {
      const key = `${input.projectKey}-${nextIssue++}`;
      const issue = {
        id: `i-${key}`,
        key,
        title: input.title,
        description: input.description || null,
        type: input.type || "TASK",
        ...resolveStatus(input.status || "Backlog"),
        labels: input.labels || [],
        projectKey: input.projectKey,
        updatedAt: stamp(),
      };
      issues.set(key, issue);
      return issue;
    },
  };

  const server = http.createServer((req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    // The presigned bytes route: no token, and it is not an action call.
    const rawFile = req.url.match(/^\/raw\/([^?]+)/);
    if (rawFile) {
      const row = attachments.get(rawFile[1]);
      calls.push({ name: "raw", body: { attachmentId: rawFile[1] } });
      if (!row) return send(404, { error: "gone", code: "gone" });
      // A storage connection that accepts the GET and never answers.
      if (row.hang) return;
      if (row.rawStatus) {
        res.writeHead(row.rawStatus).end("no");
        return;
      }
      res.writeHead(200, { "content-type": row.contentType });
      res.end(row.bytes);
      return;
    }
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(401, { error: "bad token", code: "denied" });
      const name = req.url.replace("/api/v1/actions/", "");
      const body = raw ? JSON.parse(raw) : {};
      calls.push({ name, body });
      if (!api[name]) return send(404, { error: `unknown action ${name}`, code: "unknown_action" });
      if (refuse[name]) {
        const status = refuse[name];
        delete refuse[name];
        return send(status, { error: `refused ${name}`, code: "refused" });
      }
      try {
        send(200, { data: api[name](body) });
      } catch (err) {
        send(err.status || 500, { error: err.message, code: "failed" });
      }
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

  return {
    url: url(),
    calls,
    issues,
    attachments,
    refuse,
    // A person attaches a file to an issue.
    attach: (issueKey, filename, body = "bytes", extra = {}) => {
      const bytes = Buffer.from(body);
      const row = {
        id: `att${nextAttachment++}`,
        filename,
        contentType: "image/png",
        size: bytes.length,
        status: "READY",
        uploadedBy: "Sara",
        uploaderLabel: null,
        createdAt: stamp(),
        issueKey,
        pageId: null,
        bytes,
        ...extra,
      };
      attachments.set(row.id, row);
      const issue = issues.get(issueKey);
      if (issue) issue.updatedAt = row.createdAt;
      return row;
    },
    // A person writes on an issue.
    say: (key, body, authorName = "Sara") => {
      const row = { id: `c${nextComment++}`, body, authorName, createdAt: stamp() };
      list(comments, key).push(row);
      issues.get(key).updatedAt = row.createdAt;
      return row;
    },
    create: (input) => api["issue.create"](input),
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(resolve);
      }),
  };
}

function list(map, key) {
  if (!map.has(key)) map.set(key, []);
  return map.get(key);
}

function fail(status, message) {
  const err = new Error(message);
  err.status = status;
  throw err;
}
