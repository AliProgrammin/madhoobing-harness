set -eu
systemctl stop factory-bridge
sudo -u ubuntu python3 - <<'PY'
import json,pathlib,subprocess,shutil,os,re
home=pathlib.Path('/home/ubuntu'); cfg=home/'.factory-bridge/config.json'; backup=home/'.harness-upgrade-M9'
if not (backup/'bridge-config-before.json').exists():shutil.copy2(cfg,backup/'bridge-config-before.json')
d=json.loads(cfg.read_text());cli=home/'projects/madhoobing-harness/madhoob-harness/bin/factory.mjs';base=home/'factory-projects';base.mkdir(exist_ok=True)
def run(args,cwd=None):return subprocess.run(args,cwd=cwd,check=True,text=True,capture_output=True)
def mode(p,value):
 c=p/'.factory/config';s=c.read_text() if c.exists() else '';s=re.sub(r'^mode:.*$', 'mode: '+value,s,flags=re.M) if re.search(r'^mode:',s,re.M) else s+'\nmode: '+value+'\n';c.write_text(s)
for c in d['codebases']:
 src=pathlib.Path(c['checkout']);dest=base/src.name
 if src.parent==base:continue
 if not dest.exists():
  run(['git','clone','--quiet','--no-hardlinks',str(src),str(dest)])
  run(['git','remote','set-url','origin',c['repo']],dest)
  # Copy only harness state, never credential files or process state.
  for name in ['.factory','.claude','.codex','.opencode','.githooks']:
   if (src/name).exists():shutil.copytree(src/name,dest/name,dirs_exist_ok=True,symlinks=True,ignore=shutil.ignore_patterns('credentials.md','state','*.sock'))
  for name in ['factory','AGENTS.md','CLAUDE.md','CLAUDE.local.md']:
   if (src/name).exists():shutil.copy2(src/name,dest/name)
  # Preserve runtime access without reading or copying credential values.
  for name in ['.env','.env.local','.env.development']:
   if (src/name).exists() and not (dest/name).exists():(dest/name).symlink_to(src/name)
  exclude=dest/'.git/info/exclude';exclude.write_text(exclude.read_text()+'\n.factory/\n.claude/\n.codex/\n.opencode/\n.githooks/\nfactory\nCLAUDE.local.md\n')
  run(['node',str(cli),'update',str(dest)])
  mode(dest,'cloud')
 c['checkout']=str(dest)
 run(['node',str(cli),'update',str(src)])
 mode(src,'local')
 print('SEPARATE',c['name'],'interactive',src,'unattended',dest)
cfg.write_text(json.dumps(d,indent=2)+'\n')
for name in ['todolist','orbit-C016']:
 p=home/'projects'/name
 if not (p/'.factory/cli.mjs').exists():
  run(['node',str(cli),'init',str(p)])
  exclude=run(['git','rev-parse','--git-path','info/exclude'],p).stdout.strip();e=pathlib.Path(exclude);e=e if e.is_absolute() else p/e
  e.write_text(e.read_text()+'\n.factory/\n.claude/\n.codex/\n.opencode/\n.githooks/\nfactory\nCLAUDE.local.md\n')
 else:run(['node',str(cli),'update',str(p)])
 mode(p,'local')
print('HARNESS_UPDATE_DONE')
PY
systemctl enable --now herdr-session@orbit.service herdr-session@madhoobdev.service herdr-session@todolist.service
curl --retry 8 --retry-connrefused --retry-delay 1 -fsS -o /dev/null -w 'harness_http=%{http_code}\n' http://127.0.0.1:8080/login
