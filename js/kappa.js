// 河童: 素体（緑の肌）＋自作の頭＋甲羅＋腰のタオル。姿勢の一覧と、反応の動きの重ね方。
import * as THREE from 'three'
import { loadBody, makeRig, buildPose, hideHead } from './rig.js?v=5'
import { makeHead } from './face.js?v=5'

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1)

// 肌: 元の絵の明るさだけを使い、河童の緑に塗り替える
function kappaSkin(mat) {
  mat.roughness = 0.5
  mat.metalness = 0
  mat.userData.red = { value: 0 }
  mat.userData.tense = { value: 0 }
  mat.onBeforeCompile = sh => {
    sh.uniforms.uRed = mat.userData.red
    sh.fragmentShader = 'uniform float uRed;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
      #ifdef USE_MAP
        vec4 tx = texture2D( map, vMapUv );
        float lum = dot(tx.rgb, vec3(0.299, 0.587, 0.114));
        float sat = max(tx.r, max(tx.g, tx.b)) - min(tx.r, min(tx.g, tx.b));
        float l = smoothstep(0.08, 0.55, lum);
        vec3 dark = vec3(0.085, 0.16, 0.05);
        vec3 lite = vec3(0.36, 0.52, 0.16);
        vec3 kap = mix(dark, lite, l);
        // 腹側の少し黄色い所（明るい所を黄みに）
        kap = mix(kap, vec3(0.55, 0.58, 0.22), smoothstep(0.42, 0.7, lum) * 0.35);
        // 元の下着（色の薄い暗い所）は濃い藍の布に
        float cloth = (1.0 - smoothstep(0.03, 0.12, sat)) * (1.0 - smoothstep(0.1, 0.3, lum));
        kap = mix(kap, vec3(0.05, 0.06, 0.09), cloth);
        kap = mix(kap, vec3(0.62, 0.12, 0.06), uRed * 0.7 * (1.0 - cloth));
        diffuseColor.rgb *= kap;
      #endif
    `)
  }
  mat.needsUpdate = true
}

// 甲羅の模様（六角の甲板）
function shellTex() {
  const c = document.createElement('canvas'); c.width = c.height = 512
  const x = c.getContext('2d')
  const g = x.createRadialGradient(256, 256, 30, 256, 256, 300)
  g.addColorStop(0, '#5d5a2a'); g.addColorStop(0.6, '#45461f'); g.addColorStop(1, '#2c3115')
  x.fillStyle = g; x.fillRect(0, 0, 512, 512)
  // 甲板の目地
  x.strokeStyle = 'rgba(20,22,8,.85)'; x.lineWidth = 9; x.lineJoin = 'round'
  const hex = (cx, cy, r) => { x.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; x.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)) } x.closePath(); x.stroke() }
  const r = 70
  for (let row = -3; row <= 3; row++) for (let col = -3; col <= 3; col++) {
    const cx = 256 + col * r * 1.73 + (row % 2 ? r * 0.865 : 0), cy = 256 + row * r * 1.5
    hex(cx, cy, r * 0.98)
    // 甲板の中の年輪
    x.save(); x.strokeStyle = 'rgba(255,240,170,.08)'; x.lineWidth = 3
    for (let k = 1; k < 4; k++) hex(cx, cy, r * 0.98 * (1 - k * 0.2))
    x.restore()
  }
  // 細かい傷
  for (let i = 0; i < 1400; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,240,200'},${Math.random() * 0.08})`; x.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 3, 1) }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}

function makeShell(w, h, d) {
  // 背中に沿う楕円の殻。縁は少し反り返る
  const g = new THREE.SphereGeometry(1, 56, 36, 0, Math.PI * 2, 0, Math.PI * 0.5)
  const a = g.attributes.position, v = V(0, 0, 0)
  for (let i = 0; i < a.count; i++) {
    v.fromBufferAttribute(a, i)
    const rim = 1 - v.y // 0=てっぺん 1=縁
    let y = v.y
    y += 0.12 * Math.pow(rim, 6) // 縁の反り
    // 縁のギザギザ（甲板の端）
    const ang = Math.atan2(v.z, v.x)
    const notch = 1 + 0.035 * Math.pow(rim, 8) * Math.cos(ang * 11)
    a.setXYZ(i, v.x * w * notch, y * d, v.z * h * notch)
  }
  g.computeVertexNormals()
  const mat = new THREE.MeshStandardMaterial({ map: shellTex(), roughness: 0.42, metalness: 0.05, side: THREE.DoubleSide })
  const shell = new THREE.Mesh(g, mat)
  // 縁取り（明るい輪）
  const rimG = new THREE.TorusGeometry(1, 0.045, 10, 64)
  rimG.rotateX(Math.PI / 2)
  const rp = rimG.attributes.position
  for (let i = 0; i < rp.count; i++) { v.fromBufferAttribute(rp, i); rp.setXYZ(i, v.x * w, v.y * d + d * 0.11, v.z * h) }
  rimG.computeVertexNormals()
  const rimM = new THREE.Mesh(rimG, new THREE.MeshStandardMaterial({ color: '#8c8248', roughness: 0.5 }))
  rimM.name = 'shellRim'
  shell.add(rimM)
  shell.name = 'shell'
  return shell
}

export async function makeKappa(onProgress) {
  const { scene, mesh } = await loadBody('models/kappa_body.gltf?v=5', onProgress)
  const root = new THREE.Group(); root.name = 'kappaRoot'
  // 素体は 1.85m ほど。河童は小柄（1.45m）
  const S = 0.8
  scene.scale.setScalar(S)
  root.add(scene)
  mesh.frustumCulled = false
  mesh.castShadow = true; mesh.receiveShadow = true
  kappaSkin(mesh.material)
  const hh = hideHead(mesh, ['Head'])
  const rig = makeRig(root, mesh)
  const B = rig.bones

  // 頭: Head の骨に付ける。キャラの空間で上向き・前向きになるよう合わせる
  root.updateMatrixWorld(true)
  const head = makeHead({ R: 0.14 })
  const hp = rig.posOf('Head')
  const headC = hp.clone().add(V(0, 0.11, 0.025))
  const headWorld = new THREE.Matrix4().compose(headC, new THREE.Quaternion(), V(1, 1, 1))
  root.updateMatrixWorld(true)
  B.Head.updateWorldMatrix(true, false)
  const inv = new THREE.Matrix4().copy(B.Head.matrixWorld).invert()
  const loc = inv.multiply(root.matrixWorld).multiply(headWorld)
  loc.decompose(head.position, head.quaternion, head.scale)
  B.Head.add(head)

  // 甲羅: 背骨の上（spine_02）
  const sp2 = rig.posOf('spine_02'), sp3 = rig.posOf('spine_03'), pel = rig.posOf('pelvis')
  const shell = makeShell(0.215, 0.31, 0.15)
  // 甲羅の上（殻の y）をキャラの後ろ（-Z）へ向ける
  const sq = new THREE.Quaternion().setFromUnitVectors(Y, V(0, 0, -1))
  const sc = sp2.clone().add(sp3).multiplyScalar(0.5).add(V(0, -0.04, -0.07))
  const shellWorld = new THREE.Matrix4().compose(sc, sq, V(1, 1, 1))
  B.spine_02.updateWorldMatrix(true, false)
  const inv2 = new THREE.Matrix4().copy(B.spine_02.matrixWorld).invert()
  inv2.multiply(root.matrixWorld).multiply(shellWorld).decompose(shell.position, shell.quaternion, shell.scale)
  B.spine_02.add(shell)

  // 腰のタオル（白い布の帯）
  const towelG = new THREE.CylinderGeometry(0.185, 0.215, 0.22, 40, 6, true)
  const tp = towelG.attributes.position, v = V(0, 0, 0)
  for (let i = 0; i < tp.count; i++) { v.fromBufferAttribute(tp, i); const a = Math.atan2(v.x, v.z); tp.setXYZ(i, v.x * (1 + 0.04 * Math.sin(a * 9 + v.y * 20)), v.y, v.z * 0.78 * (1 + 0.04 * Math.sin(a * 9 + v.y * 20))) }
  towelG.computeVertexNormals()
  const towelTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#f2efe6'; x.fillRect(0, 0, 256, 128); for (let i = 0; i < 128; i += 3) { x.fillStyle = `rgba(0,0,0,${0.02 + 0.03 * Math.random()})`; x.fillRect(0, i, 256, 1) } x.fillStyle = '#5c7fa8'; x.fillRect(0, 112, 256, 8); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.x = 3; return t })()
  const towel = new THREE.Mesh(towelG, new THREE.MeshStandardMaterial({ map: towelTex, roughness: 0.95, side: THREE.DoubleSide }))
  towel.name = 'towel'
  const tw = pel.clone().add(V(0, -0.01, 0.005))
  B.pelvis.updateWorldMatrix(true, false)
  const inv3 = new THREE.Matrix4().copy(B.pelvis.matrixWorld).invert()
  inv3.multiply(root.matrixWorld).multiply(new THREE.Matrix4().makeTranslation(tw.x, tw.y, tw.z)).decompose(towel.position, towel.quaternion, towel.scale)
  B.pelvis.add(towel)

  for (const o of [shell, towel]) o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true } })
  head.traverse(m => { if (m.isMesh) m.castShadow = true })

  const kap = { root, rig, mesh, head, shell, towel, S, hh }
  kap.poses = makePoses(rig)
  return kap
}

// ---------------------------------------------------------------- 姿勢
// 軸はキャラの空間: X=キャラの左, Y=上, Z=前
export function makePoses(rig, o = {}) {
  const P = {}
  const arms = (a, el = 12) => [['upperarm_l', Z, -a], ['upperarm_r', Z, a], ['lowerarm_l', Y, el], ['lowerarm_r', Y, -el]]
  P.stand = buildPose(rig, [...arms(66)])
  // うつ伏せ: 腕は体の横・手のひら上・顔を横（キャラの右＝-X 側）へ向けて頬をつける・つま先を伸ばす
  P.prone = buildPose(rig, [
    ...arms(80, 6),
    ['upperarm_l', Y, -12], ['upperarm_r', Y, 12],
    ...(o.noHead ? [] : [['neck_01', Y, 40], ['Head', Y, 46], ['Head', Z, -8]]),
    ['foot_l', X, 82], ['foot_r', X, 82],
    ['thigh_l', Z, -4], ['thigh_r', Z, 4],
  ])
  // 仰向け: 腕は体の横・顔は上・足先は少し外
  P.supine = buildPose(rig, [
    ...arms(78, 10),
    ...(o.noHead ? [] : [['Head', X, -6]]),
    ['thigh_l', Y, 8], ['thigh_r', Y, -8], ['foot_l', X, 20], ['foot_r', X, 20],
  ])
  // ベッドの端に座る
  P.sit = buildPose(rig, [
    ...arms(70, 30),
    ['thigh_l', X, -88], ['thigh_r', X, -88], ['calf_l', X, 92], ['calf_r', X, 92],
    ['spine_01', X, 8],
  ])
  // お皿を両手で押さえる（立ち）
  P.guard = buildPose(rig, [
    ['upperarm_l', Z, 78], ['upperarm_r', Z, -78], ['upperarm_l', Y, 42], ['upperarm_r', Y, -42],
    ['lowerarm_l', Z, 62], ['lowerarm_r', Z, -62], ['hand_l', Z, 35], ['hand_r', Z, -35],
    ['spine_03', X, 6],
  ])
  // ベッドの上で正座して、お皿を押さえる
  P.kneelGuard = buildPose(rig, [
    ['thigh_l', X, -84], ['thigh_r', X, -84], ['thigh_l', Z, -8], ['thigh_r', Z, 8], ['calf_l', X, 165], ['calf_r', X, 165], ['foot_l', X, 40], ['foot_r', X, 40],
    ['upperarm_l', Z, 78], ['upperarm_r', Z, -78], ['upperarm_l', Y, 42], ['upperarm_r', Y, -42],
    ['lowerarm_l', Z, 62], ['lowerarm_r', Z, -62], ['hand_l', Z, 35], ['hand_r', Z, -35],
    ['spine_01', X, -6],
  ])
  return P
}

// 寝る・立つの置き場所（キャラの根元の位置と向き）。BED は world.js の寸法
export function rootFor(name, BED) {
  const q = new THREE.Quaternion(), p = new THREE.Vector3()
  if (name === 'prone') { q.setFromAxisAngle(X, Math.PI / 2); p.set(0, BED.top + 0.14, -0.62) }
  else if (name === 'supine') { q.setFromAxisAngle(X, -Math.PI / 2).premultiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.PI)); p.set(0, BED.top + 0.27, -0.62) }
  else if (name === 'kneelGuard') { q.setFromAxisAngle(Y, 0); p.set(0, BED.top - 0.68, 0.12) }
  else if (name === 'sit') { q.setFromAxisAngle(Y, Math.PI / 2); p.set(0.18, BED.top - 0.62, 0.05) }
  else { p.set(0, 0, 0) }
  return { q, p }
}
