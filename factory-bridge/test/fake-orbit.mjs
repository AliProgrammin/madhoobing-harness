// A fake Orbit: the action route shape, an in-memory project, and a record of every call.
import http from "node:http";

export const TOKEN = "test-token";
export const ME = { id: "u-bridge", name: "Factory Bot", email: "bot@example.test" };

export async function startFakeOrbit() {
  const calls = [];
  const issues = new Map();
  const comments = new Map(); // key -> [{ id, body, authorName, createdAt }]
  let nextIssue = 1;
  let nextComment = 1;
  let tick = 0;
  const base = Date.now();
  const stamp = () => new Date(base + ++tick).toISOString();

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
      Object.assign(issue, patch, { updatedAt: stamp() });
      return issue;
    },
    "issue.create": (input) => {
      const key = `${input.projectKey}-${nextIssue++}`;
      const issue = {
        id: `i-${key}`,
        key,
        title: input.title,
        description: input.description || null,
        type: input.type || "TASK",
        status: input.status || "BACKLOG",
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
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(401, { error: "bad token", code: "denied" });
      const name = req.url.replace("/api/v1/actions/", "");
      const body = raw ? JSON.parse(raw) : {};
      calls.push({ name, body });
      if (!api[name]) return send(404, { error: `unknown action ${name}`, code: "unknown_action" });
      try {
        send(200, { data: api[name](body) });
      } catch (err) {
        send(err.status || 500, { error: err.message, code: "failed" });
      }
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

  return {
    url: `http://127.0.0.1:${server.address().port}`,
    calls,
    issues,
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
