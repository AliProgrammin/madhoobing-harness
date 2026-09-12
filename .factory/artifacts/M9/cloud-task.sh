set -eu
sudo -u ubuntu python3 - <<'PYCLOUD'
import pathlib,subprocess
root=pathlib.Path('/home/ubuntu/projects/harness-proof-cloud')
fresh = not root.exists()
if fresh: subprocess.run(['node','/home/ubuntu/projects/madhoobing-harness/madhoob-harness/bin/factory.mjs','create',str(root)],check=True)
subprocess.run(['git','init'],cwd=root,check=True)
subprocess.run(['git','config','user.name','aliprogrammin'],cwd=root,check=True)
subprocess.run(['git','config','user.email','haaamcar@gmail.com'],cwd=root,check=True)
subprocess.run(['git','config','core.hooksPath','.githooks'],cwd=root,check=True)
subprocess.run(['git','add','.'],cwd=root,check=True)
subprocess.run(['git','commit','-m','C019 scaffold cloud task proof'],cwd=root,check=True)
subprocess.run(['./factory','help'],cwd=root,check=True)
subprocess.run(['./factory','ticket','new','Serve a checked greeting over HTTP'],cwd=root,check=True)
p=next((root/'.factory/tickets/todo').glob('F001-*.md'));p.write_text('---\nid: F001\ntitle: Serve a checked greeting over HTTP\nblocked-by: []\nwaiting-on:\nowner: agent\n---\n\n## Goal\n\nProve that a real agent can complete a small task through the Harness work loop.\n\n## Done when\n\n- [ ] GET /health returns HTTP 200 and JSON {"ok":true}.\n- [ ] GET /greet?name=Ali returns HTTP 200 and JSON {"message":"Hello, Ali!"}.\n- [ ] GET /greet without a name returns HTTP 400 and JSON {"error":"name_required"}.\n- [ ] npm test starts the server and checks these responses through HTTP, then exits 0.\n- [ ] npm start starts the server on a local port. README states the command.\n- [ ] The agent moves this ticket through in-progress, in-review, and done after checks, a commit, and self-review.\n- [ ] The agent records its checks and report, then marks the session goal done.\n\n## Notes\n\nThe user approved this complete requirement set. Use Node built-ins with no dependencies.\nThis is an isolated proof project. Do not deploy, push, access other projects, or read credentials.md.\n\n')
(root/'brief.txt').write_text('Complete F001 in this isolated proof project. The plan is approved. Build the Node HTTP greeting app described in the ticket with no external dependencies. Read AGENTS.md and the project skills you need. Use the factory work loop: move to in-progress before code, run npm test through real HTTP, check npm start with live HTTP requests, commit under the existing git identity with F001 in the message and no co-author trailer, move to in-review, perform your own review against every Done when item, then move to done, report, and mark the session goal done. This is one approved small ticket; do not ask for another approval and do not spawn subagents. Preserve the harness structure. Do not read credentials.md, account settings, or any credential files. Do not access or change any other project. No external changes, deployment, or git push. End with the test results and commit. All requirements are in F001.')
PYCLOUD
sudo -u ubuntu bash -lc 'cd /home/ubuntu/projects/harness-proof-cloud && FACTORY_SESSION=C019-cloud-proof /usr/local/bin/ccw -p --permission-mode dontAsk --allowedTools "Read,Write,Edit,Glob,Grep,Bash(./factory *),Bash(node *),Bash(npm *),Bash(git *),Bash(curl *),Bash(cat *),Bash(ls *),Bash(pwd),Bash(mkdir *),Bash(kill *),Bash(sleep *),Bash(lsof *)" --strict-mcp-config --mcp-config '''{"mcpServers":{}}''' --output-format json < brief.txt > /home/ubuntu/.harness-upgrade-M9/C019-cloud-agent.json'
sudo -u ubuntu bash -lc 'cd /home/ubuntu/projects/harness-proof-cloud && npm test && git status --short && ./factory ticket list && git log -4 --oneline'
