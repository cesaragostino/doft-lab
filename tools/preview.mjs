// Capture the isolated local examples only. Never point at private records.
import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const dir = 'test-results'
  await mkdir(dir, { recursive: true })
  for (const [name, width, height] of [
    ['desktop', 1440, 960],
    ['mobile', 390, 844],
    ['tablet', 1024, 800],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } })
    page.on('pageerror', (e) => console.error(e.message))
    page.on('console', (e) => {
      if (e.type() === 'error') console.error(e.text())
    })
    await page.goto('http://127.0.0.1:8790/', { waitUntil: 'networkidle' })
    const capture = async (suffix = '') => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: dir + '/' + name + suffix + '.png', fullPage: true })
      console.log(
        name,
        suffix,
        await page.evaluate(() => [
          document.body.scrollWidth,
          document.body.scrollHeight,
          document.querySelector('h1')?.innerText,
        ]),
      )
    }
    await capture()
    if (width !== 1024) {
      await page.locator('.openstudy').click({ timeout: 3000 })
      await page.waitForSelector('.prose')
      await capture('-study')
    }
    await page.close()
  }
} finally {
  await browser.close()
}
