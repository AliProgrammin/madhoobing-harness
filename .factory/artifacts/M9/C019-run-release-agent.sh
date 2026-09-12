set -eu
sudo -u ubuntu python3 - <<'PYRUN'
import json
import os
import pathlib
import subprocess

root = pathlib.Path('/home/ubuntu/projects/orbit-C016')
prompt = '''Release the approved Orbit1 title-only commit now. Run exactly this checked command and wait until it finishes: /usr/local/bin/orbit-release deploy e07c353 --checkout /home/ubuntu/projects/orbit-C016 --expected-baseline arn:aws:ecs:us-east-1:879381253378:task-definition/orbit-prod-app:11. The user authorized this production deployment in the active ticket. Do not edit source, change another service, run another deployment command, read credentials, or ask a question. Report the command result and live checks.''' 
env = {**os.environ, 'HOME':'/home/ubuntu', 'PATH':'/home/ubuntu/.npm-global/bin:/usr/local/bin:/usr/bin:/bin', 'FACTORY_SESSION':'C019-orbit-release'}
args = ['/usr/local/bin/ccw', '-p', '--permission-mode', 'acceptEdits', '--strict-mcp-config', '--mcp-config', json.dumps({'mcpServers':{}}), '--output-format', 'json', prompt]
with open('/home/ubuntu/.harness-upgrade-M9/C019-release-agent.json', 'w') as output:
    result = subprocess.run(args, cwd=root, env=env, stdout=output, timeout=5400)
print('RELEASE_AGENT_EXIT', result.returncode)
result.check_returncode()
PYRUN
