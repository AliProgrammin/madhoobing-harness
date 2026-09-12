set -eu
sudo -u ubuntu tmux kill-session -t orbit-preview 2>/dev/null || true
sudo -u ubuntu bash -lc 'cd /home/ubuntu/projects/orbit && npm ci'
sudo -u ubuntu tmux new-session -d -s orbit-preview -c /home/ubuntu/projects/orbit 'npm run dev -- --hostname 127.0.0.1 --port 3000'
for i in $(seq 1 90); do code=$(curl -sS -o /tmp/M9-orbit-preview.html -w '%{http_code}' http://127.0.0.1:3000/login || true); test "$code" = 200 && break; sleep 2; done
test "$code" = 200
echo preview=$code
grep -o '<title>[^<]*' /tmp/M9-orbit-preview.html | head -1
