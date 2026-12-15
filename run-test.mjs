import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 720, height: 405 } })
  const errors = []
  page.on('pageerror', (err) => errors.push(err))
  await page.goto('http://localhost:5173/')
  await page.click('#start')
  await page.click('#skipStory')
  const state = () => page.evaluate(() => inspectHouse())
  const key = page.keyboard
  await page.waitForFunction(() => inspectHouse().time > 0.1)
  await page.evaluate(() => {
    const dx = Math.round(inspectHouse().camera.rotation.y / 0.0025)
    if (document.pointerLockElement)
      dispatchEvent(new MouseEvent('mousemove', { movementX: dx }))
    else
      for (const [type, clientX] of [
        ['pointerdown', 0],
        ['pointermove', dx],
        ['pointerup', dx],
      ])
        document.body.dispatchEvent(
          new PointerEvent(type, { pointerId: 44, clientX, bubbles: true }),
        )
  })
  await page.waitForFunction(
    () => Math.abs(inspectHouse().camera.rotation._y) < 0.002,
  )
  const segment = async (seconds) =>
    page.evaluate(async (seconds) => {
      const start = inspectHouse()
      const history = []
      let last = start
      while (last.time < start.time + seconds) {
        await new Promise(requestAnimationFrame)
        const next = inspectHouse()
        history.push({
          speed: (next.steps - last.steps) / (next.time - last.time),
          blend: next.runBlend,
        })
        last = next
      }
      return {
        speed: (last.steps - start.steps) / (last.time - start.time),
        history,
        pos: last.camera.position,
      }
    }, seconds)
  const measure = async (expected) => {
    const data = await segment(0.25)
    console.log('speed', data.speed, 'at', data.pos)
    assert(Math.abs(data.speed - expected) < 0.002)
  }
  await key.down('ShiftRight')
  await key.down('w')
  await measure(1.39)
  await key.up('ShiftRight')
  await key.down('ShiftLeft')
  const acc = await segment(0.4)
  assert(acc.history.some((f) => f.blend > 0 && f.blend < 1))
  await measure(2.502)
  await key.up('ShiftLeft')
  const slow = await segment(0.32)
  assert(slow.history.some((f) => f.blend > 0 && f.blend < 1))
  await measure(1.39)
  await key.down('ShiftLeft')
  await segment(1)
  let info = await state()
  console.log('TV cabinet', info.camera.position)
  assert(info.camera.position.z >= 2.078 && info.camera.position.z < 2.15)
  await measure(0)
  await key.up('w')
  await key.down('s')
  await measure(2.502)
  await key.down('d')
  await measure(2.502)
  await key.up('s')
  await measure(2.502)
  await key.up('d')
  await key.down('a')
  await measure(2.502)
  await key.up('a')
  await key.down('s')
  await segment(2)
  info = await state()
  console.log('closed gate', info.camera.position)
  assert(info.camera.position.z > 5.65 && info.camera.position.z < 5.8)
  await key.up('s')
  await key.down('a')
  await segment(1.3)
  info = await state()
  console.log('door jamb or armchair', info.camera.position)
  assert(info.camera.position.x >= -3.933 && info.camera.position.x < -3.4)
  await key.up('a')
  await key.down('d')
  await measure(2.502)
  await key.press('Escape')
  const reset = async (expected) => {
    const s = await state()
    assert.equal(s.state, expected)
    assert.equal(s.runHeld, false)
    assert.equal(s.runBlend, 0)
    assert.equal(s.effort, 0)
  }
  await reset('paused')
  await key.up('d')
  await key.up('ShiftLeft')
  await page.click('#resume')
  await key.down('ShiftLeft')
  await key.down('w')
  await segment(0.4)
  await page.evaluate(() => dispatchEvent(new Event('blur')))
  await reset('paused')
  assert.deepEqual(errors, [])
  console.log('Sprint tests passed')
} finally {
  await browser.close()
}
