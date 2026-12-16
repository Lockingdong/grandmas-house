import {
  box as B,
  cyl as C,
  ball as S,
  ring as O,
  block,
  target,
  group,
  inside,
  bake,
  walls,
  scene,
  loadProp,
  makeTvScreenMaterial,
} from './engine.js'
import crtTvUrl from './assets/models/crt_tv.glb?url'
import riceCookerUrl from './assets/models/rice_cooker.glb?url'
import teapotUrl from './assets/models/teapot.glb?url'
import rotaryPhoneUrl from './assets/models/rotary_phone.glb?url'
import incenseBurnerUrl from './assets/models/incense_burner.glb?url'
import offeringPlateUrl from './assets/models/offering_plate.glb?url'
import musicBoxUrl from './assets/models/music_box.glb?url'
import vintageFanUrl from './assets/models/vintage_fan.glb?url'
const P = Math.PI,
  H = P / 2,
  br = '#c89555',
  dark = '#342723',
  metal = '#a19b89',
  iv = '#f6e5bf',
  red = '#aa3924',
  black = '#231e1b',
  green = '#698260',
  wood = '#a28571'
export const moving = {}
function anim(id, x, y, z, fn, angle = 0, parent = scene) {
  let g = (moving[id] = group(x, y, z, angle, parent))
  inside(g, fn)
  bake(g)
  return g
}
function W(x, y, z, w, h, d, c = wood, r = 0, rot = []) {
  return B(x, y, z, w, h, d, c, 'wood', r, rot, 2)
}
function picture(x, y, z, w, h, map = 'hill', angle = 0) {
  inside(group(x, y, z, angle), () => {
    W(0, 0, 0, w, h, 0.055)
    B(0, 0, 0.032, w - 0.065, h - 0.065, 0.012, br)
    B(0, 0, 0.043, w - 0.09, h - 0.09, 0.014, '#fff', map)
  })
}
function lamp(x, z, fx = 1) {
  C(x, 2.95, z, 0.009, 0.46, dark)
  C(x, 2.754, z, 0.055, 0.12, br)
  C(x, 2.63, z, 0.094, 0.18, iv, 0.32, [], fx)
  S(x, 2.54, z, 0.092, 0.11, 0.092, '#fff5ce', [], fx)
  O(x, 2.54, z, 0.319, 0.009, br, [H])
  for (let i = 0; i < 16; i++)
    S(
      x + 0.293 * Math.sin((i * P) / 8),
      2.534,
      z + 0.293 * Math.cos((i * P) / 8),
      0.064,
      0.042,
      0.063,
      iv,
      [],
      fx,
    )
}
function windowAt(x, z, w, angle = 0, curtain = false) {
  inside(group(x, 0, z, angle), () => {
    B(0, 1.93, 0, w, 1.74, 0.04, '#cedbef', 'glass', 0, [], 3)
    for (let i = 0; i <= 6; i++)
      W(w * (i / 6 - 0.5), 1.93, 0.052, i % 3 ? 0.034 : 0.082, 1.82, 0.08)
    for (let y of [1.06, 1.8, 2.44, 2.8]) W(0, y, 0.056, w + 0.12, 0.065, 0.1)
    W(0, 1.02, 0.09, w + 0.2, 0.06, 0.22)
    for (let i = 0; i < 12; i++)
      B(w * ((i + 0.5) / 12 - 0.5), 1.93, 0.026, 0.018, 1.68, 0.018, dark)
    if (curtain) {
      C(0, 2.91, 0.19, 0.022, w + 0.6, br, undefined, [0, 0, H])
      for (let a of [-1, 1])
        for (let i = 0; i < 11; i++) {
          let t = (i - 5) * 0.043
          B(
            (a * w) / 2 + t,
            1.86,
            0.17 + 0.046 * Math.sin(i * 2),
            0.058,
            2.08 + Math.random() * 0.05,
            0.068,
            i % 3 ? '#cbb191' : '#fff',
            'cloth',
            0.022,
            [0, 0, t * 0.32],
          )
        }
    }
  })
}
function table(x, z, w, d, h, cloth = false) {
  block(x, z, w, d)
  W(x, h - 0.05, z, w, 0.1, d, wood, 0.028)
  for (let a of [-1, 1])
    for (let b of [-1, 1]) {
      let X = x + a * (w / 2 - 0.085),
        Z = z + b * (d / 2 - 0.085)
      W(X, h / 2, Z, 0.084, h, 0.084)
      C(X, 0.09, Z, 0.064, 0.12, wood, 0.043)
    }
  W(x, h - 0.15, z, w - 0.13, 0.13, d - 0.13)
  if (cloth)
    B(x, h + 0.009, z, w + 0.018, 0.022, d + 0.018, '#fff', 'cloth', 0.01)
}
function cup(x, y, z, r = 0.046) {
  C(x, y + 0.055, z, r, 0.11, iv, r * 0.76)
  C(x, y + 0.112, z, r * 0.875, 0.003, '#633b1e')
  O(x + r, y + 0.06, z, 0.032, 0.009, iv)
  O(x, y + 0.098, z, r, 0.004, red, [H])
}
function vase(x, y, z, leaves = false) {
  S(x, y + 0.13, z, 0.123, 0.145, 0.123, leaves ? '#965339' : iv)
  C(x, y + 0.25, z, 0.074, 0.103, iv, 0.056)
  O(x, y + 0.3, z, 0.076, 0.009, br, [H])
  for (let i = 0; i < 13; i++) {
    let a = i * 2.4,
      r = 0.08 + i * 0.014
    C(
      x + (r * Math.sin(a)) / 2,
      y + 0.414,
      z + (r * Math.cos(a)) / 2,
      0.005,
      0.42,
      '#61522c',
      0.005,
      [r * 2.8 * Math.cos(a), 0, -r * 2.8 * Math.sin(a)],
    )
    S(
      x + r * Math.sin(a),
      y + 0.61 - r * 0.5,
      z + r * Math.cos(a),
      leaves ? 0.108 : 0.048,
      leaves ? 0.043 : 0.051,
      leaves ? 0.068 : 0.04,
      leaves ? (i % 2 ? '#708040' : '#435936') : i % 2 ? red : '#df9348',
      [0, a, a],
    )
  }
}
function cabinet(x, z, w, h, d, glass = false) {
  block(x, z, w, d)
  W(x, h / 2, z - 0.06, w, h, d - 0.12)
  W(x, h - 0.04, z, w + 0.05, 0.08, d + 0.04, wood, 0.018)
  let front = z + d / 2
  for (let a of [-1, 1]) {
    let X = x + (a * w) / 4
    W(X, h / 2, front - 0.052, w / 2 - 0.02, h - 0.18, 0.08)
    if (glass) {
      B(X, h * 0.51, front, w / 2 - 0.099, h - 0.32, 0.02, '#29211d')
      for (let j = 0; j < (h < 1 ? 1 : 3); j++) {
        let Y = 0.19 + (j * (h - 0.32)) / 3
        W(X, Y, front + 0.025, w / 2 - 0.09, 0.035, 0.06)
        for (let k = 0; k < 6; k++) {
          let xx = X + ((k - 2.5) * (w / 2 - 0.12)) / 6
          if (j === 1) cup(xx, Y, front + 0.04, 0.033)
          else
            B(
              xx,
              Y + 0.106,
              front + 0.035,
              (w / 2 - 0.14) / 6,
              0.175 + Math.random() * 0.1,
              0.06,
              [red, iv, green, br, dark][(k + j) % 5],
            )
        }
      }
      for (let i = -1; i < 2; i++)
        W(X + i * w * 0.1, h / 2, front + 0.082, 0.015, h - 0.26, 0.026)
    } else W(X, h / 2, front, w / 2 - 0.123, h - 0.32, 0.035, '#967963', 0.017)
    S(x + a * 0.062, h * 0.52, front + 0.09, 0.029, 0.029, 0.032, br)
  }
}
function chair(x, z, angle = 0, w = 0.7) {
  block(
    x,
    z,
    Math.abs(Math.sin(angle)) > 0.5 ? 0.76 : w,
    Math.abs(Math.sin(angle)) > 0.5 ? w : 0.76,
  )
  inside(group(x, 0, z, angle), () => {
    W(0, 0.335, 0, w, 0.103, 0.72, wood, 0.025)
    B(0, 0.443, 0.035, w - 0.141, 0.136, 0.6, '#fff', 'cloth', 0.057)
    for (let a of [-1, 1]) {
      for (let b of [-1, 1])
        W(
          a * (w / 2 - 0.05),
          b < 0 ? 0.52 : 0.31,
          b * 0.3,
          0.075,
          b < 0 ? 1.04 : 0.62,
          0.075,
          wood,
          0.019,
        )
      W(a * (w / 2 - 0.05), 0.64, 0, 0.113, 0.088, 0.81, wood, 0.038)
    }
    W(0, 0.995, -0.333, w, 0.144, 0.102, wood, 0.037)
    for (let i = 0.14; i < w - 0.1; i += 0.087)
      W(i - w / 2, 0.698, -0.29, 0.058, 0.55, 0.046, wood, 0.012, [-0.15])
    B(0, 1.065, -0.313, w * 0.58, 0.027, 0.17, '#fff', 'lace')
    B(0, 0.957, -0.239, w * 0.58, 0.208, 0.026, '#fff', 'lace')
  })
}
function architecture() {
  B(0, -0.06, 0, 12.24, 0.12, 12.24, '#fff', 'stone', 0, [], 2)
  B(0, 3.24, 0, 12.3, 0.12, 12.3, '#bba995', 'wall')
  function wall(x, z, w, a = 0) {
    let side = a !== 0
    block(x, z, side ? 0.16 : w, side ? w : 0.16)
    inside(group(x, 0, z, a), () => {
      B(0, 1.59, 0, w, 3.18, 0.16, '#fff', 'wall')
      for (let s of [-1, 1]) {
        W(0, 0.078, s * 0.09, w, 0.156, 0.045)
        W(0, 3.125, s * 0.09, w, 0.11, 0.08)
        if (Math.abs(z) === 1 && s === -z) {
          B(0, 0.514, s * 0.085, w, 0.85, 0.03, '#807667', 'wall')
          W(0, 0.95, s * 0.09, w, 0.048, 0.05)
        }
      }
    })
  }
  for (let x of [-6, 6]) wall(x, 0, 12.12, H)
  wall(0, -6, 12)
  wall(-4.85, 6, 2.3)
  wall(1.85, 6, 8.3)
  for (let z of [-1, 1]) {
    wall(0, z * 3.5, 5, H)
    for (let [x, w] of [
      [-4.325, 3.35],
      [0, 2.7],
      [4.325, 3.35],
    ])
      wall(x, z, w)
    for (let x of [-2, 2]) {
      B(x, 2.81, z, 1.3, 0.74, 0.16, '#fff', 'wall')
      for (let s of [-1, 1]) W(x + s * 0.637, 1.24, z, 0.093, 2.48, 0.235)
      W(x, 2.42, z, 1.35, 0.11, 0.235)
      B(x, 2.71, z, 1.18, 0.41, 0.18, wood, 'glass')
      for (let i = -3; i <= 3; i++) W(x + i * 0.19, 2.71, z, 0.03, 0.43, 0.205)
      W(x, 2.94, z, 1.33, 0.063, 0.23)
      // open doors against the jamb
      let X = x + Math.sign(x) * 0.636,
        Z = z * 1.69
      block(X, Z, 0.09, 1.17)
      W(X, 1.176, Z, 0.076, 2.352, 1.17)
      for (let a of [-1, 1]) {
        B(X + a * 0.043, 1.59, Z, 0.03, 1.24, 0.962, '#989594', 'glass')
        W(X + a * 0.046, 0.51, Z, 0.028, 0.63, 0.91)
        S(X + a * 0.113, 1.005, Z + z * 0.454, 0.065, 0.065, 0.065, br)
      }
    }
  }
  for (let a of [-1, 1]) {
    W(-3 + 0.71 * a, 1.27, 6, 0.09, 2.54, 0.24)
    let g = anim('gate' + a, -3 + a * 0.69, 0, 6, () => {
      B(-a * 0.345, 1.225, 0, 0.69, 2.45, 0.075, dark)
      for (let s of [-1, 1]) {
        B(
          -a * 0.345,
          1.55,
          s * 0.047,
          0.556,
          1.52,
          0.021,
          '#a5acac',
          'glass',
          0,
          [],
          3,
        )
        for (let j = 1; j < 6; j++)
          B(-a * 0.114 * j, 1.55, s * 0.071, 0.022, 1.52, 0.024, dark)
        for (let j = 0; j < 4; j++)
          B(-a * 0.345, 0.91 + j * 0.43, s * 0.074, 0.58, 0.022, 0.018, dark)
        B(-a * 0.34, 0.4, s * 0.05, 0.45, 0.45, 0.014, '#fff', 'gate', 0, [
          0,
          s < 0 ? P : 0,
          -P / 4,
        ])
        S(-a * 0.6, 1.04, s * 0.118, 0.048, 0.048, 0.062, br)
      }
    })
  }
  B(-3, 2.817, 6, 1.42, 0.73, 0.16, wood, 'wall')
  W(-3, 2.48, 6, 1.49, 0.12, 0.26)
  block(-3, 6, 1.4, 0.12)
  moving.barrier = walls.at(-1)
  B(-3, -0.085, 8, 13, 0.16, 5, '#887e77', 'tile')
  for (let x of [-5, -1]) {
    B(x, 1.6, 7.8, 0.22, 3.2, 4, '#838480', 'wall')
    windowAt(x + (x === -5 ? 0.18 : -0.18), 8, 2.3, x === -5 ? H : -H)
  }
  B(-3, 1.62, 9.9, 6, 3.24, 0.19, '#4d5963', 'wall')
  windowAt(-3, 9.78, 3, P)
  block(-3, 9.5, 5, 0.2)
  for (let x of [-5, -1]) block(x, 8, 0.4, 4)
  windowAt(-5.89, 3.62, 2.7, H, true)
  windowAt(-3.47, -5.89, 2.21)
  windowAt(3.52, -5.89, 2.6, 0, true)
  windowAt(3.67, 5.89, 3, P)
  windowAt(-5.89, 0, 1.52, H)
  lamp(-3.32, 3.56, 5)
  lamp(-3.48, -3.53)
  lamp(-1.35, 0)
  lamp(3.8, 0)
  for (let x of [-4.5, 0.02, 4.38]) picture(x, 1.77, -0.88, 0.84, 0.63)
  B(-2.86, 1.39, 1.104, 0.168, 0.23, 0.051, iv)
  B(-2.86, 1.39, 1.145, 0.085, 0.122, 0.049, br)
  target('switch', '打開客廳的燈', -2.86, 1.39, 1.16, 0.21)
  target('exit', '打開鐵門', -3, 1.2, 5.88, 0.82, 2.3)
}
function living() {
  chair(-5.32, 3.73, H, 2.22)
  chair(-4.49, 5.33, P)
  table(-4.14, 3.73, 0.78, 1.57, 0.51)
  W(-4.14, 0.155, 3.73, 0.69, 0.05, 1.46)
  B(-4.14, 0.524, 3.73, 0.57, 0.014, 1.58, '#fff', 'lace')
  C(-4.14, 0.615, 3.52, 0.165, 0.168, red)
  C(-4.14, 0.709, 3.52, 0.174, 0.026, br)
  cup(-4.21, 0.54, 3.87)
  cup(-4.12, 0.54, 3.24)
  loadProp(teapotUrl, -4.14, 0.531, 4.14)
  target('tea', '摸摸茶壺', -4.14, 0.61, 4.11)
  cabinet(-4.15, 1.53, 1.96, 0.71, 0.682, true)
  B(-4.16, 0.72, 1.54, 1.79, 0.018, 0.7, '#fff', 'lace')
  loadProp(crtTvUrl, -4.24, 0.728, 1.56, 0, scene, (root) => {
    const scr = root.getObjectByName('TVScreen')
    if (scr && scr.isMesh) scr.material = makeTvScreenMaterial()
  })
  target('television', '查看電視', -4.24, 1.19, 1.94, 0.42)
  vase(-3.43, 0.73, 1.5)
  picture(-4.29, 2.136, 1.114, 1.46, 0.737)
  B(-3.222, 2.01, 1.111, 0.434, 0.628, 0.032, '#fff', 'cal')
  target('calendar', '翻看日曆', -3.222, 2.01, 1.13, 0.233)
  // oscillating pedestal fan (Blender GLB)
  let x = -5.51,
    z = 1.83
  block(x, z, 0.57, 0.53)
  moving.fan = group(x, 1.173, z + 0.18)
  loadProp(vintageFanUrl, x, 0, z, 0, scene, (root) => {
    const blades = root.getObjectByName('FanBlades')
    if (blades) moving.fan = blades
  })
  target('fan', '查看電風扇', x, 1.17, z + 0.25)
  cabinet(-0.78, 1.527, 0.935, 1.886, 0.675, true)
  vase(-0.75, 1.89, 1.53, true)
  table(-1.04, 4.97, 1.43, 0.638, 0.84)
  B(-1.04, 0.85, 4.98, 1.05, 0.016, 0.64, '#fff', 'lace')
  // flat folded letter and torch
  B(-1.18, 0.87, 4.929, 0.286, 0.34, 0.009, iv, 'recipe', 0, [-H, 0, 0.16])
  anim('torch', -1.518, 0.92, 4.91, () => {
    C(0, 0, 0, 0.046, 0.277, dark, 0.046, [H])
    C(0, 0, -0.147, 0.047, 0.092, br, 0.073, [H])
    C(0, 0, -0.197, 0.064, 0.018, iv, 0.064, [H])
  })
  target('torch', '拿起手電筒', -1.518, 0.93, 4.89, 0.2, 2.3)
  target('letter', '讀家人的便條', -1.204, 0.94, 4.9, 0.19, 2.3)

  picture(-0.114, 1.87, 4.11, 1.06, 0.786, 'photo', -H)
  C(-0.139, 2.232, 2.935, 0.305, 0.096, wood, 0.305, [0, H])
  C(-0.197, 2.232, 2.935, 0.268, 0.024, '#fff', 0.268, [0, -H, 0], 0, 'clock')
  anim('hands', -0.217, 2.232, 2.935, () => {
    B(0, 0.104, 0, 0.015, 0.22, 0.012, red)
  })
  B(-0.224, 2.268, 2.995, 0.016, 0.152, 0.021, black, 'plain', 0, [0.98])
  B(-0.226, 2.14, 2.935, 0.016, 0.19, 0.014, black)
  target('clock', '聽掛鐘', -0.23, 2.23, 2.935, 0.35, 2.45)
}
function kitchen() {
  B(-3, 1.06, -5.898, 5.88, 1.97, 0.03, '#e5d6bf', 'tile')
  cabinet(-3.45, -5.48, 4.58, 0.86, 0.811)
  B(-3.45, 0.873, -5.46, 4.65, 0.068, 0.87, metal, 'tile', 0.022, [], 2)
  for (let x of [-5.21, -4.54]) {
    C(x, 0.935, -5.467, 0.242, 0.064, black)
    C(x, 1.077, -5.467, 0.218, 0.238, metal, 0.189)
    C(x, 1.22, -5.467, 0.11, 0.055, iv, 0.233)
    C(x, 1.268, -5.467, 0.051, 0.045, black)
    for (let s of [-1, 1])
      B(x + s * 0.229, 1.128, -5.467, 0.107, 0.037, 0.088, dark, 'plain', 0.018)
  }
  B(-4.94, 1.98, -5.64, 1.52, 0.164, 0.533, metal)
  C(-4.94, 2.235, -5.646, 0.236, 0.386, metal, 0.49)
  C(-4.94, 2.8, -5.646, 0.178, 0.783, metal)
  B(-2.01, 0.917, -5.426, 1.058, 0.046, 0.64, metal, 'plain', 0.019, [], 2)
  B(-2.01, 0.942, -5.426, 0.961, 0.021, 0.544, '#4c4944', 'plain', 0.01)
  C(-2, 1.302, -5.661, 0.021, 0.31, metal, 0.021, [H])
  C(-2, 1.245, -5.523, 0.024, 0.152, metal)
  C(-2, 1.126, -5.796, 0.023, 0.36, metal)
  anim('drip', -2, 1.18, -5.526, () =>
    S(0, 0, 0, 0.009, 0.023, 0.009, '#cbe1e8', [], 3),
  )
  target('tap', '轉緊水龍頭', -2, 1.19, -5.52)
  let x = -3.946
  loadProp(riceCookerUrl, x, 0.907, -5.46)
  target('rice', '掀開電鍋', x, 1.19, -5.215)
  anim('book', -3.08, 0.929, -5.33, () => {
    B(0, 0, 0, 0.506, 0.048, 0.363, wood, 'wood', 0.02)
    B(0, 0.027, 0, 0.487, 0.342, 0.017, iv, 'recipe', 0, [-H])
  })
  target('book', '翻開手寫食譜', -3.08, 1, -5.27, 0.37)
  block(-0.628, -5.28, 1.01, 1.19)
  for (let [y, h] of [
    [0.664, 1.306],
    [1.647, 0.621],
  ]) {
    B(-0.628, y, -5.28, 0.984, h, 1.182, '#aaa68a', 'plain', 0.055)
    B(-0.989, y, -4.668, 0.046, h * 0.57, 0.087, metal, 'plain', 0.02)
  }
  vase(-0.646, 1.96, -5.25, true)
  table(-4.256, -2.988, 1.364, 0.951, 0.791, true)
  chair(-5.318, -2.988, H)
  chair(-4.256, -3.907, 0)
  cup(-4.693, 0.812, -3.112)
  cup(-3.894, 0.812, -2.84)
  S(-4.263, 0.827, -2.96, 0.269, 0.189, 0.269, '#c6934d', [], 0, 'lace')
  for (let i = 0; i < 5; i++)
    O(
      -4.263,
      0.823 + i * 0.04,
      -2.96,
      Math.sqrt(1 - (i * 0.21) ** 2) * 0.268,
      0.008,
      br,
      [H],
    )
  cabinet(-4.03, -1.483, 1.76, 0.921, 0.62)
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++)
      C(-4.668 + i * 0.41, 1.01 + j * 0.049, -1.533, 0.145, 0.131, iv, 0.074)
  picture(-5.89, 1.96, -3.74, 0.6, 0.86, 'cal', H)
  target('dishes', '扶正碗盤', -4, 1.16, -1.565, 0.518)
}
function bedroom() {
  block(4.228, -4.434, 1.844, 2.62)
  W(4.228, 0.267, -4.434, 1.846, 0.45, 2.6)
  for (let z of [-5.72, -3.143]) {
    for (let x of [3.335, 5.12]) {
      C(x, 0.536, z, 0.048, 1.064, wood)
      S(x, 1.076, z, 0.071, 0.077, 0.071, wood)
    }
    for (let i = 0; i < 16; i++) W(3.48 + i * 0.099, 0.6, z, 0.043, 0.687, 0.04)
    W(4.227, 0.944, z, 1.82, 0.098, 0.089, wood, 0.042)
  }
  B(4.228, 0.585, -4.434, 1.84, 0.285, 2.43, iv, 'cloth', 0.128)
  B(4.228, 0.71, -4.066, 1.91, 0.29, 1.769, '#cf947c', 'cloth', 0.14)
  for (let i = 0; i < 2; i++)
    S(
      3.814 + i * 0.84,
      0.776,
      -5.195,
      0.441,
      0.147,
      0.325,
      iv,
      [0.14, 0, 0.09],
      0,
      'cloth',
    )
  target('bed', '摸摸棉被', 4.19, 0.824, -3.339, 0.7)
  table(5.555, -5.136, 0.636, 0.752, 0.783)
  S(5.521, 0.97, -5.113, 0.113, 0.186, 0.113, iv)
  C(5.521, 1.307, -5.113, 0.13, 0.294, '#ffcd89', 0.235, [], 1)
  picture(5.892, 1.94, -3.93, 0.86, 0.94, 'hill', -H)
  moving.wardrobeBlock = { x: 1.513, z: -4.51, w: 0.49, d: 0.73 }
  block(0.99, -5.344, 1.53, 1.024)
  W(0.99, 1.171, -5.481, 1.53, 2.32, 0.776)
  W(0.99, 2.337, -5.354, 1.614, 0.118, 1.071)
  B(0.99, 1.39, -5.058, 1.426, 1.68, 0.055, '#181312')
  for (let i = 0; i < 7; i++)
    B(
      0.367 + i * 0.205,
      1.497,
      -4.976,
      0.13,
      1.144,
      0.093,
      i % 2 ? '#594338' : '#383d38',
      'cloth',
      0.045,
    )
  for (let a of [-1, 1]) {
    anim('closet' + a, 0.99 + a * 0.749, 1.404, -4.839, () => {
      W(-a * 0.37, 0, 0, 0.739, 1.713, 0.091)
      W(-a * 0.37, 0, 0.055, 0.623, 1.563, 0.046, wood, 0.023)
      C(-a * 0.643, -0.17, 0.113, 0.022, 0.195, br)
    })
    W(0.99, 0.296 + a * 0.12, -4.857, 1.486, 0.22, 0.128)
    S(0.99, 0.294 + a * 0.12, -4.76, 0.038, 0.04, 0.042, br)
  }
  target('closet', '查看衣櫃', 1, 1.447, -4.777, 0.65)
  cabinet(4.52, -1.561, 2.02, 0.847, 0.772)
  // vanity faces the foot of the bed
  W(4.52, 0.423, -1.96, 2.02, 0.84, 0.058)
  for (let a of [-1, 1]) W(4.52 + a * 0.728, 0.424, -1.994, 0.484, 0.685, 0.067)
  picture(4.52, 1.606, -1.126, 0.896, 0.669, 'photo', P)
  vase(5.24, 0.85, -1.593)
  B(4.14, 0.856, -1.614, 0.818, 0.024, 0.741, iv, 'lace')
  anim('drawer', 4.52, 0.523, -1.938, () => {
    W(0, 0, 0, 0.947, 0.046, 0.543)
    for (let s of [-1, 1]) W(0.452 * s, 0.076, 0, 0.041, 0.162, 0.521)
    W(0, 0.05, -0.261, 0.968, 0.244, 0.048)
    S(0, 0.039, -0.316, 0.049, 0.049, 0.049, br)
  })
  moving.music = group(4.52, 0.617, -1.987)
  loadProp(musicBoxUrl, 0, 0, 0, 0, moving.music)
  moving.music.visible = false
  block(4.52, -2.238, 0.962, 0.603, false)
  moving.drawerBlock = { x: 4.52, z: -2.236, w: 0.98, d: 0.596 }
  target('drawer', '拉開梳妝台抽屜', 4.52, 0.636, -2.198, 0.56, 2.2)
  target('music', '拿起音樂盒', 4.52, 0.712, -2.355, 0.335)
}
function shrine() {
  cabinet(0.761, 1.559, 1.051, 1.864, 0.71, true)
  vase(1.028, 1.883, 1.544, true)
  chair(1.08, 4.846, H)
  table(5.477, 4.92, 0.69, 0.862, 0.8)
  vase(5.44, 0.81, 4.91)
  table(4.09, 1.644, 2.992, 0.896, 1.03)
  W(4.09, 0.864, 2.068, 2.989, 0.324, 0.126)
  for (let i = -1; i <= 1; i++) {
    W(4.09 + i * 0.937, 0.867, 2.143, 0.845, 0.243, 0.045, wood, 0.022)
    for (let j = -2; j <= 2; j++)
      S(4.09 + i * 0.937 + j * 0.124, 0.871, 2.17, 0.064, 0.024, 0.012, br, [
        0,
        0,
        j * 0.43,
      ])
  }
  picture(4.09, 2.127, 1.115, 1.342, 1.586)
  for (let s of [-1, 1]) {
    let x = 4.09 + s * 0.88
    picture(x, 2.117, 1.123, 0.391, 1.662, s === 1 ? 'right' : 'left')
    for (let [r, y, h, b] of [
      [0.09, 1.063, 0.063, 0.126],
      [0.036, 1.236, 0.295, 0.061],
      [0.122, 1.374, 0.079, 0.061],
    ])
      C(x, y, 1.756, r, h, br, b)
    S(x, 1.532, 1.756, 0.139, 0.163, 0.139, '#ff3023', [], 1)
    C(x, 1.718, 1.756, 0.001, 0.174, '#fc4026', 0.098, [], 1)
    if (s === 1) vase(5.382, 1.034, 1.465)
  }
  for (let i = -1; i <= 1; i++) {
    let x = 4.09 + i * 0.28,
      h = i ? 0.61 : 0.846
    W(x, 1.124, 1.491, 0.267, 0.179, 0.258)
    W(x, 1.164 + h / 2, 1.491, 0.241, h, 0.118)
    B(x, 1.164 + h / 2, 1.559, 0.184, h * 0.909, 0.018, '#fff', 'tablet')
    C(x, 1.186 + h, 1.498, 0.044, 0.107, br, 0.13)
  }
  loadProp(incenseBurnerUrl, 4.09, 1.03, 1.923)
  target('incense', '向阿嬤上香', 4.09, 1.29, 1.99, 0.33, 2.5)
  table(4.09, 2.676, 1.702, 0.794, 0.72, true)
  loadProp(offeringPlateUrl, 4.09, 0.731, 2.617)
  table(4.09, 3.539, 0.61, 0.406, 0.346)
  anim('photo', 3.032, 1.216, 1.985, () => {
    W(0, 0, 0, 0.484, 0.375, 0.049)
    B(0, 0, 0.031, 0.428, 0.322, 0.012, br)
    B(0, 0, 0.04, 0.395, 0.284, 0.014, '#fff', 'photo')
  })
  target('photo', '取下全家福', 3.032, 1.226, 2.038, 0.309)
  picture(5.89, 1.983, 3.716, 1.074, 0.744, 'hill', -H)
}
export function build() {
  architecture()
  living()
  kitchen()
  bedroom()
  shrine()
  keepsakes()
  bake()
}

// Traces of the last summer here.
function keepsakes() {
  // Rotary telephone (Blender GLB) and the pair of slippers under the console
  loadProp(rotaryPhoneUrl, -0.673, 0.858, 4.95)
  for (let s of [-1, 1]) {
    S(-0.95 + s * 0.096, 0.018, 4.526, 0.076, 0.018, 0.148, red)
    S(-0.95 + s * 0.096, 0.061, 4.481, 0.074, 0.051, 0.073, '#995243')
  }
  target('phone', '拿起電話聽筒', -0.663, 1.04, 4.953, 0.174)
  target('shoes', '看看拖鞋', -0.959, 0.059, 4.525, 0.216)
  // Pencil marks on the passage wall
  W(0.861, 1.041, -0.894, 0.132, 2.081, 0.056, '#f5d9a6')
  for (let i = 0; i < 6; i++) {
    B(0.854, 1.019 + i * 0.093, -0.861, 0.107, 0.006, 0.004, dark)
    B(
      0.858,
      1.033 + i * 0.093,
      -0.86,
      0.027,
      0.003,
      0.005,
      black,
      'plain',
      0,
      [0, 0, 0.35],
    )
  }
  target('growth', '辨認鉛筆字跡', 0.851, 1.354, -0.847, 0.243)
  // Ironing and sewing supplies
  S(1.02, 2.375, -5.378, 0.464, 0.205, 0.301, '#d7ac72', [], 0, 'lace')
  O(1.02, 2.559, -5.378, 0.23, 0.019, wood)
  for (let i = 0; i < 4; i++) {
    let x = 4.917 + i * 0.082
    C(x, 0.949, -1.794, 0.033, 0.131, [red, iv, green, br][i])
    for (let y of [0.88, 1.017]) C(x, y, -1.794, 0.041, 0.011, br)
  }
  target('thread', '看一看線軸', 5.039, 0.967, -1.802, 0.163)
  // Kitchen condiments, chopsticks and towel
  C(-3.532, 1.051, -5.664, 0.087, 0.294, iv)
  for (let i = 0; i < 16; i++)
    C(
      -3.532 + ((i % 4) - 1.5) * 0.024,
      1.206,
      -5.664 + ((i % 3) - 1) * 0.026,
      0.007,
      0.335,
      wood,
      0.004,
      [Math.sin(i) * 0.144, 0, Math.cos(i) * 0.18],
    )
  for (let i = 0; i < 3; i++) {
    let x = -1.42 + i * 0.126
    C(x, 1.029, -5.64, 0.059, 0.228, [br, green, dark][i])
    C(x, 1.177, -5.64, 0.031, 0.078, red)
    C(x, 1.02, -5.64, 0.061, 0.077, iv)
  }
  C(-2.22, 0.836, -5.006, 0.011, 0.7, metal, undefined, [0, 0, H])
  B(-2.22, 0.63, -4.996, 0.333, 0.46, 0.044, '#e4aea5', 'cloth', 0.018)
  target('basket', '掀開竹編菜罩', -4.252, 0.946, -2.96, 0.35)
  target('fridge', '讀冰箱上的便箋', -0.703, 1.295, -4.644, 0.562)
  B(-0.609, 1.644, -4.676, 0.221, 0.26, 0.012, '#fff', 'recipe')
  S(-0.605, 1.765, -4.652, 0.032, 0.032, 0.012, red)
  // Portable radio
  B(0.605, 2.022, 1.741, 0.547, 0.267, 0.198, '#564837', 'plain', 0.019)
  B(0.725, 2.076, 1.846, 0.219, 0.063, 0.004, iv)
  for (let i = 0; i < 13; i++)
    B(
      0.632 + i * 0.015,
      2.076,
      1.852,
      0.004,
      i % 2 ? 0.024 : 0.046,
      0.006,
      black,
    )
  for (let i = 0; i < 17; i++)
    B(0.37 + i * 0.013, 2.023, 1.854, 0.006, 0.197, 0.02, black)
  for (let i = 0; i < 2; i++)
    C(0.666 + i * 0.106, 1.963, 1.863, 0.041, 0.053, metal, undefined, [H])
  C(0.832, 2.397, 1.683, 0.006, 0.727, metal, 0.01, [0, 0, -0.43])
  target('radio', '轉動收音機旋鈕', 0.623, 2.019, 1.814, 0.316, 2.3)
  target('offering', '數一數供果', 4.09, 0.858, 2.623, 0.259)
  // Woven rattan back on the shrine chair
  B(1.374, 0.71, 4.846, 0.064, 0.396, 0.514, '#e9ae71', 'lace', 0.018)
  // Fine wear along the hall and electrical conduit
  for (let s of [-1, 1]) {
    C(0, 2.959, s * 0.888, 0.016, 11.854, '#736044', undefined, [0, 0, H])
    for (let i = -5; i <= 5; i++)
      B(i, 2.957, s * 0.876, 0.022, 0.064, 0.042, metal)
  }
  C(-2.86, 2.292, 1.121, 0.012, 1.59, '#ada080')
  // Floral tin
  for (let i = 0; i < 14; i++) {
    const a = (i * 2 * P) / 14
    S(
      -4.14 + 0.164 * Math.sin(a),
      0.605,
      3.52 + 0.164 * Math.cos(a),
      0.021,
      0.027,
      0.021,
      iv,
    )
    S(
      -4.14 + 0.18 * Math.sin(a),
      0.605,
      3.52 + 0.18 * Math.cos(a),
      0.009,
      0.011,
      0.009,
      br,
    )
  }
}
