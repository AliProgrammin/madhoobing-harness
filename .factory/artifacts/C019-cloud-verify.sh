set -eu
sudo -u ubuntu -H python3 - <<'PY'
import subprocess,pathlib,json,socket,os,signal,time,urllib.request,urllib.error
p=pathlib.Path('/home/ubuntu/projects/harness-proof-cloud')
result={}
r=subprocess.run(['npm','test'],cwd=p,text=True,capture_output=True)
result['test']={'command':'npm test','code':r.returncode,'stdout':r.stdout,'stderr':r.stderr}
assert r.returncode==0,result
with socket.socket() as s:
 s.bind(('127.0.0.1',0));port=s.getsockname()[1]
proc=subprocess.Popen(['npm','start'],cwd=p,env={**os.environ,'PORT':str(port)},stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True)
base='http://127.0.0.1:'+str(port)
try:
 for attempt in range(50):
  try:
   urllib.request.urlopen(base+'/health',timeout=1).close();break
  except urllib.error.URLError:
   if proc.poll() is not None:raise RuntimeError('npm start exited before HTTP ready')
   time.sleep(.1)
 else:raise RuntimeError('npm start not ready')
 responses=[]
 for route,status,expected in [('/health',200,{'ok':True}),('/greet?name=Ali',200,{'message':'Hello, Ali!'}),('/greet',400,{'error':'name_required'})]:
  try:r=urllib.request.urlopen(base+route,timeout=5)
  except urllib.error.HTTPError as e:r=e
  body=json.load(r)
  assert r.status==status and body==expected,(route,r.status,body)
  responses.append({'route':route,'status':r.status,'body':body})
 result['live']={'command':'PORT=<assigned loopback port> npm start','base':base,'responses':responses,'pass':True}
finally:
 os.killpg(proc.pid,signal.SIGTERM);proc.wait(timeout=5)
 result['serverStopped']=True
for label,cmd in [('git',['git','log','-5','--format=%h %s | %an <%ae>']),('status',['git','status','--short']),('ticket',['./factory','ticket','show','F001']),('version',['cat','.factory/version'])]:
 r=subprocess.run(cmd,cwd=p,text=True,capture_output=True)
 result[label]={'code':r.returncode,'stdout':r.stdout,'stderr':r.stderr}
result['goalMarkers']=[x.name for x in (p/'.factory/state').glob('goal-done-*')]
result['source']=subprocess.check_output(['git','rev-parse','--short','HEAD'],cwd='/home/ubuntu/projects/madhoobing-harness',text=True).strip()
pathlib.Path('/home/ubuntu/.harness-upgrade-M9/C019-cloud-verification.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result))
PY
