import '../mute-auto.mjs'
// node tools/shot.mjs <out.png> "<js>" [w h] [wait ms]
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const [, , out, code = '', Wd = '390', Hd = '844', wait = '400'] = process.argv
const PORT = 8838
const srv = spawn('node', ['server.mjs'], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' })
await new Promise(r => setTimeout(r, 500))
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
const ctx = await b.newContext({ viewport: { width: +Wd, height: +Hd }, deviceScaleFactor: 1, hasTouch: true, isMobile: true })
const p = await ctx.newPage()
const errs = []; p.on('pageerror', e => errs.push('PE ' + e.message)); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()) }); p.on('response', r => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()) })
await p.goto(`http://localhost:${PORT}/index.html?lang=${process.env.LANG2 || 'ja'}${process.env.Y ? '&yokai=' + process.env.Y : ''}`)
await p.waitForFunction('window.__ymReady', null, { timeout: 60000 }).catch(() => errs.push('timeout'))
await p.waitForTimeout(700)
if (code) { try { const r = await p.evaluate(code); if (r !== undefined) console.log(JSON.stringify(r)) } catch (e) { errs.push('EV ' + e.message) } }
await p.waitForTimeout(+wait)
await p.screenshot({ path: out })
if (errs.length) console.log(errs.slice(0, 15).join('\n'))
await b.close(); srv.kill()
