set -eu
chown ubuntu:ubuntu /home/ubuntu/projects/orbit/.claude/settings.local.json /home/ubuntu/projects/orbit-C016/.claude/settings.local.json /home/ubuntu/projects/orbit-C016/CLAUDE.local.md
sudo -u ubuntu python3 - <<'PY'
import pathlib,json,subprocess,socket
root=pathlib.Path('/home/ubuntu/projects/orbit-C016')
for name in ['AGENTS.md','CLAUDE.md','.gitignore']:
 old=subprocess.run(['git','show','HEAD:'+name],cwd=root,capture_output=True)
 if old.returncode==0:(root/name).write_bytes(old.stdout)
print('TITLE_DIFF')
subprocess.run(['git','diff','5fb9ac7..e07c353','--stat'],cwd=root,check=True)
subprocess.run(['git','diff','5fb9ac7..e07c353','--','app/layout.tsx','components/brand/orbit-logo.tsx'],cwd=root,check=True)
subprocess.run(['git','status','--short'],cwd=root,check=True)
for name in ['orbit','madhoobdev','todolist']:
 f='/home/ubuntu/.config/herdr/sessions/'+name+'/herdr.sock'
 s=socket.socket(socket.AF_UNIX);s.settimeout(5);s.connect(f);s.sendall(b'{"id":"m9","method":"pane.list","params":{}}\n');buf=b''
 while b'\n' not in buf:buf+=s.recv(65536)
 data=json.loads(buf.split(b'\n')[0]);s.close()
 print('PANES',name,[{k:v for k,v in p.items() if k in ['pane_id','cwd','agent','agent_status']} for p in data.get('result',{}).get('panes',[])])
print('PERMISSIONS',json.loads((root/'.claude/settings.local.json').read_text())['permissions'])
PY
sudo -u ubuntu /usr/local/bin/orbit-release deploy e07c353 --checkout /home/ubuntu/projects/orbit-C016 --dry-run
aws ecs describe-services --region us-east-1 --cluster orbit-prod --services orbit-prod-app --query 'services[0].{Task:taskDefinition,Configuration:deploymentConfiguration}' --output json
aws ecs describe-task-definition --region us-east-1 --task-definition orbit-prod-app:9 --query 'taskDefinition.containerDefinitions[].{Name:name,Image:image,Command:command,Entrypoint:entryPoint}' --output json
systemctl is-active factory-sessions factory-bridge factory-ttyd harness-ui
