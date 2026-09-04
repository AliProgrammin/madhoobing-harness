#!/bin/bash
# Open the factory runner's sessions in your browser.
# Forwards the runner's ttyd (port 7681, localhost only) to this machine over SSM, then opens it.
# Needs a live AWS session (run `aws login` first) and the session-manager-plugin.
set -eu
INSTANCE=${FACTORY_RUNNER:-i-0818afbc262c8dc99}
PORT=${1:-7682}
(sleep 3; open "http://localhost:$PORT" 2>/dev/null || xdg-open "http://localhost:$PORT" 2>/dev/null || true) &
exec aws ssm start-session --target "$INSTANCE" --region us-east-1 \
  --document-name AWS-StartPortForwardingSession \
  --parameters "{\"portNumber\":[\"7681\"],\"localPortNumber\":[\"$PORT\"]}"
