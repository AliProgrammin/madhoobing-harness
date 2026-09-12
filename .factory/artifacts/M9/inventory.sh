python3 - <<'PY'
import subprocess,pathlib,json,os

def run(args):
 p=subprocess.run(args,text=True,capture_output=True)
 return {'exit':p.returncode,'output':p.stdout.strip(),'error':p.stderr.strip()[:300]}
print('SYSTEM',run(['uname','-m']),run(['nproc']))
print('SERVICES',run(['systemctl','show','harness-ui','factory-bridge','factory-evidence-browser','factory-ttyd','herdr-server','--property=Id,ActiveState,UnitFileState,KillMode,ExecStart,FragmentPath']))
print('TMUX',run(['sudo','-u','ubuntu','tmux','list-panes','-a','-F','#{session_name}:#{window_index}.#{pane_index} #{pane_current_path} #{pane_current_command}']))
print('HERDR',run(['sudo','-u','ubuntu','find','/home/ubuntu/.config/herdr/sessions','-maxdepth','2','-type','f','-name','state.json']))
for p in sorted(pathlib.Path('/home/ubuntu/projects').iterdir()):
 if not p.is_dir():continue
 print('PROJECT',p.name)
 print('GIT',run(['sudo','-u','ubuntu','git','-C',str(p),'status','--short']),run(['sudo','-u','ubuntu','git','-C',str(p),'log','-1','--format=%h %s']))
 c=p/'.factory/config'
 if c.exists():print('CONFIG',[l for l in c.read_text().splitlines() if l.startswith(('mode:','deploy:'))])
 print('STRUCTURE',[x for x in ['factory','.factory/cli.mjs','.factory/hooks','.factory/tickets','.factory/memory.md','.claude/skills','.claude/settings.json','.codex/hooks.json','.opencode/plugins/keep-going.js','AGENTS.md','CLAUDE.md'] if (p/x).exists()])
 print('TRACKED_HARNESS',run(['sudo','-u','ubuntu','git','-C',str(p),'ls-files','factory','.factory/cli.mjs','AGENTS.md','CLAUDE.md']))
for f in ['/home/ubuntu/.local/bin/ccp','/home/ubuntu/.local/bin/ccw','/usr/local/bin/ccp','/usr/local/bin/ccw','/usr/local/bin/factory-session','/home/ubuntu/.npm-global/bin/claude']:
 p=pathlib.Path(f);print('LAUNCHER',f,p.exists(),str(p.resolve()) if p.exists() else '')
c=pathlib.Path('/home/ubuntu/.factory-bridge/config.json')
if c.exists():
 d=json.loads(c.read_text());print('BRIDGE',{'inbox':d.get('inbox'),'codebases':[{k:v for k,v in p.items() if k in ['name','checkout','session','repo']} for p in d.get('codebases',[])]})
print('DOCKER',run(['docker','ps','--format','{{.Names}} {{.Status}} {{.Ports}}']))
PY
