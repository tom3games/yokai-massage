import '../mute-auto.mjs'
// 起動の詰まりを見る: node tools/dbg3.mjs <yokai>
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const srv = spawn('node', ['server.mjs'], { env: { ...process.env, PORT: '8850' }, stdio: 'ignore', cwd: new URL('..', import.meta.url).pathname })
await new Promise(r => setTimeout(r, 500))
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage()
p.on('pageerror', e => console.log('PE', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')))
p.on('console', m => console.log('C', m.type(), m.text()))
await p.goto('http://localhost:8850/index.html?lang=ja&yokai=' + (process.argv[2] || 'rokuro'))
await p.waitForTimeout(5000)
await b.close(); srv.kill()
