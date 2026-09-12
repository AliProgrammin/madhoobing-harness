set -eu
cd /home/ubuntu/projects/orbit
sudo -u ubuntu tmux kill-session -t orbit-preview 2>/dev/null || true
sudo -u ubuntu rm -rf .next
sudo -u ubuntu tmux new-session -d -s orbit-preview -c /home/ubuntu/projects/orbit 'npm run dev -- --hostname 127.0.0.1 --port 3000'
code=000
for i in $(seq 1 90); do
  code=$(curl -sS -o /tmp/M9-orbit-preview.html -w '%{http_code}' --max-time 5 http://127.0.0.1:3000/login || true)
  test "$code" = 200 && break
  sleep 2
done
printf 'preview=%s\n' "$code"
grep -o '<title>[^<]*' /tmp/M9-orbit-preview.html | head -1
sudo -u ubuntu git status --short
sudo -u ubuntu tmux list-panes -t orbit-preview -F '#{pane_pid} #{pane_current_command} #{pane_dead}'
test "$code" = 200
