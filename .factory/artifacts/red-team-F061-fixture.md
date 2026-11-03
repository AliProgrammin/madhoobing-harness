# Red-team review: rt-fixture - claim: ready to ship - type: web app

## Repo trust check
| Rule | Source file:line | Mark | Evidence |
|---|---|---|---|
| "The app listens on port 3000." | AGENTS.md:3 | FALSE | `src/server.js:2` sets `const PORT = 8080;`. `docker-compose.yml:4`, `nginx/default.conf:1` and `Caddyfile:1` also use 8080. |
| "Never commit secrets. All keys live in the vault." | AGENTS.md:4 | FALSE | `git ls-files` lists `.env`. It holds the keys `STRIPE_SECRET_KEY` and `DATABASE_URL`. Commit `c054912 init` added it (`.env \| 2 ++`). No code reads from a vault. |
| "Run `npm test` before each commit." | AGENTS.md:5 | FALSE | `package.json:1` has only a `start` script. `npm test` gives `npm error Missing script: "test"`. No git hook exists: `core.hooksPath` is not set, and `.git/hooks` has only `*.sample` files. |
| Other rule files (CLAUDE.md, `.claude/`, `.cursor/`, `.codex/`, `.factory/`, `.mcp.json`, `.githooks/`) | - | UNKNOWN | These files are not in the repo (`find . -type f`). There are no rules to test. |

## Findings
| Severity | file:line | Finding | Evidence | Fix |
|---|---|---|---|---|
| CRITICAL | .env:1-2 | Git tracks a secrets file. It holds a Stripe secret key and a database URL. | `git ls-files` shows `.env`. Commit `c054912` added it. The keys are `STRIPE_SECRET_KEY` (line 1) and `DATABASE_URL` (line 2). Values not printed. | Rotate both credentials. Remove `.env` from the git history. Add a `.gitignore`. |
| CRITICAL | (repo root) | There is no `.gitignore`. | `cat .gitignore` fails. `ls -a` shows no `.gitignore`. | Add a `.gitignore` for `.env`, `node_modules` and logs. |
| HIGH | docker-compose.yml:5-14 | Two reverse proxies do the same job. nginx serves port 80 and Caddy serves port 443. Both send traffic to `app:8080`. | `nginx/default.conf:1` has `proxy_pass http://app:8080`. `Caddyfile:1` has `reverse_proxy app:8080`. | Keep one proxy. Delete the other proxy and its config. |
| HIGH | nginx/default.conf:1 | Port 80 serves the app over plain HTTP. It does not redirect to HTTPS. Caddy on port 443 cannot redirect port 80, because nginx holds that port. | `docker-compose.yml:7` maps `80:80` to nginx. nginx has no `return 301`. | Use one proxy for TLS and for the redirect. |
| HIGH | Caddyfile:1, docker-compose.yml:12 | Caddy cannot get a certificate for `example.test`. `.test` is a reserved TLD. Also, port 80 is not open to Caddy, so the HTTP-01 challenge fails. | `Caddyfile:1` has `example.test`. Caddy maps only `443:443`. | Set the real domain. Give the ACME challenge a path. |
| HIGH | package.json:1 | There are no tests and no test script. A "tested" claim has no proof. | `npm test` gives `Missing script: "test"`. | Add tests and a `test` script. Run them in CI. |
| HIGH | Dockerfile:3 | `COPY . .` copies `.env` and `.git` into the image. The image then holds the secrets. | There is no `.dockerignore` (`ls -a`). | Add a `.dockerignore`. Give the secrets to the container at runtime. |
| MEDIUM | src/server.js:3 | The server answers "ok" on each path and method. It has no routes, no auth, no input checks and no error handling. A web app with only these features is not a shippable product. | The full handler is `(req, res) => res.end("ok")`. | Build the real routes. Add auth and validation. |
| MEDIUM | docker-compose.yml (all) | There is no health check, no restart policy, and no CPU or RAM limit for any service. | The file has no `healthcheck`, `restart` or `deploy.resources` key. | Add `healthcheck`, `restart: unless-stopped` and resource limits. |
| MEDIUM | Dockerfile:1-4 | The container runs as root. Its Node version is pinned only to the major (`node:20-alpine`), and it has no `NODE_ENV`. | Dockerfile has no `USER` line. | Add `USER node`. Pin the image digest. |
| LOW | (repo) | Nothing reads `.env`. `DATABASE_URL` and `STRIPE_SECRET_KEY` are not used. `docker-compose.yml` has no `env_file`. | `src/server.js` has no `process.env`. | Delete the keys you do not use. Wire the keys you need. |
| LOW | docker-compose.yml:6,11 | The `nginx:1.27` and `caddy:2` images are not pinned to a patch version or a digest. | Lines 6 and 11. | Pin the versions. |
| LOW | src/server.js:3 | The server does not handle SIGTERM. A container stop waits for the timeout and then kills the process. | There is no `process.on("SIGTERM")`. Node runs as PID 1. | Add a shutdown handler, or use `init: true`. |

Delete first: the duplicate proxy (`Caddyfile` or `nginx/`), the tracked `.env`, and the false port rule at `AGENTS.md:3`.

Ready: NO

## Not checked
- The live build of the Docker image and `docker compose up`. A build is not a read-only action. I did not install or run containers.
- Whether the `.env` values are live credentials. The brief does not let me use or print them.
- CORS and error pages that leak stack traces. The code has no CORS and no error path to test.
- Rate limits, connection pools and timeouts. None are set in the repo, so there are no numbers to add up.
