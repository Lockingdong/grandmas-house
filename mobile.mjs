import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  })
  page.on('pageerror', console.error)
  await page.goto('http://localhost:5173/')
  await page.tap('#start')
  await page.tap('#next')
  assert.match(await page.innerText('#controls'), /左側搖桿/)
  await page.setViewportSize({width:390,height:844})
  await page.tap('#previous')
  await page.tap('#next')
  await page.setViewportSize({width:844,height:390})
  await page.tap('#explore')
  await page.waitForSelector('#stick')
  await page.waitForFunction(
    () => document.querySelector('#hint').style.opacity === '1',
  )
  await page.waitForFunction(() => !document.querySelector('#hint').textContent)
  await page.tap('#help')
  await page.waitForFunction(
    () => document.querySelector('#hint').style.opacity === '1',
  )
  assert.match(await page.textContent('#hint'), /電視右邊/)
  await page.screenshot({ path: '/tmp/gh-hint.jpg' })
  const cd = await page.context().newCDPSession(page)
  const input = (type, ...touchPoints) =>
    cd.send('Input.dispatchTouchEvent', { type, touchPoints })
  const r = await page.locator('#stick').boundingBox()
  const joystick = { x: r.x + 53, y: r.y + 53, id: 0 }
  const run = await page.locator('#run').boundingBox()
  const finger = { x: run.x + run.width / 2, y: run.y + run.height / 2, id: 2 }
  await input('touchStart', joystick)
  await input('touchStart', joystick, { x: 584, y: 216, id: 1 })
  await input('touchStart', joystick, { x: 584, y: 216, id: 1 }, finger)
  await input(
    'touchMove',
    { ...joystick, y: joystick.y - 37 },
    { x: 651, y: 203, id: 1 },
    { ...finger, x: finger.x - 49 },
  )
  await page.waitForFunction(() => inspectHouse().effort > 0.8)
  assert.equal(await page.locator('#run').getAttribute('aria-pressed'), 'true')
  await page.screenshot({ path: '/tmp/gh-running.jpg' })
  await input('touchEnd')
  await page.waitForFunction(() => inspectHouse().runBlend === 0)
  let info = await page.evaluate(() => inspectHouse())
  console.log(info.camera)
  assert(!info.runHeld && info.camera.position.z < 4.9)
  assert(info.camera.rotation._y < 0.1)
  await input('touchStart', finger)
  await input('touchCancel')
  assert.equal(await page.locator('#run').getAttribute('aria-pressed'), 'false')
  await page.tap('#pause')
  await page.waitForSelector('#paused')
  assert.match(await page.textContent('#collection'), /0 \/ 3/)
  await page.tap('#resume')
  await page.waitForSelector('#stick')
  await page.screenshot({ path: '/tmp/gh-mobile.jpg' })
  const offline = await browser.newPage({
    offline: true,
    viewport: { width: 960, height: 540 },
  })
  const errors = []
  offline.on('pageerror', (e) => errors.push(e))
  offline.on('request', (r) => {
    if (r.url().startsWith('http')) errors.push(r.url())
  })
  await offline.goto(new URL('./dist/阿嬤的老家.html', import.meta.url).href)
  await offline.click('#start', { timeout: 10000 })
  await offline.click('#skipStory')
  await offline.waitForSelector('#hud')
  await offline.waitForTimeout(900)
  await offline.screenshot({ path: '/tmp/gh-offline.jpg' })
  assert.deepEqual(errors, [])
  console.log('Offline launch OK')
} finally {
  await browser.close()
}
