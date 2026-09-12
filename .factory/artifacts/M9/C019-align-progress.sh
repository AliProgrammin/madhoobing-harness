set -eu
sudo -u ubuntu git -C /home/ubuntu/projects/orbit rev-parse --abbrev-ref HEAD
sudo -u ubuntu git -C /home/ubuntu/projects/orbit rev-parse HEAD
sudo -u ubuntu git -C /home/ubuntu/projects/orbit status --short
sudo -u ubuntu tmux list-panes -t orbit-preview -F '#{pane_pid} #{pane_current_command} #{pane_dead}' 2>/dev/null || true
curl -sS -o /dev/null -w 'preview=%{http_code}\n' --max-time 5 http://127.0.0.1:3000/login || true
