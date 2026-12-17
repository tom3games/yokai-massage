// 河童の頭: 頭蓋・くちばし・目（白目・黒目・まぶた）・眉・ほっぺ・お皿・髪。
// 表情は数値（ex）で動かす。顔ワイプのカメラはこの頭を別のカメラで実際に撮る。
import * as THREE from 'three'

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const lerp = (a, b, t) => a + (b - a) * t
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

// 細かいムラの絵（肌・くちばし・皿）
function noiseTex(w, h, base, amt, spots, seed = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const x = c.getContext('2d')
  x.fillStyle = base; x.fillRect(0, 0, w, h)
  let s = seed
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < spots; i++) {
    const a = r() * amt
    x.fillStyle = r() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a * 0.7})`
    const rr = 1 + r() * 5
    x.beginPath(); x.arc(r() * w, r() * h, rr, 0, 7); x.fill()
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

// 黒目の絵: 金色の虹彩・黒い瞳・光
function irisTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256
  const x = c.getContext('2d')
  x.fillStyle = '#f3efe2'; x.fillRect(0, 0, 256, 256)
  // 白目の端の赤い筋（怒りで濃くする用は材質の色で）
  const g = x.createRadialGradient(128, 128, 10, 128, 128, 128)
  g.addColorStop(0, '#fffdf6'); g.addColorStop(0.75, '#f1ebda'); g.addColorStop(1, '#d9cdb4')
  x.fillStyle = g; x.fillRect(0, 0, 256, 256)
  return c
}

export function makeHead(o = {}) {
  const R = o.R || 0.15
  const skinCol = new THREE.Color(o.skin || '#6f9a4a')
  const head = new THREE.Group(); head.name = 'kappaHead'
  const parts = {}

  // ---------------- 頭蓋（球を押し引きして、額・頬・口元の張りを作る）
  const sk = new THREE.SphereGeometry(R, 72, 54)
  const p = sk.attributes.position, v = V(0, 0, 0)
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const nx = v.x / R, ny = v.y / R, nz = v.z / R
    let sx = 1, sy = 1, sz = 1
    // 上は平らぎみ（皿が乗る）
    if (ny > 0.55) sy *= lerp(1, 0.9, sm(0.55, 1, ny))
    // 頬を張る（下半分の横）
    sx *= 1 + 0.12 * sm(-0.1, -0.7, ny) * (1 - Math.abs(nz) * 0.3)
    // 口元を前へ（くちばしの付け根）
    const front = sm(0.3, 1, nz) * sm(0.35, -0.45, ny)
    sz *= 1 + 0.06 * front
    // 後頭部を少し出す
    sz *= 1 + 0.06 * sm(-0.4, -1, nz)
    // 目の上の張り（眉の骨）
    const brow = sm(0.5, 0.95, nz) * Math.exp(-((ny - 0.32) ** 2) / 0.02)
    sz *= 1 + 0.05 * brow
    // 目のくぼみ（左右）
    for (const sx2 of [-1, 1]) {
      const d = (nx - sx2 * 0.4) ** 2 + (ny - 0.12) ** 2
      sz *= 1 - 0.07 * Math.exp(-d / 0.03) * sm(0.4, 0.9, nz)
    }
    p.setXYZ(i, v.x * sx, v.y * sy, v.z * sz)
  }
  sk.computeVertexNormals()
  const skinTex = noiseTex(256, 256, '#ffffff', 0.035, 700, 7)
  const skinMat = new THREE.MeshStandardMaterial({ color: skinCol.clone(), roughness: 0.55, map: skinTex })
  skinMat.userData.base = skinCol.clone()
  const skull = new THREE.Mesh(sk, skinMat); skull.name = 'skull'
  head.add(skull); parts.skull = skull; parts.skinMat = skinMat

  // ---------------- くちばし（上と下。下あごは蝶番で開く）
  const beakMat = new THREE.MeshStandardMaterial({ color: '#d9a33a', roughness: 0.38, map: noiseTex(128, 128, '#ffffff', 0.1, 400, 3) })
  function beakGeo(upper) {
    const BR = R * 0.62
    const g = new THREE.SphereGeometry(BR, 48, 24, 0, Math.PI * 2, upper ? 0 : Math.PI / 2, Math.PI / 2)
    const a = g.attributes.position, w = V(0, 0, 0)
    for (let i = 0; i < a.count; i++) {
      w.fromBufferAttribute(a, i)
      const n = w.clone().divideScalar(BR)
      // 前へ伸ばし先をとがらせ、上は鉤（かぎ）に
      let x = n.x, y = n.y, z = n.z
      const fwd = Math.max(0, z)
      z = z * (1.05 + 0.25 * fwd)
      x = x * (1 - 0.55 * fwd * fwd)
      if (upper) { y = y * 0.42 * (1 - 0.3 * fwd); y -= 0.12 * fwd ** 4 } // 先が下へ曲がる
      else { y = y * 0.5 * (1 - 0.3 * fwd) }
      a.setXYZ(i, x * BR * 1.1, y * BR * 1.15, z * BR * 0.95)
    }
    g.computeVertexNormals()
    return g
  }
  const beakU = new THREE.Mesh(beakGeo(true), beakMat); beakU.name = 'beakU'
  const jaw = new THREE.Group(); jaw.name = 'jaw'
  const beakL = new THREE.Mesh(beakGeo(false), beakMat); beakL.name = 'beakL'
  // 口の中（暗い赤）と舌
  const mouthIn = new THREE.Mesh(new THREE.SphereGeometry(R * 0.4, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#5a1a1a', roughness: 0.8, side: THREE.BackSide }))
  mouthIn.scale.set(1.1, 0.9, 1.1); mouthIn.position.set(0, R * 0.005, -R * 0.02)
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(R * 0.16, 16, 10), new THREE.MeshStandardMaterial({ color: '#c4545a', roughness: 0.5 }))
  tongue.scale.set(1.2, 0.35, 1.5); tongue.position.set(0, -R * 0.04, R * 0.06)
  const beakAnchor = new THREE.Group(); beakAnchor.position.set(0, -R * 0.3, R * 0.8)
  beakU.position.set(0, 0, 0)
  jaw.position.set(0, 0, -R * 0.16) // 蝶番は奥
  beakL.position.set(0, 0, R * 0.16)
  mouthIn.position.z += R * 0.16; tongue.position.z += R * 0.16
  jaw.add(beakL, mouthIn, tongue)
  beakAnchor.add(beakU, jaw)
  head.add(beakAnchor)
  parts.jaw = jaw; parts.beakU = beakU; parts.beakAnchor = beakAnchor

  // ---------------- 目
  const eyeR = R * 0.29
  const irisCanvas = irisTex()
  const eyeWhiteTex = new THREE.CanvasTexture(irisCanvas); eyeWhiteTex.colorSpace = THREE.SRGBColorSpace
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.18, map: eyeWhiteTex })
  const irisMat = new THREE.MeshStandardMaterial({ color: '#d9a21e', roughness: 0.2, emissive: '#3a2600', emissiveIntensity: 0.4 })
  const pupilMat = new THREE.MeshStandardMaterial({ color: '#0b0b0b', roughness: 0.15 })
  const lidTex = (edgeAtTop) => {
    const c = document.createElement('canvas'); c.width = 8; c.height = 128
    const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, 8, 128)
    const g = x.createLinearGradient(0, edgeAtTop ? 0 : 128, 0, edgeAtTop ? 16 : 112)
    g.addColorStop(0, 'rgba(18,24,10,1)'); g.addColorStop(0.35, 'rgba(18,24,10,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)')
    x.fillStyle = g; x.fillRect(0, 0, 8, 128)
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
  }
  // 上まぶたは縁（赤道）が uv の v=0 側＝絵の下、下まぶたは v=1 側＝絵の上
  const lidMat = new THREE.MeshStandardMaterial({ color: skinCol.clone().multiplyScalar(0.92), roughness: 0.6, map: lidTex(false) })
  const lidMatL = new THREE.MeshStandardMaterial({ color: skinCol.clone().multiplyScalar(0.92), roughness: 0.6, map: lidTex(true) })
  lidMat.userData.base = lidMat.color.clone()
  parts.eyes = []
  for (const s of [-1, 1]) {
    const eye = new THREE.Group(); eye.name = s < 0 ? 'eyeR' : 'eyeL'
    eye.position.set(s * R * 0.39, R * 0.14, R * 0.74)
    eye.rotation.y = s * 0.28
    const ball = new THREE.Group() // 目玉（向きで視線）
    const white = new THREE.Mesh(new THREE.SphereGeometry(eyeR, 32, 24), whiteMat)
    const iris = new THREE.Mesh(new THREE.CircleGeometry(eyeR * 0.5, 32), irisMat)
    iris.position.z = eyeR * 0.995
    const pupil = new THREE.Mesh(new THREE.CircleGeometry(eyeR * 0.24, 24), pupilMat)
    pupil.position.z = eyeR * 1.0
    const glint = new THREE.Mesh(new THREE.CircleGeometry(eyeR * 0.08, 12), new THREE.MeshBasicMaterial({ color: '#ffffff' }))
    glint.position.set(eyeR * 0.14, eyeR * 0.16, eyeR * 1.005)
    // 黒目は球面に沿わせる（少し前に出した円盤を球の曲面へ押し当てる）
    for (const m of [iris, pupil]) {
      const a = m.geometry.attributes.position
      for (let i = 0; i < a.count; i++) {
        const x = a.getX(i), y = a.getY(i)
        a.setZ(i, Math.sqrt(Math.max(0, eyeR * eyeR - x * x - y * y)) - eyeR * 0.995 + (m === pupil ? 0.0006 : 0))
      }
      m.geometry.computeVertexNormals()
    }
    ball.add(white, iris, pupil, glint)
    eye.add(ball)
    // まぶた: 目より少し大きい半球の殻。上は下へ、下は上へ回って閉じる
    const lidG = (up) => new THREE.SphereGeometry(eyeR * 1.08, 32, 16, 0, Math.PI * 2, up ? 0 : Math.PI / 2, Math.PI / 2)
    const lidU = new THREE.Mesh(lidG(true), lidMat), lidL = new THREE.Mesh(lidG(false), lidMatL)
    const lu = new THREE.Group(), ll = new THREE.Group()
    lu.add(lidU); ll.add(lidL)
    eye.add(lu, ll)
    head.add(eye)
    parts.eyes.push({ eye, ball, iris, pupil, glint, lu, ll, s })
  }
  parts.irisMat = irisMat; parts.whiteMat = whiteMat; parts.lidMat = lidMat; parts.lidMatL = lidMatL

  // ---------------- 眉（太い毛の房。角度と高さで感情）
  const browMat = new THREE.MeshStandardMaterial({ color: '#1f2a17', roughness: 0.9 })
  parts.brows = []
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group()
    pivot.position.set(s * R * 0.38, R * 0.44, R * 0.78)
    pivot.rotation.y = s * 0.3
    const g = new THREE.CapsuleGeometry(R * 0.07, R * 0.34, 6, 12)
    g.rotateZ(Math.PI / 2)
    // 外側を細く
    const a = g.attributes.position
    for (let i = 0; i < a.count; i++) { const x = a.getX(i); const t = (x * s) / (R * 0.2); a.setY(i, a.getY(i) * (1 - 0.35 * Math.max(0, t))); a.setZ(i, a.getZ(i) * 0.6) }
    g.computeVertexNormals()
    const m = new THREE.Mesh(g, browMat)
    pivot.add(m)
    head.add(pivot)
    parts.brows.push({ pivot, m, s })
  }

  // ---------------- 眉間のしわ・ほっぺの赤み（透明の板）
  const decal = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h
    draw(c.getContext('2d'), w, h)
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4 })
  }
  const wrinkleMat = decal(128, 128, (x, w, h) => {
    x.strokeStyle = 'rgba(20,30,10,.85)'; x.lineWidth = 7; x.lineCap = 'round'
    for (const dx of [-14, 14]) { x.beginPath(); x.moveTo(w / 2 + dx, 30); x.quadraticCurveTo(w / 2 + dx * 0.6, 64, w / 2 + dx, 98); x.stroke() }
  })
  const wrinkle = new THREE.Mesh(new THREE.PlaneGeometry(R * 0.3, R * 0.3), wrinkleMat)
  wrinkle.position.set(0, R * 0.38, R * 0.99); head.add(wrinkle)
  const blushMat = decal(128, 128, (x, w, h) => {
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 60); g.addColorStop(0, 'rgba(255,110,120,.85)'); g.addColorStop(1, 'rgba(255,110,120,0)')
    x.fillStyle = g; x.fillRect(0, 0, w, h)
    x.strokeStyle = 'rgba(220,60,80,.6)'; x.lineWidth = 4
    for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(40 + i * 18, 72); x.lineTo(50 + i * 18, 52); x.stroke() }
  })
  parts.blush = []
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(R * 0.5, R * 0.36), blushMat)
    b.position.set(s * R * 0.58, -R * 0.06, R * 0.9); b.rotation.y = s * 0.62
    head.add(b); parts.blush.push(b)
  }
  parts.wrinkleMat = wrinkleMat; parts.blushMat = blushMat

  // ---------------- お皿（白い陶器の縁と、水）
  const plate = new THREE.Group(); plate.name = 'plate'
  const prof = []
  for (let i = 0; i <= 12; i++) { const t = i / 12; prof.push(new THREE.Vector2(R * (0.3 + 0.36 * t), R * (0.02 + 0.09 * t * t))) }
  prof.push(new THREE.Vector2(R * 0.68, R * 0.12), new THREE.Vector2(R * 0.7, R * 0.09), new THREE.Vector2(R * 0.66, R * 0.06))
  const dish = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), new THREE.MeshStandardMaterial({ color: '#efe9dc', roughness: 0.22, side: THREE.DoubleSide }))
  dish.name = 'plateDish'
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(R * 0.31, 40), dish.material); bottom.rotation.x = -Math.PI / 2; bottom.position.y = R * 0.02
  const waterMat = new THREE.MeshStandardMaterial({ color: '#7fc3d8', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.85, emissive: '#3fb6ff', emissiveIntensity: 0 })
  const water = new THREE.Mesh(new THREE.CircleGeometry(R * 0.6, 48), waterMat); water.rotation.x = -Math.PI / 2; water.position.y = R * 0.085
  water.name = 'plateWater'
  // 当たり判定（見えない筒）。縁だけだと指が髪に当たって押せない
  const hitM = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })
  const plateHit = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.78, R * 0.7, R * 0.34, 24), hitM)
  plateHit.position.y = R * 0.06; plateHit.name = 'plateHit'
  plate.add(dish, bottom, water, plateHit)
  plate.position.set(0, R * 0.78, -R * 0.04); plate.scale.setScalar(0.86)
  plate.rotation.x = -0.12
  head.add(plate)
  parts.plate = plate; parts.water = water; parts.waterMat = waterMat; parts.dish = dish

  // ---------------- 髪（お皿のまわりのざんばら髪）
  const hairMat = new THREE.MeshStandardMaterial({ color: '#1c2615', roughness: 0.85 })
  const strandG = new THREE.ConeGeometry(R * 0.11, R * 0.7, 6, 1)
  strandG.scale(1, 1, 0.45)
  strandG.rotateX(Math.PI); strandG.translate(0, -R * 0.35, 0) // 先が下を向く房
  const N = 46
  const hair = new THREE.InstancedMesh(strandG, hairMat, N)
  hair.name = 'hair'
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler()
  parts.hairBase = []
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2
    // 前（顔側）は短く・おでこが出るように
    const front = Math.max(0, Math.cos(a))
    const len = 1.0 - 0.6 * front + 0.15 * Math.sin(i * 2.3)
    const pos = V(Math.sin(a) * R * 0.62, R * 0.84, Math.cos(a) * R * 0.62 - R * 0.04)
    e.set(0, a, 0); q.setFromEuler(e)
    const tilt = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), 0.95 + 0.15 * Math.sin(i * 1.7))
    q.multiply(tilt)
    const sc = V(1, len, 1)
    m4.compose(pos, q, sc)
    hair.setMatrixAt(i, m4)
    parts.hairBase.push({ pos, q: q.clone(), sc })
  }
  head.add(hair); parts.hair = hair

  head.userData.parts = parts
  head.userData.R = R
  return head
}

// 表情の数値 → 頭の部品
// ex: { lidU 0開〜1閉, lidL, squint, browY -1下〜1上, browAng -1怒り〜1困り, mouth 0〜1, smile, red 0〜1, blush 0〜1, wrinkle 0〜1,
//       lookX, lookY (-1〜1), pupil 0.6〜1.4, glow 0〜1 }
export function applyFace(head, ex, t) {
  const P = head.userData.parts, R = head.userData.R
  for (const E of P.eyes) {
    const up = Math.min(1, ex.lidU), lo = Math.min(1, ex.lidL)
    // 上まぶた: 開いた時は上に退避（-1.15rad）、閉じると前へ下りる
    E.lu.rotation.x = lerp(-1.25, 0.05, up)
    E.ll.rotation.x = lerp(1.2, -0.08, lo)
    E.ball.rotation.y = ex.lookX * 0.45
    E.ball.rotation.x = -ex.lookY * 0.35
    const ps = ex.pupil
    E.pupil.scale.setScalar(ps)
    E.iris.scale.setScalar(0.85 + 0.15 * ps)
  }
  for (const B of P.brows) {
    B.pivot.position.y = R * (0.46 + 0.09 * ex.browY)
    // browAng: -1 = 内側が下がる（怒り）, +1 = 内側が上がる（困り）
    B.pivot.rotation.z = -B.s * 0.62 * ex.browAng
  }
  P.jaw.rotation.x = 0.95 * ex.mouth
  P.beakAnchor.position.y = -R * 0.3 + R * 0.02 * ex.smile
  P.beakAnchor.scale.x = 1 + 0.06 * ex.smile
  P.wrinkleMat.opacity = ex.wrinkle
  P.blushMat.opacity = ex.blush * 0.9
  const base = P.skinMat.userData.base
  P.skinMat.color.copy(base).lerp(new THREE.Color('#c23a22'), ex.red * 0.75)
  P.lidMat.color.copy(P.lidMat.userData.base).lerp(new THREE.Color('#9c2a18'), ex.red * 0.7); P.lidMatL.color.copy(P.lidMat.color)
  P.whiteMat.color.setRGB(1, 1 - ex.red * 0.35, 1 - ex.red * 0.4)
  P.waterMat.emissiveIntensity = ex.glow * 1.6
  // お皿の水のゆらぎ
  P.water.position.y = R * (0.085 + 0.004 * Math.sin(t * 2.2))
}

export const NEUTRAL = () => ({ lidU: 0.18, lidL: 0.05, browY: 0, browAng: 0, mouth: 0, smile: 0, red: 0, blush: 0, wrinkle: 0, lookX: 0, lookY: 0, pupil: 1, glow: 0 })
