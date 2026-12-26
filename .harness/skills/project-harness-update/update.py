"""Give the harness of the template to each project beside this one and to each project in the list of the app, prove
that the project's own things stay, and commit only the harness files.

update.py [--try] [names...]   --try works on a clone in the temp folder and commits nothing.
SUBJECT names the change for the commit. HARNESS_LEAN_SOURCE names another template folder."""
import hashlib, json, os, re, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parents[3]
PROJECTS = HERE.parent
TEMPLATE = Path(os.environ.get('HARNESS_LEAN_SOURCE') or PROJECTS.parent / 'Harness Studies/Harness-Features')
TEST = '.harness/test/harness.test.mjs'
trial = '--try' in sys.argv
subject = 'lean-harness: ' + (os.environ.get('SUBJECT') or 'the current harness files')
APP_LIST = Path.home() / 'Library/Application Support/madhoobing-harness-ui/projects.json'
env = {**os.environ, 'INTERROGATOR_BIN': '/usr/bin/false'}


def run(cmd, cwd):
    r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, env=env)
    return r.returncode, r.stdout, r.stderr


def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def own(project):
    """What belongs to the project: its slices, documents, private files, skills and rules."""
    shipped = set(os.listdir(TEMPLATE / '.harness/skills'))
    files = [f for folder in ('.harness/slices', '.harness/local', 'docs') for f in (project / folder).rglob('*') if f.is_file() and f.name != 'README.md']
    files += [f for s in (project / '.harness/skills').iterdir() if s.name not in shipped for f in s.rglob('*') if f.is_file()]
    found = {str(f.relative_to(project)): digest(f) for f in files}
    found['rules'] = re.split(r'^# Project rules[ \t]*$', (project / 'AGENTS.md').read_text(), flags=re.M)[-1].strip()
    return found


def folders():
    """A project of the user can be in another place, and then only the list of the app knows it."""
    listed = [Path(p['path']) for p in json.loads(APP_LIST.read_text())] if APP_LIST.exists() else []
    beside = [p.parent.parent for p in PROJECTS.glob('*/.harness/setup.mjs')]
    return sorted({p.resolve() for p in beside + listed if (p / '.harness/setup.mjs').exists()})


def update(source):
    project, name = source, source.name
    scratch = None
    if trial:
        scratch = Path(tempfile.mkdtemp(prefix='harness-try-'))
        project = scratch / name
        subprocess.run(['git', 'clone', '-q', str(source), str(project)], check=True)
    try:
        in_git = bool(run(['git', 'ls-files', '.harness/setup.mjs'], project)[1])
        if trial and not in_git:
            return print(name, 'NO TRY: its harness is not in Git, so a clone does not have it')
        dirty = {line[3:] for line in run(['git', 'status', '--porcelain', '-uall'], project)[1].splitlines()}
        before = own(project)
        code, out, err = run(['node', str(TEMPLATE / '.harness/install.mjs'), str(project)], tempfile.gettempdir())
        if code or 'error' in (result := json.loads(out)):
            return print(name, 'ERROR', (err or out).strip()[:500])
        after = own(project)
        # A skill that a newer harness replaced goes away, and its copy is in the backup folder.
        gone = result.get('removed', [])
        changed = [k for k in before.keys() | after.keys() if before.get(k) != after.get(k) and k != '.harness/local/USER.md' and not k.startswith(tuple(g + '/' for g in gone))]
        written = gone + [w for w in result['written'] if not w.startswith(('.harness/local/', '.harness/state/'))]
        theirs = [d for d in dirty if any(d == w or d.startswith(w + '/') for w in written)]
        code, out, _ = run(['node', '--test', TEST], project)
        print(name, result['mode'], '| written', len(written), '| own things changed:', changed, '| was already changed:', theirs,
              '| tests', code, re.findall(r'^# (?:pass|fail) \d+', out, re.M))
        if not in_git and not code and not changed:
            return print('   no commit, because the harness of', name, 'is not in Git. The old files are in', result.get('backup'))
        if code or changed or theirs:
            return print('   NOT COMMITTED, look first:', name)
        if written and not trial:
            subprocess.run(['git', 'add', '--', *written], cwd=project, check=True)
            code, _, err = run(['git', 'commit', '-q', '-m', subject, '--', *written], project)
            print('   commit', name, code, err.strip()[:300], run(['git', 'log', '-1', '--format=%h %an %s'], project)[1].strip())
    finally:
        if scratch:
            shutil.rmtree(scratch, ignore_errors=True)


names = [a for a in sys.argv[1:] if not a.startswith('--')]
chosen = [p for p in folders() if not names or p.name in names]
if missing := set(names) - {p.name for p in chosen}:
    sys.exit(f'No project with the harness: {", ".join(sorted(missing))}')
# The projects do not depend on each other, and each test run takes a minute.
with ThreadPoolExecutor(4) as pool:
    list(pool.map(update, chosen))
