// 妖怪専門のもみ処: 畳・障子・施術ベッド・行灯・のれん・きゅうりの小皿
import * as THREE from 'three'


const V = (x, y, z) => new THREE.Vector3(x, y, z)
export const BED = { top: 0.72, len: 2.0, wid: 0.78, headZ: 0.95 } // 頭の側が +Z

function canvasTex(w, h, draw, rep = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = 4
  return t
}

export function makeWorld(scene) {
  const W = new THREE.Group(); W.name = 'world'
  scene.add(W)
  const mats = {}

  // ---- 畳
  const tatami = canvasTex(512, 512, (x, w, h) => {
    x.fillStyle = '#9a8b55'; x.fillRect(0, 0, w, h)
    for (let i = 0; i < h; i += 3) { x.fillStyle = `rgba(${i % 6 ? '90,80,30' : '255,250,200'},${0.06 + Math.random() * 0.06})`; x.fillRect(0, i, w, 2) }
    for (let i = 0; i < 3000; i++) { x.fillStyle = `rgba(60,50,20,${Math.random() * 0.08})`; x.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 1) }
    // 畳べり
    x.fillStyle = '#2c3a2a'; x.fillRect(0, 0, w, 26); x.fillRect(0, h - 26, w, 26)
    x.fillStyle = 'rgba(200,190,140,.25)'; for (let i = 0; i < w; i += 18) x.fillRect(i, 8, 9, 3)
  }, [2, 3])
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 8), new THREE.MeshStandardMaterial({ map: tatami, roughness: 0.85 }))
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true
  W.add(floor)

  // ---- 壁（障子と土壁）
  const shoji = canvasTex(512, 512, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#dfe6ee'); g.addColorStop(1, '#c9d2de')
    x.fillStyle = g; x.fillRect(0, 0, w, h)
    for (let i = 0; i < 600; i++) { x.fillStyle = `rgba(60,70,90,${Math.random() * 0.06})`; x.fillRect(Math.random() * w, Math.random() * h, 3, 3) }
    // 外の枯れ枝の影
    x.strokeStyle = 'rgba(20,24,34,.55)'; x.lineCap = 'round'
    const br = (x0, y0, a, L, d) => { if (d > 6 || L < 6) return; const x1 = x0 + Math.cos(a) * L, y1 = y0 + Math.sin(a) * L; x.lineWidth = Math.max(1, 9 - d * 1.5); x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); br(x1, y1, a - 0.35 - Math.random() * 0.3, L * 0.72, d + 1); if (Math.random() < 0.8) br(x1, y1, a + 0.3 + Math.random() * 0.35, L * 0.66, d + 1) }
    br(w * 0.08, h, -1.25, 120, 0)
    x.fillStyle = '#5a3c22'
    for (let i = 0; i <= 4; i++) x.fillRect(i * w / 4 - 5, 0, 10, h)
    for (let j = 0; j <= 6; j++) x.fillRect(0, j * h / 6 - 5, w, 10)
  }, [3, 1])
  const wallMat = new THREE.MeshStandardMaterial({ map: shoji, roughness: 0.9, emissive: '#5d7aa8', emissiveIntensity: 0.22, emissiveMap: shoji })
  const back = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.6), wallMat)
  back.position.set(0, 1.3, -2.6); W.add(back)
  const tsuchi = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#5e4632'; x.fillRect(0, 0, w, h); for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(${Math.random() < .5 ? '40,25,10' : '220,180,120'},${Math.random() * 0.08})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2) } }, [3, 2])
  const wall2 = new THREE.MeshStandardMaterial({ map: tsuchi, roughness: 1 })
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(8, 2.6), s < 0 ? wall2 : wallMat)
    w.position.set(s * 2.4, 1.3, 0.6); w.rotation.y = -s * Math.PI / 2; W.add(w)
  }
  const front = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.6), wall2)
  front.position.set(0, 1.3, 3.4); front.rotation.y = Math.PI; W.add(front)
  // 腰板
  const wood = new THREE.MeshStandardMaterial({ color: '#4a2f1b', roughness: 0.55 })
  for (const [x, z, ry, L] of [[0, -2.58, 0, 6], [-2.38, 0.6, Math.PI / 2, 8], [2.38, 0.6, -Math.PI / 2, 8]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(L, 0.32, 0.04), wood); b.position.set(x, 0.16, z); b.rotation.y = ry; b.receiveShadow = true; W.add(b)
  }

  // ---- 施術ベッド（木の台・白いシーツ・枕）
  const bed = new THREE.Group(); bed.name = 'bed'
  const frameMat = new THREE.MeshStandardMaterial({ color: '#6b4325', roughness: 0.45 })
  const legG = new THREE.BoxGeometry(0.07, BED.top - 0.12, 0.07)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const l = new THREE.Mesh(legG, frameMat); l.position.set(sx * (BED.wid / 2 - 0.06), (BED.top - 0.12) / 2, sz * (BED.len / 2 - 0.08)); l.castShadow = true; bed.add(l)
  }
  const frame = new THREE.Mesh(new THREE.BoxGeometry(BED.wid, 0.06, BED.len), frameMat); frame.position.y = BED.top - 0.15; frame.castShadow = true; bed.add(frame)
  // マット（角の丸い厚み）
  const matG = new THREE.BoxGeometry(BED.wid, 0.1, BED.len, 8, 2, 16)
  const mp = matG.attributes.position
  for (let i = 0; i < mp.count; i++) { const x = mp.getX(i), y = mp.getY(i), z = mp.getZ(i); const ex = Math.max(0, Math.abs(x) - BED.wid / 2 + 0.05) / 0.05; if (y > 0) mp.setY(i, y - 0.03 * ex * ex) ; mp.setZ(i, z) }
  matG.computeVertexNormals()
  const sheet = canvasTex(256, 512, (x, w, h) => { x.fillStyle = '#f4f1ea'; x.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { x.strokeStyle = `rgba(120,110,100,${Math.random() * 0.06})`; x.beginPath(); const y = Math.random() * h; x.moveTo(0, y); x.bezierCurveTo(w * 0.3, y + 10, w * 0.6, y - 10, w, y + Math.random() * 6); x.stroke() } })
  const mat = new THREE.Mesh(matG, new THREE.MeshStandardMaterial({ map: sheet, roughness: 0.95 }))
  mat.position.y = BED.top - 0.07; mat.receiveShadow = true; mat.castShadow = true; mat.name = 'bedMat'
  bed.add(mat)
  // 枕（頭の側）
  const pg = new THREE.SphereGeometry(0.2, 24, 12); pg.scale(1.3, 0.32, 0.8)
  const pillow = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: '#e9ded0', roughness: 0.9 }))
  pillow.position.set(0, BED.top + 0.03, BED.len / 2 - 0.2); pillow.receiveShadow = true; pillow.name = 'pillow'
  bed.add(pillow)
  // 足もとのたたんだタオル
  const towel = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.24), new THREE.MeshStandardMaterial({ color: '#7d9ab9', roughness: 1 }))
  towel.position.set(0.12, BED.top + 0.01, -BED.len / 2 + 0.16); towel.rotation.y = 0.15; towel.castShadow = true
  bed.add(towel)
  W.add(bed)

  // ---- 小机（きゅうりの小皿・水差し・オイル）
  const table = new THREE.Group()
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.4), frameMat); top.position.y = 0.5; top.castShadow = true; top.receiveShadow = true; table.add(top)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 0.04), frameMat); l.position.set(sx * 0.21, 0.25, sz * 0.16); table.add(l) }
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.025, 32), new THREE.MeshStandardMaterial({ color: '#e8e2d4', roughness: 0.3 }))
  dish.position.set(-0.08, 0.535, 0); table.add(dish)
  const cuke = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.16, 6, 12), new THREE.MeshStandardMaterial({ color: '#2f5a1e', roughness: 0.5 }))
  cuke.rotation.z = Math.PI / 2; cuke.rotation.y = 0.4; cuke.position.set(-0.08, 0.565, 0); cuke.castShadow = true; table.add(cuke)
  const cuke2 = cuke.clone(); cuke2.position.set(-0.06, 0.57, 0.035); cuke2.rotation.y = -0.2; table.add(cuke2)
  const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.16, 16), new THREE.MeshStandardMaterial({ color: '#c98b2c', roughness: 0.15, transparent: true, opacity: 0.85 }))
  bottle.position.set(0.14, 0.6, -0.05); table.add(bottle)
  table.position.set(-0.85, 0, 0.9); table.rotation.y = 0.2
  W.add(table)

  // ---- 行灯（あたたかい光）
  const andon = new THREE.Group()
  const paper = canvasTex(128, 256, (x, w, h) => { x.fillStyle = '#ffe2a8'; x.fillRect(0, 0, w, h); x.fillStyle = '#3d2814'; x.fillRect(0, 0, w, 8); x.fillRect(0, h - 8, w, 8); x.fillRect(w / 2 - 3, 0, 6, h) })
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.48, 0.26), new THREE.MeshStandardMaterial({ map: paper, emissive: '#ffb860', emissiveIntensity: 1.4, emissiveMap: paper, roughness: 1 }))
  lamp.position.y = 0.42; andon.add(lamp)
  const lampLight = new THREE.PointLight('#ff9d45', 1.6, 4, 1.6); lampLight.position.y = 0.45; andon.add(lampLight)
  andon.position.set(1.15, 0, -1.6); W.add(andon)

  // ---- 吊り灯（ベッドの上）
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.26, 0.2, 24, 1, true), new THREE.MeshStandardMaterial({ color: '#e9c98e', emissive: '#ffb860', emissiveIntensity: 0.9, side: THREE.DoubleSide, roughness: 1 }))
  shade.position.set(0.15, 2.82, 0.05); W.add(shade)
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.6, 6), new THREE.MeshBasicMaterial({ color: '#1a120c' })); cord.position.set(0.15, 3.2, 0.05); W.add(cord)
  // ---- のれん（入口。帰る時にくぐる）
  const noren = new THREE.Group(); noren.name = 'noren'
  const nTex = canvasTex(512, 256, (x, w, h) => {
    x.fillStyle = '#23324f'; x.fillRect(0, 0, w, h)
    x.fillStyle = '#efe6d2'; x.font = '900 150px "Noto Serif JP","Hiragino Mincho ProN",serif'; x.textAlign = 'center'; x.textBaseline = 'middle'
    x.fillText('揉', w / 2, h * 0.56)
    x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 6; for (let i = 1; i < 3; i++) { x.beginPath(); x.moveTo(i * w / 3, 40); x.lineTo(i * w / 3, h); x.stroke() }
  })
  nTex.repeat.set(1, 1)
  const nr = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.6, 12, 6), new THREE.MeshStandardMaterial({ map: nTex, roughness: 1, side: THREE.DoubleSide }))
  nr.position.y = 1.75; noren.add(nr)
  const doorway = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.05), new THREE.MeshBasicMaterial({ color: '#1a120c' }))
  doorway.position.set(0, 1.02, -0.005); noren.add(doorway)
  noren.position.set(-1.4, 0, -2.57)
  W.add(noren)
  mats.noren = nr

  // ---- 障子の向こうを横切る影（ときどき）
  const shadowTex = canvasTex(256, 512, (x, w, h) => {
    x.fillStyle = 'rgba(10,12,20,.9)'
    // 唐傘おばけ風: 傘と一本足
    x.beginPath(); x.moveTo(w * 0.5, h * 0.12); x.quadraticCurveTo(w * 0.05, h * 0.22, w * 0.04, h * 0.42); x.lineTo(w * 0.96, h * 0.42); x.quadraticCurveTo(w * 0.95, h * 0.22, w * 0.5, h * 0.12); x.fill()
    x.fillRect(w * 0.47, h * 0.4, w * 0.06, h * 0.42)
    x.beginPath(); x.ellipse(w * 0.5, h * 0.86, w * 0.1, h * 0.05, 0, 0, Math.PI * 2); x.fill()
  })
  shadowTex.wrapS = shadowTex.wrapT = THREE.ClampToEdgeWrapping
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.8), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0, depthWrite: false, fog: false }))
  shadow.position.set(0, 1.0, -2.585); W.add(shadow)

  // ---- 見送りの影: 帰る客を、障子の向こうで立ち止まって振り返る妖怪（背を向けて歩く形 → 振り返った形）
  const figure = (back) => canvasTex(256, 512, (x, w, h) => {
    x.fillStyle = 'rgba(8,10,18,.92)'
    // 頭（細長い）とちょんまげ
    const hx = back ? 138 : 150
    x.beginPath(); x.ellipse(hx, 100, 27, 47, back ? -0.12 : 0.1, 0, Math.PI * 2); x.fill()
    x.beginPath(); x.ellipse(back ? 130 : 120, 52, 7, 12, back ? 0.5 : -0.5, 0, Math.PI * 2); x.fill()
    // 鼻（進む向き = 右。振り返ると左へ出る）
    x.beginPath(); x.moveTo(back ? 118 : 172, 104); x.lineTo(back ? 100 : 190, 116); x.lineTo(back ? 120 : 170, 124); x.fill()
    // 猫背の着物
    x.beginPath(); x.moveTo(120, 138); x.quadraticCurveTo(176, 140, 184, 190); x.lineTo(196, 310); x.lineTo(92, 326); x.lineTo(78, 214); x.quadraticCurveTo(80, 160, 120, 138); x.fill()
    // 脚（歩幅）
    x.beginPath(); x.moveTo(104, 316); x.lineTo(132, 316); x.lineTo(96, 470); x.lineTo(70, 466); x.fill()
    x.beginPath(); x.moveTo(146, 316); x.lineTo(178, 312); x.lineTo(212, 452); x.lineTo(186, 458); x.fill()
    x.beginPath(); x.ellipse(82, 472, 20, 7, 0, 0, Math.PI * 2); x.fill(); x.beginPath(); x.ellipse(204, 458, 20, 7, 0, 0, Math.PI * 2); x.fill()
    // 腕と提灯
    x.lineWidth = 12; x.lineCap = 'round'; x.strokeStyle = 'rgba(8,10,18,.92)'; x.beginPath(); x.moveTo(166, 176); x.lineTo(206, 262); x.stroke()
    const g = x.createRadialGradient(212, 282, 2, 212, 282, 30); g.addColorStop(0, 'rgba(255,214,140,1)'); g.addColorStop(0.5, 'rgba(255,150,70,.8)'); g.addColorStop(1, 'rgba(255,120,40,0)')
    x.fillStyle = g; x.beginPath(); x.arc(212, 282, 30, 0, Math.PI * 2); x.fill()
    if (back) {
      // 振り返った顔: 黄色い目が2つ、こちら（左）を向く
      x.fillStyle = 'rgba(255,214,60,1)'
      x.beginPath(); x.ellipse(128, 96, 5, 3.2, 0.2, 0, Math.PI * 2); x.fill()
      x.beginPath(); x.ellipse(144, 94, 5, 3.2, -0.1, 0, Math.PI * 2); x.fill()
    }
  })
  const texWalk = figure(false), texLook = figure(true)
  for (const t of [texWalk, texLook]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
  const fare = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.8), new THREE.MeshBasicMaterial({ map: texWalk, transparent: true, opacity: 0, depthWrite: false, fog: false }))
  fare.position.set(-0.4, 1.0, -2.583); W.add(fare)
  let F = null
  function farewell(dur) { F = { t: 0, turn: Math.max(1.2, dur * 0.72), x0: -0.45, pose: 0 } }
  function farewellTick(dt) {
    if (!F) return
    F.t += dt
    const t = F.t, tt = F.turn
    const M = fare.material
    const SP = 0.42
    let x, look = false, sx = 1, op
    if (t < tt) { x = F.x0 + SP * t; op = Math.min(1, t / 0.5) * 0.9 }
    else {
      const a = t - tt
      x = F.x0 + SP * tt
      // 立ち止まる（0.15秒）→ 振り返る（影が一瞬細くなってから開く）→ 少し間を置く → また前を向いて歩き去る
      if (a < 0.15) { look = false }
      else if (a < 0.4) { const u = (a - 0.15) / 0.25; sx = Math.abs(1 - 2 * u) * 0.85 + 0.15; look = u > 0.5 }
      else if (a < 1.9) { look = true; fare.rotation.z = Math.sin(a * 5) * 0.025 }
      else if (a < 2.15) { const u = (a - 1.9) / 0.25; sx = Math.abs(1 - 2 * u) * 0.85 + 0.15; look = u < 0.5 }
      else { look = false; x += SP * (a - 2.15) * 1.2 }
      op = a > 2.5 ? Math.max(0, 1 - (a - 2.5) / 0.9) * 0.9 : 0.9
      if (a > 3.5) { F = null; M.opacity = 0; return }
    }
    M.map = look ? texLook : texWalk
    M.opacity = op
    fare.scale.x = sx
    fare.position.x = x
    fare.position.y = 1.0 + (look ? 0 : Math.abs(Math.sin(t * 5)) * 0.015)
    if (!look) fare.rotation.z = 0
  }

  // ---- 人魂（青白い火がゆらゆら漂う）
  const hTex = canvasTex(64, 64, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(235,255,255,1)'); g.addColorStop(0.25, 'rgba(120,220,255,.85)'); g.addColorStop(0.6, 'rgba(40,120,220,.25)'); g.addColorStop(1, 'rgba(0,40,120,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h) })
  hTex.wrapS = hTex.wrapT = THREE.ClampToEdgeWrapping
  const hitodama = []
  for (const [hx, hy, hz, ph] of [[-1.9, 1.7, -1.9, 0], [1.9, 2.0, -0.6, 2.1], [-1.7, 1.3, 1.9, 4.2], [-0.52, 1.0, -0.7, 1.3]]) {
    const g = new THREE.Group()
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: hTex, color: '#bff4ff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
    core.scale.set(0.22, 0.3, 1); g.add(core)
    const tail = new THREE.Sprite(new THREE.SpriteMaterial({ map: hTex, color: '#3c9cff', transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
    tail.scale.set(0.14, 0.3, 1); tail.position.y = 0.13; g.add(tail)
    const L = new THREE.PointLight('#5fb8ff', 0.5, 2.2, 1.8); g.add(L)
    g.position.set(hx, hy, hz); W.add(g)
    hitodama.push({ g, core, tail, L, base: new THREE.Vector3(hx, hy, hz), ph })
  }

  // ---- のれんの奥の暗がりに光る目（ときどき瞬く）
  const eyeM = new THREE.MeshBasicMaterial({ color: '#ffd23a', transparent: true, opacity: 0, fog: false })
  const eyes = new THREE.Group()
  for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.CircleGeometry(0.022, 12), eyeM); e.scale.y = 0.55; e.position.set(sx * 0.07, 0, 0); eyes.add(e) }
  eyes.position.set(0.18, 1.25, 0.01); noren.add(eyes)

  // ---- 入口の赤い提灯
  const chTex = canvasTex(128, 256, (x, w, h) => {
    x.fillStyle = '#c8321e'; x.fillRect(0, 0, w, h)
    x.strokeStyle = 'rgba(60,10,5,.45)'; x.lineWidth = 3; for (let i = 14; i < h; i += 16) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke() }
    x.fillStyle = '#1a0a06'; x.font = '900 72px "Noto Serif JP","Hiragino Mincho ProN",serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('妖', w / 2, h * 0.5)
    x.fillRect(0, 0, w, 12); x.fillRect(0, h - 12, w, 12)
  })
  chTex.wrapS = chTex.wrapT = THREE.ClampToEdgeWrapping
  const chG = new THREE.SphereGeometry(0.15, 24, 16); chG.scale(1, 1.35, 1)
  const chochin = new THREE.Mesh(chG, new THREE.MeshStandardMaterial({ map: chTex, emissive: '#ff5a2a', emissiveIntensity: 1.1, emissiveMap: chTex, roughness: 1 }))
  chochin.position.set(-0.75, 2.05, -2.35); W.add(chochin)
  const chL = new THREE.PointLight('#ff4a20', 1.2, 2.6, 1.8); chL.position.copy(chochin.position); chL.position.z += 0.2; W.add(chL)

  let shadowT = 6
  function tick(dt, t) {
    // 行灯と提灯の火の揺らぎ
    const fl = 0.86 + Math.sin(t * 11.3) * 0.05 + Math.sin(t * 17.1 + 1) * 0.04 + (Math.random() - 0.5) * 0.05
    lampLight.intensity = 1.6 * fl; chL.intensity = 1.2 * (0.9 + Math.sin(t * 7.7) * 0.06 + (Math.random() - 0.5) * 0.04)
    chochin.rotation.z = Math.sin(t * 0.9) * 0.04
    for (const h of hitodama) {
      const p = h.ph + t
      h.g.position.set(h.base.x + Math.sin(p * 0.37) * 0.25, h.base.y + Math.sin(p * 0.9) * 0.12, h.base.z + Math.cos(p * 0.29) * 0.3)
      const f = 0.85 + Math.sin(p * 9) * 0.08 + (Math.random() - 0.5) * 0.08
      h.core.material.opacity = f; h.L.intensity = 0.5 * f
      h.tail.position.x = -Math.sin(p * 0.37) * 0.04; h.tail.scale.y = 0.26 + Math.sin(p * 6) * 0.05
    }
    // 障子の影: 待ってから、左から右へゆっくり横切る
    farewellTick(dt)
    shadowT -= dt
    if (F) shadowT = Math.max(shadowT, 6)
    if (shadowT < 0) {
      const u = -shadowT / 7
      shadow.position.x = -2.8 + u * 5.6; shadow.position.y = 1.0 + Math.abs(Math.sin(u * 18)) * 0.08
      shadow.material.opacity = Math.min(1, u * 6, (1 - u) * 6) * 0.55
      if (u >= 1) { shadowT = 14 + Math.random() * 10; shadow.material.opacity = 0 }
    }
    // 光る目: ときどき開いて、瞬いて、閉じる
    const ec = (t % 23) / 23
    eyeM.opacity = ec > 0.55 && ec < 0.75 ? (Math.sin(t * 2.7) > -0.9 ? 0.9 : 0) : 0
  }

  return { W, bed, pillow, noren, nr, lampLight, table, tick, farewell, farewellState: () => F ? { t: F.t, turn: F.turn } : null, fareInfo: () => ({ on: !!F, look: fare.material.map === texLook, op: fare.material.opacity, x: fare.position.x }) }
}
