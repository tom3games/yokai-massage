import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
// 妖怪たちのマッサージ屋さん の検査。node verify.mjs
import { chromium, webkit } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
const ROOT = import.meta.dirname
mkdirSync(ROOT + '/shots', { recursive: true })
const PORT = Number(process.env.VPORT || 8841)
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 500))
const URL0 = `http://localhost:${PORT}/`
let pass = 0, fail = 0
async function t(name, fn) {
  let line
  try { const r = await fn(); if (r === false) throw new Error('false'); pass++; line = `ok   ${name}${r && r !== true ? '  ' + JSON.stringify(r) : ''}` }
  catch (e) { fail++; line = `FAIL ${name}  ${e.message.split('\n')[0]}` }
  console.log(line)
}
const expect = (c, msg) => { if (!c) throw new Error(msg) }
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
async function open(browser, opts = {}, q = '', y = 'kappa') {
  const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 390, height: 844 }, ...opts })
  await muteContext(ctx)
  await ctx.addInitScript(() => { try { localStorage.clear() } catch (e) {} })
  const p = await ctx.newPage(); p.errs = []
  p.on('pageerror', e => p.errs.push('pageerror ' + e.message))
  p.on('console', m => { if (m.type() === 'error' && !/GL Driver|GPU stall/.test(m.text())) p.errs.push('console ' + m.text()) })
  // three の FileLoader は本体をストリームで読むため、読み終えた .bin を Chromium が ERR_ABORTED と報告することがある（模型は読めている・起動の印 __ymReady で確かめる）
  p.on('requestfailed', r => { if (/models\/\w+_body\.(bin|gltf)(\?v=\d+)?$/.test(r.url()) && r.failure()?.errorText === 'net::ERR_ABORTED') return; if (!/fonts\.(googleapis|gstatic)|tom3games\.com|googletagmanager/.test(r.url())) p.errs.push('reqfail ' + r.url()) })
  p.on('response', r => { if (r.status() >= 400 && r.url().startsWith(URL0)) p.errs.push(r.status() + ' ' + r.url()) })
  await p.goto(URL0 + 'index.html' + (q ? q + '&' : '?') + (y ? 'yokai=' + y : 'x=1')); await p.waitForFunction(() => window.__ymReady, null, { timeout: 60000 })
  await p.waitForFunction(() => window.__ymAllLoaded, null, { timeout: 60000 })
  await p.evaluate(() => ym.dbg.pause())
  return p
}
const overflow = p => p.evaluate(() => {
  const W = document.documentElement.clientWidth, bad = []
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('[hidden]') || el.closest('#burst,#lens,#loading,#how,svg') || (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true, opacityProperty: true }))) continue
    const r = el.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1)) bad.push((el.id || el.className || el.tagName) + ':' + Math.round(r.left) + '-' + Math.round(r.right))
  }
  return { sw: document.documentElement.scrollWidth, W, bad: bad.slice(0, 5) }
})
const fit = q => q.evaluate(() => {
  const H = innerHeight, de = document.documentElement, over = []
  if (de.scrollHeight > H + 1) over.push('page:' + de.scrollHeight)
  for (const el of document.querySelectorAll('button, a, #wipe, #pochi')) {
    if (el.closest('[hidden]') || el.closest('#how') || (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true, opacityProperty: true }))) continue
    const r = el.getBoundingClientRect(); if (!r.width) continue
    if (r.bottom > H + 1 || r.top < -1) over.push((el.id || el.textContent.trim().slice(0, 8)) + ':' + Math.round(r.top) + '-' + Math.round(r.bottom))
  }
  return { H, over: over.slice(0, 6) }
})
const steps = (p, sec) => p.evaluate(n => ym.dbg.step(n), Math.round(sec * 60))
const mode = p => p.evaluate(() => ym.G.mode)
async function toPlay(p) {
  await p.evaluate(() => document.querySelector('#bStart').click())
  for (let i = 0; i < 40; i++) { await steps(p, 0.5); if (await mode(p) === 'play' && !(await p.evaluate(() => ym.G.seq))) return true }
  throw new Error('play に入らない: ' + await mode(p))
}
async function toResult(p, max = 30) {
  for (let i = 0; i < max * 2; i++) { await steps(p, 0.5); if (await mode(p) === 'result') { await steps(p, 1); return true } }
  throw new Error('結果に行かない: ' + await mode(p))
}
const res = p => p.evaluate(() => ({ rank: document.querySelector('#rRank').dataset.r, tip: document.querySelector('#rTip').textContent, com: document.querySelector('#rCom').textContent }))

const browser = await chromium.launch({ ...MUTE_LAUNCH, args: [...MUTE_LAUNCH.args, ...GL] })
const p = await open(browser)
await t('起動時にエラーが出ない', async () => { expect(p.errs.length === 0, p.errs.join('|')) })
await t('ブラウザの拡大が起きない', async () => {
  const r = await p.evaluate(() => {
    const vp = document.querySelector('meta[name=viewport]').content
    const g = new Event('gesturestart', { cancelable: true }); document.dispatchEvent(g)
    const w = new WheelEvent('wheel', { ctrlKey: true, deltaY: -10, bubbles: true, cancelable: true }); window.dispatchEvent(w)
    return { vp, gesture: g.defaultPrevented, wheel: w.defaultPrevented, ta: getComputedStyle(document.documentElement).touchAction, us: getComputedStyle(document.body).userSelect }
  })
  expect(/user-scalable=no/.test(r.vp) && r.gesture && r.wheel && r.ta === 'manipulation' && r.us === 'none', JSON.stringify(r))
})
await t('OGP 一式がある', async () => {
  const r = await p.evaluate(() => ['og:title', 'og:description', 'og:image', 'og:url', 'og:type'].map(k => !!document.querySelector(`meta[property="${k}"]`)).concat(!!document.querySelector('meta[name="twitter:card"]')))
  expect(r.every(Boolean), JSON.stringify(r))
})
await t('声と音のファイルが全部ある', async () => {
  const miss = await p.evaluate(async () => { const out = []; for (const k in window.Snd.files) for (const u of window.Snd.files[k]) { const r = await fetch(u, { method: 'HEAD' }); if (!r.ok) out.push(u) } return out })
  expect(!miss.length, miss.join(','))
})
await t('何もしないと「不満」・チップ0円', async () => {
  await toPlay(p)
  await steps(p, 61)
  await toResult(p)
  const r = await res(p)
  expect(r.rank === 'fuman' && /^0/.test(r.tip), JSON.stringify(r)); return r
})
await p.close()

// お皿 → 専用の激怒（ワイプは出たまま・顔が赤い・帰る）→ 0円
{
  const q = await open(browser)
  await t('お皿を指で押すと、固まる→赤くなって怒鳴る→帰る→激怒・0円', async () => {
    await toPlay(q); await steps(q, 1)
    const pt = await q.evaluate(() => ym.zoneXY('plate'))
    expect(pt, 'お皿の画面座標が無い')
    await q.mouse.click(pt.x, pt.y)
    await steps(q, 1.2)
    const a = await q.evaluate(() => ({ mode: ym.G.mode, wipe: !document.querySelector('#wipe').hidden, red: +ym.G.ex.red.toFixed(2), hud: document.querySelector('#hud').hidden }))
    await steps(q, 2.2)
    await q.screenshot({ path: ROOT + '/shots/v-plate-shout.png' })
    const b = await q.evaluate(() => ({ red: +ym.G.ex.red.toFixed(2), mouth: +ym.G.ex.mouth.toFixed(2), wipe: !document.querySelector('#wipe').hidden }))
    await toResult(q)
    const r = { ...(await res(q)), wipe: await q.evaluate(() => !document.querySelector('#wipe').hidden) }
    await q.screenshot({ path: ROOT + '/shots/v-plate-result.png' })
    expect(a.wipe && a.red < 0.25 && a.hud, '静止の間: ' + JSON.stringify(a))
    expect(b.red > 0.6 && b.mouth > 0.5 && b.wipe, '怒鳴る時: ' + JSON.stringify(b))
    expect(r.rank === 'gekido' && /^0/.test(r.tip) && !r.wipe, '結果: ' + JSON.stringify(r))
    return { a, b, r }
  })
  await t('お皿の後もエラーなし', async () => { expect(q.errs.length === 0, q.errs.join('|')) })
  await q.close()
}

// 上手に揉む（本物の指・好みの間隔で、良い所を回る・指圧も入れる）
{
  const q = await open(browser)
  await t('良い所を好みの間隔で揉むと満足が上がる', async () => {
    await toPlay(q); await steps(q, 1)
    const tempo = await q.evaluate(() => ym.G.brain.tempo)
    for (const z of ['shoulder_l', 'shoulder_r', 'shellRim', 'calf', 'shoulder_l', 'shellRim', 'shoulder_r']) {
      const pt = await q.evaluate(z => ym.zoneXY(z), z)
      expect(pt, z + ' の画面座標が無い')
      for (let i = 0; i < 5; i++) { await q.mouse.click(pt.x, pt.y); await steps(q, tempo) }
      await q.mouse.move(pt.x, pt.y); await q.mouse.down(); await steps(q, 0.9); await q.mouse.up(); await steps(q, 0.6)
    }
    const b = await q.evaluate(() => ({ tempo: +ym.G.brain.tempo.toFixed(2), sat: Math.round(ym.G.brain.sat), anger: +ym.G.brain.anger.toFixed(2), found: [...ym.G.brain.found] }))
    await q.screenshot({ path: ROOT + '/shots/v-good.png' })
    expect(b.sat >= 25 && b.anger < 0.3, JSON.stringify(b))
    await q.evaluate(() => document.querySelector('#bEnd').click())
    await toResult(q)
    const r = await res(q)
    await q.screenshot({ path: ROOT + '/shots/v-good-result.png' })
    expect(r.rank !== 'gekido' && !/^0/.test(r.tip), JSON.stringify(r))
    return { ...b, ...r }
  })
  await t('連打は満足にならない（同じ所を0.12秒おきに60回）', async () => {
    await q.evaluate(() => document.querySelector('#bAgain').click())
    await toPlay(q); await steps(q, 1)
    const pt = await q.evaluate(() => ym.zoneXY('shoulder_l'))
    for (let i = 0; i < 60; i++) { await q.mouse.click(pt.x, pt.y); await steps(q, 0.12) }
    const b = await q.evaluate(() => ({ sat: Math.round(ym.G.brain.sat), dis: +ym.G.brain.discomfort.toFixed(2) }))
    expect(b.sat < 15, JSON.stringify(b)); return b
  })
  await t('上手の通し・もう一回もエラーなし', async () => { expect(q.errs.length === 0, q.errs.join('|')) })
  await q.close()
}

// 寝返り・くすぐり・押しすぎ
{
  const q = await open(browser)
  await t('仰向けにすると腹とお皿が押せ、顔ワイプは出たまま', async () => {
    await toPlay(q)
    await q.evaluate(() => document.querySelector('#bTurn').click())
    await steps(q, 1.6)
    const r = await q.evaluate(() => ({ pose: ym.G.pose, wipe: !document.querySelector('#wipe').hidden, belly: !!ym.zoneXY('belly'), plate: !!ym.zoneXY('plate') }))
    await q.screenshot({ path: ROOT + '/shots/v-supine.png' })
    expect(r.pose === 'supine' && r.wipe && r.belly && r.plate, JSON.stringify(r)); return r
  })
  await t('腹をくすぐると笑い、長く押しすぎると痛がる', async () => {
    const pt = await q.evaluate(() => ym.zoneXY('belly'))
    for (let i = 0; i < 4; i++) { await q.mouse.click(pt.x, pt.y); await steps(q, 0.3) }
    const a = +(await q.evaluate(() => ym.G.brain.tickle)).toFixed(2)
    await q.evaluate(() => document.querySelector('#bTurn').click()); await steps(q, 1.6)
    const sp = await q.evaluate(() => ym.zoneXY('shoulder_r'))
    await q.mouse.move(sp.x, sp.y); await q.mouse.down(); await steps(q, 2.4); await q.mouse.up(); await steps(q, 0.1)
    const b = await q.evaluate(() => ({ found: [...ym.G.brain.found] }))
    expect(a > 0.3 && b.found.includes('pain'), JSON.stringify({ a, b })); return { tickle: a, ...b }
  })
  await t('寝返りの通しもエラーなし', async () => { expect(q.errs.length === 0, q.errs.join('|')) })
  await q.close()
}

// 3サイズ × 画面で一画面に収まる・はみ出し・3言語
for (const [w, h, name] of [[360, 640, 'small'], [375, 553, 'low'], [390, 844, 'phone'], [430, 932, 'max'], [402, 690, 'xapp']]) {
  for (const lang of ['ja', 'en', 'ko']) {
    if (name !== 'small' && lang !== 'ja') continue
    const q = await open(browser, { viewport: { width: w, height: h } }, '?lang=' + lang)
    const views = {}
    await steps(q, 0.3); await q.waitForTimeout(1000)
    views.title = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-${lang}-title.png` })
    const ot = await overflow(q)
    await toPlay(q); await steps(q, 0.5)
    views.play = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-${lang}-play.png` })
    const op = await overflow(q)
    const lay = await q.evaluate(() => { const a = document.querySelector('#wipe').getBoundingClientRect(), b = document.querySelector('#bTurn').getBoundingClientRect(); return { wipeR: Math.round(a.right), turnL: Math.round(b.left), wipeW: Math.round(a.width), iw: innerWidth } })
    await q.evaluate(() => document.querySelector('#bEnd').click()); await toResult(q)
    views.result = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-${lang}-result.png` })
    const or = await overflow(q)
    for (const [v, r] of Object.entries(views)) await t(`一画面に収まる ${name} ${lang} ${v}`, async () => { expect(!r.over.length, JSON.stringify(r)) })
    await t(`${name} ${lang}: はみ出しなし・ワイプとボタンが重ならない・エラーなし`, async () => {
      for (const o of [ot, op, or]) expect(o.sw <= o.W && !o.bad.length, JSON.stringify(o))
      expect(lay.wipeR < lay.turnL && lay.wipeW >= 100 && lay.wipeW <= Math.max(151, lay.iw * 0.33), JSON.stringify(lay))
      expect(!q.errs.length, q.errs.join('|'))
    })
    await q.close()
  }
}

// ---------------------------------------------------------------- 見送りの影（満足して帰る時も、怒って帰る時も）
const fareWatch = async (q, secMax = 14) => {
  let seenLook = false, seenOn = false
  for (let i = 0; i < secMax * 5; i++) {
    await steps(q, 0.2)
    const f = await q.evaluate(() => ym.world.fareInfo())
    if (f.on) seenOn = true
    if (f.on && f.look && f.op > 0.5) seenLook = true
    if (await mode(q) === 'result') break
  }
  return { seenOn, seenLook }
}
{
  const q = await open(browser)
  await t('満足して帰る時: 客は立ち上がって帰り、影が立ち止まって振り返る', async () => {
    await toPlay(q); await steps(q, 1)
    const tempo = await q.evaluate(() => ym.G.brain.tempo)
    const pt = await q.evaluate(() => ym.zoneXY('shoulder_l'))
    for (let i = 0; i < 6; i++) { await q.mouse.click(pt.x, pt.y); await steps(q, tempo) }
    await q.evaluate(() => document.querySelector('#bEnd').click())
    // 感想のあと、歩いて帰る（結果へすぐ飛ばない）
    let walked = false
    for (let i = 0; i < 40; i++) { await steps(q, 0.25); if (await q.evaluate(() => !!ym.G.seq && ym.G.seq.jump || ym.G.leaving)) { walked = true; break } }
    const f = await fareWatch(q)
    await steps(q, 1)
    expect(walked && f.seenOn && f.seenLook, JSON.stringify({ walked, ...f }))
    return { walked, ...f }
  })
  await q.close()
}

// ---------------------------------------------------------------- 新しい妖怪の通し
const NAMES = { rokuro: 'ろくろ首', nopperabo: 'のっぺらぼう' }
const ZONES = { rokuro: ['neckBase', 'neckMid', 'shoulder_l', 'shoulder_r', 'upperBack', 'neckBase', 'neckMid'], nopperabo: ['shoulder_l', 'shoulder_r', 'upperBack', 'shoulder_l', 'upperBack', 'shoulder_r', 'waist'] }
for (const Y of ['rokuro', 'nopperabo']) {
  {
    const q = await open(browser, {}, '', Y)
    await t(`${Y}: タイトルの説明がこの客に合い、図鑑が開く`, async () => {
      const sub = await q.evaluate(() => document.querySelector('#tSub').textContent)
      expect(sub.includes(NAMES[Y]), sub)
      await q.evaluate(() => document.querySelector('#bZukan').click())
      const z = await q.evaluate(() => ({ open: !document.querySelector('#zk').hidden, tabs: document.querySelectorAll('#zkTabs button').length, items: document.querySelectorAll('#zkList li').length, marks: document.querySelectorAll('#zkSil .mk').length }))
      expect(z.open && z.tabs === 3 && z.items === 8 && z.marks === 0, JSON.stringify(z))
      await q.evaluate(() => document.querySelector('#zkX').click())
      return z
    })
    await t(`${Y}: 何もしないと「不満」・チップ0円・こりの印は出ない`, async () => {
      await toPlay(q); await steps(q, 61); await toResult(q)
      const r = await res(q)
      const marks = await q.evaluate(() => document.querySelectorAll('#silBox .mk').length)
      expect(r.rank === 'fuman' && /^0/.test(r.tip) && marks === 0, JSON.stringify({ ...r, marks })); return { ...r, marks }
    })
    await q.close()
  }
  {
    const q = await open(browser, {}, '', Y)
    await t(`${Y}: 禁じ手を本物の指で → 専用の怒り → 激怒・0円・影が振り返る`, async () => {
      await toPlay(q); await steps(q, 1)
      const zone = Y === 'rokuro' ? 'neckMid' : 'face'
      const pt = await q.evaluate(z => ym.zoneXY(z), zone)
      expect(pt, zone + ' の画面座標が無い')
      if (Y === 'rokuro') {
        // ゆっくりなぞるだけなら怒らない（途中でゲーム内の時間を進める）
        await q.mouse.move(pt.x, pt.y); await q.mouse.down()
        for (let i = 1; i <= 6; i++) { await q.mouse.move(pt.x + i * 12, pt.y, {}); await steps(q, 0.35) }
        await q.mouse.up(); await steps(q, 0.2)
        const slow = await q.evaluate(() => ({ mode: ym.G.mode, an: +ym.G.brain.anger.toFixed(2) }))
        expect(slow.mode === 'play' && slow.an < 0.5, 'ゆっくりなぞっただけで怒った ' + JSON.stringify(slow))
        // 素早く引っ張る
        await q.mouse.move(pt.x, pt.y); await q.mouse.down(); await q.mouse.move(pt.x + 80, pt.y - 30, { steps: 4 }); await q.mouse.up()
      } else await q.mouse.click(pt.x, pt.y)
      await steps(q, 1.0)
      const a = await q.evaluate(() => ({ mode: ym.G.mode, wipe: !document.querySelector('#wipe').hidden, red: +ym.G.ex.red.toFixed(2), hud: document.querySelector('#hud').hidden, reveal: +ym.G.ex.reveal.toFixed(2) }))
      await steps(q, 2.2)
      const b = await q.evaluate(() => { const h = ym.dbg.headScreen(); return { red: +ym.G.ex.red.toFixed(2), mouth: +ym.G.ex.mouth.toFixed(2), reveal: +ym.G.ex.reveal.toFixed(2), wipe: !document.querySelector('#wipe').hidden, d: +h.d.toFixed(2), y: +h.y.toFixed(2), hud: document.querySelector('#hud').hidden, neck: ym.K.st ? ym.K.st.samples[0].distanceTo(ym.K.st.samples.at(-1)) : 0 } })
      await q.screenshot({ path: `${ROOT}/shots/v-${Y}-shout.png` })
      let off = null
      if (Y === 'rokuro') {
        await steps(q, 1.2)
        off = await q.evaluate(() => { const h = ym.dbg.headScreen(); return { y: +h.y.toFixed(2) } })
      } else {
        await steps(q, 1.4)
        off = await q.evaluate(() => ({ reveal: +ym.G.ex.reveal.toFixed(2) }))
      }
      const f = await fareWatch(q, 20)
      await steps(q, 1)
      const r = { ...(await res(q)), wipe: await q.evaluate(() => !document.querySelector('#wipe').hidden) }
      await q.screenshot({ path: `${ROOT}/shots/v-${Y}-result.png` })
      expect(a.wipe && a.hud && a.mode === 'rage', '静止の間: ' + JSON.stringify(a))
      if (Y === 'rokuro') expect(b.red > 0.6 && b.mouth > 0.5 && b.wipe && b.d < 0.9 && b.neck > 1.2, '首が伸びて顔が迫る: ' + JSON.stringify(b))
      else expect(a.reveal < 0.2 && b.reveal > 0.8 && b.mouth > 0.5 && b.red > 0.6 && b.wipe, '顔が浮かぶ: ' + JSON.stringify({ a, b }))
      if (Y === 'rokuro') expect(off.y > 1.0, '画面の外から怒鳴る: ' + JSON.stringify(off))
      else expect(off.reveal < 0.3, '顔が消える: ' + JSON.stringify(off))
      expect(r.rank === 'gekido' && /^0/.test(r.tip) && !r.wipe, '結果: ' + JSON.stringify(r))
      expect(f.seenLook, '影が振り返らない ' + JSON.stringify(f))
      return { a, b, off, f, r }
    })
    await t(`${Y}: 禁じ手の後もエラーなし`, async () => { expect(q.errs.length === 0, q.errs.join('|')) })
    await q.close()
  }
  {
    const q = await open(browser, {}, '', Y)
    await t(`${Y}: 良い所を好みの間隔で揉むと満足が上がり、こりを見つけると線画に印が残る`, async () => {
      await toPlay(q); await steps(q, 1)
      const tempo = await q.evaluate(() => ym.G.brain.tempo)
      for (const z of ZONES[Y]) {
        const pt = await q.evaluate(z => ym.zoneXY(z), z)
        expect(pt, z + ' の画面座標が無い')
        for (let i = 0; i < 5; i++) { await q.mouse.click(pt.x, pt.y); await steps(q, tempo) }
        await q.mouse.move(pt.x, pt.y); await q.mouse.down(); await steps(q, 1.0); await q.mouse.up(); await steps(q, 0.6)
      }
      // 今日のこりを3回以上ほぐす
      const knot = await q.evaluate(() => ym.G.brain.knot)
      for (let i = 0; i < 4; i++) { await q.evaluate(k => ym.dbg.touch(k), knot); await steps(q, tempo) }
      const b = await q.evaluate(() => ({ tempo: +ym.G.brain.tempo.toFixed(2), sat: Math.round(ym.G.brain.sat), anger: +ym.G.brain.anger.toFixed(2), found: [...ym.G.brain.found], stretch: ym.K.st ? +ym.K.st.stretch.toFixed(2) : 0, knot: ym.G.brain.knot }))
      await q.screenshot({ path: `${ROOT}/shots/v-${Y}-good.png` })
      expect(b.sat >= 25 && b.anger < 0.3 && b.found.includes('knot'), JSON.stringify(b))
      if (Y === 'rokuro') expect(b.stretch > 0.05, '首が伸びない ' + JSON.stringify(b))
      await q.evaluate(() => document.querySelector('#bEnd').click())
      await toResult(q, 40)
      const r = await res(q)
      const sil = await q.evaluate(() => ({ marks: document.querySelectorAll('#silBox .mk').length, n: document.querySelector('#silN').textContent, saved: JSON.parse(localStorage.getItem('ym_knots_' + ym.G.cur) || '[]') }))
      await q.screenshot({ path: `${ROOT}/shots/v-${Y}-good-result.png` })
      const want = await q.evaluate(k => window.YOKAI[ym.G.cur].marks[k].length, b.knot)
      expect(r.rank !== 'gekido' && !/^0/.test(r.tip), JSON.stringify(r))
      expect(sil.marks === want && sil.saved.length === 1 && sil.saved[0] === b.knot && /^1 \//.test(sil.n), JSON.stringify({ sil, want }))
      return { ...b, ...r, sil }
    })
    await t(`${Y}: 連打は満足にならない`, async () => {
      await q.evaluate(() => document.querySelector('#bAgain').click())
      await q.waitForFunction(() => ym.G.mode === 'intro' || ym.G.mode === 'play', null, { timeout: 20000 })
      await toPlay(q); await steps(q, 1)
      const pt = await q.evaluate(() => ym.zoneXY('shoulder_l'))
      for (let i = 0; i < 60; i++) { await q.mouse.click(pt.x, pt.y); await steps(q, 0.12) }
      const b = await q.evaluate(() => ({ sat: Math.round(ym.G.brain.sat), cur: ym.G.cur }))
      expect(b.sat < 15, JSON.stringify(b)); return b
    })
    await t(`${Y}: 通し・もう一回もエラーなし`, async () => { expect(q.errs.length === 0, q.errs.join('|')) })
    await q.close()
  }
  // 画面に収まる（4サイズ・3言語）
  for (const [w, h, name] of [[360, 640, 'small'], [375, 553, 'low'], [390, 844, 'phone'], [430, 932, 'max'], [402, 690, 'xapp']]) {
    for (const lang of ['ja', 'en', 'ko']) {
      if (name !== 'small' && lang !== 'ja') continue
      const q = await open(browser, { viewport: { width: w, height: h } }, '?lang=' + lang, Y)
      const views = {}
      await steps(q, 0.3); await q.waitForTimeout(800)
      views.title = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${Y}-${name}-${lang}-title.png` })
      const ot = await overflow(q)
      await toPlay(q); await steps(q, 0.5)
      views.play = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${Y}-${name}-${lang}-play.png` })
      const op = await overflow(q)
      const lay = await q.evaluate(() => { const a = document.querySelector('#wipe').getBoundingClientRect(), b = document.querySelector('#bTurn').getBoundingClientRect(); return { wipeR: Math.round(a.right), turnL: Math.round(b.left), wipeW: Math.round(a.width), iw: innerWidth } })
      await q.evaluate(() => { for (const k of ['shoulder_l']) ym.dbg.touch(k) })
      await q.evaluate(() => document.querySelector('#bEnd').click()); await toResult(q, 40)
      views.result = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${Y}-${name}-${lang}-result.png` })
      const or = await overflow(q)
      for (const [v, r] of Object.entries(views)) await t(`一画面に収まる ${Y} ${name} ${lang} ${v}`, async () => { expect(!r.over.length, JSON.stringify(r)) })
      await t(`${Y} ${name} ${lang}: はみ出しなし・ワイプとボタンが重ならない・エラーなし`, async () => {
        for (const o of [ot, op, or]) expect(o.sw <= o.W && !o.bad.length, JSON.stringify(o))
        expect(lay.wipeR < lay.turnL && lay.wipeW >= 100 && lay.wipeW <= Math.max(151, lay.iw * 0.33), JSON.stringify(lay))
        expect(!q.errs.length, q.errs.join('|'))
      })
      await q.close()
    }
  }
}
// 客はランダムで、前回と違う妖怪が来る
{
  const q = await open(browser, {}, '', null)
  await t('「もう一回」で前回と違う妖怪が来る', async () => {
    const seen = [await q.evaluate(() => ym.G.cur)]
    await toPlay(q); await steps(q, 1)
    for (let i = 0; i < 4; i++) {
      await q.evaluate(() => document.querySelector('#bEnd').click()); await toResult(q, 40)
      await q.evaluate(() => document.querySelector('#bAgain').click())
      await q.waitForFunction(() => ym.G.mode === 'intro' || ym.G.mode === 'play', null, { timeout: 20000 })
      await toPlay(q); await steps(q, 0.5)
      seen.push(await q.evaluate(() => ym.G.cur))
    }
    expect(seen.every((c, i) => i === 0 || c !== seen[i - 1]) && new Set(seen).size === 3, seen.join(','))
    return seen
  })
  await t('ランダムの通しもエラーなし', async () => { expect(q.errs.length === 0, q.errs.join('|')) })
  await q.close()
}

await t('正規表現の後読みを使っていない', async () => {
  const files = ['data.js', 'sfx.js', 'support.js', 'look.js', 'voice/lines.js', ...readdirSync(ROOT + '/js').map(f => 'js/' + f)]
  const bad = files.filter(f => /\(\?<[=!]/.test(readFileSync(ROOT + '/' + f, 'utf8')))
  expect(!bad.length, bad.join(','))
})

// 来店・帰りの歩きで台を通り抜けない（骨の位置と台の箱で数える）・顔の小窓が真っ黒でない
const bedHit = p => p.evaluate(() => {
  if (!ym.walking) return null
  const B = { x: 0.39, z: 1.0, top: 0.72 + 0.05 }, bad = []
  const v = new ym.THREE.Vector3()
  for (const [n, b] of Object.entries(ym.K.rig.bones)) { b.getWorldPosition(v); if (Math.abs(v.x) < B.x && Math.abs(v.z) < B.z && v.y < B.top) bad.push(n + ':' + v.toArray().map(x => +x.toFixed(2))) }
  return bad.slice(0, 3)
})
for (const Y of ['kappa', 'rokuro', 'nopperabo']) {
  const q = await open(browser, {}, '', Y)
  await t(`${Y}: 来店の歩きで台を通り抜けない`, async () => {
    await q.evaluate(() => document.querySelector('#bStart').click())
    let n = 0, bad = []
    for (let i = 0; i < 900 && (await mode(q)) === 'intro'; i++) { await steps(q, 1 / 20); const r = await bedHit(q); if (r === null) { if (n > 20) break; continue }; n++; if (r.length) bad.push(r.join(',')) }
    expect(n > 40, 'sampled ' + n); expect(!bad.length, bad.slice(0, 2).join(' | ')); return { sampled: n }
  })
  await t(`${Y}: 帰りの歩きで台を通り抜けない`, async () => {
    await toPlay(q); await steps(q, 0.5)
    await q.evaluate(() => ym.dbg.finish())
    let n = 0, bad = []
    for (let i = 0; i < 1500 && (await mode(q)) !== 'result'; i++) { await steps(q, 1 / 20); const r = await bedHit(q); if (r === null) continue; n++; if (r.length) bad.push(r.join(',')) }
    expect(n > 20, 'sampled ' + n); expect(!bad.length, bad.slice(0, 2).join(' | ')); return { sampled: n }
  })
  await q.close()
}

// 長押しは揉む動き（手が出て円を描き、体が拍子で動く）。放すと手が消える
{
  const q = await open(browser, {}, '', 'kappa')
  await t('長押しの間、手のひらが出て円を描き・体が沈み・放すと消える', async () => {
    await toPlay(q); await steps(q, 0.5)
    const z = await q.evaluate(() => ym.zoneXY('belly') || ym.zoneXY('shoulder_l'))
    await q.mouse.move(z.x, z.y); await q.mouse.down()
    const ps = [], ys = []
    for (let i = 0; i < 8; i++) { await steps(q, 0.1); const r = await q.evaluate(() => { const p = ym.palm.position; return { k: ym.palmK, v: ym.palm.visible, p: [p.x, p.y, p.z], s: ym.K.rig.bones.spine_02.quaternion.x } }); ps.push(r.p); ys.push(r.s); expect(r.v && r.k > 0.5 || i < 2, 'palm ' + JSON.stringify(r)) }
    const span = a => Math.max(...a) - Math.min(...a)
    expect(span(ps.map(p => p[0])) + span(ps.map(p => p[1])) > 0.008, '手が動かない')
    expect(span(ys) > 0.002, '体が動かない ' + span(ys))
    await q.mouse.up(); await steps(q, 0.5)
    expect(!(await q.evaluate(() => ym.palm.visible)), '放しても手が残る')
    return { palmMove: +(span(ps.map(p => p[0])) + span(ps.map(p => p[1]))).toFixed(3), body: +span(ys).toFixed(4) }
  })
  await q.close()
}
await browser.close()

// WebKit（iPhone 相当）
{
  const wb = await webkit.launch()
  const wp = await open(wb, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
  await t('WebKit: タップで始まり、無音・エラーなし', async () => {
    await wp.evaluate(() => ym.dbg.resume())
    await wp.tap('#bStart')
    await wp.waitForFunction(() => ym.G.mode !== 'title', null, { timeout: 10000 })
    await wp.waitForTimeout(1500)
    const ok = await wp.evaluate(() => window.__muteOk())
    await wp.screenshot({ path: ROOT + '/shots/v-webkit.png' })
    expect(ok === true, 'muteOk ' + ok)
    expect(wp.errs.length === 0, wp.errs.join('|'))
  })
  for (const [Y, w, h] of [['kappa', 430, 932], ['rokuro', 402, 690], ['nopperabo', 430, 932]]) {
    const xp = await open(wb, { isMobile: true, hasTouch: true, deviceScaleFactor: 3, viewport: { width: w, height: h } }, '', Y)
    await t(`WebKit iPhone ${Y} ${w}x${h}: 顔の小窓が真っ黒でない（遊び中・怒りの最中）`, async () => {
      await toPlay(xp); await steps(xp, 2)
      const meas = async () => {
        await xp.waitForTimeout(150)
        const info = await xp.evaluate(() => { const r = document.querySelector('#wipe').getBoundingClientRect(); return [r.left, r.top, r.width, r.height, innerWidth] })
        const shot = (await xp.screenshot()).toString('base64')
        const pg = await xp.context().newPage()
        const out = await pg.evaluate(async ([b64, r]) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const s = im.width / r[4]; const d = x.getImageData((r[0] + 8) * s, (r[1] + 8) * s, (r[2] - 16) * s, (r[3] - 16) * s).data; let mx = 0, n = 0; for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; if (l > mx) mx = l; if (l > 40) n++ } return { max: Math.round(mx), bright: +(n / (d.length / 4)).toFixed(2) } }, [shot, info])
        await pg.close(); return out
      }
      const a = await meas()
      expect(a.max > 120 && a.bright > 0.3, 'play ' + JSON.stringify(a))
      await xp.evaluate(() => ym.dbg.plate())
      await steps(xp, 3.5)
      const b = await meas()
      expect(b.max > 120 && b.bright > 0.3, 'rage ' + JSON.stringify(b))
      return { a, b }
    })
    await xp.close()
  }
  await wb.close()
}
server.kill()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
