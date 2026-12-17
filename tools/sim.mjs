// 遊び方ごとの結果の分布: node tools/sim.mjs
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { makeBrain } from '../js/brain.js'
const sb = { window: {} }; sb.window = sb; vm.createContext(sb); vm.runInContext(readFileSync(new URL('../data.js', import.meta.url), 'utf8'), sb)
const ONLY_Y = process.env.Y
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
// 妖怪ごとの「良い所」（上手な人が回る場所）
const GOOD = {
  kappa: ['shoulder_l', 'shoulder_r', 'shellRim', 'back', 'calf', 'waist'],
  rokuro: ['neckBase', 'neckMid', 'shoulder_l', 'shoulder_r', 'upperBack', 'back'],
  nopperabo: ['shoulder_l', 'shoulder_r', 'neck', 'upperBack', 'back', 'waist'],
}
let P, proneZones
const BOTS = {
  idle: () => null,
  masher: (B, t) => ({ zone: 'shoulder_l', gap: 0.12 }),
  random: (B, t) => ({ zone: proneZones[Math.floor(rnd() * proneZones.length)], gap: 0.3 + rnd() * 1.2, hold: rnd() < 0.3 ? rnd() * 2.5 : 0 }),
  // 人の速さ: 良い所を回り、間隔は好みに近い（ずれあり）、たまに押す
  good: (B, t) => { const g = GOOD[P.id]; return { zone: g[Math.floor(t / 4) % g.length], gap: B.tempo + (rnd() - 0.5) * 0.4, hold: rnd() < 0.25 ? 0.6 + rnd() * 0.8 : 0 } },
  // 1か所だけ良いリズムで
  oneSpot: (B, t) => ({ zone: 'shoulder_l', gap: B.tempo }),
  // テンポを気にせず良い所を回る（0.4秒）
  fastGood: (B, t) => { const g = GOOD[P.id].slice(0, 5); return { zone: g[Math.floor(t / 3) % g.length], gap: 0.4 } },
}
for (const yid of ['kappa', 'rokuro', 'nopperabo']) {
if (ONLY_Y && ONLY_Y !== yid) continue
P = sb.YOKAI[yid]
proneZones = Object.keys(P.zones).filter(z => !P.zones[z].forbidden && z !== 'pull' && z !== 'neckRough')
console.log('---', yid)
for (const [name, bot] of Object.entries(BOTS)) {
  const out = []
  for (let r = 0; r < 30; r++) {
    seed = 1000 + r * 7919; for (let i = 0; i < 6; i++) rnd()
    const B = makeBrain(P, rnd); let next = 1, t = 0
    while (t < P.time && !B.left && !B.plate) {
      const a = bot(B, t)
      if (a && t >= next) { B.touch(a.zone, a.hold || 0); next = t + a.gap + (a.hold || 0) }
      B.tick(1 / 30); t += 1 / 30
    }
    out.push(B.result()); if (process.env.V === name) console.log(B.tempo.toFixed(2), B.knot, Math.round(B.sat), B.sleptEver, B.tapCount)
  }
  const ranks = {}; out.forEach(o => ranks[o.rank] = (ranks[o.rank] || 0) + 1)
  const avg = k => Math.round(out.reduce((a, o) => a + o[k], 0) / out.length)
  console.log(name.padEnd(9), 'sat', avg('sat'), 'tip', avg('tip'), JSON.stringify(ranks))
}
}
