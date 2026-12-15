import { hints } from './hints.js'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  const errors = []
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (node, ...args) {
      if (node instanceof AudioDestinationNode) {
        const meter = this.context.createAnalyser()
        connect.call(this, meter)
        const data = new Float32Array(meter.fftSize)
        window.peak = 0
        setInterval(() => {
          meter.getFloatTimeDomainData(data)
          window.peak = Math.max(window.peak, ...data)
        }, 50)
      }
      return connect.call(this, node, ...args)
    }
  })
  page.on('pageerror', (e) => errors.push(e))
  page.on('console', (msg) => console.log(msg.text()))
  page.on('pageerror', console.error)
  await page.goto('http://localhost:5173/')
  await page.waitForTimeout(1400)
  const snap = (name) =>
    page.screenshot({ path: '/tmp/gh-' + name + '.jpg', quality: 91 })
  await snap('menu')
  await page.click('#start', { timeout: 4000 })
  await page.click('#skipStory')
  await page.waitForTimeout(600)
  await snap('start')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#paused')
  await page.click('#resume')
  page.on('response', (r) => {
    if (!r.ok()) console.log(r.status(), r.url())
  })
  await page.evaluate(async () => {
    const camera = {
      get rotation() {
        return inspectHouse().camera.rotation
      },
    }

    const p = new Proxy(
        {},
        { get: (_, k) => inspectHouse().camera.position[k] },
      ),
      frame = () => new Promise(requestAnimationFrame)
    const press = (code, on = true) =>
      dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code }))
    function aim(yaw, pitch) {
      const dx = Math.round((camera.rotation.y - yaw) / 0.0025),
        dy = Math.round((camera.rotation.x - pitch) / 0.0025)
      if (document.pointerLockElement)
        dispatchEvent(
          new MouseEvent('mousemove', { movementX: dx, movementY: dy }),
        )
      else
        for (let [name, x, y] of [
          ['pointerdown', 0, 0],
          ['pointermove', dx, dy],
          ['pointerup', dx, dy],
        ])
          document.body.dispatchEvent(
            new PointerEvent(name, {
              pointerId: 19,
              clientX: x,
              clientY: y,
              bubbles: true,
            }),
          )
    }
    window.walk = async (x, z) => {
      for (let i = 0; i < 1200; i++) {
        let a = x - p.x,
          b = z - p.z
        if (Math.hypot(a, b) < (inspectHouse().runHeld ? 0.135 : 0.104)) {
          press('KeyW', false)
          return
        }
        aim(Math.atan2(-a, -b), -0.095)
        press('KeyW')
        await frame()
      }
      throw Error('blocked ' + [p.x, p.z] + ' heading to ' + [x, z])
    }
    window.face = async (id) => {
      const { pos } = inspectHouse().targets.find((o) => o.id === id)
      aim(
        Math.atan2(p.x - pos.x, p.z - pos.z),
        Math.atan2(pos.y - p.y, Math.hypot(pos.x - p.x, pos.z - p.z)),
      )
      await frame()
      await frame()
      console.log(
        id,
        document.querySelector('#prompt').textContent,
        p
          .toArray()
          .map((x) => x.toFixed(2))
          .join(),
      )
    }
    window.check = () => [
      inspectHouse().time,
      inspectHouse().state,
      inspectHouse().events,
    ]
  })
  const walk = (x, z) => page.evaluate(([x, z]) => walk(x, z), [x, z])
  const face = (id) => page.evaluate((id) => face(id), id)
  const key = (k) => page.keyboard.press(k)
  const wait = async (n) => {
    let t = await page.evaluate(() => check()[0])
    await page.waitForFunction((t) => check()[0] >= t, t + n, {
      timeout: 60000,
    })
  }
  const use = async (id, read = false) => {
    await face(id)
    await key('e')
    if (read) {
      await page.waitForSelector('#read', { timeout: 3000 })
      const reading = await page.evaluate(() => inspectHouse())
      assert(!reading.runHeld && reading.runBlend === 0 && reading.effort === 0)
      await snap(id)
      await key('e')
    }
  }
  async function expectHint(stage) {
    await page.waitForFunction(
      (line) =>
        document.querySelector('#hint').textContent === line &&
        Number(document.querySelector('#hint').style.opacity) > 0.5,
      hints[stage],
      { timeout: 45000 },
    )
    assert.equal(await page.evaluate(() => inspectHouse().stage), stage)
    console.log('Hint', stage + 1)
  }
  const extra = async (...ids) => {
    if (!process.env.FULL) return
    for (let id of ids) {
      await face(id)
      const right = await page.evaluate(
        (id) =>
          document
            .querySelector('#prompt')
            .textContent.includes(
              inspectHouse().targets.find((x) => x.id === id).label,
            ),
        id,
      )
      if (!right) {
        errors.push('missed ' + id)
        continue
      }
      await key('e')
      await page.waitForSelector('#read')
      await key('e')
    }
  }
  await walk(-3.13, 2.94)
  await expectHint(0)
  await use('switch')
  await expectHint(1)
  if (process.env.FULL) {
    await extra('calendar', 'television')
    await walk(-3.29, 2.461)
    await walk(-4.41, 2.461)
    await extra('fan')
    await walk(-3.29, 2.461)
    await walk(-3.1, 3.96)
    await extra('tea')
    await walk(-1.4, 3.41)
    await extra('clock', 'phone', 'shoes')
  }
  await walk(-2.1, 4.12)
  await snap('lit')
  await use('torch')
  await expectHint(2)
  await page.keyboard.down('ShiftLeft')
  await use('letter', true)
  await page.keyboard.up('ShiftLeft')
  await face('television')
  await key('h')
  assert.equal(await page.textContent('#hint'), '')
  await snap('tv')
  await expectHint(3)
  await walk(-2, 0)
  await walk(-2, -3.94)
  await extra('tap', 'fridge')
  if (process.env.FULL) {
    await walk(-3, -4.29)
    await extra('rice', 'basket')
  }
  await face('book')
  await snap('kitchen')
  await use('book', true)
  await expectHint(4)
  if (process.env.FULL) {
    await walk(-2.47, -4.14)
    await walk(-3.08, -2.85)
    await walk(-2.99, -2.201)
    await extra('dishes')
    await walk(-3.08, -2.9)
    await walk(-2, -2.78)
  }
  await walk(-2, 0)
  await walk(0.671, 0)
  await extra('growth')
  await walk(2, 0)
  await walk(2, -3.52)
  await face('bed')
  await snap('bed')
  await extra('closet')
  if (process.env.FULL) {
    await walk(2.893, -3.45)
    await extra('bed')
    await walk(2.89, -2.611)
    await walk(4.331, -2.611)
    await extra('thread')
  }
  await walk(2.953, -2.644)
  await use('drawer')
  await wait(0.8)
  await expectHint(5)
  await use('music', true)
  await expectHint(6)
  await walk(2, -2.778)
  await walk(2, 0)
  await walk(2, 3.33)
  await extra('radio')
  await walk(2.94, 3.49)
  await face('incense')
  await snap('shrine')
  await extra('incense', 'offering')
  await use('photo', true)
  await key('h')
  assert.equal(await page.textContent('#hint'), '')
  await wait(2.55)
  await snap('black')
  await expectHint(7)
  assert.equal(await page.evaluate(() => inspectHouse().power), 0)
  await key('f')
  await page.keyboard.down('ShiftLeft')
  await walk(2, 3.4)
  await walk(2, 0)
  assert(await page.evaluate(() => inspectHouse().runBlend > 0.5))
  await face('switch')
  await snap('hall')
  await walk(-2, 0)
  await page.keyboard.up('ShiftLeft')
  await walk(-2, 3.782)
  await walk(-2.935, 4.937)
  await face('exit')
  await snap('gate')
  await use('exit')
  await expectHint(8)
  await wait(1.6)
  await walk(-3, 7.58)
  await use('close')
  await page.waitForSelector('#end', { timeout: 30000 })
  console.log('ENDING', await page.evaluate(() => check()))
  const result = await page.evaluate(() => inspectHouse())
  assert.equal(result.stage, 8)
  for (const id of ['dish', 'tv', 'figure', 'knock', 'black', 'creak'])
    assert(result.events.includes(id))
  assert(result.closet > 1)
  const peak = await page.evaluate(() => window.peak)
  console.log({ peak, errors })
  assert(peak > 0.001)
  assert.deepEqual(errors, [])
  await page.waitForTimeout(14300)
  await snap('end')
} catch (e) {
  console.error(e)
  process.exitCode = 1
} finally {
  await browser.close()
}
