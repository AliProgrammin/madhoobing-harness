set -eu
sudo -u ubuntu python3 - <<'PY'
import pathlib,subprocess,shutil
root=pathlib.Path('/home/ubuntu/projects/madhoobing-harness')
p=root/'madhoobing-harness-ui/src/renderer/src/components/Dock.tsx'
old=subprocess.check_output(['git','-C',str(root),'show','HEAD:madhoobing-harness-ui/src/renderer/src/components/Dock.tsx'],text=True)
assert p.read_text()==old.replace('onPaste={(e) => void pasteImages','onPasteCapture={(e) => void pasteImages')
backup=pathlib.Path('/home/ubuntu/.harness-upgrade-M9');shutil.copy2(p,backup/'Dock-before.tsx')
subprocess.run(['git','-C',str(root),'restore','--',str(p.relative_to(root))],check=True)
subprocess.run(['git','-C',str(root),'switch','-c','cloud-workspace-m9','FETCH_HEAD'],check=True)
assert 'onPasteCapture=' in p.read_text()
print('SOURCE',subprocess.check_output(['git','-C',str(root),'rev-parse','HEAD'],text=True).strip())
PY
install -m 0755 /home/ubuntu/projects/madhoobing-harness/factory-bridge/yas /usr/local/bin/yas
sudo -u ubuntu bash -lc 'command -v yas; yas auth status' | python3 -c 'import sys,json;lines=sys.stdin.read().splitlines();print(lines[0]);d=json.loads("\n".join(lines[1:]));print({k:d.get(k) for k in ["loggedIn","authMethod"]})'
sudo -u ubuntu bash -lc 'cd /home/ubuntu/projects/madhoobing-harness/madhoobing-harness-ui && npm ci && npm run typecheck && npm test && npm run build'
systemctl restart harness-ui
curl -fsS -o /dev/null -w 'local_harness_http=%{http_code}\n' http://127.0.0.1:8080/login
