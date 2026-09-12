set -eu
sudo -u ubuntu python3 - <<'PY'
import pathlib
import subprocess
root=pathlib.Path('/home/ubuntu/projects/orbit')
status=subprocess.check_output(['git','status','--short'],cwd=root,text=True).splitlines()
if status not in [[], [' M .gitignore']]:
    raise SystemExit('Unexpected interactive Orbit changes: '+repr(status))
if status:
    subprocess.run(['git','restore','--','.gitignore'],cwd=root,check=True)
subprocess.run(['git','branch','-f','workspace-before-M9','d6a8896'],cwd=root,check=True)
existing=subprocess.run(['git','show-ref','--verify','--quiet','refs/heads/workspace-orbit1'],cwd=root).returncode == 0
if existing:
    subprocess.run(['git','branch','-f','workspace-orbit1','e07c353'],cwd=root,check=True)
    subprocess.run(['git','switch','workspace-orbit1'],cwd=root,check=True)
else:
    subprocess.run(['git','switch','-c','workspace-orbit1','e07c353'],cwd=root,check=True)
print('SOURCE',subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip())
print('STATUS',subprocess.check_output(['git','status','--short'],cwd=root,text=True).strip())
PY
if sudo -u ubuntu tmux has-session -t orbit-preview 2>/dev/null; then sudo -u ubuntu tmux kill-session -t orbit-preview; fi
sudo -u ubuntu tmux new-session -d -s orbit-preview -c /home/ubuntu/projects/orbit 'npm run dev -- --hostname 127.0.0.1 --port 3000'
for i in $(seq 1 90); do curl -fsS -o /dev/null http://127.0.0.1:3000/login && break || true; sleep 2; done
curl -fsS -o /tmp/M9-orbit-preview.html -w 'preview=%{http_code}\n' http://127.0.0.1:3000/login
grep -o '<title>[^<]*' /tmp/M9-orbit-preview.html | head -1
