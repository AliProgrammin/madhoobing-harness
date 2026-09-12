set -eu
sudo -u ubuntu tmux capture-pane -pt orbit-preview:0.0 -S -80 | tail -80
sudo -u ubuntu sh -lc 'cd /home/ubuntu/projects/orbit && for name in .env .env.local .env.development; do test -e "$name" && stat -c "%n %F" "$name"; done'
