// The two pages the server renders itself: setup and login. Plain HTML and CSS in the
// app's dark palette, no script, so they work before anything else is trusted.

function escape(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

const CSS = `
*,*::before,*::after{box-sizing:border-box}
html,body{height:100%}
body{margin:0;background:#111317;color:#f0f2f5;font:400 13.5px/1.5 ui-sans-serif,-apple-system,"SF Pro Text","Segoe UI",Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased;display:grid;place-items:center}
main{width:min(360px,calc(100vw - 32px));background:#1a1d22;border:1px solid #31353d;border-radius:8px;padding:28px 28px 24px;box-shadow:0 1px 2px #0007,0 8px 24px -12px #000A}
.mark{display:flex;align-items:center;gap:9px;margin-bottom:18px}
.mark img{border-radius:7px}
.mark b{font-weight:600;font-size:14px;letter-spacing:-.2px}
h1{font-size:16px;font-weight:600;letter-spacing:-.2px;margin:0 0 6px}
p{margin:0 0 18px;color:#c7ccd5}
label{display:block;font-size:12px;font-weight:550;color:#c7ccd5;margin:0 0 6px}
input{display:block;width:100%;height:34px;padding:0 10px;margin-bottom:14px;border:1px solid #434952;border-radius:6px;background:#111317;color:#f0f2f5;font:inherit;outline:none}
input:focus{border-color:#86b4ff}
button{width:100%;height:32px;margin-top:4px;border:0;border-radius:6px;background:#86b4ff;color:#0c1b30;font:inherit;font-weight:550;font-size:12.5px;cursor:pointer}
button:hover{filter:brightness(1.08)}
.err{margin:0 0 14px;padding:8px 10px;border-radius:6px;background:#ff90961a;border:1px solid #ff90964d;color:#ff9096;font-size:12.5px}
code{font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;font-size:12px;color:#f0f2f5}
`

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)} - Harness</title>
<link rel="icon" type="image/png" href="/favicon.png">
<style>${CSS}</style>
</head>
<body>
<main>
<div class="mark"><img src="/favicon.png" alt="" width="28" height="28"><b>Harness</b></div>
${body}
</main>
</body>
</html>
`
}

export function setupPage(error = ''): string {
  return page(
    'Set up',
    `<h1>Set the password</h1>
<p>This server has no password yet. The setup token is in the file <code>setup-token</code> under the server's user data folder, on the machine that runs it.</p>
${error ? `<div class="err">${escape(error)}</div>` : ''}
<form method="post" action="/setup" autocomplete="off">
<label for="token">Setup token</label>
<input id="token" name="token" type="text" required autofocus autocomplete="off" spellcheck="false">
<label for="password">New password</label>
<input id="password" name="password" type="password" required minlength="8" autocomplete="new-password">
<button type="submit">Set the password</button>
</form>`,
  )
}

export function loginPage(error = ''): string {
  return page(
    'Sign in',
    `<h1>Sign in</h1>
<p>Enter the password for this Harness.</p>
${error ? `<div class="err">${escape(error)}</div>` : ''}
<form method="post" action="/login">
<label for="password">Password</label>
<input id="password" name="password" type="password" required autofocus autocomplete="current-password">
<button type="submit">Sign in</button>
</form>`,
  )
}
