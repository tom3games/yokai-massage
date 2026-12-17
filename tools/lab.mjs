import '../mute-auto.mjs'
// node tools/lab.mjs out.png "js to run before draw" [w h]
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const [, , out, code = '', W = '600', H = '800'] = process.argv
const PORT = 8837
const srv = spawn('node', ['server.mjs'], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' })
await new Promise(r => setTimeout(r, 500))
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: +W, height: +H } })
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('response', r => { if (r.status() >= 400) errs.push('404 ' + r.url()) }); p.on('console', m => { if (m.type() === 'error' || m.type() === 'log') errs.push(m.type() + ': ' + m.text()) })
await p.goto(`http://localhost:${PORT}/lab.html`)
await p.waitForFunction('window.__ready', null, { timeout: 30000 }).catch(e => errs.push('timeout'))
if (code) { try { const r = await p.evaluate(code); if (r !== undefined) console.log(JSON.stringify(r)) } catch (e) { errs.push(e.message) } }
await p.evaluate('lab.draw()').catch(() => {})
await p.screenshot({ path: out })
if (errs.length) console.log(errs.join('\n'))
await b.close(); srv.kill()
