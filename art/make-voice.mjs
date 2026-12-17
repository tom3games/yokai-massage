// 河童の声を VOICEVOX（localhost:50021）で作る。node art/make-voice.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import vm from 'node:vm'
const D = new URL('../', import.meta.url).pathname, sb = {}; sb.window = sb; vm.createContext(sb)
vm.runInContext(readFileSync(D + 'voice/lines.js', 'utf8'), sb)
const tmp = process.env.TMPDIR || '/tmp'; mkdirSync(D + 'voice', { recursive: true })
const VV = 'http://localhost:50021'
async function synth(text, spk, out, shout) {
  const q = await (await fetch(`${VV}/audio_query?speaker=${spk.id}&text=${encodeURIComponent(text)}`, { method: 'POST' })).json()
  q.speedScale = shout ? 1.12 : 1.05; q.intonationScale = shout ? 1.6 : 1.3; q.pitchScale = (spk.pitch || 0) + (shout ? 0.04 : 0)
  // 叫びは母音を伸ばす（「ぬおおお」「ひいい」が短く切れないように）
  if (/(.)\1{2,}|ー[！!…]|[ぁぃぅぇぉ][！!…]/.test(text)) { for (const ph of q.accent_phrases) for (const m of ph.moras) m.vowel_length *= 1.35; const lp = q.accent_phrases.at(-1).moras.at(-1); lp.vowel_length *= 2.4 }
  q.prePhonemeLength = 0.02; q.postPhonemeLength = 0.08; q.outputSamplingRate = 24000
  const w = Buffer.from(await (await fetch(`${VV}/synthesis?speaker=${spk.id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(q) })).arrayBuffer())
  const wav = `${tmp}/vv_${Date.now()}.wav`; writeFileSync(wav, w)
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', wav, '-af', 'highpass=f=90,loudnorm=I=-16:TP=-1.5', '-ar', '24000', '-ac', '1', '-b:a', '56k', out])
}
const ONLY = process.argv[2] ? process.argv[2].split(',') : null // 一部だけ作り直す: node art/make-voice.mjs b1,b2
const loud = s => /[！!]|ー{2,}|ああ|おお|いい/.test(s)
for (const [k, v] of Object.entries(sb.VOICE)) {
  const spk = v.spk || sb.VOICE_SPK[v.f]
  if (ONLY && !ONLY.includes(k)) continue
  for (let i = 0; i < v.ja.length; i++) await synth(v.ja[i], spk, `${D}voice/${k}_${i}.mp3`, loud(v.ja[i]))
  console.log('ok', k)
}
