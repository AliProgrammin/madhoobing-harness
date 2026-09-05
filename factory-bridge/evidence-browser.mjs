// Upload through Orbit's existing UI. The runner's browser owns its login; no cookies
// or passwords are read, copied, or written by the bridge.
export function createBrowserUploader({ endpoint, email, orbitUrl, orbit, connect }) {
  const url = new URL(endpoint);
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
    throw new Error("The evidence browser must use a loopback HTTP endpoint.");
  }
  if (!email) throw new Error("The evidence browser needs the expected account email.");
  const origin = new URL(orbitUrl).origin;
  return async function upload(key, file) {
    const rows = await orbit.attachments(key);
    const same = rows.filter((a) => a.filename === file.name && a.size === file.buffer.length);
    const ready = same.find((a) => a.status === "READY");
    if (ready) return ready;
    // Do not create a second row while a previous upload has an uncertain outcome.
    if (same.length) throw new Error(`An earlier upload of ${file.name} is not ready. Check its attachment in Orbit.`);
    const attach = connect || (async (address) => (await import("playwright")).chromium.connectOverCDP(address, { timeout: 15000 }));
    let browser;
    let page;
    try {
      browser = await attach(endpoint);
      const context = browser.contexts()[0];
      if (!context) throw new Error("The evidence browser has no persistent context.");
      const response = await context.request.get(`${origin}/api/auth/get-session`, { timeout: 15000 });
      const session = response.ok() ? await response.json() : null;
      if (session?.user?.email?.toLowerCase() !== email.toLowerCase()) {
        throw new Error(`Sign in as ${email} in the runner evidence browser.`);
      }
      page = await context.newPage();
      page.setDefaultTimeout(30000);
      await page.goto(`${origin}/issues/${encodeURIComponent(key)}`, { waitUntil: "domcontentloaded", timeout: 45000 });
      if (new URL(page.url()).origin !== origin) throw new Error("Orbit redirected the upload outside its origin.");
      const [chooser] = await Promise.all([
        page.waitForEvent("filechooser"),
        page.getByRole("button", { name: "Attach file", exact: true }).click(),
      ]);
      await chooser.setFiles({ name: file.name, mimeType: file.mimeType, buffer: file.buffer });
      // Wait for the UI's terminal result. A success toast alone is not the proof:
      // the read API below must also show READY on the same issue.
      const toast = page.locator('[data-sonner-toast]').filter({ hasText: /Uploaded |not allowed|limit|Failed|denied|error/i }).last();
      await toast.waitFor({ state: "visible", timeout: 60000 });
      const message = await toast.innerText();
      const attached = (await orbit.attachments(key)).find((a) => a.filename === file.name && a.size === file.buffer.length && a.status === "READY");
      if (!attached) throw new Error(message.startsWith("Uploaded ") ? "Orbit did not confirm the attachment as ready." : message.slice(0, 300));
      return attached;
    } catch (err) {
      // Browser errors can contain URLs. Never put a signed URL or browser endpoint in a comment.
      throw new Error(String(err.message).replace(/https?:\/\/\S+/g, "[URL]").slice(0, 400));
    } finally {
      await page?.close().catch(() => {});
      // For a CDP connection close disconnects this client; the user's browser stays open.
      await browser?.close().catch(() => {});
    }
  };
}
