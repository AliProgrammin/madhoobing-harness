// Pages an agent opens belong in the app's own browser.
//
// The skills tell an agent to hand a url over through `.factory/state/browser.url`, and
// agents still run `open <url>` now and then, which sends the page to whatever browser the
// machine prefers. So each terminal this app starts finds an `open` of ours first: a url or
// a local page goes into the hand-off file, and everything else goes on to the real one.
//
// A PATH set from outside is not enough. A pane runs a login shell, and macOS's
// `/etc/zprofile` moves `/usr/bin` back in front of it. zsh reads its startup files from
// `$ZDOTDIR`, so ours sit there: each one runs your own file of the same name, then puts
// this folder first again. VS Code's terminal does the same.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { host } from './host.js'

/** The wrapper. One url or one page file goes to the project's hand-off file; any other
 *  call, or a terminal outside a project, is the system's `open` unchanged. */
const OPEN = `#!/bin/sh
# Written by Harness. In a Harness terminal, a page you open shows in the app's browser.
root=$HARNESS_PROJECT_ROOT
url=
if [ $# -eq 1 ] && [ -n "$root" ] && [ -d "$root/.factory" ]; then
  case "$1" in
    http://*|https://*|file://*) url=$1 ;;
    *.html|*.htm|*.svg|*.pdf)
      [ -f "$1" ] && url="file://$(cd "$(dirname "$1")" && pwd -P)/$(basename "$1")" ;;
  esac
fi
if [ -n "$url" ]; then
  mkdir -p "$root/.factory/state" && printf '%s\\n' "$url" > "$root/.factory/state/browser.url" && exit 0
fi
exec "\${HARNESS_REAL_OPEN:-/usr/bin/open}" "$@"
`

/** One zsh startup file: yours, read as if this folder were not here, then ours first. */
const zsh = (name: string): string => `# Written by Harness. Runs your own ${name}, then puts Harness's \`open\` first.
_harness_zdotdir=$ZDOTDIR
ZDOTDIR=\${HARNESS_USER_ZDOTDIR:-$HOME}
${name === '.zshrc' ? '# /etc/zshrc named the history file after our folder; name it after yours.\n[[ $HISTFILE == $_harness_zdotdir/.zsh_history ]] && HISTFILE=$ZDOTDIR/.zsh_history\n' : ''}[[ -r $ZDOTDIR/${name} ]] && source $ZDOTDIR/${name}
HARNESS_USER_ZDOTDIR=$ZDOTDIR
ZDOTDIR=$_harness_zdotdir
unset _harness_zdotdir
[[ -n $HARNESS_BIN ]] && path=($HARNESS_BIN \${path:#$HARNESS_BIN})
`

const FILES: [string, string, number][] = [
  ['bin/open', OPEN, 0o755],
  ...['.zshenv', '.zprofile', '.zshrc', '.zlogin', '.zlogout'].map((n): [string, string, number] => [`zsh/${n}`, zsh(n), 0o644]),
]

/** Write the files once per run, and again only if a new version of the app changed them. */
let ready = ''
function install(): string {
  const dir = path.join(host().userData, 'shell')
  if (ready === dir) return dir
  for (const [rel, text, mode] of FILES) {
    const file = path.join(dir, rel)
    let old = ''
    try {
      old = readFileSync(file, 'utf8')
    } catch {
      mkdirSync(path.dirname(file), { recursive: true })
    }
    if (old !== text) writeFileSync(file, text, { mode })
  }
  ready = dir
  return dir
}

/** What a terminal in this project needs so its pages reach the app. `PATH` is for a shell
 *  that is not zsh; zsh gets its order back from the startup files. */
export function openerEnv(projectPath: string, basePath = process.env.PATH ?? ''): Record<string, string> {
  const dir = install()
  const bin = path.join(dir, 'bin')
  const own = process.env.ZDOTDIR
  return {
    HARNESS_PROJECT_ROOT: projectPath,
    HARNESS_BIN: bin,
    BROWSER: path.join(bin, 'open'),
    ZDOTDIR: path.join(dir, 'zsh'),
    HARNESS_USER_ZDOTDIR: own && own !== path.join(dir, 'zsh') ? own : os.homedir(),
    PATH: [bin, ...basePath.split(':').filter((p) => p && p !== bin)].join(':'),
  }
}
