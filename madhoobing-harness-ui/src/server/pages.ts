// The two pages the server renders itself: setup and login. Plain HTML and CSS in the
// app's dark palette, no script, so they work before anything else is trusted.

function escape(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

const CSS = `
*,*::before,*::after{box-sizing:border-box}
html,body{height:100%}
body{margin:0;background:#0E1013;color:#E8EBF1;font:400 13.5px/1.5 ui-sans-serif,-apple-system,"SF Pro Text","Segoe UI",Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased;display:grid;place-items:center}
main{width:min(360px,calc(100vw - 32px));background:#15181D;border:1px solid #252A33;border-radius:14px;padding:28px 28px 24px;box-shadow:0 1px 2px #0007,0 8px 24px -12px #000A}
.mark{display:flex;align-items:center;gap:9px;margin-bottom:18px}
.mark svg{border-radius:7px;box-shadow:0 2px 8px -2px #6B5CFF66}
.mark b{font-weight:600;font-size:14px;letter-spacing:-.2px}
h1{font-size:16px;font-weight:600;letter-spacing:-.2px;margin:0 0 6px}
p{margin:0 0 18px;color:#A8B0BF}
label{display:block;font-size:12px;font-weight:550;color:#A8B0BF;margin:0 0 6px}
input{display:block;width:100%;height:34px;padding:0 10px;margin-bottom:14px;border:1px solid #252A33;border-radius:9px;background:#0E1013;color:#E8EBF1;font:inherit;outline:none}
input:focus{border-color:#6B5CFF4D;box-shadow:0 0 0 3px #6B5CFF1F}
button{width:100%;height:32px;margin-top:4px;border:1px solid #6B5CFF;border-radius:9px;background:#6B5CFF;color:#fff;font:inherit;font-weight:550;font-size:12.5px;cursor:pointer}
button:hover{background:#5546E8;border-color:#5546E8}
.err{margin:0 0 14px;padding:8px 10px;border-radius:9px;background:#FF5C5C1A;border:1px solid #FF5C5C4D;color:#FF8A8A;font-size:12.5px}
code{font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;font-size:12px;color:#E8EBF1}
`

const MARK = `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="7" fill="#6B5CFF"/><g fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9"><path d="M7.4 8.6 L10.9 12 L7.4 15.4"/><path d="M13.2 15.4 H16.4" stroke-opacity="0.55"/></g><circle cx="17.6" cy="8.6" r="1.5" fill="#17C4A0"/></svg>`

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)} - Harness</title>
<link rel="icon" type="image/png" href="/favicon.png">
<style>${CSS}</style>
</head>
<body>
<main>
<div class="mark">${MARK}<b>Harness</b></div>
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
