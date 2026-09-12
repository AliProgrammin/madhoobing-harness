set -eu
cd /home/ubuntu/projects/orbit-C016
sudo -u ubuntu git status --short
sudo -u ubuntu git log --oneline -5
find .factory/tickets -maxdepth 2 -name 'C001-*' -print
