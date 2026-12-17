import '../mute-auto.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const srv = spawn('node', ['server.mjs'], { env: { ...process.env, PORT: '8842' }, stdio: 'ignore' })
await new Promise(r => setTimeout(r, 500))
const b = await chromium.launch({ args: ['--mute-audio', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const T0 = Date.now(); const ts = () => Date.now() - T0
for (let k = 0; k < 5; k++) {
  const p = await (await b.newContext()).newPage()
  p.on('request', r => { if (/\.bin|gltf/.test(r.url())) console.log(ts(), k, 'req', r.url().split('/').pop(), r.resourceType()) })
  p.on('response', r => { if (/\.bin/.test(r.url())) console.log(ts(), 'resp', r.status(), JSON.stringify(r.headers())) }); p.on('requestfinished', r => { if (/\.bin/.test(r.url())) console.log(ts(), 'finished') }); p.on('requestfailed', r => console.log(ts(), k, 'FAIL', r.url().split('/').pop(), r.failure()?.errorText))
  await p.goto('http://localhost:8842/index.html'); await p.waitForFunction('window.__ymReady', null, { timeout: 60000 })
  console.log(ts(), 'ready'); await p.waitForTimeout(300); console.log(ts(), 'close'); await p.close()
}
await b.close(); srv.kill()
