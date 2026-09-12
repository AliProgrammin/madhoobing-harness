set -eu
sudo -u ubuntu python3 - <<'PY'
import json,pathlib,subprocess
root=pathlib.Path('/home/ubuntu/projects/orbit')
package=json.loads((root/'package.json').read_text())
lock=json.loads((root/'package-lock.json').read_text())
for name in ['tw-animate-css','ldapts']:
 print(name,'package',package.get('dependencies',{}).get(name) or package.get('devDependencies',{}).get(name),'lock',name in lock.get('packages',{}).get('',{}).get('dependencies',{}),'disk',(root/'node_modules'/name).exists())
print('NODE_ENV',subprocess.run(['bash','-lc','printf %s "${NODE_ENV-}"'],cwd=root,text=True,capture_output=True).stdout)
PY
