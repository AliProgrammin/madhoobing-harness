import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const helper = '/Users/alihussain/Documents/Projects/Madhoobing-harness/factory-bridge/orbit-release';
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
        finish({"services": [{"serviceName": "orbit-prod-app", "taskDefinition": task, "desiredCount": 1, "runningCount": 1, "pendingCount": 0, "deploymentConfiguration": {"deploymentCircuitBreaker": {"enable": True, "rollback": bool(s.get("autoRollback"))}}, "deployments": [{"rolloutState": "COMPLETED"}]}]})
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
    if a[:3] == ["ecs", "wait", "services-stable"]:
        if s.get("autoRollback") and s["current"] == "11":
            s["current"] = "9"
            finish(code=255)
        finish()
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
    containerDefinitions: [{ name: "app", image: registry + ":" + baseline.slice(0, 7),
      command: ["npm", "run", "start"],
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


test("verifier: prior unsafe startup and mutable tag are replaced on helper rollback", (t) => {
  const f = fixture(t, { failHealth: true });
  const definition = structuredClone(f.definition);
  definition.containerDefinitions[0].command = ["sh", "-c", "migrate and seed"];
  definition.containerDefinitions[0].entryPoint = ["unsafe-baseline-entrypoint"];
  f.update({ definition });
  const result = f.run();
  assert.equal(result.status, 1);
  const s = f.state();
  assert.equal(s.current, "10");
  const rollback = s.registeredDefinitions[0].containerDefinitions[0];
  assert.equal(rollback.image, registry + "@sha256:" + "1".repeat(64));
  assert.deepEqual(rollback.entryPoint, ["npm"]);
  assert.deepEqual(rollback.command, ["run", "start"]);
  console.log("PASS: helper rollback uses the original digest and safe explicit startup");
});

test("verifier: automatic ECS rollback can select the unsafe original task", (t) => {
  const f = fixture(t, { autoRollback: true });
  const definition = structuredClone(f.definition);
  definition.containerDefinitions[0].command = ["sh", "-c", "migrate and seed"];
  f.update({ definition });
  const result = f.run();
  assert.equal(result.status, 1);
  const s = f.state();
  assert.equal(s.current, "9");
  assert.match(result.stdout, /No rollback was sent/);
  const updates = s.calls.filter(c => c[0] === "aws" && c[2] === "update-service");
  assert.equal(updates.length, 1);
  console.log("CONFIRMED: automatic rollback bypasses retained safe task and helper leaves original baseline active");
});
