// ろくろ首とのっぺらぼうの体。河童と同じ素体（Quaternius CC0）を、肌・頭・小物を変えて使い回す。
// ろくろ首は頭を骨から離し、長い首を毎コマ曲線で作り直す。のっぺらぼうは顔が無く、体の動きで気持ちよさを読ませる。
import * as THREE from 'three'
import { loadBody, makeRig, hideHead, hideBonesTo } from './rig.js?v=5'
import { makeHumanHead } from './face.js?v=5'
import { makePoses } from './kappa.js?v=5'
import { BED } from './world.js?v=5'

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1)
const lerp = (a, b, t) => a + (b - a) * t
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))

// 肌: 元の絵の明るさだけを使い、妖怪の色に塗り替える。uRed で怒りの赤みを足す
function skinShader(mat, pal) {
  mat.roughness = 0.5; mat.metalness = 0
  mat.userData.red = { value: 0 }
  const c3 = a => `vec3(${a.map(n => n.toFixed(3)).join(',')})`
  mat.onBeforeCompile = sh => {
    sh.uniforms.uRed = mat.userData.red
    sh.fragmentShader = 'uniform float uRed;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
      #ifdef USE_MAP
        vec4 tx = texture2D( map, vMapUv );
        float lum = dot(tx.rgb, vec3(0.299, 0.587, 0.114));
        float sat = max(tx.r, max(tx.g, tx.b)) - min(tx.r, min(tx.g, tx.b));
        float l = smoothstep(${pal.l0.toFixed(2)}, ${pal.l1.toFixed(2)}, lum);
        vec3 kap = mix(${c3(pal.dark)}, ${c3(pal.lite)}, l);
        float cloth = (1.0 - smoothstep(0.03, 0.12, sat)) * (1.0 - smoothstep(${pal.c0.toFixed(2)}, ${pal.c1.toFixed(2)}, lum));
        kap = mix(kap, ${c3(pal.cloth)}, cloth);
        kap = mix(kap, vec3(0.78, 0.16, 0.08), uRed * 0.55 * (1.0 - cloth));
        diffuseColor.rgb *= kap;
      #endif
    `)
  }
  mat.needsUpdate = true
}

function towelFor(rig, root, B, color, stripe) {
  const g = new THREE.CylinderGeometry(0.17, 0.2, 0.2, 40, 6, true)
  const tp = g.attributes.position, v = V(0, 0, 0)
  for (let i = 0; i < tp.count; i++) { v.fromBufferAttribute(tp, i); const a = Math.atan2(v.x, v.z); tp.setXYZ(i, v.x * (1 + 0.04 * Math.sin(a * 9 + v.y * 20)), v.y, v.z * 0.78 * (1 + 0.04 * Math.sin(a * 9 + v.y * 20))) }
  g.computeVertexNormals()
  const tex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, 256, 128); for (let i = 0; i < 128; i += 3) { x.fillStyle = `rgba(0,0,0,${0.02 + 0.03 * Math.random()})`; x.fillRect(0, i, 256, 1) } x.fillStyle = stripe; x.fillRect(0, 112, 256, 8); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.x = 3; return t })()
  const towel = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, side: THREE.DoubleSide }))
  towel.name = 'towel'
  const pel = rig.posOf('pelvis').add(V(0, -0.01, 0.005))
  B.pelvis.updateWorldMatrix(true, false)
  const inv = new THREE.Matrix4().copy(B.pelvis.matrixWorld).invert()
  inv.multiply(root.matrixWorld).multiply(new THREE.Matrix4().makeTranslation(pel.x, pel.y, pel.z)).decompose(towel.position, towel.quaternion, towel.scale)
  B.pelvis.add(towel)
  towel.castShadow = true; towel.receiveShadow = true
  return towel
}

// 頭を骨に付ける（キャラの空間で上向き・前向きになるよう合わせる）
function attachHead(root, rig, head, bone, off) {
  const B = rig.bones
  root.updateMatrixWorld(true)
  const hp = rig.posOf(bone).add(off)
  const headWorld = new THREE.Matrix4().compose(hp, new THREE.Quaternion(), V(1, 1, 1))
  B[bone].updateWorldMatrix(true, false)
  const inv = new THREE.Matrix4().copy(B[bone].matrixWorld).invert()
  inv.multiply(root.matrixWorld).multiply(headWorld).decompose(head.position, head.quaternion, head.scale)
  B[bone].add(head)
}

const basis = (fwd, up, out = new THREE.Quaternion()) => {
  const z = fwd.clone().normalize()
  const x = up.clone().cross(z).normalize()
  const y = z.clone().cross(x)
  return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
}

// ---------------------------------------------------------------- ろくろ首
const NS = 56, NR = 14
function makeNeckTube(skinCol) {
  const g = new THREE.BufferGeometry()
  const n = (NS + 1) * (NR + 1)
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
  const uv = new Float32Array(n * 2)
  for (let i = 0; i <= NS; i++) for (let j = 0; j <= NR; j++) { uv[(i * (NR + 1) + j) * 2] = j / NR; uv[(i * (NR + 1) + j) * 2 + 1] = i / NS * 14 }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  const idx = []
  for (let i = 0; i < NS; i++) for (let j = 0; j < NR; j++) { const a = i * (NR + 1) + j, b = a + NR + 1; idx.push(a, b, a + 1, b, b + 1, a + 1) }
  g.setIndex(idx)
  const c = document.createElement('canvas'); c.width = 64; c.height = 64
  const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, 64, 64)
  x.strokeStyle = 'rgba(120,70,60,.22)'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, 32); x.quadraticCurveTo(32, 40, 64, 32); x.stroke()
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: skinCol, roughness: 0.55, map: t, emissive: '#4a2c20', emissiveIntensity: 0.7 }))
  mesh.name = 'neckTube'; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true
  return mesh
}
const _T = V(0, 0, 0), _N = V(0, 0, 0), _Bn = V(0, 0, 0)
function fillNeck(mesh, pts, radius) {
  const pos = mesh.geometry.attributes.position, nor = mesh.geometry.attributes.normal
  let N0 = null
  for (let i = 0; i <= NS; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(NS, i + 1)]
    _T.subVectors(b, a).normalize()
    if (!N0) { N0 = V(0, 1, 0); if (Math.abs(_T.y) > 0.9) N0.set(1, 0, 0) }
    // 平行移動で捻れを避ける
    N0.sub(_T.clone().multiplyScalar(N0.dot(_T))).normalize()
    _N.copy(N0); _Bn.crossVectors(_T, _N)
    const r = radius(i / NS)
    for (let j = 0; j <= NR; j++) {
      const th = (j / NR) * Math.PI * 2, c = Math.cos(th), s = Math.sin(th)
      const k = i * (NR + 1) + j
      nor.setXYZ(k, _N.x * c + _Bn.x * s, _N.y * c + _Bn.y * s, _N.z * c + _Bn.z * s)
      pos.setXYZ(k, pts[i].x + nor.getX(k) * r, pts[i].y + nor.getY(k) * r, pts[i].z + nor.getZ(k) * r)
    }
  }
  pos.needsUpdate = true; nor.needsUpdate = true
  mesh.geometry.computeBoundingSphere()
}

export async function makeRokuro(onProgress) {
  const { scene, mesh } = await loadBody('models/female_body.gltf?v=5', onProgress)
  const root = new THREE.Group(); root.name = 'rokuroRoot'
  const S = 0.8
  scene.scale.set(S * 0.92, S, S * 0.92)
  root.add(scene)
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true
  skinShader(mesh.material, { dark: [0.42, 0.28, 0.24], lite: [1.0, 0.86, 0.76], l0: 0.1, l1: 0.6, c0: 0.1, c1: 0.34, cloth: [0.30, 0.1, 0.22] })
  hideBonesTo(mesh, ['Head', 'neck_01'])
  const rig = makeRig(root, mesh)
  const B = rig.bones
  root.updateMatrixWorld(true)
  const towel = towelFor(rig, root, B, '#efe6e6', '#a8506a')
  const R = 0.105
  const head = makeHumanHead({ R, hair: 'woman', skin: '#efd2bd', lip: '#b0404c', iris: '#3a2418' })
  const neck = makeNeckTube(new THREE.Color('#f6e0d0'))
  const poses = makePoses(rig, { noHead: true })

  // 首の状態（世界の座標）。H=首の先、c=途中の3点。目標へなめらかに追う
  const st = {
    side: 1, sideV: 1, stretch: 0, wob: 0, t: 0, flipAt: 12,
    H: V(0, 1, 0.8), c: [V(0, 1, 0), V(0, 1, 0), V(0, 1, 0)], init: false,
    hq: new THREE.Quaternion(), roll: 0, script: null, samples: [],
  }
  const base = V(0, 0, 0)
  const curve = new THREE.CatmullRomCurve3([V(0, 0, 0), V(0, 0, 0), V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)], false, 'centripetal')
  const tgtH = V(0, 0, 0), tgtC = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)]
  const fwdW = V(0, 0, 1), upW = V(0, 1, 0), tmp = V(0, 0, 0)
  const tq = new THREE.Quaternion(), rq = new THREE.Quaternion()

  function update(dt, ctx) {
    st.t += dt
    rig.bones.neck_01.getWorldPosition(base)
    const pose = ctx.pose, standing = pose === 'stand' || pose === 'guard' || pose === 'sit' || pose === 'kneelGuard'
    const sup = pose === 'supine'
    const s = clamp(st.stretch)
    st.stretch = Math.max(0, st.stretch - dt * 0.012)
    st.wob = Math.max(0, st.wob - dt * 0.9)
    // 首の向き: 触っていない間もゆっくり反対側へ寄っていく
    if (!ctx.playing) st.flipAt = st.t + 12 + Math.random() * 4
    else if (st.t > st.flipAt) { st.side = -st.side; st.flipAt = st.t + 11 + Math.random() * 6 }
    st.sideV = lerp(st.sideV, st.side, 1 - Math.exp(-dt * 0.9))
    const sd = st.sideV
    let rate = 6, hrate = 7
    const sc = st.script ? st.script(dt, ctx) : null
    // まず普通の置き場（寝ている・立っている）を作り、台本があれば上書きする
    if (!standing) {
      const top = BED.top
      tgtH.set(0.09, top + 0.11 + (sup ? 0.05 : 0) + 0.03 * s, 0.7 + 0.03 * s)
      tgtC[0].set(base.x, base.y + 0.2 + 0.08 * s, base.z + 0.12)
      tgtC[1].set(sd * (0.28 + 0.13 * s), top + 0.1 + 0.11 * s, lerp(base.z, tgtH.z, 0.5))
      tgtC[2].set(tgtH.x - sd * (0.05 + 0.05 * s), top + 0.075 + 0.05 * s, tgtH.z - 0.14)
      fwdW.set(sup ? 0 : 1, sup ? 1 : -0.3, sup ? 0.2 : 0.05); upW.set(0, 0, 1)
    } else {
      const L = 0.82 * (1 + 0.35 * s)
      const sw = Math.sin(st.t * 1.2) * 0.1
      tgtH.set(base.x + sw * 0.6, base.y + L, base.z)
      tgtC[0].set(base.x - sw * 0.5, base.y + L * 0.25, base.z + 0.02)
      tgtC[1].set(base.x + sw, base.y + L * 0.55, base.z)
      tgtC[2].set(base.x - sw * 0.7, base.y + L * 0.82, base.z)
      fwdW.set(0, 0, 1).applyQuaternion(root.quaternion); upW.set(0, 1, 0)
    }
    st.rest = { H: tgtH.clone(), c: tgtC.map(v => v.clone()), base: base.clone() }
    let free = false
    if (sc) {
      if (sc.H) { tgtH.copy(sc.H); for (let i = 0; i < 3; i++) tgtC[i].copy(sc.c[i]); free = true }
      rate = sc.rate ?? 9; hrate = sc.hrate ?? 10
      if (sc.fwd) { fwdW.copy(sc.fwd); upW.copy(sc.up); free = free || sc.free }
    }
    const k = st.init ? 1 - Math.exp(-dt * rate) : 1
    st.H.lerp(tgtH, k); for (let i = 0; i < 3; i++) st.c[i].lerp(tgtC[i], k)
    st.init = true
    // 触ると首がうねる
    const w = st.wob
    const pts0 = [base.clone().add(V(0, -0.04, 0)), st.c[0].clone(), st.c[1].clone(), st.c[2].clone(), st.H.clone()]
    if (w > 0.01) for (let i = 1; i <= 3; i++) { pts0[i].x += Math.sin(st.t * 11 + i * 1.9) * 0.035 * w * i; pts0[i].y += Math.sin(st.t * 8.3 + i * 2.3) * 0.02 * w }
    const lying = !standing && !free
    if (lying) for (let i = 1; i <= 3; i++) pts0[i].y = Math.max(pts0[i].y, BED.top + 0.045)
    curve.points = pts0
    const smp = curve.getSpacedPoints(NS)
    if (lying) for (const p of smp) if (p.z > 0.2 && p.y < BED.top + 0.045) p.y = BED.top + 0.045
    st.samples = smp
    const rb = 0.04 * (1 - 0.08 * s)
    fillNeck(neck, smp, u => lerp(rb, 0.029, Math.sin(Math.min(1, u * 2) * Math.PI / 2)) * (u > 0.92 ? 1 + (u - 0.92) * 4 : 1))
    // 頭: 首の先に乗る
    const T = tmp.subVectors(smp[NS], smp[NS - 3]).normalize()
    const up = (sc && sc.fwd) ? upW : (standing ? T : upW)
    basis(fwdW, up, tq)
    // 気持ちよさで首をかしげる
    const cz = ctx.brain ? ctx.brain.comfort : 0
    st.roll = lerp(st.roll, (sc && sc.fwd) ? 0 : (Math.sin(st.t * 0.9) * 0.05 + cz * 0.16), 1 - Math.exp(-dt * 3))
    tq.multiply(rq.setFromAxisAngle(Z, st.roll))
    if (!st.hinit) { st.hq.copy(tq); st.hinit = true }
    st.hq.slerp(tq, 1 - Math.exp(-dt * hrate))
    head.quaternion.copy(st.hq)
    const upH = V(0, 1, 0).applyQuaternion(st.hq)
    head.position.copy(smp[NS]).addScaledVector(upH, R * 0.82)
  }

  // 触った場所が首のどこか（0=付け根 1=頭の側）
  function neckU(worldPt) {
    let bi = 0, bd = 1e9
    for (let i = 0; i < st.samples.length; i++) { const d = st.samples[i].distanceToSquared(worldPt); if (d < bd) { bd = d; bi = i } }
    return bi / NS
  }
  return { kind: 'rokuro', root, rig, mesh, head, shell: null, towel, neck, S, poses, update, neckU, st, extra: [neck, head], hit: [mesh, head, neck, towel], wipeDist: 0.62 }
}

// ---------------------------------------------------------------- のっぺらぼう
export async function makeNopperabo(onProgress) {
  const { scene, mesh } = await loadBody('models/kappa_body.gltf?v=5', onProgress)
  const root = new THREE.Group(); root.name = 'nopRoot'
  const S = 0.86
  scene.scale.set(S * 0.84, S, S * 0.84)
  root.add(scene)
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true
  if (mesh.material.normalScale) mesh.material.normalScale.set(0.22, 0.22)
  skinShader(mesh.material, { dark: [0.3, 0.27, 0.25], lite: [0.84, 0.8, 0.73], l0: 0.06, l1: 0.6, c0: 0.1, c1: 0.3, cloth: [0.1, 0.13, 0.2] })
  hideHead(mesh, ['Head'])
  const rig = makeRig(root, mesh)
  const B = rig.bones
  root.updateMatrixWorld(true)
  const R = 0.118
  const head = makeHumanHead({ R, faceless: true, hair: 'topknot', skin: '#dcd3c4', hairCol: '#1c1a1e' })
  attachHead(root, rig, head, 'Head', V(0, 0.1, 0.02))
  const towel = towelFor(rig, root, B, '#d6d9e2', '#3c4a73')
  const poses = makePoses(rig)

  // 体の言葉: 表情の代わりに、頭の傾き・肩・指・呼吸で読ませる
  const FING = ['index', 'middle', 'ring', 'pinky', 'thumb']
  const fl = { l: [], r: [] }
  for (const s of ['l', 'r']) for (const f of FING) for (const n of ['01', '02', '03']) { const b = B[`${f}_${n}_${s}`]; if (b) fl[s].push([b, n]) }
  const sm = { c: 0, d: 0, tk: 0, pn: 0, an: 0, sl: 0 }
  function lang(ctx) {
    const b = ctx.brain, dt = ctx.dt
    const tgt = b ? { c: b.comfort, d: b.discomfort, tk: b.tickle, pn: b.pain, an: b.anger, sl: b.asleep ? 1 : b.sleep } : { c: 0.1, d: 0, tk: 0, pn: 0, an: 0, sl: 0 }
    const kk = 1 - Math.exp(-dt * 6)
    for (const k in sm) sm[k] = lerp(sm[k], tgt[k], kk)
    const t = ctx.t
    const { c, d, tk, pn, an, sl } = sm
    // 気持ちいい: 首をかしげ、肩が落ち、手がほどける。嫌だと肩がすくむ
    const shr = clamp(d * 1.8 + an * 1.4 + pn * 1.2)
    rig.rot('clavicle_l', Z, -8 * c + 14 * shr); rig.rot('clavicle_r', Z, 8 * c - 14 * shr)
    rig.rot('neck_01', Z, -12 * c - 8 * sl); rig.rot('Head', Z, -10 * c - 6 * sl)
    rig.rot('Head', X, -10 * pn - 6 * d + (sl > 0.6 ? 12 : 0))
    // くすぐったい: 声を出さずに肩が小刻みに跳ねる
    if (tk > 0.05) { const s = Math.sin(t * 24) * clamp(tk * 1.4); rig.rot('clavicle_l', Z, s * 9); rig.rot('clavicle_r', Z, s * 9); rig.rot('spine_03', X, s * 3); rig.rot('Head', X, -s * 6) }
    // 怒り: こらえて震える
    if (an > 0.25) { const s = Math.sin(t * 38) * clamp((an - 0.25) * 1.4); rig.rot('spine_03', Y, s * 1.8); rig.rot('Head', Y, s * 3) }
    // 指: 気持ちいいと開き、嫌だと握る
    const curl = clamp(0.25 + d * 1.4 + pn * 1.2 + an * 1.2 - c * 0.5 + tk * 0.3)
    for (const side of ['l', 'r']) for (const [bn, n] of fl[side]) {
      const amt = (n === '01' ? 52 : n === '02' ? 62 : 40) * curl + (n === '01' ? 6 : 0) * Math.sin(t * 1.5 + (side === 'l' ? 0 : 1))
      bn.rotateX(amt * Math.PI / 180)
    }
    // 呼吸: ゆっくり深く（眠いほど深い）
    const br = Math.sin(t * (1.0 + 0.9 * (1 - c) + 2.5 * an))
    rig.rot('spine_03', X, br * (1.2 + 1.4 * c + 0.6 * sl))
    rig.rot('clavicle_l', Z, br * (1.2 + 1.3 * c)); rig.rot('clavicle_r', Z, -br * (1.2 + 1.3 * c))
  }
  return { kind: 'nopperabo', root, rig, mesh, head, shell: null, towel, S, poses, lang, extra: [], hit: [mesh, head, towel], wipeDist: 0.85 }
}
