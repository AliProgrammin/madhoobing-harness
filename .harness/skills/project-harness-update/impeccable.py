#!/usr/bin/env python3
"""Bring a newer version of the design skill into the harness template.

  git clone --depth 1 https://github.com/pbakaus/impeccable <clone>
  python3 impeccable.py <clone> <template>/.harness/skills/impeccable

All text of the maker stays. Only the start of its program, the places of its files and the page for questions differ, and
the parts that need its live page, its hooks or a generated picture of the whole page are out. Our own lines at the top of
SKILL.md and run.mjs stay as they are. After it: put the new version and its fingerprints in run.mjs, correct the version
in SKILL.md, read the diff, and put the new number of the folder in the harness test.
"""
import re,shutil,sys
from pathlib import Path
S,D=Path(sys.argv[1]),Path(sys.argv[2]); OURS='This skill gives you the tools'
head=(D/'SKILL.md').read_text().split(OURS)[0]
shutil.rmtree(D/'reference',ignore_errors=True); shutil.copytree(S/'.claude/skills/impeccable/reference',D/'reference')
for n in ('live','live-setup','generate','hooks','doctor','new-work-comp','component-review','degraded/asset-producer','degraded/manual-edit-applier'): (D/f'reference/{n}.md').unlink()
for n in ('LICENSE','NOTICE.md'): shutil.copy(S/n,D/n)
RUN='node .harness/skills/impeccable/run.mjs'
def same(s):
    s=s.replace('.claude/skills/impeccable/scripts/impeccable',RUN).replace('.claude/skills/impeccable','.harness/skills/impeccable')
    s=re.sub(r'(?<![\w/.])\.impeccable/','.harness/state/impeccable/.impeccable/',s)
    s=re.sub(r'(?<![\w/.`])(PRODUCT|DESIGN)\.md',r'docs/\1.md',s); s=re.sub(r'`(PRODUCT|DESIGN)\.md',r'`docs/\1.md',s)
    return s.replace('Ask with the AskUserQuestion tool and wait for the answer before continuing.','Ask on the review page of the project and wait for the answer before continuing.')
t=(S/'.claude/skills/impeccable/SKILL.md').read_text(); body=t.split('---\n',2)[2]
body=re.sub(r'\n1\. Run `<skill-base-dir>/scripts/impeccable context`.*?Follow its directives',f'\n1. Run `{RUN} context` once per session, from the root of the project. Pass `--target <path>` for a named source file or route. Follow its directives',body,flags=re.S)
body=re.sub(r' For `impeccable\.cmd`, pass structured payloads.*?or omit it\.','',body,flags=re.S)
body=re.sub(r'\| `(live|generate|craft)` \|[^\n]*\n','',body)
body=re.sub(r'\nUtilities: [^\n]*','',body)
assert body.strip().startswith(OURS); (D/'SKILL.md').write_text(head+same(body).strip()+'\n')
def links(f,s):
    # A part that is not here keeps its name in the text and loses its link.
    def one(m):
        t=m.group(2).split('#')[0]
        return m.group(0) if '://' in t or not t or (f.parent/t).exists() else m.group(1).strip('`')+' (not in this harness)'
    return re.sub(r'\[([^\]]+)\]\(([^)\s]+)\)',one,s)
for f in [D/'SKILL.md',*sorted((D/'reference').rglob('*.md'))]: f.write_text(links(f,same(f.read_text()) if f.name!='SKILL.md' else f.read_text()))
f=D/'reference/new-work.md'; s=f.read_text(); assert s.count('FOUNDATIONS_CONNECT')==1
f.write_text(re.sub(r' If `context` printed `FOUNDATIONS_CONNECT[^\n]*','',s))
f=D/'reference/init.md'; s=f.read_text(); a=s.index('Tell the user once which files to commit:'); b=s.index('\n',a)
f.write_text(s[:a]+'Only `docs/PRODUCT.md`, `docs/DESIGN.md` and the slice go in Git.'+s[b:])
for f in [D/'SKILL.md',*sorted((D/'reference').rglob('*.md'))]:
    x=f.read_text()
    for l in re.findall(r'\]\(([^)#]+)',x):
        if '://' not in l and not (f.parent/l).exists(): print('missing link',f.relative_to(D),l)
    for w in ('AskUserQuestion','impeccable.cmd','.claude/','~/.impeccable'):
        if w in x: print(f.relative_to(D),w,x.count(w))
