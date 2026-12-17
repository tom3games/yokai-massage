// SNS用サムネ og.png（1200x630）。node og.mjs
// 左: お皿を触られて真っ赤に怒鳴る河童（顔ワイプつき）、右: タイトルと一言
import './mute-auto.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
const ROOT = import.meta.dirname
const PORT = 8844
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 500))
const b = await chromium.launch({ ...MUTE_LAUNCH, args: [...MUTE_LAUNCH.args, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const ctx = await b.newContext({ viewport: { width: 1200, height: 630 }, locale: 'ja-JP' }); await muteContext(ctx)
const p = await ctx.newPage()
await p.addInitScript(seed => { let a = seed; Math.random = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }, +(process.env.OGSEED || 5))
await p.goto(`http://localhost:${PORT}/index.html?lang=ja`); await p.waitForFunction(() => window.__ymReady, null, { timeout: 60000 })
await p.evaluate(() => document.fonts.ready)
await p.waitForTimeout(900)
await p.addStyleTag({ content: `#hud,#hint,#burst,#lens,.mute,#bLang{display:none!important}
  #wipe{left:28px!important;bottom:28px!important;top:auto!important;width:250px!important;height:250px!important}
  body::after{content:'';position:fixed;inset:0 0 0 50%;background:linear-gradient(90deg,rgba(20,13,9,0),rgba(20,13,9,.93) 22%);z-index:30}` })
await p.evaluate(() => {
  ym.dbg.pause(); ym.dbg.start(); ym.dbg.skipIntro(); ym.dbg.step(60)
  ym.dbg.plate(); ym.dbg.step(Math.round(60 * 4.35))
  // 斜め上から、お皿を押さえて怒鳴る河童を大きく
  const c = ym.cam; c.position.set(1.05, 1.7, 1.55); c.lookAt(-0.05, 0.98, 0.05); c.fov = 40; c.setViewOffset(1200, 630, 230, 10, 1200, 630); c.updateProjectionMatrix()
  ym.dbg.step(0)
})
await p.evaluate(() => {
  const d = document.createElement('div')
  d.style.cssText = 'position:fixed;right:44px;top:0;bottom:0;width:540px;z-index:31;display:flex;flex-direction:column;justify-content:center;gap:22px;color:#f6efde;text-align:center'
  d.innerHTML = `<div style="font:900 40px/1.1 'Noto Serif JP',serif;color:#e8c77a;letter-spacing:.06em">妖怪たちの</div>
  <div style="font:900 70px/1.08 'Noto Serif JP',serif;letter-spacing:.02em;text-shadow:0 4px 0 #5a2a14">マッサージ<br>屋さん</div>
  <div style="font:700 26px/1.55 'Zen Kaku Gothic New',sans-serif">顔を見ながら、効く所を探して揉む。</div>
  <div style="align-self:center;font:900 38px/1.2 'Noto Serif JP',serif;color:#fff;background:#b8321c;padding:12px 24px;border-radius:6px;transform:rotate(-3deg);box-shadow:0 6px 0 #5c1608">お皿だけは触るな。</div>`
  document.body.appendChild(d)
})
await p.waitForTimeout(300)
await p.screenshot({ path: ROOT + '/og.png' })
await b.close(); server.kill()
console.log('ok')
