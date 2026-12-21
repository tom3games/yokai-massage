// 妖怪たちのマッサージ屋さん（河童）: 本体
import * as THREE from 'three'
import { setupLook, useRoomEnvironment } from '../look.js?v=6'
import { makeKappa, rootFor } from './kappa.js?v=6'
import { makeRokuro, makeNopperabo } from './bodies.js?v=6'
import { applyFace, NEUTRAL } from './face.js?v=6'
import { makeWorld, BED } from './world.js?v=6'
import { makeBrain } from './brain.js?v=6'

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1)
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
const lerp = (a, b, t) => a + (b - a) * t
const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
const $ = s => document.querySelector(s)
const isTouch = matchMedia('(pointer:coarse)').matches
const qs = new URLSearchParams(location.search)
let PROFILE = window.YOKAI.kappa
const IDS = ['kappa', 'rokuro', 'nopperabo']
const FORCE = IDS.includes(qs.get('yokai')) ? qs.get('yokai') : null

// ---------------------------------------------------------------- 言語
const LANGS = ['ja', 'en', 'ko']
let lang = (() => { try { return localStorage.getItem('ym_lang') } catch (e) { return null } })() || (/^ja/.test(navigator.language || 'ja') ? 'ja' : /^ko/.test(navigator.language || '') ? 'ko' : 'en')
if (LANGS.includes(qs.get('lang'))) lang = qs.get('lang')
if (!LANGS.includes(lang)) lang = 'ja'
const T = () => window.TXT[lang] || window.TXT.ja

// ---------------------------------------------------------------- 描画の土台
const canvas = $('#c')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
const DPR = Math.min(window.devicePixelRatio || 1, isTouch ? 2 : 2)
renderer.setPixelRatio(DPR)
const scene = new THREE.Scene()
// 夜の妖怪の世界: 周りは闇、施術台だけを灯りが照らす。外からは青い月明かり
scene.background = new THREE.Color('#07080d')
scene.fog = new THREE.Fog('#07080d', 3.2, 8.5)
const look = setupLook(renderer, scene, { exposure: 0.95, sky: 0x6f86b8, ground: 0x120c08, hemi: 0.13, sun: 0.38, sunColor: 0x9db8ff, sunPos: [-1.2, 3.2, -3.4], fill: 0.06, fillPos: [-2.5, 2, -1.5] })
// ベッドの真上の吊り灯（施術台を照らす主の光）
const spot = new THREE.SpotLight('#ffc98a', 30, 6, 0.42, 0.85, 1.6)
spot.position.set(0.15, 2.7, 0.05); spot.target.position.set(0, 0.7, -0.05)
spot.castShadow = true; spot.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048); spot.shadow.bias = -0.0004; spot.shadow.normalBias = 0.02; spot.shadow.radius = 4
scene.add(spot, spot.target)
useRoomEnvironment(renderer, scene, 0.12)
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap

const world = makeWorld(scene)
const cam = new THREE.PerspectiveCamera(40, 1, 0.05, 30)
const faceCam = new THREE.PerspectiveCamera(30, 1, 0.02, 6)
scene.add(cam, faceCam)
// 顔ワイプ用の明かり（顔カメラについて回る弱い正面光。表情を読みやすく）
const faceLight = new THREE.PointLight('#fff1dc', 0.0, 1.2, 2)
scene.add(faceLight)

// ---------------------------------------------------------------- 状態
const G = {
  mode: 'loading', // loading → title → intro → play → ending → result
  t: 0, playT: 0, timeLeft: PROFILE.time, cur: 'kappa',
  pose: 'stand', kap: null, brain: null,
  ex: NEUTRAL(), exT: NEUTRAL(),
  seq: null, // 演出の台本
  shake: 0, react: [], holdZone: null, holdT: 0, holdOn: false,
  muted: false, paused: false, wipeZoom: 0,
}
window.G = G

// ---------------------------------------------------------------- 音
const SND = {
  pat: ['snd/pat1.mp3', 'snd/pat2.mp3', 'snd/pat3.mp3', 'snd/pat4.mp3'],
  wet: ['snd/wet1.mp3', 'snd/wet2.mp3', 'snd/wet3.mp3', 'snd/wet4.mp3'],
  rub: ['snd/rub1.mp3', 'snd/rub2.mp3', 'snd/rub3.mp3'],
  knock: ['snd/knock1.mp3', 'snd/knock2.mp3', 'snd/knock3.mp3'],
  creak: ['snd/creak1.mp3', 'snd/creak2.mp3', 'snd/creak3.mp3'],
  splash: ['snd/splash1.mp3', 'snd/splash2.mp3', 'snd/splash3.mp3', 'snd/splash4.mp3'],
  bub: ['snd/bub1.mp3', 'snd/bub2.mp3', 'snd/bub3.mp3'],
  step: ['snd/step1.mp3', 'snd/step2.mp3', 'snd/step3.mp3'],
  taiko: 'snd/taiko.mp3', gong: 'snd/gong.mp3', coin: 'snd/coin.mp3', chime: 'snd/chime.mp3',
  jgood: 'snd/jgood.mp3', jbad: 'snd/jbad.mp3',
}
const VO = {}
for (const [k, v] of Object.entries(window.VOICE)) VO['v_' + k] = v.ja.map((_, i) => `voice/${k}_${i}.mp3`)
window.Snd.def({ ...SND, ...VO })
let lastVoice = -9, voiceBusyUntil = 0
function voice(k, o = {}) {
  const now = G.t
  if (!o.force && now < voiceBusyUntil) return
  if (!o.force && now - lastVoice < (o.gap ?? 1.1)) return
  lastVoice = now
  voiceBusyUntil = now + (o.hold ?? 0.6)
  window.Snd.play('v_' + (PROFILE.voice || '') + k, { vol: o.vol ?? 1, jitter: o.jitter ?? 0.03 })
}
const sfx = (k, o = {}) => window.Snd.play(k, { vol: o.vol ?? 0.7, rate: o.rate, jitter: o.jitter ?? 0.07 })

// ---------------------------------------------------------------- 画面の大きさ
const wipeEl = $('#wipe')
let W = 1, H = 1
function resize() {
  W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight
  renderer.setSize(W, H, false)
  cam.aspect = W / H
  cam.fov = W / H < 0.6 ? 44 : 38
  cam.updateProjectionMatrix()
}
resize()
addEventListener('resize', resize)
if (window.visualViewport) visualViewport.addEventListener('resize', resize)

// 主カメラ: 頭の側の斜め上から、ベッド全体を見下ろす
const CAMS = {
  title: { p: V(1.75, 1.6, 3.1), t: V(-0.1, 1.05, -0.2) },
  play: { p: V(0.05, 3.05, 1.95), t: V(-0.17, 0.62, -0.12) },
  playWide: { p: V(0.6, 2.5, 2.4), t: V(0, 0.66, -0.3) },
  exit: { p: V(1.4, 1.9, 2.4), t: V(-0.6, 0.9, -0.9) },
}
const camNow = { p: CAMS.title.p.clone(), t: CAMS.title.t.clone() }
let camGoal = CAMS.title
const exitGoal = { p: V(0, 0, 0), t: V(0, 0, 0) }
function updateCam(dt) {
  if (G.camOv) { cam.position.copy(G.camOv.p); cam.lookAt(G.camOv.t); return }
  let goal = camGoal === CAMS.play && W / H > 0.62 ? CAMS.playWide : camGoal
  if (camGoal === CAMS.exit && K) {
    // 帰っていく河童を追う（斜め後ろの高め）
    const kp = K.root.position
    exitGoal.t.set(kp.x * 0.7, 0.85, kp.z * 0.7)
    exitGoal.p.set(kp.x * 0.5 + 1.5, 1.85, kp.z * 0.5 + 2.1)
    goal = exitGoal
  }
  const k = 1 - Math.exp(-dt * 2.2)
  camNow.p.lerp(goal.p, k); camNow.t.lerp(goal.t, k)
  cam.position.copy(camNow.p)
  if (G.shake > 0) {
    const s = G.shake * 0.05
    cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s; cam.position.z += (Math.random() - 0.5) * s
    G.shake = Math.max(0, G.shake - dt * 1.6)
  }
  cam.lookAt(camNow.t)
}

// ---------------------------------------------------------------- 客（河童・ろくろ首・のっぺらぼう）
let K = null
const MAKERS = { kappa: makeKappa, rokuro: makeRokuro, nopperabo: makeNopperabo }
const BODIES = {}, LOADING = {}
function loadYokai(id, onP) {
  return LOADING[id] || (LOADING[id] = MAKERS[id](onP).then(k => {
    BODIES[id] = k
    k.root.visible = false
    for (const o of k.extra || []) o.visible = false
    scene.add(k.root)
    for (const o of k.extra || []) scene.add(o)
    return k
  }))
}
function showK(v) { K.root.visible = v; for (const o of K.extra || []) o.visible = v }
const lastGuest = () => { try { return localStorage.getItem('ym_last') } catch (e) { return null } }
function pickNext(prev) {
  if (FORCE) return FORCE
  const c = IDS.filter(i => i !== prev)
  return c[Math.floor(Math.random() * c.length)]
}
function useYokai(id) {
  const k = BODIES[id]
  if (K && K !== k) showK(false)
  K = k; G.kap = k; G.cur = id; PROFILE = window.YOKAI[id]
  hitTargets = k.hit || [k.mesh, k.head, k.shell, k.towel]
  const P = k.head.userData.parts
  const anchor = P.beakU || P.bubbleAnchor
  bubble.removeFromParent()
  if (anchor) { anchor.add(bubble); bubble.position.set(P.beakU ? 0.03 : 0, 0, P.beakU ? k.head.userData.R * 0.5 : 0.005) }
  if (k.st) { k.st.stretch = 0; k.st.script = null; k.st.init = false; k.st.hinit = false; k.st.wob = 0; k.st.t = 0; k.st.flipAt = 12 }
  K.rig.apply(K.poses.stand)
  const t = T()
  G.ex = NEUTRAL()
  if (k.kind === 'nopperabo') G.ex.reveal = 0
  setTexts()
}
const anim = {
  from: null, to: null, f: 0, dur: 1, // 姿勢の混ぜ
  rootFrom: { p: V(0, 0, 0), q: new THREE.Quaternion() }, rootTo: { p: V(0, 0, 0), q: new THREE.Quaternion() },
  roll: null, // 寝返り
  walk: null, // 歩き { path:[V], i, speed }
  extra: [], // 重ねる回転 [{bone, axis, deg}]
}
function setPose(name, dur = 0.8, rootOverride) {
  anim.from = K.rig.snap()
  anim.to = K.poses[name]
  anim.f = 0; anim.dur = dur
  anim.rootFrom.p.copy(K.root.position); anim.rootFrom.q.copy(K.root.quaternion)
  const r = rootOverride || rootFor(name, BED)
  anim.rootTo.p.copy(r.p); anim.rootTo.q.copy(r.q)
  G.pose = name
}

// 反応の動き: 時間で消える重ね（骨・軸・角度・長さ・形）
function react(bone, axis, deg, dur = 0.5, shape = 'bump', delay = 0) { G.react.push({ bone, axis, deg, dur, shape, t: -delay }) }
function shapeOf(s, u) {
  if (s === 'bump') return Math.sin(Math.PI * u) // 0→1→0
  if (s === 'jerk') return u < 0.15 ? u / 0.15 : Math.exp(-(u - 0.15) * 6) // 一瞬で動いて戻る
  if (s === 'shake') return Math.sin(u * Math.PI * 10) * (1 - u)
  if (s === 'hold') return u < 0.1 ? u / 0.1 : u > 0.85 ? (1 - u) / 0.15 : 1
  return 0
}

// 体の向き（キャラの空間の軸）は寝ていても同じ。寝た時の「上」はキャラの後ろ（-Z）
function onTouchReact(kind, zone, side) {
  const s = side === 'l' ? 1 : side === 'r' ? -1 : 0
  if (kind === 'good') {
    react('spine_02', X, 2.5, 0.5, 'bump')
    react(s >= 0 ? 'clavicle_l' : 'clavicle_r', Z, s >= 0 ? -5 : 5, 0.8, 'bump')
  } else if (kind === 'great') {
    // ビクッ
    react('spine_03', X, -6, 0.45, 'jerk'); react('neck_01', X, -7, 0.5, 'jerk')
    react('calf_l', X, -18, 0.6, 'jerk', 0.05); react('calf_r', X, -14, 0.6, 'jerk', 0.1)
    react('foot_l', X, -20, 0.7, 'bump'); react('foot_r', X, -20, 0.7, 'bump')
  } else if (kind === 'press') {
    react('spine_02', X, 4, 0.9, 'bump'); react('spine_01', X, 3, 0.9, 'bump')
  } else if (kind === 'pain') {
    react('spine_03', X, -12, 0.6, 'jerk'); react('neck_01', X, -14, 0.7, 'jerk')
    react('upperarm_l', Z, 14, 0.6, 'jerk'); react('upperarm_r', Z, -14, 0.6, 'jerk')
    react('thigh_l', X, -10, 0.5, 'jerk'); react('calf_l', X, -40, 0.6, 'jerk')
    G.shake = Math.max(G.shake, 0.25)
  } else if (kind === 'tickle') {
    react('calf_l', X, -45, 0.55, 'jerk'); react('calf_r', X, -30, 0.7, 'jerk', 0.12)
    react('spine_02', Y, 10, 0.9, 'shake'); react('spine_01', Y, -8, 0.9, 'shake')
    react('foot_l', X, -30, 0.5, 'jerk'); react('foot_r', X, -30, 0.5, 'jerk', 0.1)
  } else if (kind === 'bad') {
    react('spine_03', Y, s ? -s * 8 : 6, 0.7, 'jerk'); react('neck_01', X, -8, 0.8, 'bump')
  } else if (kind === 'hard') {
    react('spine_02', X, 1.5, 0.25, 'jerk')
  }
}

// ---------------------------------------------------------------- 表情
// 脳の状態 → 表情の目標。妖怪ごとの癖: 河童は痛くても目をぎゅっと閉じる（目を閉じた＝気持ちいい、ではない）
let blinkT = 2, blinkV = 0, lookT = 0, lookGoal = { x: 0, y: 0 }
function faceTarget(dt) {
  const B = G.brain, e = NEUTRAL()
  if (K.kind === 'nopperabo') { e.reveal = 0; return e }
  if (!B) {
    e.lidU = 0.15; e.smile = 0.15
    return e
  }
  const c = B.comfort, d = B.discomfort, tk = B.tickle, pn = B.pain, an = B.anger, sl = B.sleep
  // 気持ちいい
  e.lidU = 0.18 + 0.6 * c; e.lidL = 0.05 + 0.45 * c; e.smile = c * 1.1; e.blush = clamp((c - 0.25) * 1.6); e.glow = clamp((c - 0.35) * 1.8)
  if (c > 0.7) { e.lidU = 1; e.lidL = 1; e.mouth = 0.2 + 0.1 * Math.sin(G.t * 1.3); e.browAng = 0.35 }
  // 眠気
  if (sl > 0.4 && !B.asleep) { e.lidU = Math.max(e.lidU, 0.6 + 0.35 * sl); e.browY = 0.2 }
  if (B.asleep) { e.lidU = 1; e.lidL = 1; e.mouth = 0.12 + 0.06 * Math.sin(G.t * 1.6); e.smile = 0.4; e.browAng = 0.1; e.glow = 0.5 + 0.2 * Math.sin(G.t * 1.6) }
  // 不快
  if (d > 0.05) { e.browAng = lerp(e.browAng, -0.45, clamp(d * 2)); e.browY = lerp(e.browY, -0.35, clamp(d * 2)); e.wrinkle = clamp(d * 1.6); e.smile *= 1 - clamp(d * 2); e.blush *= 1 - clamp(d * 2); e.lidU = lerp(e.lidU, 0.42, clamp(d * 2)); e.lidL = lerp(e.lidL, 0.25, clamp(d * 2)) }
  // くすぐったい
  if (tk > 0.05) { const k = clamp(tk * 1.5); e.lidU = lerp(e.lidU, 0.72, k); e.lidL = lerp(e.lidL, 0.62, k); e.browAng = lerp(e.browAng, 0.85, k); e.browY = lerp(e.browY, 0.5, k); e.mouth = lerp(e.mouth, 0.35 + 0.25 * Math.abs(Math.sin(G.t * 14)), k); e.smile = lerp(e.smile, 0.5, k) }
  // 痛い: 目をぎゅっと閉じて眉間にしわ
  if (pn > 0.05) { const k = clamp(pn * 2); e.lidU = lerp(e.lidU, 1, k); e.lidL = lerp(e.lidL, 1, k); e.browAng = lerp(e.browAng, 1, k); e.browY = lerp(e.browY, -0.45, k); e.wrinkle = Math.max(e.wrinkle, k); e.mouth = lerp(e.mouth, 0.25, k); e.smile = 0; e.blush = 0 }
  // 怒り（段階）
  if (an > 0.2) {
    const k = clamp((an - 0.2) / 0.6)
    e.browAng = lerp(e.browAng, -1, k); e.browY = lerp(e.browY, -0.6, k); e.wrinkle = Math.max(e.wrinkle, k); e.red = clamp((an - 0.45) * 1.8)
    e.lidU = lerp(e.lidU, 0.32, k); e.lidL = lerp(e.lidL, 0.28, k); e.smile = 0; e.blush = 0; e.glow = 0; e.pupil = lerp(1, 0.72, k)
    if (B.stage >= 2) { e.lookX = -0.15; e.lookY = 0.1 } // こちらを睨む
    if (B.stage >= 3) e.mouth = 0.25 + 0.2 * Math.abs(Math.sin(G.t * 9))
  }
  // 長押し中: 押す強さで顔がこわばる（離し時の読みどころ）
  if (G.holdOn && G.holdZone && !G.holdZone.forbidden) {
    const h = G.holdT, [g0, g1] = PROFILE.press.good
    if (h > g0 && h < g1) { e.lidU = Math.max(e.lidU, 0.7); e.mouth = Math.max(e.mouth, 0.18); e.browAng = Math.max(e.browAng, 0.3) }
    if (h >= g1) { const k = clamp((h - g1) / (PROFILE.press.pain - g1)); e.browAng = lerp(e.browAng, 1, k); e.wrinkle = Math.max(e.wrinkle, k); e.lidU = lerp(e.lidU, 1, k); e.mouth = lerp(e.mouth, 0.3, k) }
  }
  // 視線: ときどき動く
  lookT -= dt
  if (lookT < 0) { lookT = 1.2 + Math.random() * 2.5; lookGoal = { x: (Math.random() - 0.5) * 0.7, y: (Math.random() - 0.5) * 0.4 } }
  if (e.lookX === 0 && e.lookY === 0 && e.lidU < 0.8) { e.lookX = lookGoal.x; e.lookY = lookGoal.y }
  return e
}
function updateFace(dt) {
  let target = G.seq && G.seq.face ? G.seq.face : faceTarget(dt)
  const k = 1 - Math.exp(-dt * (G.seq && G.seq.snap ? 30 : 9))
  for (const key in G.ex) G.ex[key] = lerp(G.ex[key], target[key] ?? G.ex[key], k)
  // まばたき（目を閉じていない時だけ）
  blinkT -= dt
  if (blinkT < 0) { blinkV = 1; blinkT = 2 + Math.random() * 3.5 }
  blinkV = Math.max(0, blinkV - dt * 9)
  const shown = { ...G.ex }
  if (!(G.seq && G.seq.noBlink)) shown.lidU = Math.max(shown.lidU, Math.sin(blinkV * Math.PI) * 0.95)
  applyFace(K.head, shown, G.t)
  const rm = K.mesh.material.userData.red
  if (rm) rm.value = clamp(G.ex.red)
}

// ---------------------------------------------------------------- 粒（水しぶき・汗・鼻ちょうちん）
const drops = []
const dropMat = new THREE.MeshStandardMaterial({ color: '#9fd6ee', roughness: 0.05, transparent: true, opacity: 0.85 })
const dropGeo = new THREE.SphereGeometry(0.012, 8, 6)
const dropMesh = new THREE.InstancedMesh(dropGeo, dropMat, 220); dropMesh.count = 0; dropMesh.frustumCulled = false
scene.add(dropMesh)
function spray(from, n, speed = 2.2, up = 1.6) {
  for (let i = 0; i < n; i++) {
    if (drops.length > 210) drops.shift()
    const a = Math.random() * Math.PI * 2, r = Math.random()
    drops.push({ p: from.clone(), v: V(Math.cos(a) * speed * r, up * (0.6 + Math.random() * 0.8), Math.sin(a) * speed * r), life: 1.2 + Math.random() * 0.6, s: 0.6 + Math.random() * 1.4 })
  }
}
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = V(1, 1, 1)
function updateDrops(dt) {
  let n = 0
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i]
    d.v.y -= 9.8 * dt; d.p.addScaledVector(d.v, dt); d.life -= dt
    if (d.p.y < 0.01) { d.p.y = 0.01; d.v.set(0, 0, 0) }
    if (d.life <= 0) { drops.splice(i, 1); continue }
  }
  for (const d of drops) { _s.setScalar(d.s * Math.min(1, d.life * 2)); _m4.compose(d.p, _q, _s); dropMesh.setMatrixAt(n++, _m4) }
  dropMesh.count = n; dropMesh.instanceMatrix.needsUpdate = true
}
// 鼻ちょうちん
const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.03, 20, 14), new THREE.MeshStandardMaterial({ color: '#d8f4ff', roughness: 0.02, metalness: 0.1, transparent: true, opacity: 0.5 }))
bubble.visible = false

// ---------------------------------------------------------------- 触った場所 → 部位
const ray = new THREE.Raycaster()
const ndc = new THREE.Vector2()
let hitTargets = []
function domBone(mesh, face) {
  const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight
  const acc = {}
  for (const vi of [face.a, face.b, face.c]) for (let k = 0; k < 4; k++) { const b = si.getComponent(vi, k), w = sw.getComponent(vi, k); acc[b] = (acc[b] || 0) + w }
  let best = -1, bw = -1
  for (const b in acc) if (acc[b] > bw) { bw = acc[b]; best = +b }
  return mesh.skeleton.bones[best].name
}
function zoneAt(cx, cy) {
  ndc.set((cx / W) * 2 - 1, -(cy / H) * 2 + 1)
  ray.setFromCamera(ndc, cam)
  K.mesh.boundingSphere = null
  const hits = ray.intersectObjects(hitTargets, true)
  if (!hits.length) return null
  const h = hits[0], o = h.object
  const local = K.root.worldToLocal(h.point.clone())
  const side = local.x > 0 ? 'l' : 'r'
  let p = o, name = ''
  while (p && p !== K.root && p.parent) { if (['plate', 'hair', 'shell', 'shellRim', 'towel', 'kappaHead', 'humanHead', 'nopHead', 'neckTube'].includes(p.name)) { name = p.name; break } p = p.parent }
  let zone
  if (name === 'plate') zone = 'plate'
  else if (name === 'hair') zone = 'hair'
  else if (name === 'shellRim') zone = 'shellRim'
  else if (name === 'shell') {
    const sl = K.shell.worldToLocal(h.point.clone())
    const r = Math.hypot(sl.x / 0.215, sl.z / 0.31)
    zone = r > 0.72 ? 'shellRim' : 'shell'
  } else if (name === 'towel') zone = 'hip'
  else if (name === 'kappaHead') zone = 'face'
  else if (name === 'humanHead' || name === 'nopHead') {
    // 顔は前の側だけ。後ろ・てっぺんは髪
    const hl = K.head.worldToLocal(h.point.clone())
    zone = hl.z > K.head.userData.R * 0.2 ? 'face' : 'hair'
  } else if (name === 'neckTube') {
    const u = K.neckU(h.point)
    zone = u < 0.34 ? 'neckBase' : u < 0.8 ? 'neckMid' : 'neckTop'
  }
  else if (o === K.mesh) {
    const b = domBone(K.mesh, h.face)
    const prone = G.pose === 'prone'
    if (/^clavicle/.test(b)) zone = 'shoulder_' + side
    else if (/^upperarm/.test(b)) { const sp = K.rig.posOf(b); zone = local.distanceTo(sp) < 0.1 ? 'shoulder_' + side : 'arm' }
    else if (/^lowerarm/.test(b)) zone = 'arm'
    else if (/^(hand|thumb|index|middle|ring|pinky)/.test(b)) zone = 'hand'
    else if (/^neck|^Head/.test(b)) zone = 'neck'
    else if (b === 'spine_03') zone = prone ? (Math.abs(local.x) > 0.11 ? 'shoulder_' + side : 'upperBack') : 'chest'
    else if (b === 'spine_02') zone = prone ? 'back' : 'chest'
    else if (b === 'spine_01') zone = prone ? 'waist' : 'belly'
    else if (b === 'pelvis') zone = prone ? 'waist' : 'belly'
    else if (/^thigh/.test(b)) zone = 'thigh'
    else if (/^calf/.test(b)) zone = 'calf'
    else if (/^(foot|ball)/.test(b)) zone = prone ? 'sole' : 'foot'
    else zone = 'back'
  }
  if (!zone) return null
  return { zone, side, point: h.point.clone(), bone: o === K.mesh ? domBone(K.mesh, h.face) : name }
}

// ---------------------------------------------------------------- 押した印（手の跡の輪）
const ringMat = new THREE.MeshBasicMaterial({ color: '#fff4dc', transparent: true, opacity: 0, depthTest: false })
const ring = new THREE.Mesh(new THREE.RingGeometry(0.035, 0.05, 32), ringMat)
ring.renderOrder = 10
scene.add(ring)
let ringLife = 0
// 長押しの手: 手のひらが肌に沈んで、ゆっくり円を描く（揉んでいる動き）
const palm = new THREE.Group()
{
  const skin = new THREE.MeshStandardMaterial({ color: '#e6b48f', roughness: 0.7, metalness: 0 })
  const pm = new THREE.Mesh(new THREE.SphereGeometry(0.036, 20, 14), skin); pm.scale.set(1, 1.1, 0.42); palm.add(pm)
  for (const [fx, fy, fl] of [[-0.027, 0.04, 0.026], [-0.009, 0.05, 0.03], [0.011, 0.05, 0.029], [0.029, 0.04, 0.024]]) {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0092, fl, 4, 8), skin); f.position.set(fx, fy + fl * 0.4, 0.002); palm.add(f)
  }
  const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.0105, 0.02, 4, 8), skin); th.position.set(-0.044, -0.004, 0.002); th.rotation.z = -0.9; palm.add(th)
}
palm.visible = false; scene.add(palm)
let palmK = 0, palmPt = V(0, 0, 0), kneadT = 0
const _pr = V(0, 0, 0), _pu = V(0, 0, 0), _pc = V(0, 0, 0)
function kneading() { return G.holdOn && G.mode === 'play' && G.holdZone && !G.holdZone.forbidden }
function updateKnead(dt) {
  const on = kneading()
  palmK = clamp(palmK + (on ? dt / 0.18 : -dt / 0.12))
  palm.visible = palmK > 0.01
  if (on && down) palmPt.copy(down.z.point)
  if (palm.visible) {
    const ph = G.t * 4.2 // ゆっくり円を描く
    _pc.copy(cam.position).sub(palmPt).normalize()
    _pr.crossVectors(cam.up, _pc).normalize(); _pu.crossVectors(_pc, _pr).normalize()
    const sink = 0.5 + 0.5 * Math.sin(ph) // 沈む拍子
    const lift = 0.034 * (1 - palmK) + 0.017 - 0.008 * sink * palmK
    palm.position.copy(palmPt).addScaledVector(_pc, lift).addScaledVector(_pr, Math.cos(ph) * 0.013 * palmK).addScaledVector(_pu, Math.sin(ph) * 0.013 * palmK)
    palm.lookAt(cam.position)
    palm.rotateZ(Math.sin(ph) * 0.18)
    palm.scale.setScalar(0.8 + 0.2 * palmK)
  }
  // 押している間だけの小さな揉む音（拍子ごとに1回）
  if (on) {
    kneadT += dt
    if (kneadT > 0.78) { kneadT = 0; sfx('rub', { vol: 0.22, rate: 0.85 + Math.random() * 0.2 }) }
  } else kneadT = 0.5
}
// 押す拍子に体が沈んで揺れる
function kneadBody() {
  if (palmK < 0.01 || G.mode !== 'play' || anim.roll || (G.seq && G.seq.frozen)) return
  const ph = G.t * 4.2, w = Math.sin(ph), c = Math.cos(ph), k = palmK * Math.min(1, 0.4 + G.holdT * 1.2)
  K.rig.rot('spine_01', X, k * (1.3 + 0.9 * w)); K.rig.rot('spine_02', X, k * (1.6 + 1.2 * w)); K.rig.rot('spine_03', X, k * (0.8 + 0.6 * w))
  K.rig.rot('spine_02', Y, k * 1.4 * c); K.rig.rot('spine_01', Z, k * 1.2 * c)
  K.root.position.y -= 0.006 * k * (0.5 + 0.5 * w)
}
function showRing(pt, hold) {
  ring.position.copy(pt); ring.lookAt(cam.position)
  ringLife = 1; ring.userData.hold = hold
}

// ---------------------------------------------------------------- 入力
let down = null
canvas.addEventListener('pointerdown', e => {
  if (G.mode === 'ending' && G.leaving && !G.skipped) { G.skipped = true; anim.walk = null; anim.extra = []; showK(false); wipe(false); G.seq = null; later(0.2, () => showResult(G.brain.result())); return }
  if (G.mode !== 'play' || G.seq) return
  window.Snd.init()
  const z = zoneAt(e.clientX, e.clientY)
  if (!z) return
  down = { z, t0: G.t, id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, neck: G.cur === 'rokuro' && /^neck/.test(z.zone) }
  G.holdZone = PROFILE.zones[z.zone] || {}
  G.holdOn = true; G.holdT = 0
  showRing(z.point, true)
  hintSeen()
  // お皿は触れた瞬間（離すのを待たない）
  if ((PROFILE.zones[z.zone] || {}).forbidden) { release(true) }
})
function release(force) {
  if (!down) return
  let hold = force ? 0 : G.t - down.t0
  let z = down.z
  // 首をなぞった: ゆっくりは普通に揉む扱い、少し速いと乱暴（嫌）、素早いのは pointermove で激怒にしてある
  if (down.neck && !force) {
    const d = Math.hypot(down.lx - down.x, down.ly - down.y)
    if (d > 22) { hold = 0; if (d / Math.max(0.05, G.t - down.t0) > 140) z = { ...z, zone: 'neckRough' } }
  }
  down = null; G.holdOn = false
  doTouch(z, hold)
}
// 首を指で素早く引っ張る（なぞる・はじく）と激怒。ゲーム内の時間で測る
addEventListener('pointermove', e => {
  if (!down || !down.neck || G.mode !== 'play') return
  down.lx = e.clientX; down.ly = e.clientY
  const d = Math.hypot(e.clientX - down.x, e.clientY - down.y)
  if (d > 46 && d / Math.max(0.001, G.t - down.t0) > 520) {
    const z = { zone: 'pull', side: 'l', point: down.z.point }
    down = null; G.holdOn = false
    doTouch(z, 0)
  }
})
addEventListener('pointerup', () => release(false))
addEventListener('pointercancel', () => { down = null; G.holdOn = false })

function doTouch(z, hold) {
  const B = G.brain
  const before = B.events.length
  B.touch(z.zone, hold)
  const evs = B.events.slice(before)
  const press = hold >= 0.35
  // 音: 叩く音は肌の湿り（河童）と手の音を重ねる
  if (z.zone === 'shell') sfx('knock', { vol: 0.8 })
  else if (!(PROFILE.zones[z.zone] || {}).forbidden) { sfx(press ? 'rub' : 'pat', { vol: press ? 0.6 : 0.45 }); sfx('wet', { vol: 0.32 }) }
  if (Math.random() < 0.25) sfx('creak', { vol: 0.25 })
  showRing(z.point, false)
  if (K.st) K.st.wob = Math.max(K.st.wob, 0.25)
  for (const e of evs) handleEvent(e, z, press)
  G.lastTouch = { zone: z.zone, hold, t: G.t }
}

function handleEvent(e, z, press) {
  const s = z.side
  // ろくろ首: 首を揉むと気持ちよさで少し伸びる
  if (K.st && (e.type === 'great' || e.type === 'good') && /^neck(Base|Mid)/.test(z.zone)) { K.st.stretch = Math.min(1, K.st.stretch + (e.type === 'great' ? 0.12 : 0.07)); K.st.wob = 0.8; sfx('creak', { vol: 0.3 }) }
  switch (e.type) {
    case 'plate': forbiddenRage(); break
    case 'great':
      onTouchReact('great', z.zone, s)
      voice(press ? 'press' : 'ahhBig', { gap: 1.4 })
      if (e.knot) sfx('bub', { vol: 0.5 })
      break
    case 'good':
      onTouchReact(press ? 'press' : 'good', z.zone, s)
      if (press) voice('press', { gap: 1.6 })
      else if (Math.random() < 0.35) voice('ahh', { gap: 1.6 })
      break
    case 'pain': onTouchReact('pain', z.zone, s); voice('pain', { force: true }); break
    case 'tickle': onTouchReact('tickle', z.zone, s); voice('tickle', { gap: 0.7 }); break
    case 'bad': onTouchReact('bad', z.zone, s); voice('grumble', { gap: 1.2 }); break
    case 'hard': onTouchReact('hard', z.zone, s); break
    case 'rush': if (Math.random() < 0.3) voice('grumble', { gap: 2 }); break
    case 'wake': voice('wake', { force: true }); onTouchReact('pain', z.zone, s); break
  }
}

// 脳の出来事（時間で起きるもの）
let evSeen = 0
function brainEvents() {
  const B = G.brain
  while (evSeen < B.events.length) {
    const e = B.events[evSeen++]
    if (e.type === 'asleep') { voice('yawn', { force: true }); sleepTalkAt = G.t + 6 + Math.random() * 4 }
    if (e.type === 'anger') {
      if (e.stage === 2) { voice('angry', { force: true }); react('neck_01', X, -14, 2.5, 'hold'); react('Head', Y, -12, 2.5, 'hold') }
      if (e.stage === 3) { voice('angry', { force: true }); G.shake = 0.3; react('spine_03', X, -10, 2.5, 'hold'); react('upperarm_l', Z, 18, 2.5, 'hold'); react('upperarm_r', Z, -18, 2.5, 'hold') }
    }
    if (e.type === 'storm') stormOut()
  }
}
let sleepTalkAt = 1e9

// ---------------------------------------------------------------- 演出の台本（お皿・怒って帰る・普通に帰る）
function plateRage() {
  const B = G.brain
  G.mode = 'rage'
  G.holdOn = false
  hud(false)
  window.Snd.duck(0.02, 9)
  const start = G.t
  const frozen = K.rig.snap()
  const look0 = NEUTRAL(); look0.lidU = 0.12; look0.pupil = 0.8
  G.seq = { face: look0, snap: false, noBlink: true, frozen }
  G.react.length = 0
  const steps = [
    [0.0, () => { G.seq.face = { ...NEUTRAL(), lidU: 0.1, lidL: 0.02, pupil: 0.85 }; sfx('bub', { vol: 0.35, rate: 0.6 }) }],
    // こちら（顔カメラ）をじっと見る。数秒の沈黙
    [0.5, () => { G.seq.face = { ...NEUTRAL(), lidU: 0.22, lidL: 0.12, lookX: 0, lookY: 0, pupil: 0.7, browY: -0.1 }; G.wipeZoom = 0.25 }],
    [1.6, () => { G.seq.face = { ...G.seq.face, browAng: -0.35, wrinkle: 0.4, pupil: 0.62 } }],
    // 突然目を見開く
    [2.4, () => { G.seq.snap = true; G.seq.face = { ...NEUTRAL(), lidU: 0, lidL: 0, pupil: 0.4, browY: 1, red: 0.5 }; sfx('taiko', { vol: 1 }); G.shake = 0.6; G.wipeZoom = 0.45 }],
    [2.75, () => { G.seq.snap = false; G.seq.face = { ...NEUTRAL(), lidU: 0, lidL: 0, pupil: 0.45, browAng: -1, browY: -0.3, wrinkle: 1, red: 1, mouth: 1 }; voice('plate1', { force: true }); burst(T().plateBurst[0]); G.shake = 1; G.seq.frozen = null; setPose('kneelGuard', 0.4); G.seq.body = 'guardLie'; sfx('creak', { vol: 1 }) }],
    [3.2, () => { sprayPlate(40); sfx('splash', { vol: 0.9 }); lens(10) }],
    [3.7, () => { sprayPlate(40); sfx('splash', { vol: 0.9 }) }],
    [4.2, () => { sprayPlate(50); sfx('splash', { vol: 1 }); lens(8); voice('plate2', { force: true }); burst(T().plateBurst[1]); G.shake = 0.9 }],
    [5.6, () => { jumpOff(true) }],
  ]
  G.seq.steps = steps; G.seq.start = start; G.seq.i = 0
}
function poseRoot() { return { p: K.root.position.clone(), q: K.root.quaternion.clone() } }
function sprayPlate(n) {
  const p = V(0, 0, 0); K.head.userData.parts.plate.getWorldPosition(p)
  spray(p, n, 1.4, 2.4)
}
// 怒りが頂点（地雷以外）
function stormOut() {
  if (G.cur !== 'kappa') return G.cur === 'rokuro' ? rokuroRage(true) : nopRage(true)
  G.mode = 'rage'
  hud(false)
  window.Snd.duck(0.05, 6)
  G.react.length = 0
  G.seq = { face: { ...NEUTRAL(), lidU: 0, lidL: 0, pupil: 0.5, browAng: -1, browY: -0.4, wrinkle: 1, red: 1, mouth: 1 }, noBlink: true, start: G.t, i: 0 }
  G.seq.steps = [
    [0.0, () => { sfx('taiko', { vol: 1 }); G.shake = 0.8; voice('gekido', { force: true }); burst(T().rageBurst); sprayPlate(30); sfx('splash') }],
    [1.6, () => { jumpOff(false) }],
  ]
}

function forbiddenRage() { if (G.cur === 'rokuro') rokuroRage(false); else if (G.cur === 'nopperabo') nopRage(false); else plateRage() }

// ---------------------------------------------------------------- ろくろ首の怒り
// 固まる → 顔がこちらを振り向く → 首が異常な長さまで伸びてカメラの近くまで迫る → 画面の外から怒鳴る → 首で威嚇 → 縮んで帰る
const _cd = V(0, 0, 0), _cu = V(0, 0, 0), _cr = V(0, 0, 0), _hp0 = V(0, 0, 0)
function camAxes() { cam.updateMatrixWorld(); cam.getWorldDirection(_cd); _cu.set(0, 1, 0).applyQuaternion(cam.quaternion); _cr.set(1, 0, 0).applyQuaternion(cam.quaternion) }
function rokuroRage(short) {
  G.mode = 'rage'; G.holdOn = false; hud(false)
  window.Snd.duck(0.02, 10)
  G.react.length = 0
  const skip = short ? 1.7 : 0
  const faceA = { ...NEUTRAL(), lidU: 0.1, lidL: 0.02, pupil: 0.85 }
  const faceB = { ...NEUTRAL(), lidU: 0, lidL: 0, pupil: 0.5, browY: 0.6, browAng: -0.4, red: 0.3 }
  const faceC = { ...NEUTRAL(), lidU: 0, lidL: 0, pupil: 0.4, browAng: -1, browY: -0.2, wrinkle: 1, red: 0.85, mouth: 0.35 }
  const faceD = { ...faceC, red: 1, mouth: 1 }
  G.seq = { face: short ? faceC : faceA, snap: false, noBlink: true, frozen: K.rig.snap(), start: G.t, i: 0 }
  const S = G.seq
  const ease2 = u => u < 0 ? 0 : u > 1 ? 1 : ease(u)
  const tmp = V(0, 0, 0), toCam = V(0, 0, 1), Hp = V(0, 0, 0), Hq = V(0, 0, 0)
  // 首の台本: ts は台本の頭からの秒
  K.st.script = (dt) => {
    const ts = G.t - S.start + skip
    camAxes()
    const rest = K.st.rest
    if (!rest) return null
    K.head.getWorldPosition(_hp0)
    toCam.subVectors(cam.position, _hp0).normalize()
    if (ts < 0.9) return null
    if (ts < 1.7) return { keep: true, fwd: toCam.clone(), up: V(0, 0, 1), hrate: 18 }
    const base = rest.base
    const bulge = (H, f, i, amp) => tmp.lerpVectors(base, H, f).clone().add(_cr.clone().multiplyScalar(Math.sin(ts * 5.2 + i * 1.7) * amp)).add(_cu.clone().multiplyScalar(Math.sin(Math.PI * f) * amp * 1.4))
    let H
    const Hcam = cam.position.clone().addScaledVector(_cd, 0.56).addScaledVector(_cu, -0.05)
    const Hoff = cam.position.clone().addScaledVector(_cd, 0.9).addScaledVector(_cu, 1.55)
    const ctr = cam.position.clone().addScaledVector(_cd, 1.15)
    let amp = 0.2, rate = 9, hrate = 12
    if (ts < 3.0) { H = rest.H.clone().lerp(Hcam, ease2((ts - 1.7) / 1.3)); amp = 0.05 + 0.22 * ease2((ts - 1.7) / 1.3) }
    else if (ts < 3.7) { H = Hcam.clone(); H.x += Math.sin(ts * 40) * 0.012; H.y += Math.cos(ts * 33) * 0.012; amp = 0.1; rate = 14 }
    else if (ts < 4.6) { H = Hcam.clone().lerp(Hoff, ease2((ts - 3.7) / 0.5)); amp = 0.28; rate = 13 }
    else if (ts < 6.4) {
      const w = ts - 4.6
      Hp.copy(ctr).addScaledVector(_cr, Math.sin(w * 3.4) * 0.8).addScaledVector(_cu, 0.12 + 0.28 * Math.cos(w * 2.3))
      H = Hoff.clone().lerp(Hp, ease2(w / 0.4))
      if (ts > 6.0) H.lerp(Hcam.clone().addScaledVector(_cd, 0.05), ease2((ts - 6.0) / 0.3))
      amp = 0.3; rate = 10
    } else return null
    const c = [bulge(H, 0.22, 0, amp), bulge(H, 0.5, 1, amp * 1.2), bulge(H, 0.78, 2, amp)]
    return { H, c, fwd: toCam.clone(), up: _cu.clone(), rate, hrate, free: true }
  }
  const steps = [
    [0.0, () => { sfx('bub', { vol: 0.35, rate: 0.6 }) }],
    [0.9, () => { S.snap = true; S.face = faceB; sfx('taiko', { vol: 0.8 }); G.shake = 0.4; G.wipeZoom = 0.3 }],
    [1.7, () => { S.snap = false; S.face = faceC; sfx('creak', { vol: 1 }); sfx('rub', { vol: 0.8, rate: 0.7 }) }],
    [2.3, () => { sfx('creak', { vol: 0.9, rate: 0.8 }); G.wipeZoom = 0.4 }],
    [3.0, () => { S.snap = true; S.face = faceD; voice('plate1', { force: true, vol: 1 }); burst(T().y[G.cur].burst[0]); G.shake = 1; sfx('taiko', { vol: 1 }); G.wipeZoom = 0.55 }],
    [3.9, () => { voice('plate2', { force: true, vol: 1 }); burst(T().y[G.cur].burst[1]); G.shake = 0.9; sfx('taiko', { vol: 0.9 }) }],
    [4.9, () => { voice('angry', { force: true }); sfx('creak', { vol: 0.8 }) }],
    [5.5, () => { sfx('rub', { vol: 0.8, rate: 0.6 }); G.shake = 0.3 }],
    [6.1, () => { voice('gekido', { force: true }); G.shake = 0.7 }],
    [6.6, () => { K.st.script = null; S.frozen = null; jumpOff(false) }],
  ].filter(([t]) => t >= skip).map(([t, f]) => [t - skip, f])
  S.steps = steps
  if (short) { S.face = faceC; G.wipeZoom = 0.4 }
}

// ---------------------------------------------------------------- のっぺらぼうの怒り
// 固まる → 顔の無い頭がじわじわこちらを向く → 震える → 一瞬だけ目と口が浮かんで叫ぶ → 顔が消え、頭を抱えて帰る
function nopRage(short) {
  G.mode = 'rage'; G.holdOn = false; hud(false)
  window.Snd.duck(0.02, 10)
  G.react.length = 0
  const skip = short ? 2.6 : 0
  const none = { ...NEUTRAL(), reveal: 0 }
  const peak = { ...NEUTRAL(), reveal: 1, lidU: 0, lidL: 0, pupil: 0.3, browAng: -1, browY: 0.4, wrinkle: 1, red: 1, mouth: 1 }
  G.seq = { face: none, snap: false, noBlink: true, frozen: K.rig.snap(), start: G.t, i: 0, faceUp: short ? 1 : 0 }
  const S = G.seq
  S.frame = ts => {
    const t2 = ts + skip
    if (S.frozen) S.faceUp = ease(clamp((t2 - 0.5) / 1.7))
  }
  const steps = [
    [0.0, () => { sfx('bub', { vol: 0.3, rate: 0.5 }) }],
    [0.5, () => { G.wipeZoom = 0.3; sfx('creak', { vol: 0.8, rate: 0.7 }) }],
    [1.3, () => { sfx('creak', { vol: 0.8, rate: 0.6 }) }],
    [2.2, () => { react('spine_03', Y, 4, 1.0, 'shake'); react('clavicle_l', Z, 10, 1.0, 'hold'); react('clavicle_r', Z, -10, 1.0, 'hold'); window.Snd.duck(0.01, 9) }],
    [3.0, () => {
      S.snap = true; S.face = { ...peak }; S.frozen = null; S.faceUp = 0
      voice('plate1', { force: true, vol: 1 }); burst(T().y[G.cur].burst[0]); G.shake = 1; sfx('taiko', { vol: 1 }); G.wipeZoom = 0.5
      setPose('kneelGuard', 0.35); S.body = 'guardLie'; sfx('creak', { vol: 1 })
    }],
    [4.2, () => { S.face = { ...none, red: 1 }; voice('plate2', { force: true, vol: 1 }); burst(T().y[G.cur].burst[1]); G.shake = 0.9; sfx('taiko', { vol: 0.9 }) }],
    [5.6, () => { jumpOff(true) }],
  ].filter(([t]) => t >= skip).map(([t, f]) => [t - skip, f])
  S.steps = steps
  if (short) { S.frozen = K.rig.snap(); G.wipeZoom = 0.3 }
}
// ベッドから飛び起きて、のれんへ帰る
function jumpOff(guard, calm) {
  const from = poseRoot()
  const land = V(0.8, 0, 0.05)
  const q = new THREE.Quaternion().setFromAxisAngle(Y, -Math.PI * 0.75)
  G.seq.jump = { t0: G.t, dur: calm ? 0.6 : 0.75, from, to: { p: land, q }, guard, calm }
  camGoal = CAMS.exit
  setPose(guard ? 'guard' : 'stand', 0.5, from)
  sfx('creak', { vol: 0.9 }); if (!calm) sfx('splash', { vol: 0.6 })
}
function walkOut(guard, calm) {
  const path = [V(0.8, 0, 0.05), V(0.9, 0, -0.4), V(0.9, 0, -1.4), V(0.1, 0, -1.8), V(-1.4, 0, -2.3), V(-1.4, 0, -3.2)]
  const speed = guard ? 2.2 : 1.6
  anim.walk = { path, i: 0, speed, guard, ph: 0 }
  let len = 0; for (let i = 0; i < path.length - 1; i++) len += path[i].distanceTo(path[i + 1])
  // 障子の向こうの影が、帰る客を見送る
  world.farewell(len / speed)
}

// 時間が来た: 起き上がって座り、感想を言う
function finish() {
  if (G.mode !== 'play') return
  G.mode = 'ending'
  hud(false)
  G.holdOn = false; down = null
  const B = G.brain
  const res = B.result()
  G.res = res
  window.Snd.duck(0.35, 5)
  G.seq = { start: G.t, i: 0 }
  const wasAsleep = B.asleep
  G.seq.steps = [
    [0.0, () => { if (wasAsleep) { voice('yawn', { force: true }) } }],
    [wasAsleep ? 1.3 : 0.2, () => { setPose('sit', 1.1); sfx('creak', { vol: 0.6 }) }],
    [wasAsleep ? 2.6 : 1.5, () => { G.seq.face = { ...NEUTRAL(), ...(res.rank === 'gokuraku' ? { lidU: 0.6, lidL: 0.5, smile: 1, blush: 0.8, glow: 0.8 } : res.rank === 'futsu' ? { lidU: 0.35, smile: 0.3 } : { lidU: 0.45, browAng: -0.4, wrinkle: 0.5, browY: -0.3 }) }; voice(res.rank, { force: true }) }],
    // 立ち上がって、のれんへ帰る（影が見送る）
    [wasAsleep ? 5.8 : 4.5, () => { G.seq.face = null; G.leaving = true; jumpOff(false, true) }],
  ]
}

// ---------------------------------------------------------------- 画面の演出（大きな叫び・レンズの水滴）
function burst(text) {
  const el = $('#burst')
  el.textContent = text
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on')
}
function lens(n) {
  const L = $('#lens')
  for (let i = 0; i < n; i++) {
    const d = document.createElement('i')
    const s = 18 + Math.random() * 46
    d.style.cssText = `left:${Math.random() * 100}%;top:${Math.random() * 90}%;width:${s}px;height:${s * 1.1}px`
    L.appendChild(d)
    setTimeout(() => { d.style.opacity = '0' }, 1800 + Math.random() * 1500)
    setTimeout(() => d.remove(), 4500)
  }
}

// ---------------------------------------------------------------- 台本と動きを進める
function runSeq() {
  const S = G.seq
  if (S && S.frame) S.frame(G.t - S.start)
  if (!S || !S.steps) return
  while (S.i < S.steps.length && G.t - S.start >= S.steps[S.i][0]) { S.steps[S.i][1](); S.i++ }
}

const _qa = new THREE.Quaternion(), _pa = V(0, 0, 0)
function updateBody(dt) {
  // 姿勢の混ぜ
  if (anim.to) {
    anim.f = Math.min(1, anim.f + dt / anim.dur)
    const u = ease(anim.f)
    K.rig.blend(anim.from, anim.to, u)
    if (!anim.walk && !(G.seq && G.seq.jump) && !anim.roll) {
      K.root.position.lerpVectors(anim.rootFrom.p, anim.rootTo.p, u)
      K.root.quaternion.slerpQuaternions(anim.rootFrom.q, anim.rootTo.q, u)
    }
  }
  if (G.seq && G.seq.frozen) K.rig.apply(G.seq.frozen)
  // のっぺらぼう: 寝たまま首がねじれて、顔の無い顔がこちらを向く
  if (G.seq && G.seq.faceUp && G.pose === 'prone') { K.rig.rot('neck_01', Y, 40 * G.seq.faceUp); K.rig.rot('Head', Y, 50 * G.seq.faceUp) }
  // 寝返り: 体の軸（ワールドの Z）のまわりに転がす
  if (anim.roll) {
    const R = anim.roll
    R.f = Math.min(1, R.f + dt / R.dur)
    const u = ease(R.f)
    _qa.setFromAxisAngle(Z, R.dir * Math.PI * u)
    K.root.quaternion.copy(R.q0).premultiply(_qa)
    K.root.position.lerpVectors(R.p0, R.p1, u)
    K.root.position.y += Math.sin(Math.PI * u) * 0.28
    if (R.f >= 1) { anim.roll = null; K.root.quaternion.copy(rootFor(G.pose, BED).q); K.root.position.copy(rootFor(G.pose, BED).p) }
  }
  // 飛び起きる
  if (G.seq && G.seq.jump) {
    const J = G.seq.jump
    const u = clamp((G.t - J.t0) / J.dur)
    K.root.position.lerpVectors(J.from.p, J.to.p, ease(u))
    K.root.position.y += Math.sin(Math.PI * u) * 0.55
    K.root.quaternion.slerpQuaternions(J.from.q, J.to.q, ease(u))
    if (u >= 1) { G.seq.jump = null; sfx('step', { vol: 1 }); if (!J.calm) G.shake = 0.4; walkOut(J.guard, J.calm) }
  }
  // 歩く（のれんまで）
  if (anim.walk) {
    const Wk = anim.walk
    const tgt = Wk.path[Wk.i + 1]
    if (!tgt) { anim.walk = null; afterExit(); }
    else {
      const p = K.root.position
      const d = V(tgt.x - p.x, 0, tgt.z - p.z)
      const L = d.length()
      if (L < 0.06) Wk.i++
      else {
        d.normalize()
        p.addScaledVector(d, Math.min(L, Wk.speed * dt))
        const yaw = Math.atan2(d.x, d.z)
        _qa.setFromAxisAngle(Y, yaw)
        K.root.quaternion.slerp(_qa, 1 - Math.exp(-dt * 10))
        const prev = Wk.ph
        Wk.ph += dt * Wk.speed * 5.2
        if (Math.floor(prev / Math.PI) !== Math.floor(Wk.ph / Math.PI)) sfx('step', { vol: 0.55 })
        const sw = Math.sin(Wk.ph)
        anim.extra = [['thigh_l', X, -sw * 30], ['thigh_r', X, sw * 30], ['calf_l', X, Math.max(0, sw) * 40], ['calf_r', X, Math.max(0, -sw) * 40], ['spine_01', Y, sw * 6]]
        if (!Wk.guard) anim.extra.push(['upperarm_l', X, sw * 25], ['upperarm_r', X, -sw * 25])
        p.y = Math.abs(Math.cos(Wk.ph)) * 0.04
      }
    }
  } else anim.extra = []
  for (const [b, ax, d] of anim.extra) K.rig.rot(b, ax, d)
  // 呼吸（寝ている時はゆっくり深く）
  if (G.mode !== 'rage' || !G.seq || !G.seq.frozen) {
    const B = G.brain
    const slow = B && (B.asleep || B.comfort > 0.5)
    const fast = B && B.anger > 0.5
    const br = Math.sin(G.t * (slow ? 1.4 : fast ? 4.5 : 2.2))
    K.rig.rot('spine_02', X, br * (slow ? 1.6 : 0.9))
    K.rig.rot('spine_03', X, br * (slow ? 1.4 : 0.8))
    if (fast) K.rig.rot('spine_03', Y, Math.sin(G.t * 31) * 0.8)
  }
  // のっぺらぼう: 表情の代わりの体の言葉
  if (K.lang && !(G.seq && G.seq.frozen)) K.lang({ brain: G.brain, dt, t: G.t })
  // 反応の重ね
  for (let i = G.react.length - 1; i >= 0; i--) {
    const r = G.react[i]
    r.t += dt
    if (r.t < 0) continue
    const u = r.t / r.dur
    if (u >= 1) { G.react.splice(i, 1); continue }
    K.rig.rot(r.bone, r.axis, r.deg * shapeOf(r.shape, u))
  }
  kneadBody()
  // お皿を押さえる手の震え
  if (G.seq && G.seq.body === 'guardLie') { K.rig.rot('upperarm_l', X, Math.sin(G.t * 40) * 2); K.rig.rot('upperarm_r', X, Math.sin(G.t * 43) * 2) }
}

function afterExit() {
  // のれんが揺れて、結果
  G.norenSwing = 1
  sfx('rub', { vol: 0.6 })
  showK(false)
  anim.to = null; anim.extra = []
  wipe(false)
  later(1.6, () => showResult(G.brain.result()))
}

// ---------------------------------------------------------------- カメラ2台の描画（顔ワイプは独立した3Dカメラ）
const _hp = V(0, 0, 0), _hq = new THREE.Quaternion(), _fw = V(0, 0, 1), _up = V(0, 1, 0)
let wipeRect = null
function placeFaceCam(dt) {
  K.head.getWorldPosition(_hp)
  K.head.getWorldQuaternion(_hq)
  const R = K.head.userData.R
  _fw.set(0, -0.05, 1).applyQuaternion(_hq).normalize()
  _up.set(0, 1, 0).applyQuaternion(_hq)
  const wd = K.wipeDist || 0.72
  const dist = lerp(wd, wd * 0.58, G.wipeZoom)
  const goal = _hp.clone().addScaledVector(_fw, dist).addScaledVector(_up, R * 0.12)
  // 少し遅れて追う（姿勢を変えても急に飛ばない）
  if (!faceCam.userData.init) { faceCam.position.copy(goal); faceCam.userData.init = true }
  faceCam.position.lerp(goal, 1 - Math.exp(-dt * 12))
  faceCam.up.copy(_up)
  faceCam.lookAt(_hp.clone().addScaledVector(_up, -R * 0.18))
  faceLight.position.copy(faceCam.position)
}
// 顔ワイプは画面の一部を切り抜いて描かず、いったん別の絵（RenderTarget）に描いてから小さな板に貼る
// （iPhone の実機で scissor 描きが真っ黒になったため。画面の枠を切る操作を使わない）
// 実機の GPU やブラウザで外れやすい所を避ける（12-21 小窓が真っ暗になる件）:
// - 小窓の位置は canvas の実際の位置から測る（canvas の上端が画面の 0 とは限らない: Safari のバー・アプリ内ブラウザ）
// - 別の絵は MSAA なし（samples の絵は最後に解決の段が要り、端末ごとの差が出やすい）
// - 貼る板をカメラの手前ぎりぎり（near=0 の面）に置かない（切り落とされる心配をなくす）
const wipeRT = new THREE.WebGLRenderTarget(256, 256, { samples: 0, depthBuffer: true })
const wipeScene = new THREE.Scene()
const wipeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1)
wipeScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: wipeRT.texture, depthTest: false, depthWrite: false })))
// 小窓の枠の内側を、canvas の左下を原点にした CSS ピクセルで返す（画面からはみ出す分は切る）
function wipeRectInCanvas() {
  const r = wipeEl.getBoundingClientRect(), c = canvas.getBoundingClientRect()
  if (!(c.width > 0 && c.height > 0)) return null
  const sx = W / c.width, sy = H / c.height
  let x0 = (r.left - c.left + 3) * sx, x1 = (r.right - c.left - 3) * sx
  let y0 = (c.bottom - r.bottom + 3) * sy, y1 = (c.bottom - r.top - 3) * sy
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W, x1); y1 = Math.min(H, y1)
  const w = x1 - x0, h = y1 - y0
  if (!(w > 10 && h > 10)) return null
  return { x: Math.round(x0), y: Math.round(y0), w: Math.round(w), h: Math.round(h) }
}
function render() {
  const showWipe = !wipeEl.hidden && K && K.root.visible
  let wr = null
  if (showWipe) {
    wr = wipeRectInCanvas()
    if (wr) {
      const { w, h } = wr
      const px = Math.max(64, Math.min(512, Math.round(w * DPR))), py = Math.max(64, Math.min(512, Math.round(h * DPR)))
      if (wipeRT.width !== px || wipeRT.height !== py) wipeRT.setSize(px, py)
      faceCam.aspect = w / h; faceCam.updateProjectionMatrix()
      faceLight.intensity = 0.9
      ring.visible = false; const pv = palm.visible; palm.visible = false
      renderer.setRenderTarget(wipeRT)
      renderer.clear()
      renderer.render(scene, faceCam)
      renderer.setRenderTarget(null)
      faceLight.intensity = 0; ring.visible = true; palm.visible = pv
    }
  }
  renderer.setViewport(0, 0, W, H)
  renderer.render(scene, cam)
  wipeRect = wr
  if (wr) {
    renderer.autoClear = false
    renderer.setViewport(wr.x, wr.y, wr.w, wr.h)
    renderer.render(wipeScene, wipeCam)
    renderer.autoClear = true
    renderer.setViewport(0, 0, W, H)
  }
}

// ---------------------------------------------------------------- UI
function hud(on) { $('#hud').hidden = !on }
function wipe(on) { wipeEl.hidden = !on }
function setTexts() {
  const t = T()
  document.documentElement.lang = lang
  $('#tTitle').textContent = t.title
  const y = t.y[G.cur] || t.y.kappa
  $('#tSub').textContent = y.sub
  $('#bStart span').textContent = t.start
  const ld = $('#ldTxt'); if (ld) ld.textContent = t.loading
  $('#bLang').textContent = t.lang
  $('#howH').textContent = t.how
  $('#howBody').innerHTML = t.howList.map((it, i) => i === 2 ? [it[0], y.face] : it).map(([ic, s]) => `<li><svg viewBox="0 0 24 24"><use href="#i-${ic}"/></svg><span>${s}</span></li>`).join('')
  $('#howX').textContent = t.close
  $('#howCred').textContent = t.credit
  $('#hint').textContent = isTouch ? t.hintTouch : t.hintTouchPc
  $('#bTurn b').textContent = G.pose === 'supine' ? t.turnPr : t.turnSu
  $('#bEnd b').textContent = t.finish
  $('#bAgain').textContent = t.again
  $('#zukanH').textContent = y.zukan
  updateZukanChip()
}
const ls = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || d) } catch (e) { return JSON.parse(d) } }
const zkey = id => 'ym_zukan_' + id
const kkey = id => 'ym_knots_' + id
function loadZukan(id = G.cur) { return ls(zkey(id), '[]') }
function saveZukan(list, id = G.cur) { try { localStorage.setItem(zkey(id), JSON.stringify(list)) } catch (e) {} }
function loadKnots(id = G.cur) { return ls(kkey(id), '[]') }
function saveKnots(list, id = G.cur) { try { localStorage.setItem(kkey(id), JSON.stringify(list)) } catch (e) {} }
function updateZukanChip() {
  const got = loadZukan()
  $('#zukanN').textContent = `${got.length} / ${PROFILE.zukan.length}`
}

// ---------------------------------------------------------------- こりの場所の線画（見つけた所だけ印を出す。まだの所は出さない）
function silhouette(id, found, fresh = []) {
  const Pf = window.YOKAI[id]
  const long = id === 'rokuro'
  const vb = long ? '0 0 80 170' : '0 0 80 132'
  const dy = long ? 38 : 0
  const body = 'M35 30 L24 33 Q18 36 17 44 L13 78 Q12 86 17 86 Q21 86 22 80 L26 56 L27 80 L28 126 L38 126 L40 96 L42 126 L52 126 L53 80 L54 56 L58 80 Q59 86 63 86 Q68 86 67 78 L63 44 Q62 36 56 33 L45 30 Z'
  let g = `<g transform="translate(0 ${dy})" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">`
  g += `<path d="${body}"/>`
  if (id === 'kappa') g += `<circle cx="40" cy="17" r="10"/><ellipse cx="40" cy="7.5" rx="5" ry="1.8"/><ellipse cx="40" cy="56" rx="13" ry="17"/><path d="M33 49 L47 49 M31 58 L49 58 M34 66 L46 66" opacity=".5"/>`
  else if (id === 'nopperabo') g += `<ellipse cx="40" cy="17" rx="8.6" ry="10.4"/><path d="M40 6 L40 2" /><circle cx="40" cy="1.5" r="2.2"/>`
  else g += `<circle cx="40" cy="${-26}" r="8.5"/><path d="M36 30 C32 18 46 8 38 -2 C34 -10 42 -16 37 -19 M44 30 C40 18 54 8 46 -2 C42 -10 48 -16 45 -19"/>`
  g += '</g>'
  let m = ''
  for (const [zone, pts] of Object.entries(Pf.marks)) {
    if (!found.includes(zone)) continue
    for (const [x, yy] of pts) m += `<circle class="mk${fresh.includes(zone) ? ' fr' : ''}" cx="${x}" cy="${yy}" r="4.6"/>`
  }
  return `<svg viewBox="${vb}" aria-hidden="true">${g}${m}</svg>`
}
function knotPanel(id, fresh = []) {
  const Pf = window.YOKAI[id]
  const found = loadKnots(id)
  return { svg: silhouette(id, found, fresh), n: found.filter(k => Pf.knots.includes(k)).length, total: Pf.knots.length }
}

let hintTimer = 0
function hintSeen() { if (!G.hintGone) { G.hintGone = true; $('#hint').classList.add('off'); $('#finger').hidden = true } }

function startGame() {
  laters.length = 0
  window.Snd.init()
  sfx('chime', { vol: 0.25 })
  $('#vTitle').hidden = true
  wipe(true)
  G.mode = 'intro'
  G.brain = makeBrain(PROFILE)
  evSeen = 0
  G.leaving = false; G.skipped = false
  try { localStorage.setItem('ym_last', G.cur) } catch (e) {}
  showK(true)
  // のれんから入ってくる
  K.root.position.set(-1.4, 0, -2.4)
  K.root.quaternion.setFromAxisAngle(Y, 0)
  setPose('stand', 0.01, { p: K.root.position.clone(), q: K.root.quaternion.clone() })
  camGoal = CAMS.title
  // 台の足側を大きく回って、台の横（x=0.9）から近づく。台（x ±0.39・z ±1.0）に体を重ねない
  const path = [V(-1.4, 0, -2.4), V(0.0, 0, -1.8), V(0.9, 0, -1.4), V(0.9, 0, -0.5), V(0.8, 0, -0.2), V(0.7, 0, 0.0)]
  G.seq = { start: G.t, i: 0, steps: [] }
  anim.walk = { path, i: 0, speed: 1.3, guard: false, ph: 0, intro: true }
  voice('hello', { force: true })
  window.Snd.loop('bgm', 'snd/bgm.mp3', 0.22)
  window.Snd.loop('amb', 'snd/amb.mp3', 0.1)
}
// 入ってきて座る→うつ伏せ
function introArrived() {
  G.seq = { start: G.t, i: 0, steps: [
    [0.0, () => { setPose('sit', 0.7, { p: V(0.36, BED.top - 0.6, 0.05), q: new THREE.Quaternion().setFromAxisAngle(Y, -Math.PI / 2) }); voice('lie', { force: true }); sfx('creak', { vol: 0.7 }) }],
    [0.9, () => { setPose('prone', 1.1); camGoal = CAMS.play }],
    [2.1, () => { G.seq = null; beginPlay() }],
  ] }
}
function beginPlay() {
  G.mode = 'play'
  G.playT = 0
  G.timeLeft = PROFILE.time
  hud(true)
  setTexts()
  if (!G.hintGone) { $('#hint').classList.remove('off'); $('#finger').hidden = false }
}

function turnOver() {
  if (G.mode !== 'play' || anim.roll || G.seq) return
  const to = G.pose === 'prone' ? 'supine' : 'prone'
  const p0 = K.root.position.clone(), q0 = K.root.quaternion.clone()
  setPose(to, 0.9)
  anim.roll = { f: 0, dur: 0.9, dir: to === 'supine' ? 1 : -1, q0, p0, p1: rootFor(to, BED).p }
  sfx('creak', { vol: 0.8 }); sfx('rub', { vol: 0.5 })
  if (G.brain.asleep) { G.brain.asleep = false; G.brain.sleep = 0.4; voice('wake', { force: true }) }
  $('#bTurn b').textContent = to === 'supine' ? T().turnPr : T().turnSu
  $('#bTurn').classList.toggle('su', to === 'supine')
}

function showResult(res) {
  G.mode = 'result'
  hud(false); wipe(false)
  window.Snd.duck(1, 0.1)
  const t = T()
  const got = new Set(loadZukan())
  const fresh = res.found.filter(f => !got.has(f))
  res.found.forEach(f => got.add(f))
  saveZukan([...got])
  const kn = loadKnots()
  const freshKnot = res.knot && !kn.includes(res.knot) ? [res.knot] : []
  if (freshKnot.length) saveKnots([...kn, res.knot])
  $('#rRank').textContent = t.ranks[res.rank]
  $('#rRank').dataset.r = res.rank
  $('#rCom').textContent = window.COMMENT[res.rank][lang] || window.COMMENT[res.rank].en
  $('#rSat').textContent = res.rank === 'gekido' && G.brain.plate ? '0%' : `${res.sat}%`
  $('#rTip').textContent = t.yen(res.tip)
  $('#rAnger').textContent = res.anger === 2 ? t.angerMax : res.anger === 1 ? t.angerSome : t.angerNone
  $('#rSatL').textContent = t.sat; $('#rTipL').textContent = t.tip; $('#rAngerL').textContent = t.anger
  $('#rHead').textContent = t.resTitle
  $('#zukanList').innerHTML = PROFILE.zukan.map(z => `<li class="${got.has(z.id) ? 'got' : ''} ${fresh.includes(z.id) ? 'new' : ''}">${got.has(z.id) ? (z[lang] || z.en) : '？？？'}</li>`).join('')
  $('#zukanCount').textContent = `${got.size} / ${PROFILE.zukan.length}`
  $('#zukanTx').textContent = t.y[G.cur].zukan
  const kp = knotPanel(G.cur, freshKnot)
  $('#silBox').innerHTML = kp.svg
  $('#silN').textContent = `${kp.n} / ${kp.total}`
  $('#silT').textContent = t.knots
  $('#vEnd').hidden = false
  sfx(res.tip > 0 ? 'jgood' : 'jbad', { vol: 0.5, jitter: 0 })
  if (res.tip > 0) setTimeout(() => sfx('coin', { vol: 0.6 }), 600)
  const share = t.y[G.cur].share(t.ranks[res.rank], res.tip.toLocaleString())
  $('#bShare').href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(((t, c) => /\n#[^\n]*$/.test(t) ? t.replace(/\n(#[^\n]*)$/, '\n' + c + '\n$1') : t + '\n' + c)(share, ({ ja: '作', ko: '제작' }[(document.documentElement.lang || '').slice(0, 2)] || 'by') + ' @ktomo_dev')) + '&url=' + encodeURIComponent('https://tom3games.com/play/yokai-massage/')
  updateZukanChip()
}

async function again() {
  $('#vEnd').hidden = true
  G.seq = null; anim.walk = null; anim.roll = null; G.react.length = 0
  G.wipeZoom = 0; G.shake = 0
  // 前回と違う妖怪が来る
  const id = pickNext(G.cur)
  await loadYokai(id)
  useYokai(id)
  setPose('stand', 0.01)
  startGame()
}

// ---------------------------------------------------------------- ループ（固定60Hz）
let last = performance.now(), acc = 0
const STEP = 1 / 60
function frame(now) {
  requestAnimationFrame(frame)
  if (G.paused) { last = now; return }
  let dt = Math.min(0.1, (now - last) / 1000); last = now
  if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize()
  acc += dt
  while (acc >= STEP) { step(STEP); acc -= STEP }
  render()
}
// ゲーム内の時間で後から呼ぶ（止めて1コマずつ進める検査でも同じに動く）
const laters = []
function later(sec, fn) { laters.push({ at: G.t + sec, fn }) }
function step(dt) {
  G.t += dt
  for (let i = laters.length - 1; i >= 0; i--) if (G.t >= laters[i].at) { const L = laters.splice(i, 1)[0]; L.fn() }
  if (!K) return
  runSeq()
  if (G.mode === 'intro' && anim.walk && anim.walk.intro && anim.walk.i >= anim.walk.path.length - 2) { anim.walk = null; anim.extra = []; introArrived() }
  if (G.mode === 'play') {
    G.playT += dt
    G.timeLeft = Math.max(0, PROFILE.time - G.playT)
    G.brain.tick(dt)
    if (G.holdOn) G.holdT += dt
    // 押しすぎ: 離さなくても痛がる
    if (G.holdOn && down && G.holdT > PROFILE.press.pain + 0.25) release(false)
    brainEvents()
    // 寝息・寝言・鼻ちょうちん
    const B = G.brain
    if (B.asleep) {
      if (!G.snoring) { G.snoring = true; window.Snd.loop('snore', 'snd/snore.mp3', 0.28) }
      if (G.t > sleepTalkAt) { voice('sleeptalk', { force: true }); B.found.add('sleeptalk'); sleepTalkAt = 1e9 }
    } else if (G.snoring) { G.snoring = false; window.Snd.loop('snore', null) }
    updateClock()
    if (G.timeLeft <= 0) finish()
  } else {
    if (G.snoring) { G.snoring = false; window.Snd.loop('snore', null) }
    if (G.brain) G.brain.t += dt
  }
  updateBody(dt)
  if (K.update) K.update(dt, { pose: G.pose, brain: G.brain, playing: G.mode === 'play', t: G.t })
  updateFace(dt)
  // 鼻ちょうちん
  const asleep = G.brain && G.brain.asleep && G.mode === 'play'
  bubble.visible = !!asleep
  if (asleep) { const s = 0.6 + 0.55 * (0.5 + 0.5 * Math.sin(G.t * 1.6)); bubble.scale.setScalar(s) }
  updateDrops(dt)
  updateKnead(dt)
  // 押した印
  if (ringLife > 0) {
    ringLife = Math.max(0, ringLife - dt * (G.holdOn ? 0 : 2.4))
    const k = G.holdOn ? 0.65 + 0.35 * Math.sin(G.t * 8) : ringLife
    ringMat.opacity = 0.75 * k
    const sc = G.holdOn ? 1 - Math.min(0.45, G.holdT * 0.25) : 1 + (1 - ringLife) * 0.8
    ring.scale.setScalar(sc)
  }
  // のれん
  world.tick(dt, G.t)
  spot.intensity = 30 * (0.95 + Math.sin(G.t * 9.1) * 0.025 + Math.sin(G.t * 14.3) * 0.02)
  if (G.norenSwing > 0) { G.norenSwing = Math.max(0, G.norenSwing - dt * 0.6); world.nr.rotation.x = Math.sin(G.t * 9) * 0.35 * G.norenSwing }
  G.wipeZoom = Math.max(0, G.wipeZoom - (G.mode === 'play' ? dt * 0.3 : 0))
  updateCam(dt)
  placeFaceCam(dt)
}
function updateClock() {
  const t = Math.ceil(G.timeLeft)
  const el = $('#clock span')
  if (el.textContent !== String(t)) el.textContent = t
  $('#clock .fg').style.strokeDashoffset = String(138 * (1 - G.timeLeft / PROFILE.time))
  $('#clock').classList.toggle('low', G.timeLeft < 10)
}

// ---------------------------------------------------------------- 起動
async function boot() {
  setTexts()
  const bar = $('#ldBar i')
  G.cur = pickNext(lastGuest())
  await loadYokai(G.cur, f => { bar.style.width = Math.round(20 + f * 70) + '%' })
  useYokai(G.cur)
  // タイトル: 妖怪がベッドの横で待っている
  K.root.position.set(0.35, 0, 0.55)
  K.root.quaternion.setFromAxisAngle(Y, 0.5)
  showK(true)
  setPose('stand', 0.01, { p: K.root.position.clone(), q: K.root.quaternion.clone() })
  bar.style.width = '100%'
  resize()
  G.mode = 'title'
  requestAnimationFrame(frame)
  setTimeout(() => { $('#loading').classList.add('done'); setTimeout(() => $('#loading').remove(), 600) }, 150)
  window.__ymReady = true
  // ほかの客は裏で読み込む
  for (const id of IDS) if (id !== G.cur) await loadYokai(id)
  window.__ymAllLoaded = true
}

// 図鑑（妖怪ごと）
function openZukan(id = G.cur) {
  const t = T(), Pf = window.YOKAI[id]
  $('#zkH').textContent = t.y[id].zukan
  $('#zkTabs').innerHTML = IDS.map(i => `<button data-id="${i}" class="${i === id ? 'on' : ''}">${window.YOKAI[i].name[lang]}</button>`).join('')
  const got = new Set(loadZukan(id))
  $('#zkList').innerHTML = Pf.zukan.map(z => `<li class="${got.has(z.id) ? 'got' : ''}">${got.has(z.id) ? (z[lang] || z.en) : '？？？'}</li>`).join('')
  const kp = knotPanel(id)
  $('#zkSil').innerHTML = kp.svg
  $('#zkSilCap').textContent = `${t.knots} ${kp.n} / ${kp.total}`
  $('#zkX').textContent = t.close
  $('#zk').hidden = false
}
$('#bZukan').addEventListener('click', () => openZukan())
$('#zkX').addEventListener('click', () => { $('#zk').hidden = true })
$('#zkTabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) openZukan(b.dataset.id) })
// ボタン
$('#bStart').addEventListener('click', startGame)
$('#bTurn').addEventListener('click', turnOver)
$('#bEnd').addEventListener('click', finish)
$('#bAgain').addEventListener('click', again)
$('#bHow').addEventListener('click', () => { $('#how').hidden = false })
$('#howX').addEventListener('click', () => { $('#how').hidden = true })
$('#bLang').addEventListener('click', () => { lang = LANGS[(LANGS.indexOf(lang) + 1) % LANGS.length]; try { localStorage.setItem('ym_lang', lang) } catch (e) {} setTexts() })
for (const b of document.querySelectorAll('.mute')) b.addEventListener('click', () => { G.muted = !G.muted; window.Snd.setMute(G.muted); document.documentElement.classList.toggle('muted', G.muted) })

// 検証用の窓口
window.ym = {
  G, palm, get palmK() { return palmK }, get walking() { return !!anim.walk }, get K() { return K }, THREE, cam, faceCam, world,
  dbg: {
    pause: () => { G.paused = true }, resume: () => { G.paused = false },
    step: n => { for (let i = 0; i < n; i++) step(STEP); render() },
    headScreen: () => { const v = V(0, 0, 0); K.head.getWorldPosition(v); const d = v.distanceTo(cam.position); v.project(cam); return { x: v.x, y: v.y, d } },
    cam: (p, t) => { G.camOv = p ? { p: V(...p), t: V(...t) } : null }, head: () => { const v = V(0, 0, 0); K.head.getWorldPosition(v); return v.toArray() },
    start: () => startGame(), wipe, skipIntro: () => { anim.walk = null; anim.extra = []; G.seq = null; setPose('prone', 0.01); K.root.position.copy(rootFor('prone', BED).p); K.root.quaternion.copy(rootFor('prone', BED).q); camGoal = CAMS.play; camNow.p.copy(CAMS.play.p); camNow.t.copy(CAMS.play.t); beginPlay() },
    turn: () => turnOver(), finish: () => finish(), plate: () => doTouch({ zone: G.cur === 'rokuro' ? 'pull' : G.cur === 'nopperabo' ? 'face' : 'plate', side: 'l', point: V(0, 1, 1) }, 0),
    touch: (zone, hold = 0) => doTouch({ zone, side: 'l', point: V(0, 1, 0) }, hold),
    face: e => { G.seq = { face: { ...NEUTRAL(), ...e }, noBlink: true } },
  },
  // 体の部位の画面座標（本物の指で押すテスト用）
  zoneXY(zone) {
    for (let y = 40; y < H - 40; y += 12) for (let x = 20; x < W - 20; x += 12) { const z = zoneAt(x, y); if (z && z.zone === zone) return { x, y } }
    return null
  },
  zoneAt: (x, y) => zoneAt(x, y),
}
boot().catch(e => { console.error(e); const d = document.createElement('div'); d.id = 'boot-err'; d.textContent = 'failed: ' + e.message; document.body.appendChild(d) })
