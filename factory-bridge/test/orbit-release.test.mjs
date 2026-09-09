import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const helper = fileURLToPath(new URL("../orbit-release", import.meta.url));
const prefix = "arn:aws:ecs:us-east-1:879381253378:task-definition/orbit-prod-app:";
const registry = "879381253378.dkr.ecr.us-east-1.amazonaws.com/orbit-prod";
const fake = `#!/usr/bin/env python3
import json, os, pathlib, sys
file = pathlib.Path(os.environ["RELEASE_FAKE_STATE"])
s = json.loads(file.read_text())
command = pathlib.Path(sys.argv[0]).name
a = sys.argv[1:]
s["calls"].append([command] + a)
def value(flag): return a[a.index(flag) + 1]
def save(): file.write_text(json.dumps(s))
def finish(value=None, code=0):
    save()
    if value is not None: print(json.dumps(value) if not isinstance(value, str) else value)
    sys.exit(code)
prefix = "${prefix}"
image = "${registry}"
old = "sha256:" + "1" * 64
new = "sha256:" + "2" * 64
if command == "aws":
    op = a[:2]
    if op == ["sts", "get-caller-identity"]: finish({"Account": "879381253378"})
    if op == ["ecs", "describe-services"]:
        s["reads"] = s.get("reads", 0) + 1
        task = prefix + ("99" if s.get("race") and s["reads"] >= 2 else s["current"])
        finish({"services": [{"serviceName": "orbit-prod-app", "taskDefinition": task, "desiredCount": 1, "runningCount": 1, "pendingCount": 0, "deployments": [{"rolloutState": "COMPLETED"}], "deploymentConfiguration": s.get("deploymentConfiguration", {"deploymentCircuitBreaker": {"enable": True, "rollback": True}})}]})
    if op == ["ecs", "describe-task-definition"]:
        finish({"taskDefinition": s["definition"], "tags": [{"key": "Owner", "value": "existing"}]})
    if op == ["ecs", "list-tasks"]: finish({"taskArns": ["app-task"]})
    if op == ["ecs", "describe-tasks"]:
        finish({"tasks": [{"taskDefinitionArn": prefix + "9", "lastStatus": "RUNNING", "containers": [{"name": "app", "imageDigest": old}]}]})
    if op == ["ecr", "describe-images"]:
        finish({"imageDetails": [{"imageDigest": new if "imageTag=" in value("--image-ids") else old, "imageTags": [s["baseline"]]}]})
    if op == ["ecr", "get-login-password"]: finish("fake-password-stdin-only")
    if op == ["ecs", "register-task-definition"]:
        payload = pathlib.Path(value("--cli-input-json")[7:])
        s["registered"] = json.loads(payload.read_text())
        s.setdefault("registeredDefinitions", []).append(s["registered"])
        s["taskFileMode"] = payload.stat().st_mode & 0o777
        finish({"taskDefinition": {"taskDefinitionArn": prefix + str(9 + len(s["registeredDefinitions"]))}})
    if op == ["ecs", "update-service"]:
        s["current"] = value("--task-definition").split(":")[-1]
        finish({})
    if a[:3] == ["ecs", "wait", "services-stable"]: finish()
if command == "docker":
    if a[0] == "build":
        source = pathlib.Path(a[-1])
        s["archiveFiles"] = sorted(str(p.relative_to(source)) for p in source.rglob("*") if p.is_file())
        finish()
    if a[:2] == ["image", "inspect"]:
        finish(["unsafe-default-entrypoint"] if "Entrypoint" in value("--format") else s.get("imageArchitecture", "arm64"))
    if a[0] == "run" and s.get("missingEmulation"): finish(code=126)
    if a[0] == "port": finish("127.0.0.1:32123")
    if a[0] == "login":
        s["loginViaStdin"] = sys.stdin.read().strip() == "fake-password-stdin-only"
        s["dockerConfig"] = os.environ.get("DOCKER_CONFIG")
        finish()
    if a[0] in ["run", "rm", "push"]: finish("fake-container")
if command == "curl":
    if s.get("failHealth") and a[-1].endswith("/api/ready") and not s.get("failed"):
        s["failed"] = True
        finish(code=22)
    finish(json.dumps({"status": "ok"}) + "\\n" + ("302" if s.get("redirect") else "200"))
finish("Unexpected fake command", 99)
`;

function fixture(t, options = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-release-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const checkout = path.join(root, "checkout");
  const bin = path.join(root, "bin");
  fs.mkdirSync(checkout);
  fs.mkdirSync(bin);
  const git = (...args) => {
    const result = spawnSync("git", ["-C", checkout, ...args], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  git("init", "--quiet");
  fs.writeFileSync(path.join(checkout, "Dockerfile"), "FROM scratch\n");
  fs.writeFileSync(path.join(checkout, "package.json"), JSON.stringify({ scripts: { start: "next start" } }));
  git("add", "Dockerfile", "package.json");
  const commit = () => git("-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", "commit", "-qm", "test");
  commit();
  const baseline = git("rev-parse", "HEAD");
  fs.writeFileSync(path.join(checkout, "app.txt"), "new app\n");
  fs.writeFileSync(path.join(checkout, ".env.test"), "fake tracked test data\n");
  git("add", "app.txt", ".env.test");
  commit();
  const candidate = git("rev-parse", "HEAD");
  fs.writeFileSync(path.join(checkout, "untracked.txt"), "must stay out\n");
  const stateFile = path.join(root, "state.json");
  const definition = {
    family: "orbit-prod-app", taskDefinitionArn: prefix + "9", revision: 9,
    status: "ACTIVE", compatibilities: ["FARGATE"], requiresAttributes: [],
    registeredBy: "existing-role", registeredAt: "yesterday",
    runtimePlatform: { cpuArchitecture: "ARM64", operatingSystemFamily: "LINUX" },
    taskRoleArn: "existing-task-role", executionRoleArn: "existing-execution-role",
    networkMode: "awsvpc", cpu: "1024", memory: "2048", requiresCompatibilities: ["FARGATE"],
    containerDefinitions: [{ name: "app", image: registry + "@sha256:" + "1".repeat(64),
      entryPoint: ["npm"], command: ["run", "start"],
      environment: [{ name: "SENSITIVE_TEST_VALUE", value: "fake-private-value" }],
      secrets: [{ name: "DATABASE_URL", valueFrom: "existing-secret-reference" }],
      logConfiguration: { logDriver: "awslogs", options: { "awslogs-group": "unchanged" } } }],
  };
  fs.writeFileSync(stateFile, JSON.stringify({ baseline, current: "9", calls: [], definition, ...options }));
  for (const name of ["aws", "docker", "curl"]) {
    fs.writeFileSync(path.join(bin, name), fake, { mode: 0o755 });
  }
  const runCommit = (target, ...args) => spawnSync("python3", [helper, "deploy", target, "--checkout", checkout, ...args], {
    encoding: "utf8", timeout: 20000,
    env: { PATH: `${bin}:${process.env.PATH}`, RELEASE_FAKE_STATE: stateFile },
  });
  const state = () => JSON.parse(fs.readFileSync(stateFile));
  return { root, checkout, candidate, baseline, definition, run: (...args) => runCommit(candidate, ...args),
    runCommit, state, update: (change) => fs.writeFileSync(stateFile, JSON.stringify({ ...state(), ...change })) };
}

function mutations(state) {
  return state.calls.filter(c => c[0] === "aws" && ["register-task-definition", "update-service", "get-login-password"].includes(c[2]));
}

test("release builds only committed source and changes only the existing app image and command", (t) => {
  const f = fixture(t);
  const result = f.run("--expected-baseline", prefix + "9");
  assert.equal(result.status, 0, result.stderr);
  const s = f.state();
  assert.equal(s.current, "11");
  assert.deepEqual(s.archiveFiles, ["Dockerfile", "app.txt", "package.json"]);
  assert.equal(s.taskFileMode, 0o600);
  assert.equal(s.loginViaStdin, true);
  assert.ok(!fs.existsSync(s.dockerConfig));
  const expected = structuredClone(f.definition);
  for (const key of ["taskDefinitionArn", "revision", "status", "compatibilities", "requiresAttributes", "registeredBy", "registeredAt"]) delete expected[key];
  expected.containerDefinitions[0].image = registry + "@sha256:" + "2".repeat(64);
  expected.containerDefinitions[0].entryPoint = ["npm"];
  expected.containerDefinitions[0].command = ["run", "start"];
  expected.tags = [{ key: "Owner", value: "existing" }, { key: "Project", value: "orbit" }];
  assert.deepEqual(s.registered, expected);
  const rollback = structuredClone(expected);
  rollback.containerDefinitions[0].image = registry + "@sha256:" + "1".repeat(64);
  assert.deepEqual(s.registeredDefinitions, [rollback, expected]);
  const updates = s.calls.filter(c => c[0] === "aws" && c[2] === "update-service");
  assert.equal(updates.length, 1);
  assert.equal(updates[0][updates[0].indexOf("--service") + 1], "orbit-prod-app");
  const build = s.calls.find(c => c[0] === "docker" && c[1] === "build");
  assert.ok(build.includes("linux/arm64"));
  assert.ok(build.includes("NEXT_PUBLIC_APP_URL=https://d34gensxckzcy7.cloudfront.net"));
  assert.ok(build.includes("NEXT_PUBLIC_COLLAB_URL=wss://d34gensxckzcy7.cloudfront.net/collab"));
  const smoke = s.calls.find(c => c[0] === "docker" && c[1] === "run");
  assert.deepEqual(smoke.slice(-2), ["run", "start"]);
  assert.equal(smoke[smoke.indexOf("--entrypoint") + 1], "npm");
  assert.ok(!smoke.includes("--env"));
  assert.ok(smoke.includes("--env-file"));
  assert.match(smoke[smoke.indexOf("--env-file") + 1], /smoke\.env$/);
  assert.ok(result.stdout.includes(prefix + "9"));
  assert.ok(!result.stdout.includes("fake-private-value"));
  assert.ok(!JSON.stringify(s.calls).includes("fake-password-stdin-only"));
  assert.ok(!s.calls.some(c => c[0] === "aws" && ["list-tasks", "describe-tasks"].includes(c[2])));
});

test("wrong expected baseline stops before build or cloud changes", (t) => {
  const f = fixture(t);
  const result = f.run("--expected-baseline", prefix + "8");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /expected baseline/);
  assert.equal(mutations(f.state()).length, 0);
  assert.ok(!f.state().calls.some(c => c[0] === "docker"));
});

test("dry run checks deployed ancestry without Docker or cloud writes", (t) => {
  const f = fixture(t);
  const result = f.run("--dry-run");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /baselineCommit/);
  assert.equal(mutations(f.state()).length, 0);
  assert.ok(!f.state().calls.some(c => c[0] === "docker"));
});

test("a changed baseline stops before task registration or service update", (t) => {
  const f = fixture(t, { race: true });
  const result = f.run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /baseline changed/);
  assert.ok(!mutations(f.state()).some(c => ["register-task-definition", "update-service"].includes(c[2])));
});

test("failed public readiness restores only the prior app task", (t) => {
  const f = fixture(t, { failHealth: true });
  const result = f.run();
  assert.equal(result.status, 1);
  const s = f.state();
  assert.equal(s.current, "10");
  const updates = s.calls.filter(c => c[0] === "aws" && c[2] === "update-service");
  assert.deepEqual(updates.map(c => c[c.indexOf("--task-definition") + 1]), [prefix + "11", prefix + "10"]);
  assert.ok(updates.every(c => c[c.indexOf("--service") + 1] === "orbit-prod-app"));
  assert.match(result.stdout, /previous app task is stable and healthy/);
});

test("an AMD64 result image stops before a cloud write", (t) => {
  const f = fixture(t, { imageArchitecture: "amd64" });
  const result = f.run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /built image is not ARM64/);
  assert.equal(mutations(f.state()).length, 0);
});

test("missing ARM64 emulation produces a named error and no cloud write", (t) => {
  const f = fixture(t, { missingEmulation: true });
  const result = f.run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Check binfmt\/QEMU/);
  assert.equal(mutations(f.state()).length, 0);
  assert.ok(f.state().calls.some(c => c[0] === "docker" && c[1] === "rm"));
});

test("source behind production fails the ancestry check", (t) => {
  const f = fixture(t);
  f.update({ baseline: f.candidate });
  const result = f.runCommit(f.baseline, "--dry-run");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /does not descend/);
  assert.equal(mutations(f.state()).length, 0);
});

test("tracked source edits prevent a release before cloud access", (t) => {
  const f = fixture(t);
  fs.appendFileSync(path.join(f.checkout, "app.txt"), "uncommitted edit\n");
  const result = f.run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /tracked source changes/);
  assert.equal(f.state().calls.length, 0);
});

test("a redirect is not a successful smoke check", (t) => {
  const f = fixture(t, { redirect: true });
  const result = f.run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /did not return HTTP 200/);
  assert.equal(mutations(f.state()).length, 0);
});

test("a mutable baseline fails without task listing or a cloud write", (t) => {
  const f = fixture(t, { deploymentConfiguration: {} });
  const definition = structuredClone(f.definition);
  definition.containerDefinitions[0].image = registry + ":" + f.baseline.slice(0, 7);
  definition.containerDefinitions[0].command = ["sh", "-c", "migrate and seed"];
  f.update({ definition });
  const result = f.run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Prepare a stable baseline pinned/);
  assert.equal(mutations(f.state()).length, 0);
  assert.ok(!f.state().calls.some(c => c[0] === "aws" && ["list-tasks", "describe-tasks"].includes(c[2])));
});

for (const mechanism of ["deploymentCircuitBreaker", "alarms"]) {
  for (const unsafe of ["startup", "mutable image"]) {
    test(`automatic ${mechanism} rollback rejects a baseline with ${unsafe}`, (t) => {
      const f = fixture(t, { deploymentConfiguration: { [mechanism]: { enable: true, rollback: true } } });
      const definition = structuredClone(f.definition);
      if (unsafe === "startup") {
        definition.containerDefinitions[0].entryPoint = ["sh", "-c"];
        definition.containerDefinitions[0].command = ["migrate and seed"];
      } else {
        definition.containerDefinitions[0].image = registry + ":" + f.baseline.slice(0, 7);
      }
      f.update({ definition });
      const result = f.run();
      assert.equal(result.status, 1);
      assert.match(result.stderr, /Prepare a stable baseline/);
      assert.equal(mutations(f.state()).length, 0);
      assert.ok(!f.state().calls.some(c => c[0] === "docker"));
    });
  }
}

test("a committed npm lifecycle hook stops before a cloud write", (t) => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.checkout, "package.json"), JSON.stringify({ scripts: { start: "next start", prestart: "prisma migrate deploy" } }));
  const commit = spawnSync("git", ["-C", f.checkout, "-c", "user.name=Test", "-c", "user.email=test@example.invalid",
    "-c", "commit.gpgsign=false", "commit", "-am", "unsafe startup"], { encoding: "utf8" });
  assert.equal(commit.status, 0, commit.stderr);
  const head = spawnSync("git", ["-C", f.checkout, "rev-parse", "HEAD"], { encoding: "utf8" }).stdout.trim();
  const result = f.runCommit(head);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /no prestart or poststart/);
  assert.equal(mutations(f.state()).length, 0);
});
