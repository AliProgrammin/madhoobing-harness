#!/usr/bin/env node
// Writes test/template.lock: the harness VERSION and the hash of templates/basic. The test
// that reads the lock fails when the template changed and VERSION did not, so a project
// can tell it is behind. Run this after raising VERSION in bin/factory.mjs.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const LOCK = path.join(here, "template.lock");
export const TEMPLATE = path.join(here, "..", "templates", "basic");
export const CLI = path.join(here, "..", "bin", "factory.mjs");

export function templateHash() {
  const hash = crypto.createHash("sha256");
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else hash.update(path.relative(TEMPLATE, full)).update("\0").update(fs.readFileSync(full)).update("\0");
    }
  };
  walk(TEMPLATE);
  return hash.digest("hex");
}

export function cliVersion() {
  return fs.readFileSync(CLI, "utf8").match(/^const VERSION = "(\d+)";/m)[1];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fs.writeFileSync(LOCK, `${cliVersion()} ${templateHash()}\n`);
  console.log(`wrote ${path.relative(process.cwd(), LOCK)}: version ${cliVersion()}`);
}
