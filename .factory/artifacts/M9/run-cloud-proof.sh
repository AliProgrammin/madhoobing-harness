set -eu
sudo -u ubuntu python3 - <<'PYRUN'
import os,pathlib,subprocess,json
root=pathlib.Path('/home/ubuntu/projects/harness-proof-cloud')
env={**os.environ,'HOME':'/home/ubuntu','PATH':'/home/ubuntu/.npm-global/bin:/usr/local/bin:/usr/bin:/bin','FACTORY_SESSION':'C019-cloud-proof'}
args=['/usr/local/bin/ccw','-p','--permission-mode','dontAsk','--allowedTools','Read,Write,Edit,Glob,Grep,Bash(./factory *),Bash(node *),Bash(npm *),Bash(git *),Bash(curl *),Bash(cat *),Bash(ls *),Bash(pwd),Bash(mkdir *),Bash(kill *),Bash(sleep *),Bash(lsof *)','--strict-mcp-config','--mcp-config',json.dumps({'mcpServers':{}}),'--output-format','json']
with (root/'brief.txt').open() as source,open('/home/ubuntu/.harness-upgrade-M9/C019-cloud-agent.json','w') as output:
 result=subprocess.run(args,cwd=root,env=env,stdin=source,stdout=output,timeout=1800)
print('AGENT_EXIT',result.returncode)
result.check_returncode()
for args in [['npm','test'],['git','status','--short'],['./factory','ticket','list'],['git','log','-4','--oneline']]:subprocess.run(args,cwd=root,env=env,check=True)
PYRUN
