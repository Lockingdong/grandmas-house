import { Guidance, hints } from './hints.js'
import { traces } from './memories.js'
import {
  camera,
  bakeLights,
  renderer,
  U,
  render,
  targets,
  walls,
  V,
  trackLoading,
} from './engine.js'
import { build, moving as m } from './house.js'
import { InputManager } from './input.js'
import { art } from './textures.js'
import {
  startAudio,
  pauseAudio,
  effect,
  listen,
  breathe,
  setTvLoop,
} from './audio.js'
const walkSpeed = 1.39,
  runMultiplier = 1.8
const $ = (s) => document.querySelector('#' + s),
  clamp = (n, min, max) => Math.max(min, Math.min(n, max))
const loadStart = performance.now(),
  minLoadMs = 800
let loadTarget = 0.12,
  loadShown = 0,
  assetsReady = false,
  loaderDone = false
const loaderTracker = trackLoading(
  (ratio) => {
    loadTarget = Math.max(loadTarget, 0.15 + ratio * 0.85)
  },
  () => {
    assetsReady = true
    loadTarget = 1
  },
)
build()
bakeLights()
loadTarget = Math.max(loadTarget, 0.2)
loaderTracker.checkEmpty()
setTimeout(() => loaderTracker.forceFinish(), 8000)
let state = 'menu',
  stage = 0,
  t = 0,
  yaw = 0,
  pitch = 0,
  torch = false,
  current,
  afterRead,
  until = 0,
  steps = 0,
  runBlend = 0,
  effort = 0,
  drawer = 0,
  opened = 0,
  blackout = false,
  tvOn = false,
  scare = -10,
  photoTime = 0,
  closing = 0,
  out = false
const p = camera.position,
  events = new Set(),
  queue = []
function setState(value) {
  hintClock = performance.now()
  state = value
  input.clear()
  runBlend = effort = 0
  breathe(0)
  for (let id of ['menu', 'story', 'manual', 'paused', 'read', 'end', 'hud'])
    $(id).hidden = value !== (id === 'hud' ? 'play' : id)
  if (['paused', 'end'].includes(value)) document.exitPointerLock?.()
}
function toast(msg, len = 4) {
  $('toast').textContent = msg
  until = t + len
}
function delay(d, fn) {
  queue.push({ at: t + d, fn })
}
function event(id, pos) {
  if (events.has(id)) return
  events.add(id)
  effect(id, pos)
}
const guidance = new Guidance($('hint'))
let hintClock = 0,
  quietUntil = 0
function advance(quiet = 0) {
  stage++
  quietUntil = Math.max(quietUntil, t + quiet)
  guidance.reset()
  hintClock = performance.now()
  toast('', 0)
}
const ids = [
  'switch',
  'torch',
  'letter',
  'book',
  'drawer',
  'music',
  'photo',
  'exit',
  'close',
]
const memories = {
  ...traces,
  tea: [
    '茶壺',
    '壺底留著一圈深褐色的茶漬。\n以前阿嬤都把第一杯倒在這裡，\n等它涼一點，才叫我過來喝。',
  ],
  calendar: [
    '九月廿三',
    '紙背寫著我的名字，還有一串電話。\n那是我們搬家以前的號碼。',
  ],
  television: ['映像管電視', '旋鈕停在第四台。\n天線早就被阿爸拆掉了。'],
  fan: [
    '老電風扇',
    '最左邊那顆按鈕按不下去。\n我小時候塞進去的彈珠，竟然還在。',
  ],
  clock: [
    '掛鐘',
    '小時候睡不著，我就數秒針的聲音。\n數到一百，阿嬤就會來幫我蓋被子。',
  ],
  tap: ['水龍頭', '橡皮墊片乾得裂開了。\n阿嬤總在底下放一只碗，接水澆花。'],
  rice: ['大同電鍋', '裡頭有一副小小的碗筷。\n碗底是用指甲油寫的「囝仔」。'],
  dishes: ['瓷碗', '缺了一角的那只，阿嬤自己用。\n她說這樣就認得出來了。'],
  closet: ['衣櫃', '樟腦丸的氣味從門縫鑽了出來。\n那件洗得發白的外套還掛著。'],
  bed: ['花被單', '床沿補了一塊顏色不一樣的布。\n那是我小學運動服的袖子。'],
  incense: [
    '祖先牌位',
    '我把香插好，照著小時候那樣拜了三拜。\n「阿嬤，是我啦。我返來矣。」',
  ],
}
function read(title, body, index, cb) {
  setState('read')
  afterRead = cb
  $('read').querySelector('h2').textContent = title
  $('read').querySelector('p').textContent = body
  let pic = $('illustration')
  pic.hidden = index == null
  if (!pic.hidden) {
    pic.style.backgroundImage = 'url(' + art + ')'
    pic.style.backgroundPosition = [0, 50, 100][index] + '% 2%'
  }
  $('dismiss').textContent =
    (index == null ? '關閉' : '帶走') + (input.touch ? '' : '　 E')
}
function dismiss() {
  setState('play')
  afterRead?.()
  afterRead = null
  refresh()
  if (!document.pointerLockElement && !input.touch) input.capture()
}
function refresh() {
  let count = +(stage >= 4) + +(stage >= 6) + +(stage >= 7)
  $('items').textContent = ['食譜', '音樂盒', '全家福']
    .map((s, i) => (i < count ? '◆ ' + s : '◇'))
    .join('　')
  $('collection').textContent =
    '紀念品 ' + count + ' / 3　' + $('items').textContent
  $('flash').hidden = stage < 2
}
function interact(id) {
  if (!id) {
    guidance.request('auto')
    return
  }
  if (memories[id]) {
    if (id === 'phone') effect('click')
    if (id === 'radio') effect('tv', [0.62, 2, 1.85])
    if (id === 'dishes') effect('click')
    if (id === 'clock' && stage >= 7)
      read('掛鐘', '秒針不動了。\n靠近一聽，裡頭什麼聲音也沒有。')
    else if (id === 'television' && tvOn)
      read(
        '映像管電視',
        '天線早就被阿爸拆掉了，螢幕卻亮著雪花。\n按了幾下電源鍵，一點反應也沒有。',
      )
    else if (id === 'television' && blackout)
      read(
        '映像管電視',
        '螢幕暗了下來，玻璃還留著一點餘溫。\n旋鈕依然停在第四台。',
      )
    else read(...memories[id])
    return
  }
  if (id !== ids[stage]) {
    guidance.request('locked')
    return
  }
  effect('click')
  switch (id) {
    case 'switch':
      advance(0)
      break
    case 'torch':
      advance(0)
      m.torch.visible = false
      toast(input.touch ? '按「照明」開關手電筒。' : '按 F 開關手電筒。')
      break
    case 'letter':
      read(
        '媽媽的便條',
        '明早九點，仲介會來拿鑰匙。\n先去廚房拿阿嬤的油飯食譜，\n再去她房裡找你小時候的音樂盒。\n最後，記得帶走神明桌上的全家福。\n\n離開時，鐵門要拉兩下才會鎖。',
        null,
        () => {
          advance(5)
          tvOn = true
          event('tv', [-4.2, 1.12, 1.94])
          setTvLoop(true, [-4.2, 1.12, 1.94])
          toast('……電視怎麼開了？')
        },
      )
      break
    case 'book':
      read(
        '阿嬤的油飯',
        '糯米泡一晚。香菇、蝦米爆香，\n拌進蒸好的飯，淋兩匙醬油。\n\n最後一行，是後來才補上去的。\n「囝仔的先盛，毋通加胡椒。」',
        0,
        () => {
          advance(5)
          m.book.visible = false
          event('dish', [-4, 1, -1.53])
          toast('身後有碗盤碰在一起的聲音。')
        },
      )
      break
    case 'drawer':
      advance(0.65)
      drawer = t
      event('creak', [4.5, 0.6, -2])
      break
    case 'music':
      effect('tune', [4.52, 0.78, -2.47])
      read(
        '童年的音樂盒',
        '轉兩圈，停一下，再轉半圈。\n阿嬤說，這樣發條才不會斷。\n\n最後一個音，還是慢了一拍。',
        1,
        () => {
          advance(6.8)
          m.music.visible = false
          scare = t
          event('knock', [3.57, 1.73, -5.9])
          delay(2.65, () => effect('creak', [1, 1, -5]))
        },
      )
      break
    case 'photo':
      read(
        '全家福',
        '我站在中間，兩手搭著阿公阿嬤。\n那天拍完照，阿嬤一直嫌自己沒笑好。\n\n相框背後寫著，「全家攏佇遮」。',
        2,
        () => {
          advance(3.3)
          photoTime = t
          m.photo.visible = false
          toast('掛鐘的聲音停了。', 2)
          delay(2.15, () => {
            blackout = true
            tvOn = false
            setTvLoop(false)
            torch = false
            event('black', [0, 2, 0])
            toast(
              input.touch ? '按「照明」打開手電筒。' : '按 F 打開手電筒。',
              3,
            )
          })
        },
      )
      break
    case 'exit':
      if (!blackout || !torch) {
        guidance.request()
        break
      }
      advance(0)
      opened = t
      effect('creak', [-3, 1, 6])
      break
    case 'close':
      if (!out) {
        guidance.request()
        break
      }
      closing = t
      setState('closing')
      effect('creak', [-3, 1, 6])
      break
  }
  refresh()
}
function pause() {
  setState('paused')
  pauseAudio()
  $('objective').textContent =
    stage === 7 && !blackout
      ? '……怎麼突然這麼安靜？'
      : out
        ? '回頭把鐵門鎖上。'
        : hints[stage]
}
function action(key) {
  if (key === 'Enter' && ['menu', 'story', 'manual', 'paused'].includes(state)
    && document.activeElement instanceof HTMLButtonElement) {
    document.activeElement.click()
    return
  }
  if (state === 'manual' && key === 'Escape') return previousPage()
  if (state === 'story' && key === 'Enter') return revealStory()

  if (state === 'read') {
    if (['KeyE', 'Enter', 'Escape'].includes(key)) dismiss()
    return
  }
  if (state === 'paused' && ['Enter', 'Escape'].includes(key)) {
    resume()
    return
  }
  if (state !== 'play') return
  if (key === 'Escape' || key === 'blur') pause()
  if (key === 'KeyH') guidance.request()
  if (key === 'KeyE') interact(find()?.id)
  if (key === 'KeyF') {
    if (stage < 2) {
      guidance.request('locked')
      return
    }
    torch = !torch
    if (blackout) toast('', 0)
    effect('click')
  }
}
const input = new InputManager(
  action,
  (dx, dy) => {
    yaw -= dx * 0.0025
    pitch = clamp(pitch - dy * 0.0025, -1.42, 1.42)
  },
  () => state === 'play',
)
function resume() {
  startAudio()
  setState('play')
  input.capture()
}
for (const [label, desktop, mobile] of [
  ['移動', 'WASD', '左側搖桿'],
  ['環視', '滑鼠', '右側滑動'],
  ['跑步', '按住左 Shift', '按住跑步'],
  ['查看／拿取', 'E', '互動'],
  ['手電筒', 'F', '照明'],
  ['查看提示', 'H', '提示'],
  ['暫停', 'Esc', 'Ⅱ'],
]) {
  const row = document.createElement('div')
  const key = document.createElement('kbd')
  key.textContent = input.touch ? mobile : desktop
  row.append(label, key)
  $('controls').append(row)
}
const messages = $('story').querySelectorAll('p')
messages.forEach((el, i) => el.style.animationDelay = i * 0.85 + 's')
function revealStory() {
  $('story').classList.add('revealed')
}
messages[messages.length - 1].onanimationend = revealStory
$('story').onclick = revealStory
$('start').onclick = () => {
  setState('story')
  startAudio()
  effect('message')
}
let reviewing = false
function openGuide() {
  reviewing = state === 'paused'
  $('skipGuide').hidden = $('explore').hidden = reviewing
  $('previous').textContent = reviewing ? '‹ 返回暫停選單' : '‹ 上一步'
  setState('manual')
  $('manual').querySelector('.pages').scrollTop = 0
}
function previousPage() {
  setState(reviewing ? 'paused' : 'story')
}
$('previous').onclick = previousPage
$('next').onclick = $('review').onclick = openGuide
$('skipStory').onclick = $('skipGuide').onclick = $('explore').onclick = () => {
  p.set(-3.05, 1.56, 5.444)
  yaw = 0.258
  pitch = -0.11
  resume()
  refresh()
  toast(input.touch ? '點「提示」查看目前目標。' : '按 H 查看目前目標。', 4)
}
$('resume').onclick = resume
$('dismiss').onclick = dismiss
$('restart').onclick = $('again').onclick = () => location.reload()
for (let el of document.querySelectorAll('.guide'))
  el.textContent = input.touch
    ? '左手移動　右手滑動視角　按住「跑步」加速　點「提示」查看目標　／　建議橫向戴耳機遊玩'
    : 'WASD 移動　按住左 Shift 跑步　滑鼠環視　E 互動　F 照明　H 提示　Esc 暫停　／　請戴耳機'
function stepLoader(now, dt) {
  if (loaderDone) return
  const loader = $('loader')
  if (!loader) {
    loaderDone = true
    $('start').textContent = '進入老家'
    $('start').disabled = false
    return
  }
  const elapsed = now - loadStart
  const timeCap = clamp(elapsed / minLoadMs, 0.08, 1)
  const cap = assetsReady ? timeCap : Math.min(loadTarget, 0.94)
  loadShown += (cap - loadShown) * Math.min(1, dt * 11)
  if (assetsReady && elapsed >= minLoadMs && loadShown > 0.985) loadShown = 1
  loader.style.setProperty('--load', loadShown.toFixed(3))
  $('load-pct').textContent = Math.round(loadShown * 100) + '%'
  if (loadShown >= 1) {
    loaderDone = true
    $('load-text').textContent = '燈亮了'
    $('start').textContent = '進入老家'
    $('start').disabled = false
    loader.classList.add('done')
    setTimeout(() => (loader.hidden = true), 600)
  }
}
function intersects(x, z, b, r = 0.207) {
  return Math.abs(x - b.x) < b.w * 0.5 + r && Math.abs(z - b.z) < b.d * 0.5 + r
}
function move(dx, dz) {
  let n = Math.ceil(Math.hypot(dx, dz) / 0.068)
  for (let i = 0; i < n; i++) {
    if (!walls.some((b) => intersects(p.x + dx / n, p.z, b))) p.x += dx / n
    if (!walls.some((b) => intersects(p.x, p.z + dz / n, b))) p.z += dz / n
  }
}
function find() {
  let dir = camera.getWorldDirection(V()),
    best = Infinity,
    pick
  for (let o of targets) {
    let idx = ids.indexOf(o.id)
    if (idx >= 0 && idx < stage) continue
    if (
      (idx > stage && o.id === 'music') ||
      (o.id === 'music' && t - drawer < 0.55)
    )
      continue
    if (o.id === 'close' && !out) continue
    let d = o.pos.clone().sub(p),
      l = d.length(),
      along = d.dot(dir)
    if (l > o.range || along < 0) continue
    let error =
      Math.sqrt(Math.max(0, l * l - along * along)) / (o.r + l * 0.084)
    if (error > 1 || error >= best) continue
    // The partition walls are opaque, including when a target is within reach.
    let hidden = false
    for (let i = 1; i < 24; i++)
      if (
        walls.some(
          (b) =>
            Math.min(b.w, b.d) <= 0.17 &&
            intersects(p.x + (d.x * i) / 24, p.z + (d.z * i) / 24, b, 0),
        )
      ) {
        hidden = true
        break
      }
    if (!hidden) {
      best = error
      pick = o
    }
  }
  return pick
}
function update(dt) {
  t += dt
  for (let i = queue.length - 1; i >= 0; i--)
    if (queue[i].at <= t) queue.splice(i, 1)[0].fn()
  if (state === 'play') {
    const [x, z, a, b] = input.axes()
    const magnitude = Math.hypot(x, z)
    const running = input.runHeld && magnitude > 0
    runBlend = clamp(runBlend + dt * (running ? 3 : -4), 0, 1)
    const ease = runBlend * runBlend * (3 - 2 * runBlend)
    const stride = walkSpeed * (1 + (runMultiplier - 1) * ease) * dt
    const speed = stride / Math.max(1, magnitude)
    yaw += a * dt * 1.72
    pitch = clamp(pitch + b * dt * 1.37, -1.42, 1.42)
    let X = p.x,
      Z = p.z
    move(
      (x * Math.cos(yaw) - z * Math.sin(yaw)) * speed,
      (-z * Math.cos(yaw) - x * Math.sin(yaw)) * speed,
    )
    let dist = Math.hypot(X - p.x, Z - p.z),
      prev = steps
    steps += dist
    // Drive feedback from actual displacement, including wall sliding.
    const moving = clamp(dist / Math.max(stride, 1e-6), 0, 1)
    effort += (ease * moving - effort) * (1 - Math.exp(-12 * dt))
    breathe(effort)
    if (Math.floor(prev / 0.805) !== Math.floor(steps / 0.805)) effect('step')
    p.y +=
      (1.57 + moving * (0.021 + 0.009 * effort) * Math.sin(steps * 7.8) - p.y) *
      Math.min(1, dt * (12 + 6 * effort))
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    if (stage === 8 && p.z > 6.58 && !out) {
      out = true
      walls.push(m.barrier)
      targets.push({
        id: 'close',
        label: '拉上鐵門，鎖門離開',
        pos: V(-3, 1.38, 6.1),
        r: 1.15,
        range: 4,
      })
      toast('回頭，再看一眼。')
    }
    current = find()
    $('prompt').textContent = current
      ? (input.touch ? '' : 'E　') + current.label
      : ''
    if (t > until) $('toast').textContent = ''
    listen(camera, t)
    if (stage < 7 && Math.floor(t) !== Math.floor(t - dt))
      effect('tick', [-0.22, 2.2, 2.94])
    if (stage >= 4 && Math.floor(t / 0.94) !== Math.floor((t - dt) / 0.94))
      effect('drip', [-2, 1, -5.5])
    if (!blackout && t > 12) event('neighbor', [-7, 1, 3])
    if (!blackout && t > 33) event('truck', [-5, 1, 8])
    if (!blackout && t > 61) event('scooter')
    if (stage >= 6 && Math.abs(p.z) < 0.92 && !events.has('figure')) {
      events.add('figure')
      quietUntil = Math.max(quietUntil, t + 4.6)
      m.shadowTime = t
      effect('creak', [-5, 1, 0])
    }
    const now = performance.now()
    guidance.update(
      (now - hintClock) / 1000,
      t < quietUntil || (stage === 7 && !blackout),
      stage,
      out,
    )
    hintClock = now
  }
  U.time.value = t
  U.beam.value = +torch
  U.living.value = stage ? 1.62 : 0.27
  U.power.value = blackout
    ? 0
    : stage === 7 && t - photoTime > 1.65
      ? 0.5 + 0.5 * Math.sin(t * 66)
      : 1
  U.tv.value = tvOn
    ? (0.34 + 0.025 * Math.sin(t * 17) + 0.015 * Math.sin(t * 43)) *
      U.power.value
    : 0
  U.figure.value = m.shadowTime
    ? Math.max(0, Math.sin(Math.min(Math.PI, (t - m.shadowTime) * 0.7)))
    : 0
  m.fan.rotation.z = stage && !blackout ? -t * 3 : m.fan.rotation.z
  if (stage < 7) m.hands.rotation.x = (Math.floor(t) * Math.PI) / 30
  m.drip.visible = stage >= 4
  m.drip.position.y = 1.19 - 0.253 * ((t % 0.94) / 0.94) ** 4
  if (drawer) {
    let f = clamp((t - drawer) / 0.64, 0, 1)
    m.drawer.position.z = -1.938 - 0.31 * f
    m.music.position.z = -1.987 - 0.355 * f
    m.music.visible = stage === 5 && f > 0.5
    if (!walls.includes(m.drawerBlock) && !intersects(p.x, p.z, m.drawerBlock))
      walls.push(m.drawerBlock)
  }
  if (stage >= 6 && t - scare > 2.65) {
    if (
      !walls.includes(m.wardrobeBlock) &&
      !intersects(p.x, p.z, m.wardrobeBlock)
    )
      walls.push(m.wardrobeBlock)
    if (walls.includes(m.wardrobeBlock))
      m.closet1.rotation.y = Math.min(1.16, m.closet1.rotation.y + dt * 0.29)
  }
  if (opened) {
    let f = closing
      ? 1 - clamp((t - closing) / 1.32, 0, 1)
      : clamp((t - opened) / 1.43, 0, 1)
    for (let a of [-1, 1]) m['gate' + a].rotation.y = a * f * 1.55
    if (!out && f === 1 && walls.includes(m.barrier)) {
      walls.splice(walls.indexOf(m.barrier), 1)
      for (let x of [-3.69, -2.31]) walls.push({ x, z: 6.35, w: 0.105, d: 0.7 })
    }
    if (closing && f === 0) {
      effect('black', [-3, 1, 6])
      effect('scooter')
      setState('end')
      setTimeout(pauseAudio, 6800)
    }
  }
}
let ratio = Math.min(devicePixelRatio, input.touch ? 1.22 : 1.5),
  frames = 0,
  total = 0
function resize() {
  renderer.setPixelRatio(ratio)
  renderer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  if (state === 'story' || state === 'manual') render(0, 0)
}
addEventListener('resize', resize)
resize()
let last = performance.now()
function frame(now) {
  requestAnimationFrame(frame)
  let delta = (now - last) / 1000
  last = now
  stepLoader(now, Math.min(0.1, delta))
  if (state === 'menu') {
    p.set(-1.47, 1.48, 5.63)
    camera.rotation.set(
      -0.068,
      0.74 + 0.025 * Math.sin(now * 0.00024),
      0,
      'YXZ',
    )
    U.living.value = 1.76
  } else if (state === 'play' || state === 'closing') {
    update(Math.min(0.1, delta))
    frames++
    total += delta
    if (total > 3) {
      let fps = frames / total
      frames = total = 0
      if (fps < (input.touch ? 27 : 47) && ratio > 0.62) {
        ratio = Math.max(0.62, ratio * 0.82)
        resize()
      }
    }
  } else return
  render(
    0.012 * effort * Math.sin(steps * 3.9),
    0.009 * effort * Math.sin(steps * 7.8 - 0.5),
  )
}
requestAnimationFrame(frame)

// Read-only telemetry for the browser regression test in development.
if (import.meta.env.DEV)
  window.inspectHouse = () => ({
    camera: { position: p.clone(), rotation: camera.rotation.clone() },
    targets: targets.map((o) => ({ ...o, pos: o.pos.clone() })),
    events: [...events],
    stage,
    state,
    time: t,
    runHeld: input.runHeld,
    runBlend,
    effort,
    steps,
    power: U.power.value,
    gate: m.gate1.rotation.y,
    closet: m.closet1.rotation.y,
  })
