import * as T from 'three'
import props from './docs/references/props.png'
import wallNormUrl from './assets/baked/pbr_wall_normal.webp'
import wallRoughUrl from './assets/baked/pbr_wall_rough.webp'
import stoneNormUrl from './assets/baked/pbr_stone_normal.webp'
import stoneRoughUrl from './assets/baked/pbr_stone_rough.webp'
import woodNormUrl from './assets/baked/pbr_wood_normal.webp'
import woodRoughUrl from './assets/baked/pbr_wood_rough.webp'
import tileNormUrl from './assets/baked/pbr_tile_normal.webp'
import tileRoughUrl from './assets/baked/pbr_tile_rough.webp'
import clothNormUrl from './assets/baked/pbr_cloth_normal.webp'
import clothRoughUrl from './assets/baked/pbr_cloth_rough.webp'
import glassNormUrl from './assets/baked/pbr_glass_normal.webp'
import glassRoughUrl from './assets/baked/pbr_glass_rough.webp'
import bakedAoUrl from './assets/baked/baked_ao.webp'
import bakedLmPowerUrl from './assets/baked/baked_lm_power.webp'
import bakedLmLivingUrl from './assets/baked/baked_lm_living.webp'

export const art = props
const R = Math.random,
  tau = Math.PI * 2
export const maps = {},
  normalMaps = {},
  roughMaps = {},
  bakedMaps = {}
function paint(name, fn, grain = 18, n = 512) {
  const c = document.createElement('canvas')
  c.width = c.height = n
  const g = c.getContext('2d')
  function fill(color, x = 0, y = 0, w = n, h = n) {
    g.fillStyle = color
    g.fillRect(x, y, w, h)
  }
  function dot(c, x, y, w, h = w, r = 0) {
    g.fillStyle = c
    g.beginPath()
    g.ellipse(x, y, w, h, r, 0, tau)
    g.fill()
  }
  fill('#eee1ca')
  fn(g, fill, dot)
  let im = g.getImageData(0, 0, n, n)
  for (let i = 0; i < im.data.length; i += 4) {
    let k = (R() - 0.5) * grain
    for (let j = 0; j < 3; j++) im.data[i + j] += k
  }
  g.putImageData(im, 0, 0)
  const t = (maps[name] = new T.CanvasTexture(c))
  t.colorSpace = T.SRGBColorSpace
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.anisotropy = 4
}
export function textures() {
  paint('plain', (g, f) => f('#faf6ec'), 19, 128)
  paint(
    'wall',
    (g, f, d) => {
      f('#d6c7ac')
      for (let i = 0; i < 2200; i++)
        d(
          i % 2 ? '#5c40240a' : '#ffffee0b',
          R() * 512,
          R() * 512,
          R() * 26,
          R() * 40,
        )
      for (let i = 0; i < 90; i++)
        f('#50311510', R() * 512, 0, R() * 6, R() ** 3 * 270)
      for (let i = 0; i < 8; i++) {
        let x = R() * 512,
          y = R() * 512
        for (let j = 0; j < 35; j++)
          f('#3b231445', (x += R() * 4 - 2), (y += 1.3), 1, 2)
      }
    },
    30,
  )
  paint(
    'wood',
    (g, f, d) => {
      f('#aa6b46')
      for (let i = 0; i < 1800; i++) {
        let x = R() * 512
        d(
          i % 3 ? '#421b0a16' : '#ffd59b22',
          x,
          R() * 512,
          R() * 3,
          R() * 250,
          0.01 * Math.sin(x / 15),
        )
      }
      for (let i = 0; i < 500; i++)
        f('#f6d49766', R() * 512, R() * 512, R() * 2, R() * 6)
    },
    26,
  )
  paint(
    'stone',
    (g, f) => {
      f('#786759')
      for (let i = 0; i < 24500; i++) {
        let x = R() * 512,
          y = R() * 512,
          s = 1 + R() ** 3 * 6
        g.fillStyle = [
          '#342e29',
          '#ae9c82',
          '#deccb0',
          '#544539',
          '#c2b9ac',
          '#454341',
          '#867668',
        ][i % 7]
        g.beginPath()
        for (let j = 0; j < 5; j++)
          g.lineTo(
            x + Math.cos(j * 1.26) * s * (0.3 + R() * 0.65),
            y + Math.sin(j * 1.26) * s * 0.65,
          )
        g.fill()
      }
      f('#423931', 0, 0, 512, 1)
      f('#423931', 0, 0, 1, 512)
    },
    36,
  )
  paint('tile', (g, f) => {
    f('#67564a')
    for (let i = 0; i < 64; i++) {
      let x = (i % 8) * 64,
        y = (i >> 3) * 64
      f('#f4e6d2', x + 2, y + 2, 62, 62)
      f('rgba(76,47,32,' + R() * 0.23 + ')', x + 3, y + 3, 61, 61)
    }
  })
  paint(
    'glass',
    (g, f, d) => {
      f('#607383')
      for (let i = 0; i < 256; i++) {
        let x = (i % 16) * 32,
          y = (i >> 4) * 32
        for (let j = 0; j < 4; j++) {
          let a = j * 1.57
          d(
            '#aabcc9',
            x + 16 + 8 * Math.sin(a),
            y + 16 + 8 * Math.cos(a),
            5,
            8,
            -a,
          )
          d(
            '#425365',
            x + 15 + 8 * Math.sin(a),
            y + 14 + 8 * Math.cos(a),
            4,
            7,
            -a,
          )
        }
      }
    },
    90,
  )
  paint(
    'cloth',
    (g, f, d) => {
      f('#dfc69e')
      for (let i = 0; i < 32; i++) {
        let x = (i % 6) * 86 + R() * 28,
          y = ((i / 6) | 0) * 100 + R() * 45
        for (let j = 0; j < 8; j++) {
          let a = R() * tau
          d('#6f7448', x + 29 * Math.cos(a), y + 29 * Math.sin(a), 14, 5, a)
          d(
            i % 3 ? '#af5044' : '#ce8763',
            x + 12 * Math.cos(j * 2.4),
            y + 12 * Math.sin(j * 2.4),
            10,
            8,
            j,
          )
        }
        d('#7f382a', x, y, 10)
        d('#f1bb66', x, y, 5)
      }
      for (let i = 0; i < 512; i += 3) {
        f('#ffeecd32', i, 0, 1, 512)
        f('#31180920', 0, i, 512, 1)
      }
    },
    40,
  )
  paint('lace', (g, f, d) => {
    f('#79543a')
    for (let i = 0; i < 64; i++) {
      let x = (i % 8) * 64 + 32,
        y = (i >> 3) * 64
      for (let j = 0; j < 12; j++) {
        let a = (j * tau) / 12
        d('#fff1cf', x + 21 * Math.cos(a), y + 21 * Math.sin(a), 14, 5, a)
      }
      d('#e8d4b2', x, y, 10)
    }
  })
  paint(
    'hill',
    (g, f, d) => {
      f('#dfc398')
      d('#b7492b', 356, 117, 42)
      for (let j = 0; j < 5; j++)
        for (let x = 0; x < 512; x++) {
          let y =
            175 +
            j * 69 +
            60 * Math.sin(x * 0.016 + j) +
            26 * Math.sin(x * 0.04 + j) +
            R() * 13
          f(
            ['#b7a381', '#918469', '#746c53', '#5b5946', '#3b4236'][j],
            x,
            y,
            1,
            512,
          )
        }
      g.font = '26px serif'
      g.fillStyle = '#503123'
      ;[...'山水清音'].forEach((l, i) => g.fillText(l, 433, 52 + i * 30))
    },
    38,
  )
  for (let [id, s] of Object.entries({
    fu: '福',
    left: '祖德流芳',
    right: '宗功傳世',
    tablet: '歷代祖先之神位',
    tea: '茶',
    gate: '春',
    rice: '大同',
    cal: '日',
    clock: '鐘',
    recipe: '食',
  })) {
    paint(id, (g, f, d) => {
      g.textAlign = 'center'
      function label(s, y, size, c = '#321e16', x = 256) {
        g.fillStyle = c
        g.font = 'bold ' + size + 'px "Kaiti TC",serif'
        g.fillText(s, x, y)
      }
      if (id === 'cal') {
        f('#a23220', 0, 0, 512, 65)
        label('民 國 八 十 四 年', 121, 45)
        label('廿三', 347, 204, '#ad3622')
        label('九 月　　星 期 六', 463, 46)
      } else if (id === 'clock') {
        for (let i = 1; i <= 12; i++)
          label(
            i,
            273 - 202 * Math.cos((i * tau) / 12),
            47,
            '#342618',
            256 + 202 * Math.sin((i * tau) / 12),
          )
      } else if (id === 'recipe') {
        f('#a98a64', 252, 0, 6, 512)
        ;[...'油飯糯米香菇蝦米先泡水再炒香'].forEach((l, i) =>
          label(l, 75 + (i % 5) * 76, 48, '#54412d', 460 - ((i / 5) | 0) * 70),
        )
        label('記得', 150, 64)
        label('留一碗', 266, 50, '#873927', 122)
      } else if (s.length > 2) {
        f(id === 'tablet' ? '#46251b' : '#851f15')
        ;[...s].forEach((l, i) =>
          label(l, ((i + 0.87) * 505) / s.length, 410 / s.length, '#ffd887'),
        )
      } else {
        if (id === 'fu' || id === 'gate') f('#aa2415')
        label(s, 365, s.length === 1 ? 360 : 210)
      }
    })
  }
  const loader = new T.TextureLoader()
  const t = (maps.photo = loader.load(props))
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  t.repeat.set(0.2331, 0.251)
  t.offset.set(0.7077, 0.6631)
  paint('snow', (g, f) => f('#868686'), 255, 128)

  const loadTile = (url) => {
    const tex = loader.load(url)
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.anisotropy = 4
    tex.colorSpace = T.NoColorSpace
    return tex
  }
  const pbrPairs = {
    wall: [wallNormUrl, wallRoughUrl],
    stone: [stoneNormUrl, stoneRoughUrl],
    wood: [woodNormUrl, woodRoughUrl],
    tile: [tileNormUrl, tileRoughUrl],
    cloth: [clothNormUrl, clothRoughUrl],
    glass: [glassNormUrl, glassRoughUrl],
  }
  for (const [key, [nUrl, rUrl]] of Object.entries(pbrPairs)) {
    normalMaps[key] = loadTile(nUrl)
    roughMaps[key] = loadTile(rUrl)
  }

  const loadBake = (url, srgb = false) => {
    const tex = loader.load(url)
    tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping
    tex.minFilter = T.LinearFilter
    tex.magFilter = T.LinearFilter
    tex.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace
    return tex
  }
  bakedMaps.ao = loadBake(bakedAoUrl, false)
  bakedMaps.lmPower = loadBake(bakedLmPowerUrl, true)
  bakedMaps.lmLiving = loadBake(bakedLmLivingUrl, true)
}
