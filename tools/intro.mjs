import '../mute-auto.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 8839
const srv = spawn('node', ['server.mjs'], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' })
await new Promise(r => setTimeout(r, 500))
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } })
const p = await ctx.newPage()
const errs = []; p.on('pageerror', e => errs.push('PE ' + e.message))
await p.goto(`http://localhost:${PORT}/index.html?lang=ja`)
await p.waitForFunction('window.__ymReady', null, { timeout: 60000 })
await p.evaluate('ym.dbg.pause()')
await p.evaluate('document.querySelector("#bStart").click()')
const SPF = 1 / 60
let t = 0
for (const at of (process.argv[2] || '0.5,1.5,2.5,3.5,4.5,5.5').split(',').map(Number)) {
  const n = Math.round((at - t) / SPF); await p.evaluate(n => ym.dbg.step(n), n); t = at
  await p.screenshot({ path: `shots/intro-${at}.png` })
}
console.log(await p.evaluate('ym.G.mode'), errs.join('\n'))
await b.close(); srv.kill()
