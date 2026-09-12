set -eu
sudo -u ubuntu sh -lc 'grep -nE "^[[:space:]]*(alias[[:space:]]+ccp=|ccp\(\))" /home/ubuntu/.bashrc /home/ubuntu/.profile /home/ubuntu/.zshrc 2>/dev/null || true'
sudo -u ubuntu bash -ic 'type ccp; type ccw; type yas' 2>/dev/null
stat -c '%n %a %U:%G' /home/ubuntu/.claude-yas
