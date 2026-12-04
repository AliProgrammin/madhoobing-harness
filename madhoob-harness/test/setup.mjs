// Loaded into each test process (package.json: node --import ./test/setup.mjs --test). It makes
// the machine the same for each run (B070, the test audit): every agent host is on the PATH as a
// stub, so host detection does not depend on what is installed here, and git reads no global or
// system config and commits under a fixed test identity.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const bin = path.join(os.tmpdir(), `factory-test-hosts-${process.getuid?.() ?? "u"}`);
fs.mkdirSync(bin, { recursive: true });
for (const name of ["claude", "codex", "cursor-agent", "cursor", "opencode"]) {
  const file = path.join(bin, name);
  if (!fs.existsSync(file)) fs.writeFileSync(file, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
}
if (!String(process.env.PATH).split(path.delimiter).includes(bin)) process.env.PATH = [bin, process.env.PATH].join(path.delimiter);
Object.assign(process.env, {
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "Test",
  GIT_AUTHOR_EMAIL: "test@example.com",
  GIT_COMMITTER_NAME: "Test",
  GIT_COMMITTER_EMAIL: "test@example.com",
  // F132: the fixtures of the suite move tickets that still hold the guide text of ticket new.
  // The owner check is tested on its own in f132-owner-ticket.test.mjs, with this switch unset.
  FACTORY_TICKET_CHECK: "off",
});
