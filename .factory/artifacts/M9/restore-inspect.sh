set -eu
systemctl stop factory-bridge
sudo -u ubuntu /usr/local/bin/herdr --help | head -65
python3 - <<'PY'
import pathlib,json
for d in ['/home/ubuntu/.config/herdr','/home/ubuntu/.local/share/herdr','/home/ubuntu/.local/state/herdr']:
 p=pathlib.Path(d)
 if p.exists():print('HERDR_FILES',[str(x) for x in p.rglob('*') if x.is_file()][:100])
for d in ['/home/ubuntu/.claude','/home/ubuntu/.claude-work']:
 p=pathlib.Path(d)/'projects'
 if p.exists():
  for q in p.iterdir():
   if 'orbit' not in q.name:continue
   print('CONVERSATION_IDS',d,q.name,[(x.stem,int(x.stat().st_mtime)) for x in sorted(q.glob('*.jsonl'),key=lambda x:x.stat().st_mtime,reverse=True)[:6]])
for f in ['/home/ubuntu/.claude/settings.json','/home/ubuntu/.claude-work/settings.json','/home/ubuntu/projects/orbit/.claude/settings.local.json','/home/ubuntu/projects/orbit/.claude/settings.json']:
 p=pathlib.Path(f)
 if p.exists():
  j=json.loads(p.read_text());per=j.get('permissions',{});print('PERMISSION_MODE',f,per.get('defaultMode'));print('RULE_COUNTS',{k:len(per.get(k,[])) for k in ['allow','ask','deny']});print('RELEASE_RULES',{k:[x for x in per.get(k,[]) if any(t in x.lower() for t in ['aws','deploy','docker','orbit-release'])] for k in ['allow','ask','deny']})
PY
sudo -u ubuntu /usr/local/bin/ccw auth status | python3 -c 'import json,sys;d=json.load(sys.stdin);print({k:d.get(k) for k in ["loggedIn","authMethod","subscriptionType"]})'
