import '../mute-auto.mjs'
// 人として遊ぶ: node tools/play.mjs <シナリオ名>
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const SC = process.argv[2] || 'good'
const PORT = 8839
const srv = spawn('node', ['server.mjs'], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' })
await new Promise(r => setTimeout(r, 500))
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
const p = await ctx.newPage()
const errs = []; p.on('pageerror', e => errs.push('PE ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) }); p.on('response', r => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()) })
await p.goto(`http://localhost:${PORT}/index.html?lang=ja${process.env.Y ? '&yokai=' + process.env.Y : ''}`)
await p.waitForFunction('window.__ymReady', null, { timeout: 60000 })
await p.click('#bStart')
await p.waitForFunction('ym.G.mode==="play"', null, { timeout: 20000 })
await p.screenshot({ path: `shots/play-${SC}-0.png` })
await p.waitForTimeout(600)
const xy = async z => await p.evaluate(z => ym.zoneXY(z), z)
const tap = async (pt, hold = 60) => { await p.mouse.move(pt.x, pt.y); await p.mouse.down(); await p.waitForTimeout(hold); await p.mouse.up() }
const tempo = await p.evaluate('ym.G.brain.tempo')
const shot = async n => p.screenshot({ path: `shots/play-${SC}-${n}.png` })
if (SC === 'good') {
  const zs = ['shoulder_l', 'shoulder_r', 'shellRim', 'calf']
  let n = 0
  for (const z of zs) {
    const pt = await xy(z); if (!pt) { console.log('no', z); continue }
    for (let i = 0; i < 6; i++) { await tap(pt); await p.waitForTimeout(tempo * 1000 - 60) }
    await tap(pt, 900)
    await p.waitForTimeout(300)
    await shot(++n)
  }
  console.log(await p.evaluate('JSON.stringify({c:ym.G.brain.comfort,sat:ym.G.brain.sat,an:ym.G.brain.anger,sleep:ym.G.brain.sleep})'))
  await p.evaluate('ym.dbg.finish()')
  await p.waitForFunction('ym.G.mode==="result"', null, { timeout: 15000 })
  await p.waitForTimeout(1500)
  await shot('res')
}
if (SC === 'plate') {
  const pt = await xy('plate'); console.log('plate at', JSON.stringify(pt))
  await tap(pt)
  for (const ms of [300, 1500, 2600, 3000, 3500, 4500, 5500, 6500, 7500]) { await p.waitForTimeout(ms - (globalThis.lastMs || 0)); globalThis.lastMs = ms; await shot('t' + ms) }
  await p.waitForFunction('ym.G.mode==="result"', null, { timeout: 20000 })
  await p.waitForTimeout(1200)
  await shot('res')
}
if (SC === 'turn') {
  await p.click('#bTurn'); await p.waitForTimeout(500); await shot('mid'); await p.waitForTimeout(1200); await shot('su')
  const pt = await xy('belly'); console.log('belly', JSON.stringify(pt))
  if (pt) { for (let i = 0; i < 5; i++) { await tap(pt); await p.waitForTimeout(250) } await shot('tickle') }
}
console.log('tempo', tempo.toFixed(2), 'mode', await p.evaluate('ym.G.mode'))
if (errs.length) console.log(errs.join('\n'))
await b.close(); srv.kill()
