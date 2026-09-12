set -eu
ps -eo pid,etimes,pcpu,pmem,args | grep -E 'orbit-release|docker build|buildkit|ccw -p' | grep -v grep || true
docker ps --format '{{.Names}} {{.Status}}' | grep '^orbit-release-' || true
