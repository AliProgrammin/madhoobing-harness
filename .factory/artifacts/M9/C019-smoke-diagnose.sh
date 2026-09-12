set -eu
image=$(docker images --format '{{.Repository}}:{{.Tag}}' | grep '^879381253378.dkr.ecr.us-east-1.amazonaws.com/orbit-prod:e07c353.*-arm64-' | head -1)
test -n "$image"
echo IMAGE "$image"
name=M9-orbit-smoke-diagnose
docker rm -f "$name" >/dev/null 2>&1 || true
docker run --detach --name "$name" --platform linux/arm64 --publish 127.0.0.1::3000 --entrypoint npm "$image" run start
port=$(docker port "$name" 3000/tcp | sed 's/127.0.0.1://')
for i in $(seq 1 30); do curl -sS -o /tmp/M9-orbit-smoke-body -w '%{http_code}' "http://127.0.0.1:$port/login" > /tmp/M9-orbit-smoke-code && test "$(cat /tmp/M9-orbit-smoke-code)" != 000 && break || true; sleep 2; done
echo HTTP "$(cat /tmp/M9-orbit-smoke-code)"
head -c 2000 /tmp/M9-orbit-smoke-body || true
echo LOGS
docker logs --tail 80 "$name" 2>&1
docker rm -f "$name" >/dev/null
