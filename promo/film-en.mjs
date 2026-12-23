import '../mute-auto.mjs'   // ブラウザでは音を出さない。音は記録して後から重ねる
// X 用の縦動画（1080x1920・30fps）。字幕は結果の予告1つ。node promo/film.mjs
// ろくろ首: 来店 → 首の付け根を揉む（気持ちよさで首が少し伸びる）→ 早送り → 首を素早く引っ張る → 専用の怒り → 結果
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve, open, Recorder, mix, encode, inspect, stills } from '../../_shared/promo-film.mjs'
import { TAP_HAND_INIT } from '../../_shared/tap-hand.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')
const ROOT = new URL('..', import.meta.url).pathname
const TMP = process.env.FRAMES || join(tmpdir(), 'ym-frames-' + Date.now()); mkdirSync(TMP, { recursive: true })
const OUT_DIR = join(homedir(), 'Desktop/バカゲー動画/yt-en/raw'); mkdirSync(OUT_DIR, { recursive: true })
const OUT = join(OUT_DIR, 'yokai-massage-x-1080x1920.mp4')
const srv = await serve(ROOT, {})
const { b, p, errs } = await open({ chromium, port: srv.port, path: '/?lang=en&yokai=rokuro', ready: '__ymReady' })
await p.context().addInitScript(TAP_HAND_INIT)
await p.reload(); await p.waitForFunction(() => window.__ymReady, null, { timeout: 60000 }); await p.waitForTimeout(1500)
await p.evaluate(() => {
  const F = window.__film
  const st = document.createElement('style')
  st.textContent = `#tmSupport,[id*=upport],ins,iframe,#dbg,.adslot,[id*=ad-]{display:none!important}
  #cap{position:fixed;left:0;right:0;top:44%;z-index:50;text-align:center;font:900 24px "Zen Kaku Gothic New","Hiragino Sans",sans-serif;letter-spacing:.06em;color:#fff4d8;text-shadow:0 2px 0 #171a16,0 0 14px rgba(0,0,0,.8);pointer-events:none}
  #cap span{display:inline-block;padding:8px 18px;background:rgba(10,10,16,.74);border:1px solid rgba(255,244,216,.3);border-radius:6px}`
  document.head.appendChild(st)
  const cap = document.createElement('div'); cap.id = 'cap'; cap.innerHTML = '<span>I pulled a yokai\'s neck. Big mistake.</span>'; document.body.appendChild(cap)
  F.hookSnd(); F.on()
  const D = ym.dbg, G = ym.G
  const Q = []
  const wait = n => Q.push(k => k >= n)
  const act = fn => Q.push(() => { fn(); return true })
  const until = fn => Q.push(() => fn())
  const tap = (zone, hold = 0) => act(() => { const xy = ym.zoneXY(zone); if (xy) window.__hand && __hand.tap(xy.x, xy.y); D.touch(zone, hold) })
  // タイトル → はじめる（来店は少し見せて、座るまでは早送り）
  wait(36)
  act(() => { document.querySelector('#cap').style.display = 'none'; D.start() })
  wait(50)
  act(() => { F.fast = 4 })
  until(() => G.mode === 'play' && !G.seq)
  act(() => { F.fast = 0 })
  wait(10)
  // 人の速さで首の付け根と肩を揉む
  for (const z of ['neckBase', 'neckBase', 'neckBase', 'shoulder_l', 'neckMid', 'neckBase']) { tap(z); wait(20) }
  // 途中から早送り（気持ちよさで首が伸びていく）
  act(() => { F.fast = 4 })
  for (let i = 0; i < 10; i++) { tap(i % 2 ? 'neckMid' : 'neckBase'); wait(6) }
  act(() => { F.fast = 0 })
  wait(18)
  // 首を素早く引っ張る（指で首をなぞる）
  Q.push(k => { const a = ym.zoneXY('neckMid'); if (!a) return true; if (window.__hand) __hand.move(a.x + k * 14, a.y - k * 6); if (k === 4) { D.plate(); return true } if (k === 3) setTimeout(() => __hand.hide(), 500); return false })
  until(() => G.mode === 'result')
  wait(110)
  F.Q = Q; F.qk = 0; F.qi = 0
  F.tick = () => { if (F.fast) D.step(F.fast * 2); const s = Q[F.qi]; if (!s) return true; if (s(F.qk)) { F.qi++; F.qk = 0 } else F.qk++; return false }
})
for (let i = 0; i < 4; i++) await p.evaluate(() => window.__film.adv())
const rec = new Recorder(p, TMP)
await rec.run(F => F.tick(), { max: 30 * 45 })
const { recs, gains } = await p.evaluate(() => ({ recs: __film.rec, gains: __film.gains }))
console.log(JSON.stringify({ sec: rec.sec, errs, mode: await p.evaluate(() => [ym.G.mode, ym.G.cur]) }))
await b.close(); srv.close()
const wav = join(TMP, 'a.wav')
mix({ rec: recs, gains, dur: rec.sec, root: ROOT, out: wav })
encode({ frames: TMP, wav, out: OUT, crf: 19 })
stills(OUT, Array.from({ length: Math.floor(rec.sec / 2) }, (_, i) => i * 2 + 0.2), join(TMP, 's'))
console.log(JSON.stringify(inspect(OUT)))
console.log('stills', TMP)
