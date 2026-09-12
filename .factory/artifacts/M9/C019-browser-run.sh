set -eu
sudo -u ubuntu env PROOF_TITLE=Orbit1 PROOF_DEST=/tmp/C019-orbit1.png node /tmp/M9-C019-browser-proof.mjs
file /tmp/C019-orbit1.png
sha256sum /tmp/C019-orbit1.png
