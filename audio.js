// All sound sources are synthesized locally. Coordinates are in metres.
let ac, master, noise, wind, breath, tvLoop
export function startAudio() {
  if (ac) {
    ac.resume()
    return
  }
  ac = new AudioContext()
  master = ac.createGain()
  master.gain.value = 0.65
  let limit = ac.createDynamicsCompressor()
  master.connect(limit)
  limit.connect(ac.destination)
  noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate)
  let data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  wind = sound(193, 0.165, 1, null, 'noise', 0, 0, true)
  breath = sound(900, 0, 1, null, 'noise', 0, 0, true)
  breath.filter.type = 'bandpass'
  breath.filter.Q.value = 0.8
  breath.g.gain.cancelScheduledValues(0)
  breath.g.gain.value = 0
  sound(61, 0.016, 1, [-5, 2, 0], 'sine', 0, 0, true)
}
export function breathe(strength) {
  if (!breath) return
  const now = ac.currentTime
  const cycle = Math.sin(now * 3.6 + 0.16 * Math.sin(now * 1.4))
  const envelope = cycle > 0 ? cycle * 0.74 : -cycle
  breath.filter.frequency.setTargetAtTime(950 + 290 * cycle, now, 0.08)
  breath.g.gain.setTargetAtTime(0.048 * strength * envelope ** 2, now, 0.065)
}
export function pauseAudio() {
  ac?.suspend()
}
export function listen(cam, t) {
  const l = ac.listener,
    p = cam.position,
    d = cam.getWorldDirection(cam.position.clone())
  if (l.positionX) {
    ;[
      l.positionX,
      l.positionY,
      l.positionZ,
      l.forwardX,
      l.forwardY,
      l.forwardZ,
    ].forEach((a, i) => (a.value = [p.x, p.y, p.z, d.x, d.y, d.z][i]))
  } else {
    l.setPosition(p.x, p.y, p.z)
    l.setOrientation(d.x, d.y, d.z, 0, 1, 0)
  }
  wind.filter.frequency.value =
    225 + 65 * Math.sin(t * 0.6) + 51 * Math.sin(t * 0.28)
}
function sound(
  f,
  volume,
  len,
  pos,
  type = 'sine',
  delay = 0,
  end = 0,
  loop = false,
) {
  let t = ac.currentTime + delay,
    g = ac.createGain(),
    src,
    filter
  if (type === 'noise') {
    src = ac.createBufferSource()
    src.buffer = noise
    src.loop = true
    filter = ac.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = f
    src.connect(filter)
    filter.connect(g)
  } else {
    src = ac.createOscillator()
    src.type = type
    src.frequency.setValueAtTime(f, t)
    if (end) src.frequency.exponentialRampToValueAtTime(end, t + len)
    src.connect(g)
  }
  let pan
  if (pos) {
    pan = ac.createPanner()
    pan.panningModel = 'equalpower'
    pan.refDistance = 1.55
    pan.rolloffFactor = 0.8
    pan.setPosition(...pos)
    g.connect(pan)
    pan.connect(master)
  } else g.connect(master)
  g.gain.setValueAtTime(0.00001, t)
  g.gain.linearRampToValueAtTime(volume, t + Math.min(0.16, len * 0.052))
  src.start(t)
  if (!loop) {
    g.gain.exponentialRampToValueAtTime(0.00001, t + len)
    src.stop(t + len + 0.02)
  }
  return { filter, pan, g, src }
}
export function setTvLoop(on, pos) {
  if (!ac) return
  if (on) {
    if (tvLoop) return
    tvLoop = [
      sound(3400, 0.026, 1, pos, 'noise', 1.6, 0, true),
      sound(109, 0.014, 1, pos, 'sine', 1.6, 0, true),
    ]
  } else if (tvLoop) {
    const now = ac.currentTime
    for (const { g, src } of tvLoop) {
      g.gain.cancelScheduledValues(now)
      g.gain.setValueAtTime(Math.max(0.00001, g.gain.value), now)
      g.gain.exponentialRampToValueAtTime(0.00001, now + 0.08)
      src.stop(now + 0.1)
    }
    tvLoop = null
  }
}
export function effect(id, p) {
  let hit = (f, v, l, d = 0, type = 'sine', end = 0) =>
    sound(f, v, l, p, type, d, end)
  if (id === 'message') {
    hit(660, 0.042, 0.28)
    hit(880, 0.032, 0.48, 0.12)
  } else if (id === 'step') {
    hit(119, 0.072, 0.237, 0, 'sine', 46)
    hit(620, 0.103, 0.191, 0.03, 'noise')
  } else if (id === 'tv') {
    hit(4600, 0.218, 4.5, 0, 'noise')
    hit(6500, 0.127, 2, 0.39, 'noise')
    hit(109, 0.057, 3)
  } else if (id === 'dish' || id === 'knock') {
    for (let j of id === 'dish'
      ? [0, 0.09, 0.18, 0.223, 0.5]
      : [0, 0.63, 0.879, 2.32]) {
      hit(2000, 0.115, 0.12, j, 'noise')
      for (let f of id === 'dish' ? [1051, 1842, 3072] : [183, 398, 719, 1295])
        hit(f * (1 + Math.random() * 0.039), 0.083, 0.89, j)
    }
  } else if (id === 'drip') {
    hit(664, 0.066, 0.176, 0, 'sine', 1510)
    hit(255, 0.057, 0.31, 0.045)
  } else if (id === 'tick') {
    hit(2060, 0.044, 0.052, 0, 'noise')
    hit(751, 0.023, 0.073)
  } else if (id === 'creak') {
    hit(219, 0.042, 2.4, 0, 'triangle', 438)
    hit(537, 0.025, 2.26, 0.19, 'triangle', 316)
    hit(816, 0.07, 2, 0, 'noise')
  } else if (id === 'black') {
    hit(85, 0.29, 0.97, 0, 'sine', 33)
    hit(2400, 0.13, 0.172)
  } else if (id === 'tune' || id === 'truck') {
    const truck = id === 'truck'
    ;(truck
      ? [76, 75, 76, 75, 76, 71, 74, 72, 69]
      : [76, 71, 72, 67, 64, 67, 69, 64, 62, 67, 60]
    ).forEach((n, i) => {
      let f = 440 * 2 ** ((n - 69) / 12)
      hit(
        f,
        truck ? 0.066 : 0.089,
        1.98,
        i * (truck ? 0.254 : 0.456),
        truck ? 'triangle' : 'sine',
      )
      hit(f * 2.013, 0.019, 0.92, i * (truck ? 0.254 : 0.456))
    })
  } else if (id === 'neighbor') {
    for (let i = 0; i < 21; i++)
      hit(180 + Math.random() * 235, 0.023, 0.42, i * 0.203, 'triangle', 145)
  } else if (id === 'scooter') {
    for (let f of [94, 189, 286, 0]) {
      let { pan } = sound(
        f || 695,
        f ? 0.056 : 0.174,
        6,
        [-8, 1, 8],
        f ? 'triangle' : 'noise',
        0,
        f * 0.62,
      )
      pan.positionX?.linearRampToValueAtTime(9, ac.currentTime + 5)
    }
  } else {
    hit(1680, 0.079, 0.086, 0, 'noise')
    hit(304, 0.047, 0.12, 0.037, 'triangle', 115)
  }
}
