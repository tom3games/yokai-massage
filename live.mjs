import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
// 公開URLの確認。node live.mjs（ログインしていないブラウザで見る）。SKIPGH=1 で GitHub ページの確認を省く
import { chromium, webkit } from 'playwright'
import { execSync } from 'node:child_process'
// 個人のアカウント名は公開リポジトリに書かない。実行時に gh から取る（2026-11-02 live.mjs に名前が文字で入ったまま5本公開していた）
const OWNER = (() => { try { return execSync('gh api user -q .login', { encoding: 'utf8' }).trim().toLowerCase() } catch { return '' } })()
// github.io は横丁へ転送されるので、横丁の版を見る
const URL0 = 'https://tom3games.com/play/yokai-massage/'
const out = []
for (const [name, bt, opts] of [['chromium', chromium, {}], ['webkit', webkit, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
  const b = await bt.launch(bt === chromium ? MUTE_LAUNCH : {}), ctx = await b.newContext({ locale: 'ja-JP', viewport: { width: 390, height: 844 }, ...opts })
  await muteContext(ctx)
  const p = await ctx.newPage()
  const errs = []
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
  p.on('requestfailed', r => { if (/kappa_body\.bin$/.test(r.url()) && r.failure()?.errorText === 'net::ERR_ABORTED') return; if (/tom3games\.com\/play\/yokai-massage\//.test(r.url())) errs.push('fail ' + r.url()) })
  await p.goto(URL0 + '?t=' + Date.now(), { waitUntil: 'networkidle' })
  await p.waitForFunction(() => window.__ymReady, null, { timeout: 60000 })
  // 遊びの通し: はじめる → 河童が寝る → 肩を数回揉む → 終わる → 結果
  await p.waitForTimeout(1200)
  await (name === 'webkit' ? p.tap('#bStart') : p.click('#bStart'))
  await p.waitForFunction(() => ym.G.mode === 'play' && !ym.G.seq, null, { timeout: 30000 })
  const pt = await p.evaluate(() => ym.zoneXY('shoulder_l'))
  for (let i = 0; i < 5 && pt; i++) { await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(700) }
  await p.screenshot({ path: `shots/live-${name}-play.png` })
  await p.evaluate(() => document.querySelector('#bEnd').click())
  await p.waitForFunction(() => ym.G.mode === 'result', null, { timeout: 30000 })
  await p.waitForTimeout(1200)
  out.push(`${name}: result=${await p.evaluate(() => document.querySelector('#rRank').dataset.r + ' ' + document.querySelector('#rTip').textContent)} v=${await p.evaluate(() => (document.querySelector('script[src*="main.js"]') || {}).src)}`)
  await p.screenshot({ path: `shots/live-${name}.png` })
  const og = await p.evaluate(async () => { const r = await fetch(document.querySelector('meta[property="og:image"]').content); return r.status + ' ' + r.headers.get('content-type') })
  out.push(`${name}: og=${og} errors=${errs.length ? errs.join(' | ') : 'none'}`)
  await b.close()
}
if (process.env.SKIPGH) { console.log(out.join('\n')); process.exit(0) }
// ログアウト状態でリポジトリ・更新履歴に個人のIDが出ていないか
const b = await chromium.launch(MUTE_LAUNCH), p = await b.newPage()
for (const u of ['https://github.com/tom3games/yokai-massage', 'https://github.com/tom3games/yokai-massage/commits/main']) {
  const res = await p.goto(u, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2500)
  out.push(`${u} status=${res.status()} owner=${OWNER && (await p.content()).toLowerCase().includes(OWNER) ? 'FOUND' : 'none'}`)
}
await b.close()
console.log(out.join('\n'))
