set -eu
gzip -dc /tmp/M9-harness.bundle.gz > /tmp/M9-harness.bundle
chmod 644 /tmp/M9-harness.bundle
sudo -u ubuntu git -C /home/ubuntu/projects/madhoobing-harness fetch /tmp/M9-harness.bundle HEAD
sudo -u ubuntu git -C /home/ubuntu/projects/madhoobing-harness diff -- madhoobing-harness-ui/src/renderer/src/components/Dock.tsx
python3 - <<'PY'
import json,pathlib
for name in ['orbit','madhoobdev','todolist']:
 p=pathlib.Path('/home/ubuntu/.config/herdr/sessions')/name/'session.json'
 if p.exists():
  d=json.loads(p.read_text())
  def trim(v):
   if isinstance(v,dict):return {k:trim(x) for k,x in v.items() if not any(t in k.lower() for t in ['env','token','secret','password','history','scrollback'])}
   if isinstance(v,list):return [trim(x) for x in v]
   return v
  print('RESTORE',name,json.dumps(trim(d))[:8000])
PY
