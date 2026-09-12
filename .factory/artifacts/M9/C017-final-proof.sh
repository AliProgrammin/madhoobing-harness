set -eu
before=$(sudo -u ubuntu tmux list-panes -a -F '#{session_name}:#{window_index}.#{pane_index}:#{pane_pid}:#{pane_current_path}' | sort)
sudo -u ubuntu /usr/local/bin/factory-sessions
sudo -u ubuntu /usr/local/bin/factory-sessions
after=$(sudo -u ubuntu tmux list-panes -a -F '#{session_name}:#{window_index}.#{pane_index}:#{pane_pid}:#{pane_current_path}' | sort)
test "$before" = "$after"
echo FACTORY_SESSIONS_IDEMPOTENT
systemctl is-enabled factory-sessions factory-bridge factory-ttyd harness-ui herdr-session@orbit herdr-session@madhoobdev herdr-session@todolist
systemctl is-active factory-sessions factory-bridge factory-ttyd harness-ui herdr-session@orbit herdr-session@madhoobdev herdr-session@todolist
sudo -u ubuntu bash -lc 'type ccp | head -1; command -v ccw; command -v yas'
sudo -u ubuntu /usr/local/bin/ccw auth status | python3 -c 'import json,sys;d=json.load(sys.stdin);print("ccw",d.get("loggedIn"),d.get("subscriptionType"))'
sudo -u ubuntu /usr/local/bin/yas auth status | python3 -c 'import json,sys;d=json.load(sys.stdin);print("yas",d.get("loggedIn"),d.get("authMethod"))'
echo CPU "$(nproc)"
awk '/MemTotal/{print "MEM_KIB",$2}' /proc/meminfo
df -h / --output=avail | tail -1 | awk '{print "DISK_AVAILABLE",$1}'
curl -fsS --retry 5 --retry-connrefused -o /dev/null -w 'harness_local=%{http_code}\n' http://127.0.0.1:8080/login
curl -fsS --retry 5 --retry-connrefused -o /dev/null -w 'madhoobdev_preview=%{http_code}\n' http://127.0.0.1:3001/
python3 - <<'PY'
import pathlib
for base in ['/home/ubuntu/projects','/home/ubuntu/factory-projects']:
  for name in ['factory-todo','orbit','madhoobdev']:
    root=pathlib.Path(base)/name
    required=['.factory/cli.mjs','.factory/config','.claude/skills/harness-cli/SKILL.md','.codex/hooks.json','.opencode/plugins/keep-going.js','AGENTS.md','factory']
    print('STRUCTURE',root,all((root/item).exists() for item in required),(root/'.factory/version').read_text().strip(),(root/'.factory/config').read_text().strip())
PY
ps -u ubuntu -o args= | awk '/claude/ && /--resume/{n++} END{print "RESUMED_CLAUDE_PROCESSES",n+0}'
