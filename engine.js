import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { maps, normalMaps, roughMaps, bakedMaps, textures } from './textures.js'

export const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(68, 1, 0.035, 35),
  renderer = new T.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  })
renderer.outputColorSpace = T.SRGBColorSpace
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.86
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
document.body.prepend(renderer.domElement)

scene.background = new T.Color(0x04070c)
scene.fog = new T.FogExp2(0x04070c, 0.068)

// Subtle IBL environment for realistic metallic/ceramic/glass reflections
const pmrem = new T.PMREMGenerator(renderer)
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
pmrem.dispose()

textures()

export const walls = [],
  targets = [],
  V = (...p) => new T.Vector3(...p)

export function block(x, z, w, d, solid = true) {
  if (solid) walls.push({ x, z, w, d })
}
export function target(id, label, x, y, z, r = 0.27, range = 2) {
  targets.push({ id, label, pos: V(x, y, z), r, range })
}

export const U = {
  power: { value: 1 },
  living: { value: 0.25 },
  beam: { value: 0 },
  time: { value: 0 },
  figure: { value: 0 },
  tv: { value: 0 },
}

// Physical PBR room lights (Cycles handles shadows & multi-bounce GI; these drive crisp specular/normal highlights)
const hemi = new T.HemisphereLight(0x3a567d, 0x090c12, 0.14)
scene.add(hemi)

const mkPoint = (col, x, y, z, dist = 8.2) => {
  const l = new T.PointLight(col, 0, dist, 1.9)
  l.position.set(x, y, z)
  scene.add(l)
  return l
}
const L = {
  living: mkPoint(0xffb46c, -3.32, 2.5, 3.56, 8.5),
  kitchen: mkPoint(0xffbc7c, -3.48, 2.5, -3.53, 8.5),
  bedCeil: mkPoint(0xffb068, 3.35, 2.5, -3.5, 6.5),
  bedside: mkPoint(0xff9e4e, 5.47, 1.27, -4.99, 5.2),
  shrineCeil: mkPoint(0xffb068, 3.35, 2.5, 3.5, 6.5),
  shrineRed: mkPoint(0xff2e14, 4.09, 1.54, 1.9, 6.2),
  corrW: mkPoint(0xffb570, -1.35, 2.46, 0.0, 7.2),
  corrE: mkPoint(0xffb570, 3.8, 2.46, 0.0, 6.5),
  tv: mkPoint(0x88b4ff, -4.24, 1.18, 2.18, 5.2),
  porch: mkPoint(0x6082b4, -3.0, 2.5, 7.8, 8.5),
}
L.porch.intensity = 1.6

// Real-time shadow-casting PBR flashlight SpotLight (focused vintage tungsten beam)
const flashlight = new T.SpotLight(0xffecc8, 0, 15.5, 0.44, 0.48, 1.6)
flashlight.castShadow = true
flashlight.shadow.mapSize.set(768, 768)
flashlight.shadow.camera.near = 0.08
flashlight.shadow.camera.far = 16
flashlight.shadow.bias = -0.0005
flashlight.shadow.normalBias = 0.025
scene.add(flashlight)
scene.add(flashlight.target)

// Shared shader hook: injects Cycles-baked AO + separated GI lightmaps + corridor figure + special emissive modes
export function patchHouseMaterial(mat, fx = 0) {
  if (mat.userData.housePatched) return mat
  mat.userData.housePatched = true
  mat.envMapIntensity = mat.metalness > 0.5 ? 0.55 : 0.22
  mat.customProgramCacheKey = () => 'house-pbr-v1-' + fx
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPower = U.power
    shader.uniforms.uLiving = U.living
    shader.uniforms.uTime = U.time
    shader.uniforms.uFigure = U.figure
    shader.uniforms.uTv = U.tv
    shader.uniforms.uBakedAO = { value: bakedMaps.ao }
    shader.uniforms.uLmPower = { value: bakedMaps.lmPower }
    shader.uniforms.uLmLiving = { value: bakedMaps.lmLiving }
    shader.uniforms.uSnowTex = { value: maps.snow }
    shader.uniforms.uMode = { value: fx }

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorldPos;
        varying vec2 vFxUv;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #ifdef USE_UV
          vFxUv = uv;
        #else
          vFxUv = vec2(0.0);
        #endif`,
      )

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorldPos;
        varying vec2 vFxUv;
        uniform float uPower, uLiving, uTime, uFigure, uTv, uMode;
        uniform sampler2D uBakedAO, uLmPower, uLmLiving, uSnowTex;`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        vec2 wuv = clamp(vec2(0.5 + vWorldPos.x / 16.0, 0.5 - vWorldPos.z / 16.0), 0.002, 0.998);
        float cAO = texture2D(uBakedAO, wuv).r;
        float occ = vWorldPos.z > 6.08 ? 1.0 : mix(0.16 + 0.84 * cAO, 1.0, smoothstep(0.0, 1.65, vWorldPos.y));
        vec3 lmP = texture2D(uLmPower, wuv).rgb;
        vec3 lmL = texture2D(uLmLiving, wuv).rgb;
        float livNorm = clamp((uLiving - 0.27) / 1.35, 0.0, 1.2);
        float hFade = mix(0.95, 0.38, smoothstep(0.15, 2.9, vWorldPos.y));
        vec3 cyclesGI = vWorldPos.z > 6.08
          ? vec3(0.04, 0.065, 0.11)
          : uPower * (lmP * 0.72 + lmL * livNorm * 0.78) * hFade;
        reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * occ * mix(0.16, 0.70, uPower) + diffuseColor.rgb * cyclesGI * 0.62;
        reflectedLight.indirectSpecular *= occ * mix(0.12, 0.72, uPower);
        reflectedLight.directDiffuse *= mix(0.52 + 0.48 * cAO, 1.0, smoothstep(0.0, 0.72, vWorldPos.y));
        if (uFigure > 0.001 && vWorldPos.z > 0.78 && vWorldPos.z < 1.02 && abs(vWorldPos.x) < 2.2) {
          vec2 fa = vWorldPos.xy - vec2(0.48 + sin(uTime * 1.8) * 0.055, 1.56);
          float fmask = min(length(fa - vec2(0.0, 0.32)) - 0.144, length(vec2(fa.x, max(0.0, fa.y + 0.23) * 0.67)) - 0.295);
          float fdim = 1.0 - uFigure * 0.86 * (1.0 - smoothstep(-0.09, 0.14, fmask));
          reflectedLight.directDiffuse *= fdim;
          reflectedLight.indirectDiffuse *= fdim;
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (uMode > 0.5 && uMode < 1.5) {
          totalEmissiveRadiance += diffuseColor.rgb * uPower * 1.35;
        } else if (uMode > 2.5 && uMode < 3.5) {
          totalEmissiveRadiance += diffuseColor.rgb * 0.18;
        } else if (uMode > 3.5 && uMode < 4.5) {
          totalEmissiveRadiance += uTv * texture2D(uSnowTex, vFxUv * 3.0 + uTime * 13.0).rgb * 1.85;
        } else if (uMode > 4.5 && uMode < 5.5) {
          totalEmissiveRadiance += diffuseColor.rgb * uPower * clamp(uLiving, 0.0, 1.6) * 0.9;
        }`,
      )
  }
  return mat
}

const pbrDefaults = {
  wall: { roughness: 0.96, metalness: 0.0, normalScale: 0.55 },
  stone: { roughness: 0.85, metalness: 0.04, normalScale: 0.35 },
  wood: { roughness: 0.78, metalness: 0.02, normalScale: 0.48 },
  tile: { roughness: 0.82, metalness: 0.05, normalScale: 0.75 },
  cloth: { roughness: 0.98, metalness: 0.0, normalScale: 0.5 },
  glass: { roughness: 0.55, metalness: 0.12, normalScale: 0.65 },
  lace: { roughness: 0.94, metalness: 0.0, normalScale: 0.0 },
  plain: { roughness: 0.72, metalness: 0.06, normalScale: 0.0 },
}

const materials = {},
  batches = new Map()
function material(key, fx) {
  const id = key + '_' + fx
  if (materials[id]) return materials[id]
  const cfg = pbrDefaults[key] || pbrDefaults.plain
  const mat = new T.MeshStandardMaterial({
    map: maps[key],
    normalMap: normalMaps[key] || null,
    normalScale: new T.Vector2(cfg.normalScale, cfg.normalScale),
    roughnessMap: roughMaps[key] || null,
    roughness: fx === 2 ? Math.min(cfg.roughness, 0.52) : cfg.roughness,
    metalness: fx === 2 && key === 'plain' ? 0.42 : cfg.metalness,
    vertexColors: true,
  })
  return (materials[id] = patchHouseMaterial(mat, fx))
}

export function group(x, y, z, ry = 0, parent = scene) {
  let g = new T.Group()
  g.position.set(x, y, z)
  g.rotation.y = ry
  parent.add(g)
  return g
}
let parent = scene
export function inside(g, fn) {
  const old = parent
  parent = g
  fn()
  parent = old
}
function mesh(geo, x, y, z, color, map = 'plain', rot = [], fx = 0, scale = 0) {
  let m = new T.Mesh(geo, material(map, fx))
  m.position.set(x, y, z)
  m.rotation.set(...[0, 1, 2].map((i) => rot[i] || 0))
  m.castShadow = fx !== 1 && fx !== 3 && fx !== 5
  m.receiveShadow = true
  let a = geo.attributes,
    arr = new Float32Array(a.position.count * 3),
    rgb = new T.Color(color)
  for (let i = 0; i < a.position.count; i++) {
    rgb.toArray(arr, i * 3)
    if (map === 'photo')
      a.uv.setXY(i, 0.708 + a.uv.getX(i) * 0.235, 0.685 + a.uv.getY(i) * 0.275)
    if (scale) {
      let X = a.position.getX(i),
        Y = a.position.getY(i),
        Z = a.position.getZ(i),
        side = Math.abs(a.normal.getX(i)) > 0.6,
        top = Math.abs(a.normal.getY(i)) > 0.6
      a.uv.setXY(i, (side ? Z : X) / scale, (top ? Z : Y) / scale)
    }
  }
  geo.setAttribute('color', new T.BufferAttribute(arr, 3))
  parent.add(m)
  return m
}
export function box(
  x,
  y,
  z,
  w,
  h,
  d,
  c = '#fff',
  mat = 'plain',
  r = 0,
  rot = [],
  fx = 0,
  s = {
    wall: 2.9,
    stone: 1.24,
    wood: 1.3,
    cloth: 0.68,
    tile: 1.2,
    glass: 0.68,
    lace: 0.76,
  }[mat],
) {
  return mesh(
    r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
    x,
    y,
    z,
    c,
    mat,
    rot,
    fx,
    s,
  )
}
export function cyl(x, y, z, r, h, c, b = r, rot = [], fx = 0, mat = 'plain') {
  return mesh(new T.CylinderGeometry(r, b, h, 24), x, y, z, c, mat, rot, fx)
}
export function ball(x, y, z, w, h, d, c, rot = [], fx = 0, mat = 'plain') {
  return mesh(
    new T.SphereGeometry(1, 20, 12).scale(w, h, d),
    x,
    y,
    z,
    c,
    mat,
    rot,
    fx,
  )
}
export function ring(x, y, z, r, t, c, rot = []) {
  return mesh(new T.TorusGeometry(r, t, 6, 36), x, y, z, c, 'plain', rot)
}

export function bake(root = scene) {
  root.updateWorldMatrix(true, true)
  const list = []
  root.traverse((m) => {
    if (m.isMesh && !m.userData.baked && !m.userData.glb) {
      list.push(m)
    }
  })
  for (let m of list) {
    let geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry
    geo.applyMatrix4(
      new T.Matrix4().copy(root.matrixWorld).invert().multiply(m.matrixWorld),
    )
    if (!batches.has(m.material)) batches.set(m.material, [])
    batches.get(m.material).push(geo)
    m.removeFromParent()
  }
  for (let [mat, geos] of batches) {
    const m = new T.Mesh(mergeGeometries(geos), mat)
    m.userData.baked = true
    m.castShadow = true
    m.receiveShadow = true
    root.add(m)
  }
  batches.clear()
}

// Blender GLB hero prop loader with unified house lighting & shadow integration
const gltfLoader = new GLTFLoader()

export function trackLoading(onProgress, onDone) {
  let done = false
  let started = false
  const finish = () => {
    if (done) return
    done = true
    onDone()
  }
  const m = T.DefaultLoadingManager
  m.onStart = (_, loaded, total) => {
    started = true
    if (total > 0) onProgress(loaded / total)
  }
  m.onProgress = (_, loaded, total) => {
    started = true
    if (total > 0) onProgress(loaded / total)
  }
  m.onLoad = finish
  m.onError = () => {}
  return {
    checkEmpty() {
      if (!started) finish()
    },
    forceFinish: finish,
  }
}
export function loadProp(url, x, y, z, ry = 0, host = scene, onReady = null) {
  const anchor = group(x, y, z, ry, host)
  gltfLoader.load(
    url,
    (gltf) => {
      const root = gltf.scene
      root.traverse((obj) => {
        if (obj.isMesh) {
          obj.userData.glb = true
          obj.castShadow = true
          obj.receiveShadow = true
          const mats = Array.isArray(obj.material)
            ? obj.material
            : [obj.material]
          for (const mat of mats) {
            if (mat && mat.isMeshStandardMaterial) {
              patchHouseMaterial(mat, 0)
            }
          }
        }
      })
      anchor.add(root)
      onReady?.(root, anchor)
    },
    undefined,
    (err) => console.error('GLB load failed:', url, err),
  )
  return anchor
}

export function makeTvScreenMaterial() {
  const mat = new T.MeshStandardMaterial({
    color: 0x1c2224,
    map: maps.plain,
    roughness: 0.14,
    metalness: 0.08,
  })
  return patchHouseMaterial(mat, 4)
}

const forward = new T.Vector3()
export function render(swayX = 0, swayY = 0) {
  const p = U.power.value
  const liv = U.living.value
  hemi.intensity = 0.032 + 0.105 * p
  L.living.intensity = p * Math.max(0, liv - 0.28) * 2.55
  L.kitchen.intensity = p * 3.1
  L.bedCeil.intensity = p * 0.35
  L.bedside.intensity = p * 2.5
  L.shrineCeil.intensity = p * 0.25
  L.shrineRed.intensity = p * 2.4
  L.corrW.intensity = p * 2.1
  L.corrE.intensity = p * 1.25
  L.tv.intensity = U.tv.value * 2.4

  const beamOn = U.beam.value > 0
  flashlight.intensity = beamOn ? 10.5 : 0
  renderer.shadowMap.autoUpdate = beamOn
  if (beamOn) {
    flashlight.position.copy(camera.position)
    forward.set(swayX * 0.9, -swayY * 0.9, -1).normalize()
    forward.applyQuaternion(camera.quaternion)
    flashlight.target.position.copy(camera.position).addScaledVector(forward, 5)
    flashlight.target.updateMatrixWorld()
  }

  renderer.render(scene, camera)
}

export function bakeLights() {
  // Cycles lightmaps & AO are pre-baked offline in Blender (assets/baked/*.webp).
  // Trigger one initial shadow map clear for clean startup.
  renderer.shadowMap.needsUpdate = true
}
