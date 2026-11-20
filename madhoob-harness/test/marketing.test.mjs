import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CLI = fileURLToPath(new URL("../bin/factory.mjs", import.meta.url));
function workspace(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "factory-marketing-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function run(cwd, args, cli = CLI) {
  const env = { ...process.env };
  for (const key of ["FACTORY_SESSION", "CLAUDE_CODE_SESSION_ID", "CODEX_SESSION_ID", "CURSOR_CONVERSATION_ID", "CODEX_THREAD_ID"]) delete env[key];
  const result = spawnSync(process.execPath, [cli, ...args, "--json"], { cwd, env, encoding: "utf8" });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return JSON.parse(result.stdout);
}
const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), "utf8");

test("marketing creation carries a portable board, setup, and marketing skills", (t) => {
  const parent = workspace(t);
  const dir = path.join(parent, "company");
  const result = run(parent, ["create", dir, "--template", "marketing"]);
  assert.equal(result.template, "marketing");
  assert.match(read(dir, ".factory/config"), /^template: marketing$/m);
  assert.match(read(dir, ".factory/memory.md"), /^kind: market$/m);
  assert.doesNotMatch(read(dir, ".factory/memory.md"), /someone@example\.com|Staging login|<label>/);
  assert.match(read(dir, "CLAUDE.md"), /@AGENTS.md/);
  assert.equal(fs.existsSync(path.join(dir, ".template.json")), false);
  assert.equal(fs.existsSync(path.join(dir, ".agents/product-marketing.md")), false, "company facts start with the user");
  assert.equal(fs.existsSync(path.join(dir, ".claude/skills/plan-review")), false);
  const vendored = path.join(dir, ".factory/cli.mjs");
  assert.match(run(dir, ["next", "--peek"], vendored).hint, /marketing-setup/);
  const skills = run(dir, ["skills", "list"], vendored).skills;
  // B072: the project's CLI lists the optional skills that are off too, from the harness.
  const imported = skills.filter((s) => s.installed && read(dir, `.claude/skills/${s.name}/SKILL.md`).includes("upstream: coreyhaines31/marketingskills@"));
  assert.equal(imported.length, 50);
  for (const skill of imported) {
    assert.equal(skill.optional, true);
    assert.equal(skill.default, true);
    assert.match(read(dir, `.claude/skills/${skill.name}/LICENSE`), /MIT License/);
  }
  assert.match(read(dir, ".claude/tools/LICENSE"), /MIT License/);
  for (const name of ["marketing-setup", "marketing-work", "grill", "verify", "events", "public-relations", "analytics", "ads", "image", "video"]) {
    assert.ok(skills.some((s) => s.name === name && s.installed), `${name} travels with the project`);
  }
  assert.ok(skills.some((s) => s.name === "harness-cli" && s.optional && !s.installed), "harness-cli is optional and off by default");
  const ticket = run(dir, ["ticket", "new", "Plan an event"], vendored);
  assert.ok(ticket);
  assert.equal(run(dir, ["next", "--peek"], vendored).action, "implement");
});

test("marketing adoption preserves company files and selects the same template", (t) => {
  const dir = workspace(t);
  fs.mkdirSync(path.join(dir, ".agents"));
  fs.writeFileSync(path.join(dir, ".agents/product-marketing.md"), "Company context stays here.\n");
  fs.writeFileSync(path.join(dir, "AGENTS.md"), "Our company rules.\n");
  fs.writeFileSync(path.join(dir, "package.json"), '{"name":"existing"}\n');
  fs.mkdirSync(path.join(dir, ".factory"));
  fs.writeFileSync(path.join(dir, ".factory/memory.md"), "---\nkind: other\nowner: company\n---\n\nExisting decisions.\n");
  const result = run(dir, ["init", dir, "--template", "marketing"]);
  assert.equal(result.next.kind, "marketing-setup");
  assert.match(read(dir, "AGENTS.md"), /^Our company rules/);
  assert.match(read(dir, ".factory/working-agreement.md"), /marketing/i);
  assert.equal(read(dir, ".agents/product-marketing.md"), "Company context stays here.\n");
  assert.equal(read(dir, "package.json"), '{"name":"existing"}\n');
  assert.equal(read(dir, ".factory/memory.md"), "---\nkind: market\nowner: company\n---\n\nExisting decisions.\n");
});

test("marketing update and skill switches keep company context and disabled skills", (t) => {
  const parent = workspace(t);
  const dir = path.join(parent, "company");
  run(parent, ["create", dir, "--template", "marketing"]);
  fs.mkdirSync(path.join(dir, ".agents"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".agents/product-marketing.md"), "Confirmed company facts.\n");
  fs.appendFileSync(path.join(dir, ".factory/memory.md"), "\nKeep this decision.\n");
  const memory = read(dir, ".factory/memory.md");
  const skill = ".claude/skills/copywriting/SKILL.md";
  const shipped = read(dir, skill);
  fs.writeFileSync(path.join(dir, skill), shipped + "\nOld harness text.\n");
  run(parent, ["skills", "disable", "events", "--project", dir]);
  const own = path.join(dir, ".claude/skills/company-review");
  fs.mkdirSync(own);
  fs.writeFileSync(path.join(own, "SKILL.md"), "---\nname: company-review\nscope: project\n---\nOur review.\n");
  run(parent, ["update", dir, "--dry-run"]);
  assert.match(read(dir, skill), /Old harness text/);
  run(parent, ["update", dir]);
  // B070 UPD-C4: a line the harness never shipped is an edit, and update keeps it.
  assert.match(read(dir, skill), /Old harness text/);
  assert.equal(read(dir, ".agents/product-marketing.md"), "Confirmed company facts.\n");
  assert.equal(read(dir, ".factory/memory.md"), memory);
  assert.match(read(dir, ".claude/skills/company-review/SKILL.md"), /Our review/);
  assert.equal(fs.existsSync(path.join(dir, ".claude/skills/events")), false);
  assert.equal(fs.existsSync(path.join(dir, ".claude/skills/plan-review")), false);
  run(parent, ["skills", "enable", "events", "--project", dir]);
  assert.ok(fs.existsSync(path.join(dir, ".claude/skills/events/SKILL.md")));
});

test("catalog selection is explicit and unknown templates do not write a project", (t) => {
  const parent = workspace(t);
  const basic = run(parent, ["skills", "list", "--template", "basic"]).skills;
  const marketing = run(parent, ["skills", "list", "--template", "marketing"]).skills;
  assert.equal(basic.some((s) => s.name === "marketing-setup"), false);
  assert.ok(marketing.some((s) => s.name === "marketing-setup"));
  const dir = path.join(parent, "bad");
  const result = spawnSync(process.execPath, [CLI, "create", dir, "--template", "unknown", "--json"], { encoding: "utf8" });
  assert.equal(result.status, 2);
  assert.equal(JSON.parse(result.stdout).error.code, "no-such-template");
  assert.equal(fs.existsSync(dir), false);
});

test("a new marketing release refreshes shared support and agreement but keeps edited files", (t) => {
  const parent = workspace(t);
  const source = path.join(parent, "harness");
  fs.mkdirSync(path.join(source, "bin"), { recursive: true });
  fs.copyFileSync(CLI, path.join(source, "bin/factory.mjs"));
  fs.cpSync(path.resolve(path.dirname(CLI), "../templates"), path.join(source, "templates"), { recursive: true });
  const cli = path.join(source, "bin/factory.mjs");
  const dir = path.join(parent, "company");
  run(parent, ["create", dir, "--template", "marketing"], cli);
  const guide = ".claude/tools/REGISTRY.md";
  const kept = ".claude/tools/integrations/ga4.md";
  fs.appendFileSync(path.join(dir, kept), "\nCompany-specific notes.\n");
  fs.appendFileSync(path.join(source, "templates/marketing", guide), "\nNew release reference.\n");
  fs.appendFileSync(path.join(source, "templates/marketing/AGENTS.md"), "\nNew marketing rule.\n");
  const result = run(parent, ["update", dir], cli);
  assert.equal(result.updated, true);
  assert.match(read(dir, guide), /New release reference/);
  assert.match(read(dir, kept), /Company-specific notes/);
  assert.match(read(dir, "AGENTS.md"), /New marketing rule/);
  fs.appendFileSync(path.join(dir, "AGENTS.md"), "\nCompany-specific rule.\n");
  fs.appendFileSync(path.join(source, "templates/marketing/AGENTS.md"), "\nAnother release rule.\n");
  const again = run(parent, ["update", dir], cli);
  assert.ok(again.kept.includes("AGENTS.md"));
  assert.doesNotMatch(read(dir, "AGENTS.md"), /Another release rule/);
});
