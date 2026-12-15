import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { maps, textures } from './textures.js'
export const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(68, 1, 0.035, 35),
  renderer = new T.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  })
document.body.prepend(renderer.domElement)
scene.background = new T.Color(0x070c13)
textures()
export const walls = [],
  targets = [],
  V = (...p) => new T.Vector3(...p)
const oc = document.createElement('canvas')
oc.width = oc.height = 1024
const ctx = oc.getContext('2d')
ctx.fillStyle = 'white'
ctx.fillRect(0, 0, 1024, 1024)
ctx.translate(512, 512)
ctx.scale(64, 64)
export function block(x, z, w, d, solid = true) {
  if (solid) walls.push({ x, z, w, d })
  for (let i = 1; i <= 12; i++) {
    ctx.fillStyle = 'rgba(0,0,0,' + (0.145 - i * 0.01) + ')'
    let b = i * 0.025
    ctx.fillRect(x - w / 2 - b, z - d / 2 - b, w + 2 * b, d + 2 * b)
  }
}
export function target(id, label, x, y, z, r = 0.27, range = 2) {
  targets.push({ id, label, pos: V(x, y, z), r, range })
}
const lamp = new T.PerspectiveCamera(62, 1, 0.06, 14),
  rt = new T.WebGLRenderTarget(768, 768)
rt.depthTexture = new T.DepthTexture(768, 768)
const depth = new T.MeshBasicMaterial({ colorWrite: false })
export const U = {
  baked: { value: null },
  power: { value: 1 },
  living: { value: 0.25 },
  beam: { value: 0 },
  time: { value: 0 },
  shadow: { value: rt.depthTexture },
  matrix: { value: new T.Matrix4() },
  ao: { value: new T.CanvasTexture(oc) },
  figure: { value: 0 },
  tv: { value: 0 },
}
const materials = {},
  batches = new Map()
function material(key, fx) {
  const id = key + fx
  return (materials[id] ??= new T.ShaderMaterial({
    uniforms: { ...U, tex: { value: maps[key] }, mode: { value: fx } },
    vertexShader: `
 attribute vec3 color;varying vec3 p,n,c;varying vec2 v;
 void main(){p=(modelMatrix*vec4(position,1.)).xyz;n=mat3(modelMatrix)*normal;c=color;v=uv;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `
 varying vec3 p,n,c;varying vec2 v;
 uniform sampler2D tex,shadow,ao,baked;uniform float power,living,beam,time,mode,figure,tv;uniform mat4 matrix;
 float sat(float x){return clamp(x,0.,1.);}
 vec3 N,E;float gloss;
 vec3 light(vec3 at,vec3 col,float fall){
 vec3 L=at-p;float q=dot(L,L);L=normalize(L);
 float spec=pow(max(0.,dot(N,normalize(E+L))),24.);
 return col*(.16+.84*max(0.,dot(N,L))+spec*gloss)/(1.+q*fall);}
 void main(){
 N=normalize(n);E=normalize(cameraPosition-p);
 vec3 albedo=texture2D(tex,v).rgb*c;
 float floorAO=texture2D(ao,vec2(.5+p.x/16.,.5-p.z/16.)).r;
 float occ=mix(.34+.66*floorAO,1.,smoothstep(.0,1.2,p.y));
 gloss=mode==2.?1.38:.42;
 vec3 warm=vec3(1.,.735,.476),cold=vec3(.38,.59,.86);
 bool south=p.z>.98,north=p.z<-.98,west=p.x<0.;
 vec3 lux=vec3(.029,.034,.045);
 if(north||south){
 vec3 source=vec3(west?-3.35:3.35,2.54,north?-3.5:3.5);
 float k=north?(west?1.45:.24):(west?living:0.18);
 
 vec3 offset=p-source;
 vec2 uv=vec2(offset.x,-offset.z)/(max(.01,-offset.y)*9.4)+.5;
 float sh=1.;
 if(offset.y<-.34&&min(uv.x,uv.y)>.0&&max(uv.x,uv.y)<1.){
 vec2 base=(uv+vec2(west?0.:1.,north?1.:0.))*.5;
 float ref=10./9.69*(1.+.31/offset.y);
 sh=.29;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)
 sh+=.079*step(ref-.0018,texture2D(baked,base+vec2(float(i),float(j))*.00066).r);
 }
 lux+=power*(light(source,warm*k,.32)*sh+warm*k*.14);
 lux+=light(vec3(west?-3.:3.,1.9,north?-6.1:6.1),cold*.42,.52);
 if(north&&!west)lux+=power*light(vec3(5.47,1.27,-4.99),warm*2.25,1.35);
 if(south&&!west){
 for(int i=0;i<2;i++)lux+=power*light(vec3(3.21+float(i)*1.76,1.52,1.85),vec3(1.6,.225,.105),1.8);
 }
 if(south&&west)lux+=tv*light(vec3(-4.,1.2,2.12),cold*1.3,1.7);
 if(abs(p.z)<2.6)lux+=power*light(vec3(west?-2.:2.,2.2,0.),warm*.63,.42);
 }else{
 lux+=power*(warm*.088+light(vec3(-1.35,2.46,0.),warm*1.38,.46)+light(vec3(3.8,2.46,0.),warm*.65,.56));
 lux+=light(vec3(-5.85,1.85,0.),cold*.51,.42);
 if(p.z>.8){
 vec2 a=p.xy-vec2(.48+sin(time*1.8)*.055,1.56);
 float mask=min(length(a-vec2(0.,.32))-.144,length(vec2(a.x,max(0.,a.y+.23)*.67))-.295);
 lux*=1.-figure*.83*(1.-smoothstep(-.09,.14,mask));}
 }
 if(p.z>6.1)lux=vec3(.21,.31,.46);
 if(beam>0.){
 vec4 sc=matrix*vec4(p,1.);vec3 q=sc.xyz/sc.w*.5+.5;float r=length(q.xy-.5);
 if(sc.w>0.&&r<.5&&q.z<1.){
 float vis=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)vis+=step(q.z-.00032,texture2D(shadow,q.xy+vec2(float(i),float(j))/768.).r);
 float cone=(1.-smoothstep(.14,.49,r))*(1.+.08*sin(r*59.));
 lux+=beam*light(cameraPosition,vec3(1.55,1.42,1.2),.102)*cone*(.13+.87*vis/9.);}}
 vec3 col=albedo*lux*occ;
 if(mode==1.)col+=power*albedo*(.39+.72*pow(max(0.,dot(N,E)),3.));
 if(mode==3.)col+=albedo*.44;
 if(mode==4.)col+=tv*texture2D(tex,v*3.+time*13.).rgb;
 if(mode==5.)col+=albedo*power*living;
 if(mode==1.||mode==5.)col*=1.+.43*max(0.,dot(N,E));
 col=col/(.89+col*.28);
 gl_FragColor=vec4(mix(col,vec3(.014,.018,.026),smoothstep(4.,19.,distance(cameraPosition,p))*.74),1.);
 }`,
  }))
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
  let a = geo.attributes,
    arr = new Float32Array(a.position.count * 3),
    rgb = new T.Color(color).convertLinearToSRGB()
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
    if (m.isMesh && !m.userData.baked) {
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
    root.add(m)
  }
  batches.clear()
}
export function render(swayX = 0, swayY = 0) {
  if (U.beam.value) {
    lamp.position.copy(camera.position)
    lamp.quaternion.copy(camera.quaternion)
    lamp.rotateY(swayX)
    lamp.rotateX(swayY)
    lamp.updateMatrixWorld()
    U.matrix.value.multiplyMatrices(
      lamp.projectionMatrix,
      lamp.matrixWorldInverse,
    )
    renderer.setRenderTarget(rt)
    scene.overrideMaterial = depth
    renderer.render(scene, lamp)
    scene.overrideMaterial = null
    renderer.setRenderTarget(null)
  }
  renderer.render(scene, camera)
}

export function bakeLights() {
  const atlas = new T.WebGLRenderTarget(2048, 2048)
  atlas.depthTexture = new T.DepthTexture(2048, 2048)
  const l = new T.PerspectiveCamera(
    (2 * Math.atan(4.7) * 180) / Math.PI,
    1,
    0.31,
    10,
  )
  l.rotation.x = -Math.PI / 2
  scene.overrideMaterial = depth
  renderer.setRenderTarget(atlas)
  renderer.clear()
  renderer.autoClear = false
  for (let x of [-1, 1])
    for (let z of [-1, 1]) {
      l.position.set(x * 3.35, 2.54, z * 3.5)
      atlas.viewport.set(x > 0 ? 1024 : 0, z < 0 ? 1024 : 0, 1024, 1024)
      renderer.setRenderTarget(atlas)
      renderer.render(scene, l)
    }
  renderer.autoClear = true
  scene.overrideMaterial = null
  renderer.setRenderTarget(null)
  U.baked.value = atlas.depthTexture
}
