// Answer a question page of the review tool in a headless browser: take the recommended
// option of card 1, select an option by its text on card 2, and send. For a manual proof run.
//   node scripts/_answer-page.mjs <url> "<option text>" <screenshot.png>
import { chromium } from 'playwright'

const [url, option, shot] = process.argv.slice(2)
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } })
await page.goto(url)
await page.waitForTimeout(4000)
await page.getByRole('button', { name: 'Accept recommended' }).first().click()
await page.getByText(option).first().click()
await page.waitForTimeout(500)
console.log('count:', await page.getByText(/\d\/\d answered/).first().innerText())
if (shot) await page.screenshot({ path: shot })
await page.getByRole('button', { name: /Approve|Send/ }).first().click()
await page.waitForTimeout(3000)
console.log('after send:', (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 200))
await browser.close()
