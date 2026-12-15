import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer, preview } from 'vite'

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const portable = new URL('./dist/阿嬤的老家.html', import.meta.url).href
async function verify(url, local) {
  const page = await browser.newPage({
    offline: local,
    viewport: { width: 960, height: 540 },
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  try {
    await page.goto(url, { waitUntil: 'commit' })
    await page.waitForURL(local ? portable : url)
    await page.waitForSelector('#start:enabled', { timeout: 12000 })
    assert.equal(await page.locator('#start').innerText(), '進入老家')
    assert.equal(
      await page
        .locator('#menu')
        .evaluate((el) => getComputedStyle(el).display),
      'flex',
    )
    await page.waitForSelector('canvas')
    if (local) await page.screenshot({ path: '/tmp/gh-launch.jpg' })
    await page.click('#start')
    await page.waitForSelector('#story')
    assert.equal(await page.isVisible('#hud'), false)
    await page.click('#story p:first-child')
    await page.waitForSelector('#story.revealed')
    await page.click('#next')
    assert.match(await page.innerText('#controls'), /WASD/)
    await page.click('#previous')
    await page.waitForSelector('#story')
    await page.click('#next')
    await page.click('#explore')
    await page.waitForSelector('#hud')
    await page.keyboard.press('Escape')
    await page.click('#review')
    assert.equal(await page.isVisible('#explore'), false)
    await page.click('#previous')
    await page.click('#restart')
    await page.waitForSelector('#menu')
    await page.click('#start')
    await page.click('#next')
    await page.click('#skipGuide')
    await page.waitForSelector('#hud')
    assert.deepEqual(errors, [])
    console.log('OK', decodeURI(url))
  } finally {
    await page.close()
  }
}
try {
  for (const file of ['index.html', 'dist/index.html', 'dist/阿嬤的老家.html'])
    await verify(new URL(file, import.meta.url).href, true)
  const dev = await createServer({ server: { port: 5190 } })
  await dev.listen()
  try {
    await verify(dev.resolvedUrls.local[0], false)
  } finally {
    await dev.close()
  }
  const prod = await preview({ preview: { port: 4190 } })
  try {
    await verify(prod.resolvedUrls.local[0], false)
  } finally {
    await prod.close()
  }
} finally {
  await browser.close()
}
