set -eu
python3 - <<'PY'
import os,pathlib,json,subprocess,socket
base=pathlib.Path('/home/ubuntu/.harness-upgrade-M9');base.mkdir(mode=0o700,exist_ok=True)
record={'claude':[],'panes':[]}
for p in pathlib.Path('/proc').iterdir():
 if not p.name.isdigit():continue
 try:
  name=(p/'comm').read_text().strip()
  if name!='claude':continue
  env={x.split(b'=',1)[0].decode():x.split(b'=',1)[1].decode(errors='replace') for x in (p/'environ').read_bytes().split(b'\0') if b'=' in x}
  args=(p/'cmdline').read_bytes().decode(errors='replace').split('\0')
  flags={k:args[args.index(k)+1] for k in ['--resume','--session-id','--permission-mode'] if k in args and args.index(k)+1<len(args)}
  record['claude'].append({'pid':int(p.name),'cwd':os.readlink(p/'cwd'),'config':env.get('CLAUDE_CONFIG_DIR','/home/ubuntu/.claude'),'flags':flags})
 except (OSError,ValueError):pass
for f in pathlib.Path('/home/ubuntu/.config/herdr').rglob('herdr.sock'):
 try:
  s=socket.socket(socket.AF_UNIX);s.settimeout(4);s.connect(str(f));s.sendall(b'{"id":"m9","method":"pane.list","params":{}}\n');buf=b''
  while b'\n' not in buf:buf+=s.recv(65536)
  data=json.loads(buf.split(b'\n')[0]);s.close()
  record['panes'].append({'socket':str(f),'panes':[{k:v for k,v in p.items() if k in ['pane_id','workspace_id','cwd','foreground_cwd','agent','agent_status']} for p in data.get('result',{}).get('panes',[])]})
 except Exception as e:record['panes'].append({'socket':str(f),'error':str(e)})
(base/'sessions.json').write_text(json.dumps(record,indent=2));os.chown(base,1000,1000);os.chown(base/'sessions.json',1000,1000)
print(json.dumps(record,indent=2))
for f in ['/usr/local/bin/factory-session','/etc/systemd/system/herdr-session@.service','/etc/systemd/system/harness-ui.service']:
 p=pathlib.Path(f)
 if p.exists():print('SERVICE_SOURCE',f,p.read_text())
print('PERSISTENCE_FILES',[str(p) for p in pathlib.Path('/home/ubuntu/.config/herdr').rglob('*') if p.is_file() and p.suffix in ['json','toml']])
PY
sync
