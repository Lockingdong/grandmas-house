import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { Guidance, hints } from './hints.js'
for (const [stage, line] of hints.entries()) {
  const node = { style: {} }
  const guide = new Guidance(node)
  const tick = (dt, blocked = false) => guide.update(dt, blocked, stage, false)
  tick(0)
  assert.equal(node.textContent, line)
  tick(6)
  assert.equal(node.textContent, '')
  tick(10)
  guide.request('locked')
  tick(0)
  assert.equal(node.textContent, '先等等……' + line)
  tick(73)
  assert.equal(node.textContent, '')
  tick(1)
  assert.equal(node.textContent, line)
  tick(89)
  assert.equal(node.textContent, '')
  tick(1, true)
  assert.equal(node.textContent, '')
  tick(1)
  assert(node.textContent && node.textContent !== line)
  tick(100)
  assert.equal(node.textContent, '')
}
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({
    offline: true,
    viewport: { width: 960, height: 540 },
  })
  await page.addInitScript(() => {
    const now = performance.now.bind(performance)
    let offset = 0
    performance.now = () => now() + offset
    window.skip = (seconds) => {
      offset += seconds * 1000
    }
  })
  await page.goto(new URL('./dist/阿嬤的老家.html', import.meta.url).href)
  await page.click('#start')
  await page.evaluate(() => window.skip(200))
  await page.click('#skipStory')
  await page.waitForFunction(
    (line) => document.querySelector('#hint').textContent === line,
    hints[0],
  )
  const advance = (seconds) =>
    page.evaluate(async (seconds) => {
      window.skip(seconds)
      await new Promise(requestAnimationFrame)
      return document.querySelector('#hint').textContent
    }, seconds)
  assert.equal(await advance(7), '')
  // From the entrance look down at the still-locked torch.
  const turn = (dx, dy) =>
    page.evaluate(
      ([dx, dy]) => {
        if (document.pointerLockElement)
          dispatchEvent(
            new MouseEvent('mousemove', { movementX: dx, movementY: dy }),
          )
        else
          for (const [name, x, y] of [
            ['pointerdown', 0, 0],
            ['pointermove', dx, dy],
            ['pointerup', dx, dy],
          ])
            document.body.dispatchEvent(
              new PointerEvent(name, {
                bubbles: true,
                pointerId: 19,
                clientX: x,
                clientY: y,
              }),
            )
      },
      [dx, dy],
    )
  await turn(594, 105)
  await page.waitForFunction(
    () => document.querySelector('#prompt').textContent.includes('拿起手電筒'),
    null,
    { timeout: 4000 },
  )
  await page.keyboard.press('e')
  assert.equal(await advance(0), '先等等……' + hints[0])
  await page.keyboard.press('h')
  assert.equal(await advance(0), hints[0])
  await page.keyboard.press('Escape')
  await page.waitForSelector('#paused')
  await advance(200)
  await page.click('#resume')
  await turn(-622, -108)
  await page.keyboard.down('w')
  await page.waitForFunction(
    () => document.querySelector('#prompt').textContent.includes('查看電視'),
    null,
    { timeout: 10000 },
  )
  await page.keyboard.up('w')
  await page.keyboard.press('e')
  await page.waitForSelector('#read')
  await advance(200)
  await page.keyboard.press('e')
  assert.equal(await advance(65), '')
  assert.equal(await advance(20), hints[0])
  assert.equal(await advance(8), '')
  await page.evaluate(() => dispatchEvent(new Event('blur')))
  await page.waitForSelector('#paused')
  await advance(200)
  await page.click('#resume')
  assert.equal(await advance(60), '')
  assert.match(await advance(22), /肩膀/)
  assert.equal(await advance(9), '')
  console.log('9 stages, offline H, pause, reading, blur, 90/180 seconds OK')
} finally {
  await browser.close()
}
