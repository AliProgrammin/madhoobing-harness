// The Orbit client. Every call is `POST {url}/api/v1/actions/<name>` with a Bearer token and a
// JSON body; the answer is `{ data }` on success and `{ error, code }` on failure.

export function createOrbit({ url, token, fetchImpl = fetch }) {
  const base = url.replace(/\/+$/, "");

  async function call(name, body = {}) {
    const res = await fetchImpl(`${base}/api/v1/actions/${name}`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    if (!res.ok) {
      const err = new Error(`orbit ${name}: ${res.status} ${json?.code || ""} ${json?.error || text}`.trim());
      err.status = res.status;
      throw err;
    }
    return json?.data;
  }

  return {
    call,
    whoami: () => call("app.whoami"),
    attachments: async (issueKey) => (await call("attachment.list", { issueKey })).attachments,
    // The bytes of one attachment. `attachment.url` mints a short-lived presigned GET, which is a
    // secret: it is used once here and never logged, stored or passed on.
    // The timeout matters: a storage connection that accepts the GET and never answers would
    // otherwise hold the one poll loop for ever, and stop every ticket on the machine.
    download: async (attachmentId, timeoutMs = 60000) => {
      const { url, filename } = await call("attachment.url", { attachmentId });
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) throw new Error(`orbit attachment ${attachmentId}: download ${res.status}`);
      return { filename, bytes: Buffer.from(await res.arrayBuffer()) };
    },
    listIssues: (projectKey, updatedSince) =>
      call("issue.list", { projectKey, limit: 200, ...(updatedSince ? { updatedSince } : {}) }),
    getIssue: (key) => call("issue.get", { key }),
    project: (key) => call("project.get", { key }),
    comment: (key, body) => call("issue.comment", { key, body }),
    comments: (key, cursor) => call("issue.comments", { key, limit: 200, ...(cursor ? { cursor } : {}) }),
    update: (key, patch) => call("issue.update", { key, ...patch }),
    create: (input) => call("issue.create", input),
  };
}
