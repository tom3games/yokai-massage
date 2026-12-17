import '../mute-auto.mjs'
// コマ送りで撮る: node tools/seq.mjs <yokai> <scenario> <秒,秒,...> [w h]
//   scenario: title | play（何もしない）| forbid（禁じ手）| good（良い所を揉む）| leave（満足して帰る）| supine
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
const [, , Y = 'rokuro', SC = 'forbid', TS = '1,2,3', Wd = '390', Hd = '844'] = process.argv
const ROOT = new URL('..', import.meta.url).pathname
mkdirSync(ROOT + 'shots', { recursive: true })
const PORT = 8861
const srv = spawn('node', ['server.mjs'], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore', cwd: ROOT })
await new Promise(r => setTimeout(r, 500))
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const ctx = await b.newContext({ viewport: { width: +Wd, height: +Hd }, deviceScaleFactor: 1, locale: 'ja-JP' })
const p = await ctx.newPage()
const errs = []; p.on('pageerror', e => errs.push('PE ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/GL Driver/.test(m.text())) errs.push(m.text()) })
await p.goto(`http://localhost:${PORT}/index.html?lang=ja&yokai=${Y}`)
await p.waitForFunction('window.__ymReady', null, { timeout: 60000 })
await p.evaluate(() => ym.dbg.pause())
const steps = s => p.evaluate(n => ym.dbg.step(n), Math.round(s * 60))
await steps(1)
await p.evaluate(() => { const l = document.querySelector('#loading'); if (l) l.style.display = 'none' })
if (SC !== 'title') {
  await p.evaluate(() => document.querySelector('#bStart').click())
  for (let i = 0; i < 40; i++) { await steps(0.5); if (await p.evaluate('ym.G.mode') === 'play' && !(await p.evaluate('ym.G.seq'))) break }
}
const shot = async n => p.screenshot({ path: `${ROOT}shots/s-${Y}-${SC}-${n}.png` })
if (SC === 'forbid') {
  // 本物の指で
  const zone = Y === 'rokuro' ? 'neckMid' : Y === 'nopperabo' ? 'face' : 'plate'
  const pt = await p.evaluate(z => ym.zoneXY(z), zone)
  console.log('zone', zone, JSON.stringify(pt))
  if (Y === 'rokuro' && pt) { await p.mouse.move(pt.x, pt.y); await p.mouse.down(); await p.mouse.move(pt.x + 70, pt.y - 20, { steps: 3 }); await p.mouse.up() }
  else if (pt) await p.mouse.click(pt.x, pt.y)
  else await p.evaluate(() => ym.dbg.plate())
}
if (SC === 'good') {
  const zs = Y === 'rokuro' ? ['neckBase', 'neckMid', 'shoulder_l'] : ['shoulder_l', 'shoulder_r', 'upperBack']
  for (const z of zs) {
    const pt = await p.evaluate(z => ym.zoneXY(z), z); console.log(z, JSON.stringify(pt)); if (!pt) continue
    const tempo = await p.evaluate('ym.G.brain.tempo')
    for (let i = 0; i < 6; i++) { await p.mouse.click(pt.x, pt.y); await steps(tempo) }
  }
}
if (SC === 'supine') { await p.evaluate(() => document.querySelector('#bTurn').click()); await steps(1.6) }
if (SC === 'leave') { await p.evaluate(() => ym.dbg.finish()) }
if (process.env.CAM) { const h = await p.evaluate('ym.dbg.head()'); const [dx, dy, dz, ex = 0, ey = 0, ez = 0] = process.env.CAM.split(',').map(Number); await p.evaluate(([a, b]) => ym.dbg.cam(a, b), [[h[0] + dx, h[1] + dy, h[2] + dz], [h[0] + ex, h[1] + ey, h[2] + ez]]); }
let t0 = 0
if (process.env.EVAL) { for (const t of TS.split(',').map(Number)) { await steps(t - t0); t0 = t; console.log(t, JSON.stringify(await p.evaluate(process.env.EVAL))) } }
for (const t of TS.split(',').map(Number)) { await steps(t - t0); t0 = t; await shot(String(t).replace('.', '_')) }
console.log('mode', await p.evaluate('ym.G.mode'), JSON.stringify(await p.evaluate('({st: ym.K.st && {s: ym.K.st.stretch}, an: ym.G.brain && ym.G.brain.anger})')))
if (errs.length) console.log(errs.slice(0, 8).join('\n'))
await b.close(); srv.kill()
