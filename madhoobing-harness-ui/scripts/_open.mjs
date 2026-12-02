// How a check gets into a project in the app, and out of the app again.
//
// The app opens on the workspace of a project. A projects column at the left lists each
// project (components/ProjectsColumn.tsx). Open, it shows one row per project (`.pi`). Folded,
// it is a rail of tiles, and the full column shows over the rail while the pointer is on it. On
// a phone it takes no width: a button in the top bar (`.tb-col`) shows it over the page.
// Each check opens its project through this file, so a change of that layout is one edit here.

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Wait until the app shows its projects: a row for each, or the empty state. */
export async function waitForApp(page, { timeout = 20_000 } = {}) {
  await page.waitForLoadState('domcontentloaded')
  await page.waitForSelector('.pcol .pi, .pcol .cp-empty', { state: 'attached', timeout })
}

/** The row of a project in the column, by its name. */
export function projectRow(page, name) {
  return page.locator('.pcol .pi').filter({ has: page.locator('.pi-name', { hasText: new RegExp(`^\\s*${escape(name)}\\s*$`) }) }).first()
}

/** The name of the project at a place in the list (0 is the first). The Cmd key number of a
 *  row is its place in the list plus one, so it does not change when the groups change. */
export async function projectName(page, index = 0) {
  if (index > 8) throw new Error('only the first 9 projects have a key number')
  const found = await page.waitForFunction(
    (key) => {
      const row = [...document.querySelectorAll('.pcol .pi')].find((e) => e.querySelector(':scope > .kbd')?.textContent === key)
      return row?.querySelector('.pi-name')?.textContent?.trim() || null
    },
    String(index + 1),
    { timeout: 15_000 },
  )
  return found.jsonValue()
}

/** The project that the workspace shows now, from the name in the top bar. Null when none. */
export async function openName(page) {
  const name = page.locator('.topbar .tb-name')
  return (await name.count()) ? (await name.innerText()).trim() : null
}

/** Show the full column. Folded, the pointer goes on the rail. On a phone the column takes no
 *  width, and the button in the top bar shows it over the page. */
export async function showColumn(page) {
  const rail = page.locator('.pcol[data-mode="rail"] .rail')
  if ((await rail.count()) > 0) {
    // A resize just before can open the column while the pointer moves: then no rail is left.
    return rail.hover({ timeout: 5000 }).catch(async (err) => {
      if ((await rail.count()) > 0) throw err
    })
  }
  if ((await page.locator('.pcol[data-mode="phone"]').count()) === 0) return
  if ((await page.locator('.tb-col[aria-expanded="true"]').count()) === 0) await page.click('.tb-col')
  await page.waitForSelector('.pcol[data-mode="phone"] .pcol-over[data-pin] .colp', { state: 'visible' })
  // The column slides in: wait until it stands still.
  await page.waitForFunction(() => {
    const s = getComputedStyle(document.querySelector('.pcol[data-mode="phone"] .pcol-over'))
    return s.transform === 'none' && s.opacity === '1'
  })
}

/** Open a project with a click on its row, as a person does. `which` is the name, or the place
 *  in the list (0 is the first). When the column is folded, the pointer goes on the rail first,
 *  so the full column shows; on a phone the button in the top bar shows it. Returns the name. */
export async function openProject(page, which = 0, { timeout = 15_000 } = {}) {
  await waitForApp(page)
  const name = typeof which === 'string' ? which : await projectName(page, which)
  await showColumn(page)
  await projectRow(page, name).click()
  await page.waitForFunction(
    (n) => document.querySelector('.topbar .tb-name')?.textContent?.trim() === n,
    name,
    { timeout },
  )
  await page.waitForSelector('.pj .tab', { timeout })
  // The pointer leaves the column, so a folded column folds back.
  await page.mouse.move(800, 400)
  return name
}

/** Pick an item of the "..." menu of a project row: "Skills", "Backup agents", "Update
 *  harness", "Copy the path" or "Remove the project". */
export async function rowMenu(page, name, item) {
  await waitForApp(page)
  await showColumn(page)
  const row = projectRow(page, name)
  await row.hover()
  await row.locator('.pi-more').click()
  await page.locator('.pmenu .pmi', { hasText: item }).click()
}

/** The "New project" button that shows: at the foot of the column, in the empty state, or at
 *  the foot of the folded rail. */
export function newProjectButton(page) {
  return page
    .locator('.pcol .cp-add button:has-text("New project"), .pcol .cp-empty button:has-text("New project"), .pcol .rail button[aria-label="New project"]')
    .filter({ visible: true })
    .first()
}

/** Close the app that a check launched, and make sure that its process ends. Only the process
 *  that Playwright started is stopped, by its PID, never a process found by its name. */
export async function closeApp(app) {
  let pid
  try {
    pid = app.process()?.pid
  } catch {
    return /* closed before */
  }
  await Promise.race([app.close().catch(() => {}), new Promise((r) => setTimeout(r, 5000))])
  if (!pid) return
  try {
    process.kill(pid, 0)
    process.kill(pid, 'SIGKILL')
  } catch {
    /* it ended */
  }
}
