// 妖怪の気持ち（見せない数値）。どこを・どの間隔で・どれだけ押したかで動く。描画とは切り離す（sim で回せる）
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))

export function makeBrain(profile, rnd = Math.random) {
  const tc = profile.tempo.min + (profile.tempo.max - profile.tempo.min) * rnd()
  const knot = profile.knots[Math.floor(rnd() * profile.knots.length)]
  const B = {
    profile, tempo: tc, knot,
    comfort: 0, discomfort: 0, tickle: 0, pain: 0, anger: 0,
    sat: 0, sleep: 0, asleep: false, sleptEver: false, satLog: [],
    fatigue: {}, lastTap: -9, streak: 0, t: 0,
    events: [], found: new Set(), plate: false, stage: 0, tapCount: 0, knotHits: 0,
  }
  const ev = (type, extra = {}) => B.events.push({ type, t: B.t, ...extra })

  B.zone = z => profile.zones[z] || {}

  // 1回のタップ（または長押しを離した時）。hold は押していた秒数
  B.touch = (zone, hold = 0) => {
    if (B.plate || B.left) return
    const Z = B.zone(zone)
    B.tapCount++
    if (Z.forbidden) { B.plate = true; B.anger = 1; ev('plate'); B.found.add('plate'); return }
    const dt = B.t - B.lastTap
    B.lastTap = B.t
    // リズム: 好きな間隔に近いほど効く。速すぎ（連打）は嫌がる
    let rhythm = 1
    if (hold < 0.35) {
      const off = Math.abs(dt - B.tempo)
      if (dt < 0.28) { rhythm = 0.15; B.discomfort = clamp(B.discomfort + 0.09); B.streak = 0; ev('rush') }
      else if (off < profile.tempo.tol) { B.streak = Math.min(8, B.streak + 1); rhythm = 1 + 0.07 * B.streak }
      else if (dt > 2.2) { rhythm = 0.85; B.streak = 0 }
      else { rhythm = 0.42; B.streak = Math.max(0, B.streak - 2); if (dt < B.tempo) B.discomfort = clamp(B.discomfort + 0.035) }
    }
    // 同じ所ばかりは効かなくなる
    const f = B.fatigue[zone] || 0
    const fresh = clamp(1 - f, 0.05, 1)
    B.fatigue[zone] = f + (hold > 0.35 ? 0.26 : 0.15)
    // 長押し（指圧）
    let pressMul = 1, hurt = 0
    if (hold >= 0.35) {
      const [g0, g1] = profile.press.good
      if (hold > profile.press.pain) { hurt = clamp((hold - profile.press.pain) * 0.9 + 0.35); pressMul = 0.1 }
      else if (hold >= g0 && hold <= g1) pressMul = 1.9
      else pressMul = 1.1
    }
    const isKnot = zone === knot || (knot === 'shellRim' && zone === 'shellRim')
    const knotMul = isKnot ? 1.85 : 1
    if (isKnot && (Z.p || 0) > 0) { B.knotHits++; if (B.knotHits >= 3) B.found.add('knot') }
    // 寝ている時に嫌な事をされると起きて不機嫌
    const wasAsleep = B.asleep
    // 速く叩いても得をしない: 好きな間隔より短い分だけ1回の効きを減らす
    const pace = hold >= 0.35 ? 1 : clamp(dt / B.tempo, 0.2, 1.15)
    let p = (Z.p || 0) * rhythm * fresh * pressMul * knotMul * pace
    if (Z.hard) { ev('hard'); p = 0 }
    if (hurt > 0) {
      B.pain = clamp(B.pain + hurt); B.discomfort = clamp(B.discomfort + hurt * 0.6); B.anger = clamp(B.anger + hurt * 0.22)
      ev('pain', { v: hurt }); B.found.add('pain')
    }
    if (Z.tk) {
      const k = Z.tk * (hold >= 0.35 ? 1.6 : 1)
      B.tickle = clamp(B.tickle + 0.34 * k)
      B.discomfort = clamp(B.discomfort + (Z.d || 0) * (B.tickle > 0.7 ? 1.6 : 1))
      if (B.tickle > 0.85) B.found.add('tickle')
      ev('tickle', { v: B.tickle })
    } else if (Z.d) {
      B.discomfort = clamp(B.discomfort + Z.d * 0.55)
      B.anger = clamp(B.anger + (Z.an || 0) + (hold >= 0.35 ? (Z.pressAn || 0) : 0))
      ev('bad', { zone })
    }
    if (p > 0) {
      B.comfort = clamp(B.comfort + p * 0.2)
      B.sat = clamp(B.sat + p * 0.62 * (B.asleep ? 1.25 : 1), 0, 100)
      ev(p > 1.1 ? 'great' : 'good', { v: p, knot: isKnot && p > 0.5 })
    }
    if (wasAsleep && (hurt > 0 || Z.tk || Z.d)) { B.asleep = false; B.sleep = 0; B.anger = clamp(B.anger + 0.14); ev('wake') }
    // 飽き: 同じ所を叩き続けると顔が曇る
    if (fresh < 0.35 && p >= 0) { B.discomfort = clamp(B.discomfort + 0.04); ev('bored') }
  }

  // 毎コマ
  B.tick = dt => {
    B.t += dt
    if (B.plate || B.left) return
    for (const k in B.fatigue) B.fatigue[k] = Math.max(0, B.fatigue[k] - dt * 0.12)
    B.comfort = Math.max(0, B.comfort - dt * (B.asleep ? 0.03 : 0.09))
    B.discomfort = Math.max(0, B.discomfort - dt * 0.11)
    B.tickle = Math.max(0, B.tickle - dt * 0.3)
    B.pain = Math.max(0, B.pain - dt * 0.35)
    B.anger = Math.max(0, B.anger - dt * 0.012)
    // 寝る: 気持ちよさが続き、嫌な事が無いと眠くなる
    const calm = B.comfort > 0.45 && B.discomfort < 0.15 && B.tickle < 0.1 && B.anger < 0.3
    if (!B.asleep) {
      B.sleep = clamp(B.sleep + (calm ? dt * 0.085 : -dt * 0.05))
      if (B.sleep >= 1) { B.asleep = true; B.sleptEver = true; B.found.add('sleep'); ev('asleep') }
    } else {
      // 寝ている間も少しずつ満足（寝かせるのも腕のうち）
      B.sat = clamp(B.sat + dt * 0.35, 0, 100)
      if (B.comfort < 0.05 && Math.random() < dt * 0.02) { B.asleep = false; B.sleep = 0.5; ev('wakeSoft') }
    }
    // 怒りの段階
    const st = B.anger >= 1 ? 4 : B.anger > 0.78 ? 3 : B.anger > 0.52 ? 2 : B.anger > 0.3 ? 1 : 0
    if (st !== B.stage) { if (st > B.stage) ev('anger', { stage: st }); B.stage = st }
    if (st >= 4 && !B.left) { B.left = true; B.found.add('storm'); ev('storm') }
  }

  // 結果
  B.result = () => {
    const sat = Math.round(B.plate ? 0 : B.sat)
    let rank = sat >= 72 ? 'gokuraku' : sat >= 42 ? 'futsu' : 'fuman'
    if (B.plate || B.left) rank = 'gekido'
    if (rank === 'gokuraku') B.found.add('gokuraku')
    let tip = 0
    if (!B.plate && !B.left) tip = Math.round(Math.pow(sat / 100, 1.6) * 5000 * profile.tipMul / 100) * 100 + (B.asleep ? 500 : 0)
    if (B.anger > 0.5 && tip > 0) tip = Math.round(tip * 0.5 / 100) * 100
    return { sat, rank, tip, anger: B.plate || B.left ? 2 : B.anger > 0.3 ? 1 : 0, found: [...B.found], knot: B.found.has('knot') ? B.knot : null }
  }
  return B
}
